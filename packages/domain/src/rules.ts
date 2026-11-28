import type { Business, ItemState, PlanItem } from './types.ts'

/*
  Reglas puras de Savia. Las usan la web (vista y modo demo) y la API (autoridad).
  Dinero siempre en unidades mínimas enteras; nunca floats para montos que se mueven.
*/

/**
 * Estado efectivo de cada objeto. "listo" se reparte con el saldo disponible en orden de nivel,
 * así un mismo dólar no habilita dos compras a la vez.
 */
export function deriveItems(b: Business): PlanItem[] {
  let free = b.vault.availableMinor
  const order = new Map(b.levels.map((l) => [l.id, l.index]))
  const sorted = [...b.items].sort((x, y) => (order.get(x.levelId) ?? 0) - (order.get(y.levelId) ?? 0))
  const states = new Map<string, ItemState>()
  for (const it of sorted) {
    if (it.state !== 'ahorrando') { states.set(it.id, it.state); continue }
    if (free >= it.priceMinor) { states.set(it.id, 'listo'); free -= it.priceMinor } else states.set(it.id, 'ahorrando')
  }
  return b.items.map((i) => ({ ...i, state: states.get(i.id) ?? i.state }))
}

/** Siguiente objeto pendiente y cuánto falta para él. */
export function nextGoal(b: Business) {
  const items = deriveItems(b)
  const levels = new Map(b.levels.map((l) => [l.id, l.index]))
  const pend = items.filter((i) => i.state === 'ahorrando').sort((x, y) => (levels.get(x.levelId) ?? 0) - (levels.get(y.levelId) ?? 0))
  const used = items.filter((i) => i.state === 'listo').reduce((a, i) => a + i.priceMinor, 0)
  const next = pend[0]
  if (!next) return null
  return { item: next, missingMinor: Math.max(0, next.priceMinor - (b.vault.availableMinor - used)) }
}

/** Porcentaje del plan ahorrado (aportes netos de retiros). */
export function savedPct(b: Business) {
  const saved = b.vault.depositedMinor - b.vault.withdrawnMinor
  return b.goalMinor > 0 ? Math.max(0, Math.min(100, Math.round((saved / b.goalMinor) * 100))) : 0
}

/**
 * Etapa de la casa en el jardín según el ahorro. Es una representación del proyecto: el equipo
 * del interior solo aparece con compras confirmadas.
 */
export function stageFor(pctSaved: number): 0 | 1 | 2 | 3 | 4 {
  if (pctSaved < 10) return 0
  if (pctSaved < 35) return 1
  if (pctSaved < 65) return 2
  if (pctSaved < 90) return 3
  return 4
}

/** Invariante contable de la bóveda: lo aportado = disponible + reservado + gastado + retirado. */
export function vaultBalanced(b: Business) {
  const v = b.vault
  return v.depositedMinor === v.availableMinor + v.reservedMinor + v.spentMinor + v.withdrawnMinor
}
