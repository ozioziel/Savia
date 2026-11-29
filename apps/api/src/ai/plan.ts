import { z } from 'zod'
import type { L } from '@savia/domain'

/*
  Plan de negocio con IA. La IA propone QUÉ comprar y por qué (necesidades, cantidades, búsquedas);
  el presupuesto lo calcula este código de forma determinista con precios observados (Firecrawl) o,
  si no hay, con la estimación marcada como tal. Nunca se afirma rentabilidad.
*/

const text = (max: number) => z.string().trim().max(max)

export const planInputSchema = z.object({
  idea: text(600).default(''),
  sinIdea: z.boolean().default(false),
  city: text(120).min(2),
  mode: z.number().int().min(0).max(5).default(0),
  skills: z.array(text(80)).max(12).default([]),
  resources: z.array(text(80)).max(12).default([]),
  capitalMinor: z.number().int().min(0).max(100_000_000).default(0),
  monthlyMinor: z.number().int().min(0).max(10_000_000).default(0),
  scope: text(400).default(''),
  when: text(60).default(''),
  mentor: z.array(text(300)).max(4).default([]),
  lang: z.enum(['es', 'en']).default('es'),
})
export type PlanInput = z.infer<typeof planInputSchema>

const lText = z.object({ es: z.string().min(1).max(120), en: z.string().min(1).max(120) })

/** Lo que debe devolver el modelo (validado; si no cumple, se usa la plantilla). */
export const draftSchema = z.object({
  /** Nombre comercial sugerido; la persona puede cambiarlo antes de aceptar. */
  name: z.string().trim().min(2).max(60).optional().catch(undefined),
  kind: lText,
  levels: z.array(z.object({
    title: lText,
    items: z.array(z.object({
      name: lText,
      quantity: z.number().int().min(1).max(500).default(1),
      /** Búsqueda breve para encontrar el producto en tiendas (en el idioma del país). */
      query: z.string().min(3).max(120),
      /** Estimación del modelo en USD por unidad (solo si no hay precio observado). */
      estimateUsd: z.number().min(0).max(100_000),
    })).min(1).max(5),
  })).min(2).max(6),
  assumptions: z.array(z.string().max(240)).max(6).default([]),
})
export type Draft = z.infer<typeof draftSchema>

export interface Source { title: string; url: string; priceMinor: number; currency: string; originalPrice: number; observedAt: string }
export interface PlanResultItem { name: L; quantity: number; priceMinor: number; estimated: boolean; sources: Source[] }
export interface PlanResult {
  /** ia: Groq + Firecrawl reales · parcial: IA sin búsqueda de precios · demo: plantilla sin claves. */
  mode: 'ia' | 'parcial' | 'demo'
  name?: string
  kind: L
  levels: { title: L; items: PlanResultItem[] }[]
  assumptions: string[]
  sourceCount: number
}

/** Plantilla sin IA: deja claro que es un ejemplo y no investigación. */
export function templateDraft(input: PlanInput): Draft {
  const idea = `${input.idea} ${input.scope}`.toLowerCase()
  const it = (es: string, en: string, query: string, estimateUsd: number, quantity = 1) => ({ name: { es, en }, quantity, query, estimateUsd })
  if (/pan|reposter|pastel|bake|cake|galleta/.test(idea)) {
    return {
      kind: { es: 'Repostería pequeña', en: 'Small bakery' },
      levels: [
        { title: { es: 'Utensilios y moldes', en: 'Tools and molds' }, items: [it('Moldes y utensilios de repostería', 'Baking molds and tools', 'kit moldes reposteria', 70)] },
        { title: { es: 'Horno y batidora', en: 'Oven and mixer' }, items: [it('Horno de convección', 'Convection oven', 'horno conveccion pequeño', 280), it('Batidora planetaria', 'Stand mixer', 'batidora planetaria 5 litros', 120)] },
        { title: { es: 'Insumos iniciales', en: 'Starting supplies' }, items: [it('Harina, azúcar y mantequilla', 'Flour, sugar and butter', 'insumos reposteria por mayor', 90)] },
        { title: { es: 'Vitrina y empaque', en: 'Display and packaging' }, items: [it('Vitrina refrigerada pequeña', 'Small refrigerated display', 'vitrina refrigerada pasteleria', 350), it('Cajas para pasteles', 'Cake boxes', 'cajas carton pasteles', 40)] },
      ],
      assumptions: ['Plantilla de ejemplo: no se consultaron precios reales.'],
    }
  }
  return {
    kind: { es: 'Cafetería pequeña', en: 'Small coffee shop' },
    levels: [
      { title: { es: 'Utensilios y materiales básicos', en: 'Basic tools and supplies' }, items: [it('Utensilios de barra', 'Bar tools', 'kit barista utensilios', 100)] },
      { title: { es: 'Cafetera y equipamiento', en: 'Espresso machine and equipment' }, items: [it('Cafetera espresso', 'Espresso machine', 'cafetera espresso profesional', 320), it('Molino de café', 'Coffee grinder', 'molino cafe electrico', 85)] },
      { title: { es: 'Inventario inicial', en: 'Starting inventory' }, items: [it('Café en grano', 'Coffee beans', 'cafe en grano 1 kg', 25, 10)] },
      { title: { es: 'Mobiliario', en: 'Furniture' }, items: [it('Mesas bajas y bancos', 'Low tables and benches', 'mesa baja y bancos madera', 500)] },
    ],
    assumptions: ['Plantilla de ejemplo: no se consultaron precios reales.'],
  }
}

// Dominios de países cuyo "$" es moneda local (peso), no dólar.
const LOCAL_DOLLAR_TLD = /\.(cl|ar|mx|co|uy)$/i

/**
  Precio en centavos de USD a partir de lo observado; convierte bolivianos con el tipo indicado.
  Un "$" suelto es ambiguo: en una tienda .bo se toma como bolivianos y en .cl/.ar/.mx/.co/.uy se descarta.
*/
export function toUsdMinor(price: number, currency: string, bobPerUsd: number, url?: string): number | null {
  const c = currency.trim().toUpperCase()
  if (!Number.isFinite(price) || price <= 0) return null
  let host = ''
  try { host = url ? new URL(url).hostname : '' } catch { host = '' }
  const bob = (p: number) => Math.round((p / bobPerUsd) * 100)
  if (c === 'BOB' || c === 'BS' || c === 'BS.') return bob(price)
  if (c === '$') {
    if (host.endsWith('.bo')) return bob(price)
    if (LOCAL_DOLLAR_TLD.test(host)) return null
    return Math.round(price * 100)
  }
  if (c === 'USD' || c === 'US$') return Math.round(price * 100)
  return null
}

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2) }

/** Un precio observado fuera de 1/4×–4× la estimación casi siempre es otra moneda u otro producto. */
export const PLAUSIBLE_FACTOR = 4
const plausible = (minor: number, estimateUsd: number) =>
  estimateUsd <= 0 || (minor >= (estimateUsd * 100) / PLAUSIBLE_FACTOR && minor <= estimateUsd * 100 * PLAUSIBLE_FACTOR)

/** Presupuesto determinista: mediana de precios observados (plausibles) por unidad × cantidad, o estimación marcada. */
export function buildPlan(draft: Draft, observed: Map<string, Source[]>, mode: PlanResult['mode']): PlanResult {
  let sourceCount = 0
  const levels = draft.levels.map((l) => ({
    title: l.title,
    items: l.items.map((i) => {
      const sources = (observed.get(i.query) ?? []).filter((s) => plausible(s.priceMinor, i.estimateUsd))
      sourceCount += sources.length
      const unit = sources.length ? median(sources.map((x) => x.priceMinor)) : Math.round(i.estimateUsd * 100)
      return { name: i.name, quantity: i.quantity, priceMinor: unit * i.quantity, estimated: sources.length === 0, sources }
    }),
  }))
  return { mode, ...(draft.name ? { name: draft.name } : {}), kind: draft.kind, levels, assumptions: draft.assumptions, sourceCount }
}
