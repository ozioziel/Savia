import { test } from 'node:test'
import assert from 'node:assert/strict'
import { apply, DomainError, seedWorld, vaultBalanced, viewFor, type Actor, type World } from '../src/index.ts'

let n = 0
const ctx = () => ({ now: new Date('2026-11-27T12:00:00Z').toISOString(), id: () => `t${++n}` })
const emp: Actor = { role: 'emprendedor', userId: 'demo-emprendedor' }
const prov: Actor = { role: 'proveedor', userId: 'demo-proveedor', supplierName: 'Tostadores del Valle' }
const otroProv: Actor = { role: 'proveedor', userId: 'otro', supplierName: 'Otro Proveedor' }
const throwsCode = (f: () => unknown, code: string) => assert.throws(f, (e: unknown) => e instanceof DomainError && e.code === code)

test('flujo completo: compartir necesidad → oferta → aceptar → escrow → envío → recepción → liberación', () => {
  let w: World = seedWorld()
  const bizId = 'cafe-umbral'
  w = apply(w, { type: 'deposit', businessId: bizId, amountMinor: 20_000 }, emp, ctx())
  w = apply(w, { type: 'shareNeed', businessId: bizId, itemId: 'i-mesas' }, emp, ctx())
  const op = w.opportunities.find((o) => o.itemId === 'i-mesas')!
  assert.ok(op, 'la necesidad se comparte como oportunidad')

  w = apply(w, { type: 'sendOffer', opportunityId: op.id, priceMinor: 45_000, shippingMinor: 2_000, days: 4 }, prov, ctx())
  const c = w.conversations.find((x) => x.itemId === 'i-mesas')!
  const offer = c.messages.find((m) => m.offer)!
  w = apply(w, { type: 'answerOffer', conversationId: c.id, messageId: offer.id, accept: true }, emp, ctx())

  const before = w.businesses.find((b) => b.id === bizId)!
  w = apply(w, { type: 'fundEscrow', businessId: bizId, itemId: 'i-mesas', amountMinor: 47_000, seller: prov.supplierName! }, emp, ctx())
  const o = w.orders.find((x) => x.itemId === 'i-mesas')!
  assert.equal(o.state, 'financiada')
  const funded = w.businesses.find((b) => b.id === bizId)!
  assert.equal(funded.vault.availableMinor, before.vault.availableMinor - 47_000)
  assert.equal(funded.vault.reservedMinor, before.vault.reservedMinor + 47_000)

  w = apply(w, { type: 'markShipped', orderId: o.id, shipRef: 'ABC-1' }, prov, ctx())
  w = apply(w, { type: 'confirmReceipt', orderId: o.id }, emp, ctx())
  const done = w.businesses.find((b) => b.id === bizId)!
  assert.equal(w.orders.find((x) => x.id === o.id)!.state, 'liberada')
  assert.equal(done.items.find((i) => i.id === 'i-mesas')!.state, 'adquirido')
  assert.ok(vaultBalanced(done), 'la bóveda cuadra')
})

test('un retiro no puede tocar lo retenido en escrow', () => {
  const w = seedWorld()
  const b = w.businesses.find((x) => x.id === 'cafe-umbral')!
  throwsCode(() => apply(w, { type: 'withdraw', businessId: b.id, amountMinor: b.vault.availableMinor + 1 }, emp, ctx()), 'saldo_insuficiente')
})

test('un proveedor ajeno no registra el envío ni libera; el pago se libera una sola vez', () => {
  let w = seedWorld()
  throwsCode(() => apply(w, { type: 'markShipped', orderId: 'o-cafetera' }, otroProv, ctx()), 'rol')
  w = apply(w, { type: 'confirmReceipt', orderId: 'o-cafetera' }, emp, ctx())
  throwsCode(() => apply(w, { type: 'confirmReceipt', orderId: 'o-cafetera' }, emp, ctx()), 'estado')
  throwsCode(() => apply(seedWorld(), { type: 'confirmReceipt', orderId: 'o-cafetera' }, prov, ctx()), 'rol')
})

test('no se libera antes del envío ni se paga dos veces el mismo objeto', () => {
  let w = seedWorld()
  w = apply(w, { type: 'fundEscrow', businessId: 'cafe-umbral', itemId: 'i-molino', amountMinor: 8_500, seller: 'Tostadores del Valle' }, emp, ctx())
  const o = w.orders.find((x) => x.itemId === 'i-molino')!
  throwsCode(() => apply(w, { type: 'confirmReceipt', orderId: o.id }, emp, ctx()), 'estado')
  throwsCode(() => apply(w, { type: 'fundEscrow', businessId: 'cafe-umbral', itemId: 'i-molino', amountMinor: 8_500, seller: 'X' }, emp, ctx()), 'estado')
  // Cancelar antes del envío devuelve el dinero a la bóveda.
  w = apply(w, { type: 'cancelOrder', orderId: o.id }, emp, ctx())
  assert.ok(vaultBalanced(w.businesses.find((b) => b.id === 'cafe-umbral')!))
})

test('otro emprendedor no puede mover fondos de un negocio ajeno', () => {
  const intruso: Actor = { role: 'emprendedor', userId: 'intruso' }
  throwsCode(() => apply(seedWorld(), { type: 'deposit', businessId: 'cafe-umbral', amountMinor: 100 }, intruso, ctx()), 'ajeno')
})

test('el proveedor no ve saldos ni negocios ajenos', () => {
  const v = viewFor(seedWorld(), prov)
  assert.ok(v.businesses.every((b) => b.vault.availableMinor === 0 && b.ownerId === undefined))
  assert.ok(v.notices.every((x) => x.to === 'proveedor'))
})

test('solo las partes de una conversación escriben, negocian o la leen', () => {
  const w = seedWorld()
  const c = w.conversations[0]
  throwsCode(() => apply(w, { type: 'sendMessage', conversationId: c.id, text: 'hola' }, otroProv, ctx()), 'ajeno')
  throwsCode(() => apply(w, { type: 'readConversation', conversationId: c.id }, otroProv, ctx()), 'ajeno')
  const intruso: Actor = { role: 'emprendedor', userId: 'intruso' }
  throwsCode(() => apply(w, { type: 'counterOffer', conversationId: c.id, priceMinor: 100 }, intruso, ctx()), 'ajeno')
})

test('cada lado lleva su propio contador de no leídos y el proveedor responde contraofertas', () => {
  let w = seedWorld()
  const c = w.conversations.find((x) => x.messages.some((m) => m.offer?.state === 'enviada'))!
  w = apply(w, { type: 'counterOffer', conversationId: c.id, priceMinor: 7_000 }, emp, ctx())
  const provView = viewFor(w, prov).conversations.find((x) => x.id === c.id)!
  assert.equal(provView.unread, 1, 'el proveedor ve la contraoferta como no leída')
  const counter = [...w.conversations.find((x) => x.id === c.id)!.messages].reverse().find((m) => m.offer)!
  throwsCode(() => apply(w, { type: 'answerOffer', conversationId: c.id, messageId: counter.id, accept: true }, emp, ctx()), 'rol')
  w = apply(w, { type: 'answerOffer', conversationId: c.id, messageId: counter.id, accept: true }, prov, ctx())
  w = apply(w, { type: 'readConversation', conversationId: c.id }, prov, ctx())
  assert.equal(viewFor(w, prov).conversations.find((x) => x.id === c.id)!.unread, 0)
  assert.ok(viewFor(w, emp).conversations.find((x) => x.id === c.id)!.unread > 0, 'el emprendedor conserva su aviso')
  assert.ok(viewFor(w, otroProv).notices.every((n) => !n.seller || n.seller === otroProv.supplierName), 'avisos dirigidos solo a su proveedor')
})

test('cada emprendedor ve solo sus avisos e investigación; no se duplican ids ni se crean negocios con saldo', () => {
  let w = seedWorld()
  const otra: Actor = { role: 'emprendedor', userId: 'otra' }
  const biz = { id: 'n-otra', name: 'Otra', kind: { es: 'x', en: 'x' }, scene: 'pabellon' as const, city: 'Cusco', currency: 'USD' as const, goalMinor: 1, createdAt: '2026-11-27T00:00:00Z',
    vault: { depositedMinor: 999, withdrawnMinor: 0, availableMinor: 999, reservedMinor: 0, spentMinor: 0 },
    levels: [{ id: 'n-otra-l1', index: 1, title: { es: 'Nivel', en: 'Level' }, targetMinor: 5_000 }],
    items: [{ id: 'n-otra-i1', levelId: 'n-otra-l1', name: { es: 'Horno', en: 'Oven' }, priceMinor: 5_000, state: 'adquirido' as const }] }
  const web = { id: 'r1', itemId: 'n-otra-i1', source: 'web' as const, title: { es: 'Horno', en: 'Oven' }, seller: 'tienda.example', priceMinor: 5_000, currency: 'USD', observedAt: '2026-11-27T00:00:00Z' }
  w = apply(w, { type: 'createBusiness', business: biz, offers: [web] }, otra, ctx())
  const mine = viewFor(w, otra)
  assert.equal(mine.businesses.length, 1, 'solo su negocio')
  assert.equal(mine.businesses[0].vault.availableMinor, 0, 'el negocio nace sin saldo')
  assert.equal(mine.businesses[0].items[0].state, 'ahorrando', 'y sin compras')
  assert.equal(mine.businesses[0].goalMinor, 5_000, 'la meta se calcula de los objetos')
  assert.ok(mine.offers.some((o) => o.itemId === 'n-otra-i1'), 've su investigación')
  assert.ok(!viewFor(w, emp).offers.some((o) => o.itemId === 'n-otra-i1'), 'otro emprendedor no la ve')
  throwsCode(() => apply(w, { type: 'createBusiness', business: biz }, otra, ctx()), 'duplicado')
  w = apply(w, { type: 'deposit', businessId: 'cafe-umbral', amountMinor: 1_000 }, emp, ctx())
  assert.ok(!viewFor(w, otra).notices.some((n) => n.text.es.includes('Depósito confirmado')), 'no ve avisos ajenos')
  assert.ok(viewFor(w, emp).notices.some((n) => n.text.es.includes('Depósito confirmado')), 'el dueño sí')
})
