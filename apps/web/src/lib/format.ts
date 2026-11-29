import i18n from '../i18n'

/** Montos en unidades mínimas (centavos). Nunca floats para dinero que se mueve. */
export function money(minor: number, currency = 'USD', opts: { compact?: boolean } = {}) {
  const lang = i18n.language?.startsWith('en') ? 'en-US' : 'es-BO'
  return new Intl.NumberFormat(lang, {
    style: 'currency',
    currency,
    minimumFractionDigits: opts.compact ? 0 : 2,
    maximumFractionDigits: opts.compact ? 0 : 2,
  }).format(minor / 100)
}

export function pct(part: number, total: number) {
  if (total <= 0) return 0
  return Math.max(0, Math.min(100, Math.round((part / total) * 100)))
}

export function date(iso: string) {
  const lang = i18n.language?.startsWith('en') ? 'en-US' : 'es-BO'
  return new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso))
}

/** Hora del día si es de hoy; si no, también el día ("26 nov, 10:00"), para que un chat de varios días se lea en orden. */
export function time(iso: string) {
  const lang = i18n.language?.startsWith('en') ? 'en-US' : 'es-BO'
  const d = new Date(iso)
  const today = new Date().toDateString() === d.toDateString()
  return new Intl.DateTimeFormat(lang, today ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(d)
}

export function shortSig(sig: string) {
  return sig.length > 12 ? `${sig.slice(0, 6)}…${sig.slice(-4)}` : sig
}
