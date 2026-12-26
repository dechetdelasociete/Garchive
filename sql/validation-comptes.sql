-- À exécuter UNE FOIS dans Supabase > SQL Editor (tout d'un coup).
-- Fais une sauvegarde du wiki avant.
begin;

do $$ begin
  if not (select relrowsecurity from pg_class where oid='public.store'::regclass) then
    raise exception 'RLS n''est pas activé sur public.store : arrêt, rien n''a été modifié.';
  end if;
  if (select data_type from information_schema.columns
      where table_schema='public' and table_name='store' and column_name='data') <> 'jsonb' then
    raise exception 'store.data n''est pas en jsonb : arrêt, rien n''a été modifié.';
  end if;
end $$;

create table if not exists public.account_approvals(
  user_id uuid primary key references auth.users(id) on delete cascade,
  pseudo text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  requested_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid
);
alter table public.account_approvals enable row level security;  -- aucun accès direct

-- Les comptes qui existent déjà restent autorisés.
insert into public.account_approvals(user_id,pseudo,status)
  select id, coalesce(raw_user_meta_data->>'pseudo',''), 'approved' from auth.users
  on conflict (user_id) do nothing;

create or replace function public.is_approved() returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from account_approvals where user_id=auth.uid() and status='approved') $$;

create or replace function public.is_wiki_admin() returns boolean
language sql stable security definer set search_path=public as $$
  select public.is_approved() and exists(
    select 1 from store where kind='user' and key=auth.uid()::text and data->>'role'='admin') $$;

create or replace function public.my_approval() returns text
language sql stable security definer set search_path=public as $$
  select coalesce((select status from account_approvals where user_id=auth.uid()),'pending') $$;

-- Chaque nouveau compte est en attente (sauf si la validation est coupée dans les paramètres,
-- ou s'il n'existe encore aucun admin).
create or replace function public.on_new_account() returns trigger
language plpgsql security definer set search_path=public as $$
declare auto boolean;
begin
  auto := coalesce((select data->>'approval'='false' from store where kind='setting' and key='main'),false)
          or not exists(select 1 from store where kind='user' and data->>'role'='admin');
  insert into account_approvals(user_id,pseudo,status)
  values(new.id, coalesce(new.raw_user_meta_data->>'pseudo',''), case when auto then 'approved' else 'pending' end)
  on conflict (user_id) do nothing;
  return new;
end $$;
drop trigger if exists wiki_new_account on auth.users;
create trigger wiki_new_account after insert on auth.users for each row execute function public.on_new_account();

create or replace function public.pending_accounts() returns table(user_id uuid, pseudo text, requested_at timestamptz)
language plpgsql security definer set search_path=public as $$
begin
  if not public.is_wiki_admin() then raise exception 'Réservé aux admins'; end if;
  return query select a.user_id,a.pseudo,a.requested_at from account_approvals a where a.status='pending' order by a.requested_at;
end $$;

create or replace function public.decide_account(target uuid, accept boolean) returns void
language plpgsql security definer set search_path=public as $$
declare p text; r text; now_ms bigint := (extract(epoch from now())*1000)::bigint;
begin
  if not public.is_wiki_admin() then raise exception 'Réservé aux admins'; end if;
  update account_approvals set status=case when accept then 'approved' else 'rejected' end,
         decided_at=now(), decided_by=auth.uid()
   where user_id=target and status='pending' returning pseudo into p;
  if not found or not accept then return; end if;
  r := coalesce((select data->>'defRole' from store where kind='setting' and key='auth'),'membre');
  insert into store(kind,key,data) values('user',target::text, jsonb_build_object(
    'id',target::text,'pseudo',p,'role',r,'created',now_ms,'last',now_ms,'avatar','',
    'p',jsonb_build_object('mood','','status','','bio','','tags','','fields','','links','','col',false,
      'banner','#3366cc','bg','#ffffff','txt','#222222','font','','fxb','none','fxa','none','fxt','none',
      'avShape','circle','bannerHeight',160,'bannerOverlay',0.62,'badgesOwned','[]'::jsonb,'badgesShow','[]'::jsonb,
      'dm',true,'stats',true)))
  on conflict (kind,key) do nothing;
end $$;

-- La page de façade est la seule chose lisible sans connexion.
create or replace function public.public_front() returns jsonb
language sql stable security definer set search_path=public as $$
  select data->'front' from store where kind='setting' and key='main' $$;

-- Verrous : un compte non validé ne lit et n'écrit rien (s'ajoute à tes règles actuelles).
drop policy if exists wiki_approved_only on public.store;
create policy wiki_approved_only on public.store as restrictive for all to anon, authenticated
  using (public.is_approved()) with check (public.is_approved());

-- Seul un admin modifie les paramètres du wiki.
drop policy if exists wiki_settings_ins on public.store;
drop policy if exists wiki_settings_upd on public.store;
drop policy if exists wiki_settings_del on public.store;
create policy wiki_settings_ins on public.store as restrictive for insert to anon, authenticated
  with check (kind<>'setting' or public.is_wiki_admin());
create policy wiki_settings_upd on public.store as restrictive for update to anon, authenticated
  using (kind<>'setting' or public.is_wiki_admin()) with check (kind<>'setting' or public.is_wiki_admin());
create policy wiki_settings_del on public.store as restrictive for delete to anon, authenticated
  using (kind<>'setting' or public.is_wiki_admin());

-- Personne ne peut se donner un rôle lui-même.
create or replace function public.guard_role() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null or new.kind<>'user' or public.is_wiki_admin()
     or not exists(select 1 from store where kind='user' and data->>'role'='admin') then return new; end if;
  if tg_op='UPDATE' then
    if new.data->>'role' is distinct from old.data->>'role' then raise exception 'Changement de rôle réservé aux admins'; end if;
  elsif new.data->>'role' is distinct from coalesce((select data->>'role' from store where kind='user' and key=new.key),
        (select data->>'defRole' from store where kind='setting' and key='auth'),'membre')
        and new.data->>'role' is distinct from 'membre' then
    raise exception 'Rôle non autorisé';
  end if;
  return new;
end $$;
drop trigger if exists wiki_guard_role on public.store;
create trigger wiki_guard_role before insert or update on public.store for each row execute function public.guard_role();

drop policy if exists wiki_files_approved on storage.objects;
create policy wiki_files_approved on storage.objects as restrictive for all to anon, authenticated
  using (bucket_id<>'files' or public.is_approved()) with check (bucket_id<>'files' or public.is_approved());

do $$ declare t text; begin
  foreach t in array array['music_likes','music_plays'] loop
    if to_regclass('public.'||t) is not null and (select relrowsecurity from pg_class where oid=to_regclass('public.'||t)) then
      execute format('drop policy if exists wiki_approved_only on public.%I',t);
      execute format('create policy wiki_approved_only on public.%I as restrictive for all to anon, authenticated using (public.is_approved()) with check (public.is_approved())',t);
    end if;
  end loop;
end $$;

revoke all on function public.pending_accounts(), public.decide_account(uuid,boolean) from public, anon;
grant execute on function public.pending_accounts(), public.decide_account(uuid,boolean) to authenticated;
grant execute on function public.is_approved(), public.is_wiki_admin(), public.my_approval(), public.public_front() to anon, authenticated;
commit;
