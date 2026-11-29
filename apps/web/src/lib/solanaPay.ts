/*
  Enlaces de cobro con el estándar Solana Pay (transfer request):
    solana:<destinatario>?amount=<decimal>&spl-token=<mint>&label=<texto>&message=<texto>
  Phantom, Solflare y la propia Savia los leen desde un QR. Los montos viajan como texto decimal
  y se convierten a unidades base sin pasar por números flotantes.
*/

export const USDC_DECIMALS = 6

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
const DECIMAL = /^\d+(\.\d+)?$/

export const isAddress = (s: string) => BASE58.test(s)

export interface PayRequest {
  recipient: string
  amount?: string
  mint?: string
  label?: string
  message?: string
}

/** "12,5" o "12.50" → "12.5"; null si no es un monto positivo con hasta `decimals` decimales. */
export function normalizeAmount(input: string, decimals = USDC_DECIMALS): string | null {
  const s = input.trim().replace(',', '.')
  if (!DECIMAL.test(s)) return null
  const [int, frac = ''] = s.split('.')
  if (frac.length > decimals) return null
  const clean = `${BigInt(int)}${frac.replace(/0+$/, '') ? `.${frac.replace(/0+$/, '')}` : ''}`
  return clean === '0' ? null : clean
}

/** "1.5" con 6 decimales → "1500000". */
export function toBaseUnits(amount: string, decimals = USDC_DECIMALS): string {
  const [int, frac = ''] = amount.split('.')
  return (BigInt(int) * 10n ** BigInt(decimals) + BigInt((frac + '0'.repeat(decimals)).slice(0, decimals) || '0')).toString()
}

/** Construye el enlace con encodeURIComponent (espacios como %20, como pide la especificación). */
export function buildPayUrl(r: PayRequest): string {
  const parts: [string, string | undefined][] = [['amount', r.amount], ['spl-token', r.mint], ['label', r.label], ['message', r.message]]
  const qs = parts.filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v!)}`).join('&')
  return `solana:${r.recipient}${qs ? `?${qs}` : ''}`
}

/** Acepta un enlace `solana:` o una dirección sola. */
export function parsePayUrl(text: string): PayRequest | null {
  const raw = text.trim()
  if (isAddress(raw)) return { recipient: raw }
  if (!/^solana:/i.test(raw)) return null
  const [path, query = ''] = raw.slice('solana:'.length).split('?')
  const recipient = decodeURIComponent(path)
  if (!isAddress(recipient)) return null
  const q = new URLSearchParams(query)
  const amount = q.get('amount') ?? undefined
  if (amount !== undefined && !normalizeAmount(amount)) return null
  return {
    recipient,
    amount: amount ? normalizeAmount(amount)! : undefined,
    mint: q.get('spl-token') ?? undefined,
    label: q.get('label') ?? undefined,
    message: q.get('message') ?? undefined,
  }
}

export const shortAddress = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`
