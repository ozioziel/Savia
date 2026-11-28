import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { apiEnabled, setAuthToken } from './api'

/*
  Inicio de sesión real con Supabase Auth (enlace mágico por correo, sin contraseña). Solo se activa
  con VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY (claves públicas) y la API configurada: la API
  verifica el JWT y lee el rol del perfil. El cliente se carga en diferido para no pesar en la demo.
*/

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const authEnabled = () => !!URL_ && !!KEY && apiEnabled()

let client: Promise<SupabaseClient> | null = null
export function supabase(): Promise<SupabaseClient> {
  if (!authEnabled()) return Promise.reject(new Error('Supabase no está configurado'))
  client ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(URL_!, KEY!, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } }),
  )
  return client
}

/** Restaura la sesión guardada y mantiene el token de la API al día (renovaciones incluidas). */
export async function initAuth(onSession?: (s: Session | null) => void) {
  if (!authEnabled()) return
  const sb = await supabase()
  const { data } = await sb.auth.getSession()
  setAuthToken(data.session?.access_token ?? null)
  onSession?.(data.session)
  sb.auth.onAuthStateChange((_event, s) => {
    setAuthToken(s?.access_token ?? null)
    onSession?.(s)
  })
}

export async function sendMagicLink(email: string) {
  const sb = await supabase()
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: `${location.origin}/entrar` } })
  if (error) throw error
}

export async function signOutAuth() {
  if (!authEnabled()) return
  setAuthToken(null)
  await (await supabase()).auth.signOut()
}
