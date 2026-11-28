import { DomainError, type Role, type World } from '@savia/domain'
import type { Db, Query, Row } from './db.ts'

/*
  Repositorio del mundo de Savia. Toda escritura pasa por `mutate`: se serializa, carga el estado,
  aplica la regla del dominio y guarda solo las filas que cambiaron. Dos implementaciones:
   - MemoryRepository: demo sin base de datos (se pierde al reiniciar; así lo indica /api/health).
   - SqlRepository: Postgres de Supabase con la migración de supabase/migrations.
*/

export interface Profile { userId: string; role: Role; supplierName?: string; displayName?: string; walletAddress?: string }
export interface SignatureUse { signature: string; action: string; userId: string }

export interface Repository {
  readonly kind: 'memoria' | 'postgres'
  load(): Promise<World>
  mutate(fn: (w: World) => World, sig?: SignatureUse): Promise<World>
  reset(world: World): Promise<void>
  isEmpty(): Promise<boolean>
  getProfile(userId: string): Promise<Profile | null>
  saveProfile(p: Profile): Promise<void>
  /** Suma un plan de IA al día si no se superó el límite. */
  takeAiQuota(userId: string, day: string, limit: number): Promise<boolean>
  ping(): Promise<boolean>
}

const firmaUsada = () => new DomainError('firma_usada', 'Esa firma on-chain ya respaldó otra acción')

/** Cola simple: una escritura a la vez dentro del proceso. */
function serial() {
  let tail: Promise<unknown> = Promise.resolve()
  return <T>(fn: () => Promise<T>): Promise<T> => {
    const run = tail.then(fn, fn)
    tail = run.catch(() => undefined)
    return run
  }
}

export class MemoryRepository implements Repository {
  readonly kind = 'memoria' as const
  private world: World
  private sigs = new Set<string>()
  private profiles = new Map<string, Profile>()
  private usage = new Map<string, number>()
  private queue = serial()
  constructor(world: World) { this.world = structuredClone(world) }
  async load() { return structuredClone(this.world) }
  mutate(fn: (w: World) => World, sig?: SignatureUse) {
    return this.queue(async () => {
      if (sig && this.sigs.has(sig.signature)) throw firmaUsada()
      const next = fn(structuredClone(this.world))
      this.world = next
      if (sig) this.sigs.add(sig.signature)
      return structuredClone(next)
    })
  }
  async reset(world: World) { this.world = structuredClone(world); this.sigs.clear() }
  async isEmpty() { return this.world.businesses.length === 0 }
  async getProfile(id: string) { return this.profiles.get(id) ?? null }
  async saveProfile(p: Profile) { this.profiles.set(p.userId, p) }
  async takeAiQuota(userId: string, day: string, limit: number) {
    const k = `${userId}:${day}`
    const n = this.usage.get(k) ?? 0
    if (n >= limit) return false
    this.usage.set(k, n + 1)
    return true
  }
  async ping() { return true }
}

// ─────────── Mapeo mundo ⇄ filas ───────────

interface Table { name: string; key: string; cols: string[]; json?: string[]; time?: string[] }
const T: Record<string, Table> = {
  businesses: { name: 'businesses', key: 'id', cols: ['id', 'owner_id', 'name', 'kind', 'scene', 'style', 'city', 'currency', 'goal_minor', 'created_at'], json: ['kind'], time: ['created_at'] },
  vaults: { name: 'vaults', key: 'business_id', cols: ['business_id', 'deposited_minor', 'withdrawn_minor', 'available_minor', 'reserved_minor', 'spent_minor'] },
  levels: { name: 'levels', key: 'id', cols: ['id', 'business_id', 'idx', 'title', 'target_minor', 'can_start_selling'], json: ['title'] },
  plan_items: { name: 'plan_items', key: 'id', cols: ['id', 'business_id', 'level_id', 'position', 'name', 'price_minor', 'state', 'asset', 'order_id', 'chosen_offer_id', 'external_minor'], json: ['name'] },
  conversations: { name: 'conversations', key: 'id', cols: ['id', 'business_id', 'item_id', 'seller', 'topic', 'unread', 'unread_prov'], json: ['topic'] },
  messages: { name: 'messages', key: 'id', cols: ['id', 'conversation_id', 'position', 'sender', 'body', 'offer', 'event', 'at'], json: ['body', 'offer', 'event'], time: ['at'] },
  orders: { name: 'orders', key: 'id', cols: ['id', 'business_id', 'item_id', 'seller', 'amount_minor', 'state', 'fund_sig', 'release_sig', 'ship_ref', 'buyer_wallet', 'updated_at'], time: ['updated_at'] },
  offers: { name: 'offers', key: 'id', cols: ['id', 'item_id', 'source', 'title', 'seller', 'price_minor', 'currency', 'url', 'location', 'availability', 'observed_at', 'example'], json: ['title', 'availability'], time: ['observed_at'] },
  opportunities: { name: 'opportunities', key: 'id', cols: ['id', 'business_id', 'item_id', 'need', 'category', 'quantity', 'region', 'milestone', 'requests', 'offered'], json: ['need', 'category', 'milestone'] },
  notices: { name: 'notices', key: 'id', cols: ['id', 'to_role', 'seller', 'to_user', 'body', 'at', 'read', 'href'], json: ['body'], time: ['at'] },
}
/** Orden de escritura (respeta claves foráneas); el borrado va al revés. */
const ORDER = ['businesses', 'vaults', 'levels', 'plan_items', 'conversations', 'messages', 'orders', 'offers', 'opportunities', 'notices']

const n = (v: unknown) => (v === null || v === undefined ? undefined : Number(v))
const s = (v: unknown) => (v === null || v === undefined ? undefined : String(v))
const iso = (v: unknown) => new Date(v as string).toISOString()
/** Quita claves undefined para que el objeto sea igual al del dominio. */
const clean = <O extends object>(o: O): O => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as O
const nul = (v: unknown) => (v === undefined ? null : v)

export function worldToRows(w: World): Record<string, Row[]> {
  const r: Record<string, Row[]> = Object.fromEntries(ORDER.map((k) => [k, []]))
  for (const b of w.businesses) {
    r.businesses.push({ id: b.id, owner_id: b.ownerId ?? '', name: b.name, kind: b.kind, scene: b.scene, style: nul(b.style), city: b.city, currency: b.currency, goal_minor: b.goalMinor, created_at: iso(b.createdAt) })
    const v = b.vault
    r.vaults.push({ business_id: b.id, deposited_minor: v.depositedMinor, withdrawn_minor: v.withdrawnMinor, available_minor: v.availableMinor, reserved_minor: v.reservedMinor, spent_minor: v.spentMinor })
    for (const l of b.levels) r.levels.push({ id: l.id, business_id: b.id, idx: l.index, title: l.title, target_minor: l.targetMinor, can_start_selling: !!l.canStartSelling })
    b.items.forEach((i, k) => r.plan_items.push({ id: i.id, business_id: b.id, level_id: i.levelId, position: k, name: i.name, price_minor: i.priceMinor, state: i.state, asset: nul(i.asset), order_id: nul(i.orderId), chosen_offer_id: nul(i.chosenOfferId), external_minor: nul(i.externalMinor) }))
  }
  for (const c of w.conversations) {
    r.conversations.push({ id: c.id, business_id: c.businessId, item_id: c.itemId, seller: c.with, topic: c.topic, unread: c.unread, unread_prov: c.unreadProv ?? 0 })
    c.messages.forEach((m, k) => r.messages.push({ id: m.id, conversation_id: c.id, position: k, sender: m.from, body: nul(m.text), offer: nul(m.offer), event: nul(m.event), at: iso(m.at) }))
  }
  for (const o of w.orders) r.orders.push({ id: o.id, business_id: o.businessId, item_id: o.itemId, seller: o.seller, amount_minor: o.amountMinor, state: o.state, fund_sig: nul(o.fundSig), release_sig: nul(o.releaseSig), ship_ref: nul(o.shipRef), buyer_wallet: nul(o.buyerWallet), updated_at: iso(o.updatedAt) })
  for (const o of w.offers) r.offers.push({ id: o.id, item_id: o.itemId, source: o.source, title: o.title, seller: o.seller, price_minor: nul(o.priceMinor), currency: o.currency, url: nul(o.url), location: nul(o.location), availability: nul(o.availability), observed_at: iso(o.observedAt), example: !!o.example })
  for (const o of w.opportunities) r.opportunities.push({ id: o.id, business_id: nul(o.businessId), item_id: nul(o.itemId), need: o.need, category: o.category, quantity: o.quantity, region: o.region, milestone: o.milestone, requests: o.requests, offered: o.offered })
  for (const x of w.notices) r.notices.push({ id: x.id, to_role: nul(x.to), seller: nul(x.seller), to_user: nul(x.toUser), body: x.text, at: iso(x.at), read: x.read, href: x.href })
  return r
}

export function rowsToWorld(r: Record<string, Row[]>): World {
  const by = <K extends string>(rows: Row[], k: K) => { const m = new Map<string, Row[]>(); for (const x of rows) { const id = String(x[k]); m.set(id, [...(m.get(id) ?? []), x]) } return m }
  const vaults = new Map(r.vaults.map((v) => [String(v.business_id), v]))
  const levels = by(r.levels, 'business_id')
  const items = by(r.plan_items, 'business_id')
  const msgs = by(r.messages, 'conversation_id')
  return {
    businesses: r.businesses.map((b) => {
      const v = vaults.get(String(b.id))
      return clean({
        id: b.id, ownerId: b.owner_id || undefined, name: b.name, kind: b.kind, scene: b.scene, style: s(b.style) as never, city: b.city, currency: 'USD' as const, goalMinor: Number(b.goal_minor), createdAt: iso(b.created_at),
        vault: { depositedMinor: Number(v?.deposited_minor ?? 0), withdrawnMinor: Number(v?.withdrawn_minor ?? 0), availableMinor: Number(v?.available_minor ?? 0), reservedMinor: Number(v?.reserved_minor ?? 0), spentMinor: Number(v?.spent_minor ?? 0) },
        levels: (levels.get(String(b.id)) ?? []).sort((a, c) => a.idx - c.idx).map((l) => clean({ id: l.id, index: Number(l.idx), title: l.title, targetMinor: Number(l.target_minor), canStartSelling: l.can_start_selling || undefined })),
        items: (items.get(String(b.id)) ?? []).sort((a, c) => a.position - c.position).map((i) => clean({ id: i.id, levelId: i.level_id, name: i.name, priceMinor: Number(i.price_minor), state: i.state, asset: s(i.asset) as never, orderId: s(i.order_id), chosenOfferId: s(i.chosen_offer_id), externalMinor: n(i.external_minor) })),
      })
    }),
    conversations: r.conversations.map((c) => ({
      id: c.id, with: c.seller, businessId: c.business_id, itemId: c.item_id, topic: c.topic, unread: Number(c.unread), unreadProv: Number(c.unread_prov),
      messages: (msgs.get(String(c.id)) ?? []).sort((a, b) => a.position - b.position).map((m) => clean({ id: m.id, from: m.sender, text: m.body ?? undefined, offer: m.offer ?? undefined, event: m.event ?? undefined, at: iso(m.at) })),
    })),
    orders: r.orders.map((o) => clean({ id: o.id, businessId: o.business_id, itemId: o.item_id, seller: o.seller, amountMinor: Number(o.amount_minor), state: o.state, fundSig: s(o.fund_sig), releaseSig: s(o.release_sig), shipRef: s(o.ship_ref), buyerWallet: s(o.buyer_wallet), updatedAt: iso(o.updated_at) })),
    offers: r.offers.map((o) => clean({ id: o.id, itemId: o.item_id, source: o.source, title: o.title, seller: o.seller, priceMinor: o.price_minor === null ? null : Number(o.price_minor), currency: o.currency, url: s(o.url), location: s(o.location), availability: o.availability ?? undefined, observedAt: iso(o.observed_at), example: o.example || undefined })),
    opportunities: r.opportunities.map((o) => clean({ id: o.id, businessId: s(o.business_id), itemId: s(o.item_id), need: o.need, category: o.category, quantity: Number(o.quantity), region: o.region, milestone: o.milestone, requests: Number(o.requests), offered: !!o.offered })),
    notices: r.notices.map((x) => clean({ id: x.id, to: s(x.to_role) as never, seller: s(x.seller), toUser: s(x.to_user), text: x.body, at: iso(x.at), read: !!x.read, href: x.href })),
  }
}

/** Valor comparable de una fila (los objetos jsonb se comparan por contenido). */
const sig = (row: Row) => JSON.stringify(row)

export class SqlRepository implements Repository {
  readonly kind = 'postgres' as const
  private queue = serial()
  private readonly db: Db
  constructor(db: Db) { this.db = db }

  private async read(q: Query): Promise<World> {
    const orderBy: Record<string, string> = {
      businesses: 'created_at, id', conversations: 'created_at desc, id', orders: 'id', offers: 'observed_at desc, id',
      opportunities: 'created_at desc, id', notices: 'at desc, id', levels: 'business_id, idx', plan_items: 'business_id, position', messages: 'conversation_id, position', vaults: 'business_id',
    }
    const out: Record<string, Row[]> = {}
    for (const k of ORDER) out[k] = (await q(`select ${T[k].cols.join(', ')} from public.${T[k].name} order by ${orderBy[k]}`)).rows
    return rowsToWorld(out)
  }

  load() { return this.read(this.db.query) }

  /** Borra las filas que ya no existen y escribe solo las nuevas o cambiadas. */
  private async write(q: Query, before: World, after: World) {
    const a = worldToRows(before)
    const b = worldToRows(after)
    // Primero se borra lo que ya no existe (hijos antes que padres): así un alta nueva nunca choca
    // con un índice único ocupado por una fila que estaba por irse.
    for (const k of [...ORDER].reverse()) {
      const t = T[k]
      const keep = new Set(b[k].map((r) => String(r[t.key])))
      const gone = a[k].map((r) => String(r[t.key])).filter((id) => !keep.has(id))
      if (gone.length) await q(`delete from public.${t.name} where ${t.key} = any($1::text[])`, [gone])
    }
    for (const k of ORDER) {
      const t = T[k]
      const old = new Map(a[k].map((r) => [String(r[t.key]), sig(r)]))
      for (const row of b[k]) {
        if (old.get(String(row[t.key])) === sig(row)) continue
        const vals = t.cols.map((c) => (t.json?.includes(c) && row[c] !== null ? JSON.stringify(row[c]) : row[c]))
        const ph = t.cols.map((c, i) => `$${i + 1}${t.json?.includes(c) ? '::jsonb' : t.time?.includes(c) ? '::timestamptz' : ''}`)
        const upd = t.cols.filter((c) => c !== t.key).map((c) => `${c} = excluded.${c}`)
        await q(`insert into public.${t.name} (${t.cols.join(', ')}) values (${ph.join(', ')}) on conflict (${t.key}) do update set ${upd.join(', ')}`, vals)
      }
    }
  }

  mutate(fn: (w: World) => World, sigUse?: SignatureUse) {
    return this.queue(() => this.db.tx(async (q) => {
      // Un escritor a la vez también entre instancias de la API.
      await q('select pg_advisory_xact_lock(727101)')
      if (sigUse) {
        const used = await q('insert into public.used_signatures (signature, action, user_id) values ($1, $2, $3) on conflict do nothing returning signature', [sigUse.signature, sigUse.action, sigUse.userId])
        if (!used.rows.length) throw firmaUsada()
      }
      const before = await this.read(q)
      const after = fn(structuredClone(before))
      await this.write(q, before, after)
      return after
    }))
  }

  reset(world: World) {
    return this.queue(() => this.db.tx(async (q) => {
      await q('select pg_advisory_xact_lock(727101)')
      for (const k of [...ORDER].reverse()) if (k !== 'vaults') await q(`delete from public.${T[k].name}`)
      await this.write(q, { businesses: [], orders: [], offers: [], conversations: [], notices: [], opportunities: [] }, world)
    }))
  }

  async isEmpty() { return (await this.db.query('select 1 from public.businesses limit 1')).rows.length === 0 }

  async getProfile(userId: string): Promise<Profile | null> {
    const { rows } = await this.db.query('select id, role, supplier_name, display_name, wallet_address from public.profiles where id::text = $1', [userId])
    const p = rows[0]
    return p ? clean({ userId: String(p.id), role: p.role, supplierName: s(p.supplier_name), displayName: s(p.display_name), walletAddress: s(p.wallet_address) }) : null
  }

  async saveProfile(p: Profile) {
    await this.db.query(
      `insert into public.profiles (id, role, supplier_name, display_name, wallet_address) values ($1::uuid, $2, $3, $4, $5)
       on conflict (id) do update set supplier_name = excluded.supplier_name, display_name = excluded.display_name, wallet_address = excluded.wallet_address`,
      [p.userId, p.role, p.supplierName ?? null, p.displayName ?? null, p.walletAddress ?? null],
    )
  }

  async takeAiQuota(userId: string, day: string, limit: number) {
    if (limit <= 0) return false
    const { rows } = await this.db.query(
      `insert into public.ai_usage (user_id, day, plans) values ($1, $2::date, 1)
       on conflict (user_id, day) do update set plans = public.ai_usage.plans + 1 where public.ai_usage.plans < $3 returning plans`,
      [userId, day, limit],
    )
    return rows.length > 0
  }

  async ping() { try { await this.db.query('select 1'); return true } catch { return false } }
}
