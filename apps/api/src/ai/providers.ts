import { z } from 'zod'
import { draftSchema, type Draft, type PlanInput, type Source, toUsdMinor } from './plan.ts'

/*
  Proveedores externos: Groq (LLM compatible con OpenAI, modo JSON) y Firecrawl (búsqueda web con
  extracción estructurada). Tiempos límite cortos y presupuesto acotado por investigación; si algo
  falla, el plan sigue con la estimación marcada, nunca con datos inventados como si fueran reales.
*/

const SYSTEM = `Eres el planificador de Savia, una incubadora para jóvenes emprendedores de Latinoamérica.
Devuelves SOLO JSON con esta forma:
{"name":"","kind":{"es":"","en":""},"levels":[{"title":{"es":"","en":""},"items":[{"name":{"es":"","en":""},"quantity":1,"query":"","estimateUsd":0}]}],"assumptions":[""]}
Reglas: "name" es un nombre comercial corto, cálido y original para el negocio (2 a 4 palabras, sin marcas registradas); 3 a 5 niveles ordenados de lo indispensable para empezar a vender a lo que puede esperar; 1 a 3 objetos por nivel;
"query" es una búsqueda corta para encontrar el producto en tiendas del país (en su idioma);
"estimateUsd" es un precio unitario prudente en USD; no prometas ganancias ni rentabilidad; nada de datos personales.`

export async function groqDraft(key: string, model: string, input: PlanInput): Promise<Draft> {
  const user = JSON.stringify({ idea: input.sinIdea ? 'sin idea definida: propone una cafetería pequeña' : input.idea, ciudad: input.city, habilidades: input.skills, recursos: input.resources, capitalUsd: input.capitalMinor / 100, ahorroMensualUsd: input.monthlyMinor / 100, alcance: input.scope, inicio: input.when, mentor: input.mentor })
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ model, temperature: 0.3, max_completion_tokens: 1800, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }] }),
    signal: AbortSignal.timeout(30_000),
  })
  if (!res.ok) throw new Error(`Groq respondió ${res.status}`)
  const body = (await res.json()) as { choices?: { message?: { content?: string } }[] }
  const content = body.choices?.[0]?.message?.content ?? ''
  return draftSchema.parse(JSON.parse(content))
}

const extracted = z.object({ price: z.number().positive(), currency: z.string().min(1).max(5), productName: z.string().max(200).optional() })

/** Busca un producto y extrae su precio de hasta `limit` páginas. Solo resultados con precio legible. */
export async function firecrawlPrices(key: string, query: string, city: string, bobPerUsd: number, limit = 3): Promise<Source[]> {
  const res = await fetch('https://api.firecrawl.dev/v2/search', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      query: `${query} precio ${city}`,
      limit,
      sources: ['web'],
      scrapeOptions: {
        formats: [{ type: 'json', prompt: 'Precio de venta del producto principal de la página. En currency pon el código ISO de la moneda tal como la muestra la página: BOB si dice Bs o Bs., USD solo si dice USD, US$ o dólares, o el código local (CLP, ARS, MXN, PEN…). Si solo ves "$" sin más contexto, pon "$". Si no hay precio visible, omite price.', schema: { type: 'object', properties: { price: { type: 'number' }, currency: { type: 'string' }, productName: { type: 'string' } } } }],
        onlyMainContent: true,
        timeout: 20_000,
      },
    }),
    signal: AbortSignal.timeout(45_000),
  })
  if (!res.ok) throw new Error(`Firecrawl respondió ${res.status}`)
  const body = (await res.json()) as { data?: { web?: unknown[] } | unknown[] }
  const rows = (Array.isArray(body.data) ? body.data : body.data?.web ?? []) as { url?: string; title?: string; json?: unknown; metadata?: { title?: string; sourceURL?: string } }[]
  const now = new Date().toISOString()
  const out: Source[] = []
  for (const r of rows) {
    const url = r.url ?? r.metadata?.sourceURL
    const parsed = extracted.safeParse(r.json)
    if (!url || !/^https?:\/\//.test(url) || !parsed.success) continue
    const minor = toUsdMinor(parsed.data.price, parsed.data.currency, bobPerUsd, url)
    if (minor === null) continue
    out.push({ title: (parsed.data.productName ?? r.title ?? r.metadata?.title ?? url).slice(0, 160), url, priceMinor: minor, currency: parsed.data.currency.toUpperCase(), originalPrice: parsed.data.price, observedAt: now })
  }
  return out
}
