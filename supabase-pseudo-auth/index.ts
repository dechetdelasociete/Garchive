import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

  try {
    if (req.method !== 'POST') return json({ error: 'Méthode non autorisée.' }, 405)
    const { action, pseudo, password } = await req.json()
    if (typeof pseudo !== 'string' || !/^[A-Za-z0-9_-]{2,24}$/.test(pseudo)) {
      return json({ error: 'Pseudo invalide.' }, 400)
    }
    if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
      return json({ error: 'Le mot de passe doit contenir au moins 6 caractères.' }, 400)
    }
    if (action !== 'signup' && action !== 'signin') return json({ error: 'Action invalide.' }, 400)

    const projectUrl = Deno.env.get('SUPABASE_URL')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const normalized = pseudo.toLowerCase()
    // Adresse technique interne : elle n'est jamais demandée ni affichée à l'utilisateur.
    const email = `${normalized}@lwlknkypyaaxvvhrxiss.supabase.co`

    if (action === 'signup') {
      const admin = createClient(projectUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
      const { error: createError } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { pseudo },
      })
      if (createError) {
        const duplicate = /already|registered|exists|duplicate/i.test(createError.message)
        return json({ error: duplicate ? 'Ce pseudo est déjà pris.' : createError.message }, duplicate ? 409 : 400)
      }
    }

    const publicClient = createClient(projectUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data, error } = await publicClient.auth.signInWithPassword({ email, password })
    if (error || !data.session) return json({ error: action === 'signin' ? 'Pseudo ou mot de passe incorrect.' : (error?.message || 'Connexion impossible.') }, 401)
    return json({ session: data.session, pseudo })
  } catch (_error) {
    return json({ error: 'Erreur serveur pendant l’authentification.' }, 500)
  }
})
