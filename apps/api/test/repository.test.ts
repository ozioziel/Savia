import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { apply, seedWorld, vaultBalanced, viewFor, DomainError, type Actor, type World } from '@savia/domain'
import { MemoryRepository, SqlRepository, worldToRows } from '../src/store/repository.ts'
import type { Db } from '../src/store/db.ts'

/*
  Prueba el repositorio SQL contra Postgres real (PGlite, WASM) con la migración de Supabase.
  Se simulan solo los objetos que Supabase ya trae: auth.uid(), roles anon/authenticated,
  privilegios por defecto y el esquema storage.
*/

const SUPABASE_STUBS = `
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key);
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
grant usage on schema public to anon, authenticated;
grant usage on schema auth to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
create schema if not exists storage;
grant usage on schema storage to anon, authenticated;
create table if not exists storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table if not exists storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create or replace function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
`

const MIGRATIONS = new URL('../../../supabase/migrations/', import.meta.url)

async function freshDb() {
  const pg = new PGlite()
  await pg.exec(SUPABASE_STUBS)
  for (const f of readdirSync(MIGRATIONS).filter((x) => x.endsWith('.sql')).sort()) await pg.exec(readFileSync(new URL(f, MIGRATIONS), 'utf8'))
  const db: Db = {
    query: (sql, params) => pg.query(sql, params as unknown[]) as never,
    tx: (fn) => pg.transaction((tx) => fn((sql, params) => tx.query(sql, params as unknown[]) as never)),
    close: () => pg.close(),
  }
  return { pg, db }
}

let k = 0
const ctx = () => ({ now: new Date(Date.UTC(2026, 10, 27, 12, 0, k)).toISOString(), id: () => `t${++k}` })
const emp: Actor = { role: 'emprendedor', userId: 'demo-emprendedor' }
const prov: Actor = { role: 'proveedor', userId: 'demo-proveedor', supplierName: 'Tostadores del Valle' }

/** Filas ordenadas por clave: compara contenido sin depender del orden de lectura. */
const norm = (w: World) => Object.fromEntries(Object.entries(worldToRows(w)).map(([t, rows]) => [t, [...rows].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))]))

test('la migración aplica y el mundo sobrevive ida y vuelta por Postgres', async () => {
  const { db } = await freshDb()
  const repo = new SqlRepository(db)
  assert.equal(await repo.isEmpty(), true)
  await repo.reset(seedWorld())
  assert.deepEqual(norm(await repo.load()), norm(seedWorld()))
  await db.close()
})

test('flujo completo persistido: necesidad → oferta → escrow → envío → liberación', async () => {
  const { db } = await freshDb()
  const repo = new SqlRepository(db)
  await repo.reset(seedWorld())
  const act = (a: Parameters<typeof apply>[1], who: Actor) => repo.mutate((w) => apply(w, a, who, ctx()))
  await act({ type: 'deposit', businessId: 'cafe-umbral', amountMinor: 20_000 }, emp)
  await act({ type: 'shareNeed', businessId: 'cafe-umbral', itemId: 'i-mesas' }, emp)
  const op = (await repo.load()).opportunities.find((o) => o.itemId === 'i-mesas')!
  await act({ type: 'sendOffer', opportunityId: op.id, priceMinor: 45_000, shippingMinor: 2_000, days: 4 }, prov)
  let w = await repo.load()
  const c = w.conversations.find((x) => x.itemId === 'i-mesas')!
  assert.equal(w.conversations[0].id, c.id, 'la conversación nueva va primero')
  await act({ type: 'answerOffer', conversationId: c.id, messageId: c.messages.find((m) => m.offer)!.id, accept: true }, emp)
  await act({ type: 'fundEscrow', businessId: 'cafe-umbral', itemId: 'i-mesas', amountMinor: 47_000, seller: prov.supplierName!, orderId: 'o-mesas' }, emp)
  await act({ type: 'markShipped', orderId: 'o-mesas', shipRef: 'LPZ-1' }, prov)
  await act({ type: 'confirmReceipt', orderId: 'o-mesas' }, emp)
  w = await repo.load()
  const b = w.businesses.find((x) => x.id === 'cafe-umbral')!
  assert.equal(w.orders.find((o) => o.id === 'o-mesas')!.state, 'liberada')
  assert.equal(b.items.find((i) => i.id === 'i-mesas')!.state, 'adquirido')
  assert.ok(vaultBalanced(b))
  assert.equal(viewFor(w, prov).businesses.every((x) => x.vault.availableMinor === 0), true, 'el proveedor no ve saldos')
  await db.close()
})

test('la base rechaza una bóveda descuadrada y la misma firma dos veces', async () => {
  const { db } = await freshDb()
  const repo = new SqlRepository(db)
  await repo.reset(seedWorld())
  await assert.rejects(db.query("update public.vaults set available_minor = available_minor + 1 where business_id = 'cafe-umbral'"), /boveda_cuadrada/)
  const sig = { signature: '5'.repeat(88), action: 'deposit', userId: emp.userId }
  await repo.mutate((w) => apply(w, { type: 'deposit', businessId: 'cafe-umbral', amountMinor: 100, signature: sig.signature }, emp, ctx()), sig)
  await assert.rejects(repo.mutate((w) => apply(w, { type: 'deposit', businessId: 'cafe-umbral', amountMinor: 100, signature: sig.signature }, emp, ctx()), sig), (e: unknown) => e instanceof DomainError && e.code === 'firma_usada')
  // Una regla rota deja la base intacta (la transacción se revierte).
  const before = norm(await repo.load())
  await assert.rejects(repo.mutate((w) => apply(w, { type: 'withdraw', businessId: 'cafe-umbral', amountMinor: 99_999_999 }, emp, ctx())))
  assert.deepEqual(norm(await repo.load()), before)
  await db.close()
})

test('RLS: cada sesión lee solo lo suyo y nadie escribe desde el cliente', async () => {
  const { pg, db } = await freshDb()
  const ana = '11111111-1111-4111-8111-111111111111'
  const tv = '22222222-2222-4222-8222-222222222222'
  await pg.exec(`insert into auth.users (id) values ('${ana}'), ('${tv}');
    insert into public.profiles (id, role, display_name) values ('${ana}', 'emprendedor', 'Ana');
    insert into public.profiles (id, role, supplier_name) values ('${tv}', 'proveedor', 'Tostadores del Valle');`)
  const world = seedWorld()
  world.businesses = world.businesses.map((b, i) => ({ ...b, ownerId: i === 0 ? ana : 'otra-persona' }))
  await new SqlRepository(db).reset(world)

  const as = async (uid: string, sql: string) => pg.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid])
    await tx.query('set local role authenticated')
    return (await tx.query(sql)).rows
  })
  const anaBiz = await as(ana, 'select id from public.businesses')
  assert.deepEqual((anaBiz as { id: string }[]).map((r) => r.id), ['cafe-umbral'], 'Ana solo ve su negocio')
  assert.equal((await as(ana, 'select * from public.vaults')).length, 1)
  assert.equal((await as(tv, 'select * from public.vaults')).length, 0, 'el proveedor no lee bóvedas')
  assert.equal((await as(tv, 'select * from public.businesses')).length, 0)
  assert.ok((await as(tv, 'select * from public.orders')).length >= 1, 'el proveedor ve sus pedidos')
  assert.ok((await as(tv, 'select * from public.conversations')).length >= 1, 'y sus conversaciones')
  await assert.rejects(as(ana, 'select * from public.used_signatures'), /permission denied/, 'firmas usadas: sin acceso desde el cliente')
  await assert.rejects(as(ana, "update public.vaults set deposited_minor = 0"), /permission denied/)
  await assert.rejects(as(ana, "insert into public.notices (id, body, at, href) values ('x', '{}', now(), '/')"), /permission denied/)
  await db.close()
})

test('el repositorio en memoria cumple el mismo contrato', async () => {
  const repo = new MemoryRepository(seedWorld())
  const sig = { signature: 'abc', action: 'deposit', userId: emp.userId }
  await repo.mutate((w) => apply(w, { type: 'deposit', businessId: 'cafe-umbral', amountMinor: 100 }, emp, ctx()), sig)
  await assert.rejects(repo.mutate((w) => w, sig), /firma/)
  assert.equal(await repo.takeAiQuota('u', '2026-11-27', 1), true)
  assert.equal(await repo.takeAiQuota('u', '2026-11-27', 1), false)
})

test('reiniciar la demo no toca los datos de usuarios reales', async () => {
  const { resetDemoData } = await import('../src/world/reset.ts')
  const ana: Actor = { role: 'emprendedor', userId: '11111111-1111-4111-8111-111111111111' }
  let w = seedWorld()
  const biz = { ...w.businesses[0], id: 'real-cafe', ownerId: undefined, name: 'Real', levels: w.businesses[0].levels.map((l) => ({ ...l, id: `real-${l.id}` })), items: w.businesses[0].items.map((i) => ({ ...i, id: `real-${i.id}`, levelId: `real-${i.levelId}` })) }
  w = apply(w, { type: 'createBusiness', business: biz }, ana, ctx())
  w = apply(w, { type: 'deposit', businessId: 'real-cafe', amountMinor: 5_000 }, ana, ctx())
  w = apply(w, { type: 'deposit', businessId: 'cafe-umbral', amountMinor: 7_000 }, emp, ctx())
  const after = resetDemoData(w, 'Tostadores del Valle')
  const real = after.businesses.find((b) => b.id === 'real-cafe')!
  assert.equal(real.vault.availableMinor, 5_000, 'el negocio real conserva su saldo')
  assert.ok(viewFor(after, ana).notices.some((n) => n.text.es.includes('Real')), 'y sus avisos')
  assert.deepEqual(after.businesses.find((b) => b.id === 'cafe-umbral'), seedWorld().businesses.find((b) => b.id === 'cafe-umbral'), 'la demo vuelve a su estado inicial')
  assert.equal(new Set(after.businesses.map((b) => b.id)).size, after.businesses.length, 'sin duplicados')
})
