-- Garchive Community v1
-- Exécuter ce fichier dans Supabase > SQL Editor avant de déployer community-api.
create extension if not exists pgcrypto;

create table if not exists public.community_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  chess_elo integer not null default 1000 check (chess_elo >= 0),
  best_prediction jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.community_polls (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 180),
  options jsonb not null check (jsonb_typeof(options) = 'array'),
  author_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'open' check (status in ('open','closed')),
  winner_option_id text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists public.community_votes (
  poll_id uuid not null references public.community_polls(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  option_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (poll_id, user_id)
);

create table if not exists public.community_chess_invites (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references auth.users(id) on delete cascade,
  to_user uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (from_user <> to_user)
);

create table if not exists public.community_chess_matches (
  id uuid primary key default gen_random_uuid(),
  white_user uuid not null references auth.users(id) on delete cascade,
  black_user uuid not null references auth.users(id) on delete cascade,
  fen text not null,
  pgn text not null default '',
  status text not null default 'active' check (status in ('active','finished')),
  winner_user uuid references auth.users(id) on delete set null,
  result text,
  version integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz,
  check (white_user <> black_user)
);

create index if not exists community_polls_status_created on public.community_polls(status, created_at desc);
create index if not exists community_votes_poll on public.community_votes(poll_id);
create index if not exists community_invites_to_status on public.community_chess_invites(to_user, status, created_at desc);
create unique index if not exists community_invites_unique_pending on public.community_chess_invites(from_user, to_user) where status = 'pending';
create index if not exists community_matches_white on public.community_chess_matches(white_user, created_at desc);
create index if not exists community_matches_black on public.community_chess_matches(black_user, created_at desc);

alter table public.community_profiles enable row level security;
alter table public.community_polls enable row level security;
alter table public.community_votes enable row level security;
alter table public.community_chess_invites enable row level security;
alter table public.community_chess_matches enable row level security;

drop policy if exists "community profiles readable by members" on public.community_profiles;
create policy "community profiles readable by members" on public.community_profiles
  for select to authenticated using (true);

drop policy if exists "community polls readable by members" on public.community_polls;
create policy "community polls readable by members" on public.community_polls
  for select to authenticated using (true);

drop policy if exists "community votes readable by members" on public.community_votes;
create policy "community votes readable by members" on public.community_votes
  for select to authenticated using (true);

drop policy if exists "community invites readable by participants" on public.community_chess_invites;
create policy "community invites readable by participants" on public.community_chess_invites
  for select to authenticated using (auth.uid() = from_user or auth.uid() = to_user);

drop policy if exists "community matches readable by players" on public.community_chess_matches;
create policy "community matches readable by players" on public.community_chess_matches
  for select to authenticated using (auth.uid() = white_user or auth.uid() = black_user);

grant select on public.community_profiles, public.community_polls, public.community_votes,
  public.community_chess_invites, public.community_chess_matches to authenticated;
revoke insert, update, delete on public.community_profiles, public.community_polls, public.community_votes,
  public.community_chess_invites, public.community_chess_matches from anon, authenticated;
grant all on public.community_profiles, public.community_polls, public.community_votes,
  public.community_chess_invites, public.community_chess_matches to service_role;

-- Aucune politique d'écriture pour authenticated : toutes les mutations passent
-- par l'Edge Function community-api, qui vérifie l'identité, les rôles et les règles.
do $$
begin
  alter publication supabase_realtime add table public.community_profiles;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.community_polls;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.community_votes;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.community_chess_invites;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.community_chess_matches;
exception when duplicate_object then null;
end $$;

-- Incrément atomique de l'ELO : évite de perdre des points si plusieurs parties
-- se terminent presque en même temps pour le même membre.
create or replace function public.community_award_elo(p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare new_elo integer;
begin
  insert into public.community_profiles(user_id, chess_elo, updated_at)
  values (p_user_id, 1100, now())
  on conflict (user_id) do update
    set chess_elo = public.community_profiles.chess_elo + 100,
        updated_at = now()
  returning chess_elo into new_elo;
  return new_elo;
end;
$$;

revoke all on function public.community_award_elo(uuid) from public, anon, authenticated;
grant execute on function public.community_award_elo(uuid) to service_role;


-- Résolution d'une proposition et attribution de "Mon meilleur pari" dans
-- une seule transaction PostgreSQL.
create or replace function public.community_resolve_poll(p_poll_id uuid, p_option_id text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  poll_row public.community_polls%rowtype;
  winner_label text;
  winner_count integer;
begin
  select * into poll_row
  from public.community_polls
  where id = p_poll_id and status = 'open'
  for update;
  if not found then
    raise exception 'Proposition introuvable ou déjà terminée.';
  end if;

  select opt.value->>'label' into winner_label
  from jsonb_array_elements(poll_row.options) as opt(value)
  where opt.value->>'id' = p_option_id;
  if winner_label is null then
    raise exception 'Option gagnante invalide.';
  end if;

  update public.community_polls
  set status = 'closed', winner_option_id = p_option_id, resolved_at = now()
  where id = p_poll_id;

  insert into public.community_profiles(user_id, best_prediction, updated_at)
  select v.user_id,
         jsonb_build_object('poll_id', p_poll_id, 'title', poll_row.title, 'option', winner_label, 'resolved_at', now()),
         now()
  from public.community_votes v
  where v.poll_id = p_poll_id and v.option_id = p_option_id
  on conflict (user_id) do update
    set best_prediction = excluded.best_prediction,
        updated_at = excluded.updated_at;
  get diagnostics winner_count = row_count;
  return winner_count;
end;
$$;

revoke all on function public.community_resolve_poll(uuid, text) from public, anon, authenticated;
grant execute on function public.community_resolve_poll(uuid, text) to service_role;

-- Enregistre un coup validé par chess.js et crédite le gagnant atomiquement.
create or replace function public.community_commit_chess_state(
  p_match_id uuid,
  p_expected_version integer,
  p_fen text,
  p_pgn text,
  p_finished boolean,
  p_winner uuid,
  p_result text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  match_row public.community_chess_matches%rowtype;
begin
  update public.community_chess_matches
  set fen = p_fen,
      pgn = p_pgn,
      version = version + 1,
      status = case when p_finished then 'finished' else 'active' end,
      winner_user = case when p_finished then p_winner else null end,
      result = case when p_finished then p_result else null end,
      finished_at = case when p_finished then now() else null end,
      updated_at = now()
  where id = p_match_id and version = p_expected_version and status = 'active'
  returning * into match_row;

  if not found then
    raise exception 'STALE: la partie a changé sur un autre appareil.';
  end if;

  if p_winner is not null then
    perform public.community_award_elo(p_winner);
  end if;

  return to_jsonb(match_row);
end;
$$;

revoke all on function public.community_commit_chess_state(uuid, integer, text, text, boolean, uuid, text) from public, anon, authenticated;
grant execute on function public.community_commit_chess_state(uuid, integer, text, text, boolean, uuid, text) to service_role;


-- Réponse à une invitation et création de partie dans une seule transaction.
create or replace function public.community_respond_chess_invite(p_invite_id uuid, p_user_id uuid, p_accept boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  invite_row public.community_chess_invites%rowtype;
  match_row public.community_chess_matches%rowtype;
begin
  select * into invite_row
  from public.community_chess_invites
  where id = p_invite_id and to_user = p_user_id and status = 'pending'
  for update;
  if not found then
    raise exception 'Invitation introuvable ou déjà traitée.';
  end if;

  update public.community_chess_invites
  set status = case when p_accept then 'accepted' else 'declined' end,
      updated_at = now()
  where id = p_invite_id;

  if p_accept then
    insert into public.community_chess_matches(white_user, black_user, fen)
    values (invite_row.from_user, invite_row.to_user, 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')
    returning * into match_row;
    return jsonb_build_object('ok', true, 'match', to_jsonb(match_row));
  end if;
  return jsonb_build_object('ok', true, 'match', null);
end;
$$;

revoke all on function public.community_respond_chess_invite(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.community_respond_chess_invite(uuid, uuid, boolean) to service_role;
