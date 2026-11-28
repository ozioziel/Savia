import { z } from 'zod'

/*
  Configuración validada al arrancar. Ningún secreto tiene valor por defecto: si falta una clave,
  la integración correspondiente se desactiva y /api/health lo informa (nunca se finge).
*/

const bool = (def: boolean) => z.enum(['true', 'false', '1', '0']).optional().transform((v) => (v === undefined ? def : v === 'true' || v === '1'))
const list = z.string().optional().transform((v) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : []))

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  /** Saltos de proxy de confianza: Nginx del servidor + Nginx del contenedor web = 2. */
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(2),
  /** demo: cuentas de demostración por cabecera · supabase: JWT obligatorio · mixed: ambas. */
  AUTH_MODE: z.enum(['demo', 'supabase', 'mixed']).default('demo'),
  CORS_ORIGINS: list,
  SUPABASE_URL: z.url().optional(),
  /** Solo para proyectos con secreto JWT heredado (HS256). Con claves asimétricas se usa JWKS. */
  SUPABASE_JWT_SECRET: z.string().min(32).optional(),
  /** Conexión directa a Postgres (Supabase: pooler en modo sesión o transacción). Sin ella, memoria. */
  DATABASE_URL: z.string().startsWith('postgres').optional(),
  DATABASE_SSL: bool(true),
  SEED_DEMO: bool(true),
  DEMO_RESET: bool(true),
  /** Nombre comercial del proveedor de la cuenta demo (coincide con los datos de ejemplo). */
  DEMO_SELLER_NAME: z.string().default('Tostadores del Valle'),

  SOLANA_RPC_URL: z.url().default('https://api.devnet.solana.com'),
  SOLANA_PROGRAM_ID: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/).optional(),
  SOLANA_MINT: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/).optional(),
  /** Si es true, los pasos de dinero sin firma on-chain se rechazan (producción). */
  REQUIRE_ONCHAIN: bool(false),

  GROQ_API_KEY: z.string().min(10).optional(),
  GROQ_MODEL: z.string().default('openai/gpt-oss-120b'),
  FIRECRAWL_API_KEY: z.string().min(10).optional(),
  /** Planes con IA por usuario y día. */
  AI_DAILY_PLANS: z.coerce.number().int().min(0).default(5),
  /** Bolivianos por dólar para normalizar precios observados (supuesto visible en el plan). */
  BOB_PER_USD: z.coerce.number().positive().default(6.96),
})

export type Config = z.infer<typeof schema>

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(Object.fromEntries(Object.entries(env).filter(([, v]) => v !== '')))
  if (!parsed.success) {
    // Solo nombres de variables y motivo: nunca valores (podrían ser secretos).
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')
    throw new Error(`Configuración inválida: ${issues}`)
  }
  const c = parsed.data
  if (c.AUTH_MODE !== 'demo' && !c.SUPABASE_URL) throw new Error('AUTH_MODE supabase/mixed requiere SUPABASE_URL')
  return c
}

export const CONFIG = Symbol('CONFIG')
