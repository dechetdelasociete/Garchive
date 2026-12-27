import { createClient } from 'npm:@supabase/supabase-js@2'
import { Chess } from 'npm:chess.js@1.0.0'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const initialFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée.' }, 405)

  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const authorization = req.headers.get('Authorization') || ''
    const token = authorization.replace(/^Bearer\s+/i, '')
    if (!token) return json({ error: 'Connexion requise.' }, 401)

    const authClient = createClient(url, anonKey, { auth: { persistSession: false } })
    const { data: authData, error: authError } = await authClient.auth.getUser(token)
    if (authError || !authData.user) return json({ error: 'Session invalide.' }, 401)
    const userId = authData.user.id
    const admin = createClient(url, serviceKey, { auth: { persistSession: false } })

    const { data: wikiRow, error: wikiError } = await admin.from('store')
      .select('data').eq('kind', 'user').eq('key', userId).maybeSingle()
    if (wikiError) throw wikiError
    if (!wikiRow?.data) return json({ error: 'Profil Garchive introuvable.' }, 403)
    const wikiUser = wikiRow.data as { role?: string; pseudo?: string }
    const isAdmin = wikiUser.role === 'admin'
    const { data: settingsRow } = await admin.from('store')
      .select('data').eq('kind', 'setting').eq('key', 'main').maybeSingle()
    const community = (settingsRow?.data as any)?.community || {}
    const allowed = (module: 'games' | 'pd') => {
      const enabled = module === 'games' ? community.gamesEnabled !== false : community.pdEnabled !== false
      const isPublic = module === 'games' ? community.gamesPublic !== false : community.pdPublic !== false
      const roleList = module === 'games' ? community.gamesRoles : community.pdRoles
      return isAdmin || (enabled && (isPublic || (Array.isArray(roleList) && roleList.includes(wikiUser.role))))
    }

    const body = await req.json()
    const action = String(body.action || '')
    const fail = (message: string, status = 400) => json({ error: message }, status)
    const ensureProfile = async (id: string) => {
      const { error } = await admin.from('community_profiles').upsert({ user_id: id }, { onConflict: 'user_id', ignoreDuplicates: true })
      if (error) throw error
    }
    const profileRows = async (ids: string[]) => {
      if (!ids.length) return []
      const { data, error } = await admin.from('community_profiles').select('*').in('user_id', ids)
      if (error) throw error
      return data || []
    }
    const namesFor = async (ids: string[]) => {
      const unique = [...new Set(ids)]
      if (!unique.length) return {}
      const { data, error } = await admin.from('store').select('key,data').eq('kind', 'user').in('key', unique)
      if (error) throw error
      return Object.fromEntries((data || []).map((r: any) => [r.key, r.data?.pseudo || 'Membre']))
    }

    if (action === 'state') {
      const { data: allUsers, error: usersError } = await admin.from('store').select('key').eq('kind', 'user')
      if (usersError) throw usersError
      const profileSeeds = (allUsers || []).map((r: any) => ({ user_id: r.key }))
      if (profileSeeds.length) {
        const { error: seedError } = await admin.from('community_profiles').upsert(profileSeeds, { onConflict: 'user_id', ignoreDuplicates: true })
        if (seedError) throw seedError
      }
      const canPd = allowed('pd')
      const canGames = allowed('games')
      const [pollsR, votesR, invitesR, matchesR, profilesR] = await Promise.all([
        canPd ? admin.from('community_polls').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
        canPd ? admin.from('community_votes').select('*') : Promise.resolve({ data: [], error: null }),
        canGames ? admin.from('community_chess_invites').select('*').or('from_user.eq.' + userId + ',to_user.eq.' + userId).order('created_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
        canGames ? admin.from('community_chess_matches').select('*').or('white_user.eq.' + userId + ',black_user.eq.' + userId).order('created_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
        admin.from('community_profiles').select('*'),
      ])
      for (const r of [pollsR, votesR, invitesR, matchesR, profilesR]) if (r.error) throw r.error
      const votes = votesR.data || []
      const ids = [
        ...votes.map((v: any) => v.user_id),
        ...(pollsR.data || []).map((p: any) => p.author_id),
        ...(invitesR.data || []).flatMap((v: any) => [v.from_user, v.to_user]),
        ...(matchesR.data || []).flatMap((m: any) => [m.white_user, m.black_user]),
        ...(profilesR.data || []).map((p: any) => p.user_id),
      ]
      const names = await namesFor(ids)
      return json({
        polls: (pollsR.data || []).map((p: any) => ({
          ...p,
          votes: votes.filter((v: any) => v.poll_id === p.id).map((v: any) => ({ ...v, pseudo: names[v.user_id] || 'Membre' })),
        })),
        invites: (invitesR.data || []).map((v: any) => ({ ...v, from_name: names[v.from_user] || 'Membre', to_name: names[v.to_user] || 'Membre' })),
        matches: (matchesR.data || []).map((m: any) => ({ ...m, white_name: names[m.white_user] || 'Membre', black_name: names[m.black_user] || 'Membre' })),
        profiles: (profilesR.data || []).map((p: any) => ({ ...p, pseudo: names[p.user_id] || 'Membre' })),
        me: userId,
      })
    }

    if (action === 'create_poll') {
      if (!allowed('pd')) return fail('PDMarket est désactivé ou réservé aux administrateurs.', 403)
      const title = String(body.title || '').trim()
      const labels = Array.isArray(body.options) ? body.options.map((x: unknown) => String(x).trim()).filter(Boolean) : []
      if (title.length < 3 || title.length > 180) return fail('Le titre doit contenir entre 3 et 180 caractères.')
      if (labels.length < 2 || labels.length > 8 || labels.some((x: string) => x.length > 90)) return fail('Choisis de 2 à 8 options (90 caractères maximum chacune).')
      if (new Set(labels.map((x: string) => x.toLocaleLowerCase())).size !== labels.length) return fail('Les options doivent être différentes.')
      const options = labels.map((label: string) => ({ id: crypto.randomUUID(), label }))
      const { data, error } = await admin.from('community_polls').insert({ title, options, author_id: userId }).select().single()
      if (error) throw error
      return json({ poll: data })
    }

    if (action === 'vote') {
      if (!allowed('pd')) return fail('PDMarket est désactivé ou réservé aux administrateurs.', 403)
      const { data: poll, error: pollError } = await admin.from('community_polls').select('*').eq('id', body.poll_id).maybeSingle()
      if (pollError) throw pollError
      if (!poll || poll.status !== 'open') return fail('Cette proposition est fermée.', 409)
      if (!(poll.options as any[]).some(o => o.id === body.option_id)) return fail('Option invalide.')
      const { error } = await admin.from('community_votes').upsert({
        poll_id: poll.id, user_id: userId, option_id: body.option_id, updated_at: new Date().toISOString(),
      }, { onConflict: 'poll_id,user_id' })
      if (error) throw error
      return json({ ok: true })
    }

    if (action === 'resolve_poll') {
      if (!isAdmin) return fail('Seuls les administrateurs peuvent déclarer le résultat.', 403)
      const { data: poll, error: pollError } = await admin.from('community_polls').select('*').eq('id', body.poll_id).maybeSingle()
      if (pollError) throw pollError
      if (!poll || poll.status !== 'open') return fail('Proposition introuvable ou déjà terminée.', 409)
      const winner = (poll.options as any[]).find(o => o.id === body.option_id)
      if (!winner) return fail('Option gagnante invalide.')
      const { data: changed, error } = await admin.from('community_polls').update({
        status: 'closed', winner_option_id: winner.id, resolved_at: new Date().toISOString(),
      }).eq('id', poll.id).eq('status', 'open').select().maybeSingle()
      if (error) throw error
      if (!changed) return fail('Le résultat a déjà été déclaré.', 409)
      const { data: winners, error: voteError } = await admin.from('community_votes')
        .select('user_id').eq('poll_id', poll.id).eq('option_id', winner.id)
      if (voteError) throw voteError
      for (const row of winners || []) {
        await ensureProfile(row.user_id)
        const { error: bestError } = await admin.from('community_profiles').update({
          best_prediction: { poll_id: poll.id, title: poll.title, option: winner.label, resolved_at: new Date().toISOString() },
          updated_at: new Date().toISOString(),
        }).eq('user_id', row.user_id)
        if (bestError) throw bestError
      }
      return json({ ok: true, winners: (winners || []).length })
    }

    if (action === 'invite_chess') {
      if (!allowed('games')) return fail('Le module Jeux est désactivé ou réservé aux administrateurs.', 403)
      const target = String(body.target_user || '')
      if (!target || target === userId) return fail('Choisis un autre membre.')
      const { data: targetRow, error: targetError } = await admin.from('store').select('key')
        .eq('kind', 'user').eq('key', target).maybeSingle()
      if (targetError) throw targetError
      if (!targetRow) return fail('Membre introuvable.')
      const { data: existing } = await admin.from('community_chess_invites').select('id')
        .eq('from_user', userId).eq('to_user', target).eq('status', 'pending').maybeSingle()
      if (existing) return fail('Une invitation est déjà en attente.', 409)
      const { data, error } = await admin.from('community_chess_invites')
        .insert({ from_user: userId, to_user: target }).select().single()
      if (error) throw error
      return json({ invite: data })
    }

    if (action === 'respond_invite') {
      if (!allowed('games')) return fail('Le module Jeux est désactivé ou réservé aux administrateurs.', 403)
      const { data: invite, error: inviteError } = await admin.from('community_chess_invites')
        .select('*').eq('id', body.invite_id).eq('to_user', userId).eq('status', 'pending').maybeSingle()
      if (inviteError) throw inviteError
      if (!invite) return fail('Invitation introuvable ou déjà traitée.', 409)
      const status = body.accept ? 'accepted' : 'declined'
      const { data: changed, error } = await admin.from('community_chess_invites').update({
        status, updated_at: new Date().toISOString(),
      }).eq('id', invite.id).eq('status', 'pending').select().maybeSingle()
      if (error) throw error
      if (!changed) return fail('Cette invitation vient d’être traitée.', 409)
      let match = null
      if (body.accept) {
        const { data, error: matchError } = await admin.from('community_chess_matches').insert({
          white_user: invite.from_user, black_user: invite.to_user, fen: initialFen,
        }).select().single()
        if (matchError) throw matchError
        match = data
      }
      return json({ ok: true, match })
    }

    if (action === 'legal_moves') {
      if (!allowed('games')) return fail('Le module Jeux est désactivé ou réservé aux administrateurs.', 403)
      const { data: match, error } = await admin.from('community_chess_matches').select('*').eq('id', body.match_id).maybeSingle()
      if (error) throw error
      if (!match || ![match.white_user, match.black_user].includes(userId)) return fail('Partie introuvable.', 404)
      if (match.status !== 'active') return json({ moves: [], version: match.version })
      const chess = new Chess(match.fen)
      if ((chess.turn() === 'w' ? match.white_user : match.black_user) !== userId) return json({ moves: [], version: match.version })
      return json({ moves: chess.moves({ square: String(body.square || ''), verbose: true }).map((m: any) => ({ to: m.to, promotion: m.promotion })), version: match.version })
    }

    if (action === 'move') {
      if (!allowed('games')) return fail('Le module Jeux est désactivé ou réservé aux administrateurs.', 403)
      const { data: match, error } = await admin.from('community_chess_matches').select('*').eq('id', body.match_id).maybeSingle()
      if (error) throw error
      if (!match || ![match.white_user, match.black_user].includes(userId)) return fail('Partie introuvable.', 404)
      if (match.status !== 'active') return fail('Cette partie est terminée.', 409)
      const chess = new Chess(match.fen)
      const turnUser = chess.turn() === 'w' ? match.white_user : match.black_user
      if (turnUser !== userId) return fail('Ce n’est pas ton tour.', 403)
      let moved: any
      try { moved = chess.move({ from: String(body.from), to: String(body.to), promotion: body.promotion || 'q' }) }
      catch { return fail('Déplacement illégal.', 400) }
      if (!moved) return fail('Déplacement illégal.', 400)
      const finished = chess.isGameOver()
      const winnerId = chess.isCheckmate() ? (chess.turn() === 'b' ? match.white_user : match.black_user) : null
      const result = chess.isCheckmate() ? (winnerId === match.white_user ? '1-0' : '0-1') : chess.isDraw() ? '1/2-1/2' : null
      const patch: any = {
        fen: chess.fen(), pgn: chess.pgn(), version: match.version + 1,
        updated_at: new Date().toISOString(),
      }
      if (finished) Object.assign(patch, { status: 'finished', winner_user: winnerId, result, finished_at: new Date().toISOString() })
      const { data: updated, error: updateError } = await admin.from('community_chess_matches')
        .update(patch).eq('id', match.id).eq('version', match.version).eq('status', 'active').select().maybeSingle()
      if (updateError) throw updateError
      if (!updated) return fail('La partie vient de changer sur un autre appareil. Recharge et réessaie.', 409)
      if (winnerId) {
        const { error: eloError } = await admin.rpc('community_award_elo', { p_user_id: winnerId })
        if (eloError) throw eloError
      }
      return json({ match: updated, move: moved.san })
    }

    if (action === 'resign') {
      if (!allowed('games')) return fail('Le module Jeux est désactivé ou réservé aux administrateurs.', 403)
      const { data: match, error } = await admin.from('community_chess_matches').select('*').eq('id', body.match_id).maybeSingle()
      if (error) throw error
      if (!match || ![match.white_user, match.black_user].includes(userId)) return fail('Partie introuvable.', 404)
      if (match.status !== 'active') return fail('Cette partie est terminée.', 409)
      const winnerId = match.white_user === userId ? match.black_user : match.white_user
      const { data: updated, error: updateError } = await admin.from('community_chess_matches').update({
        status: 'finished', winner_user: winnerId, result: winnerId === match.white_user ? '1-0' : '0-1',
        version: match.version + 1, finished_at: new Date().toISOString(), updated_at: new Date().toISOString(),
      }).eq('id', match.id).eq('version', match.version).eq('status', 'active').select().maybeSingle()
      if (updateError) throw updateError
      if (!updated) return fail('La partie vient de changer sur un autre appareil.', 409)
      const { error: eloError } = await admin.rpc('community_award_elo', { p_user_id: winnerId })
      if (eloError) throw eloError
      return json({ match: updated })
    }

    return fail('Action inconnue.')
  } catch (error) {
    console.error('community-api:', error)
    return json({ error: error instanceof Error ? error.message : 'Erreur serveur.' }, 500)
  }
})
