import type { Action, Role, World } from '@savia/domain'

/*
  Cliente de la API de Savia (NestJS). Si VITE_API_URL no está definido, la web funciona en modo
  demo local (mismas reglas del dominio, en el navegador). Con API, el servidor es la autoridad y
  verifica en Solana las firmas de los pasos de dinero.
*/

// '/' = mismo origen (Nginx sirve la web y reenvía /api); una URL absoluta = API en otro dominio.
const RAW = (import.meta.env.VITE_API_URL as string | undefined)?.trim() ?? ''
export const API_URL = RAW.replace(/\/+$/, '')
export const apiEnabled = () => RAW !== ''

let token: string | null = null
/** Token de Supabase Auth (si hay sesión real). */
export const setAuthToken = (t: string | null) => { token = t }

function headers(role: Role | null): HeadersInit {
  const h: Record<string, string> = { 'content-type': 'application/json' }
  if (token) h.authorization = `Bearer ${token}`
  // Solo aceptado por la API en AUTH_MODE=demo: identifica la cuenta de demostración elegida.
  else if (role) h['x-savia-demo'] = role
  return h
}

export class ApiError extends Error {
  code: string
  constructor(code: string, message: string) { super(message); this.code = code }
}

async function call<T>(path: string, init: RequestInit, role: Role | null): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, { ...init, headers: headers(role) })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(body.code ?? `http_${res.status}`, body.message ?? 'Error de la API')
  return body as T
}

export const fetchState = (role: Role) => call<World>('/api/state', { method: 'GET' }, role)
export const postAction = (role: Role, action: Action) => call<World>('/api/actions', { method: 'POST', body: JSON.stringify({ action }) }, role)
export const resetDemo = (role: Role) => call<World>('/api/demo/reset', { method: 'POST', body: '{}' }, role)
export const requestPlan = (role: Role, input: unknown) => call<{ jobId: string }>('/api/ai/plan', { method: 'POST', body: JSON.stringify(input) }, role)
export const planJob = (role: Role, id: string) => call<{ status: string; phase: number; result?: unknown; error?: string }>(`/api/ai/jobs/${id}`, { method: 'GET' }, role)

export interface Me { kind: 'demo' | 'supabase'; userId: string; role: Role | null; supplierName: string | null; displayName: string | null; walletAddress: string | null; needsProfile: boolean }
export const fetchMe = (role: Role | null) => call<Me>('/api/me', { method: 'GET' }, role)
export const createProfile = (p: { role: Role; displayName?: string; supplierName?: string }) => call<Me>('/api/me', { method: 'POST', body: JSON.stringify(p) }, null)
/** Hay sesión real (token de Supabase) además de las cuentas demo. */
export const hasRealSession = () => token !== null
