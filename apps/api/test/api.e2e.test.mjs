import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'

/*
  Prueba de punta a punta de la API empaquetada (dist/main.js) en modo demo: el flujo completo entre
  emprendedor y proveedor por HTTP, y los intentos que deben rechazarse.
*/

const PORT = 3200 + Math.floor(Math.random() * 500)
const BASE = `http://127.0.0.1:${PORT}/api`
let proc

before(async () => {
  proc = spawn(process.execPath, ['dist/main.js'], { env: { ...process.env, PORT: String(PORT), NODE_ENV: 'test', AUTH_MODE: 'demo', DATABASE_URL: '', GROQ_API_KEY: '', FIRECRAWL_API_KEY: '', SOLANA_PROGRAM_ID: '' }, stdio: 'pipe' })
  let out = ''
  proc.stdout.on('data', (d) => { out += d })
  proc.stderr.on('data', (d) => { out += d })
  // Hasta 30 s: en paralelo con las pruebas de PGlite el arranque puede tardar.
  for (let i = 0; i < 150; i++) {
    if (proc.exitCode !== null) throw new Error(`La API terminó al arrancar:
${out}`)
    try { if ((await fetch(`${BASE}/health`)).ok) return } catch { /* aún arrancando */ }
    await new Promise((r) => setTimeout(r, 200))
  }
  throw new Error(`La API no arrancó a tiempo:
${out}`)
})
after(() => proc?.kill())

const call = async (role, method, path, body) => {
  const res = await fetch(`${BASE}${path}`, { method, headers: { 'content-type': 'application/json', ...(role ? { 'x-savia-demo': role } : {}) }, body: body ? JSON.stringify(body) : undefined })
  return { status: res.status, body: await res.json() }
}
const act = (role, action) => call(role, 'POST', '/actions', { action })

test('salud sin secretos y sesión obligatoria', async () => {
  const h = await call(null, 'GET', '/health')
  assert.equal(h.status, 200)
  assert.equal(h.body.storage, 'memoria')
  assert.equal(JSON.stringify(h.body).includes('key'), false)
  assert.equal((await call(null, 'GET', '/state')).status, 401)
})

test('flujo completo por HTTP entre emprendedor y proveedor', async () => {
  await call('emprendedor', 'POST', '/demo/reset')
  assert.equal((await act('emprendedor', { type: 'deposit', businessId: 'cafe-umbral', amountMinor: 20000 })).status, 200)
  const shared = await act('emprendedor', { type: 'shareNeed', businessId: 'cafe-umbral', itemId: 'i-mesas' })
  assert.equal(shared.status, 200)
  const prov = await call('proveedor', 'GET', '/state')
  const op = prov.body.opportunities.find((o) => o.itemId === 'i-mesas')
  assert.ok(op, 'el proveedor ve la necesidad')
  assert.ok(prov.body.businesses.every((b) => b.vault.availableMinor === 0 && b.ownerId === undefined), 'sin saldos ni dueño')

  assert.equal((await act('proveedor', { type: 'sendOffer', opportunityId: op.id, priceMinor: 14000, shippingMinor: 1000, days: 3 })).status, 200)
  let emp = (await call('emprendedor', 'GET', '/state')).body
  const conv = emp.conversations.find((c) => c.itemId === 'i-mesas')
  const offer = conv.messages.find((m) => m.offer)
  // El proveedor no puede aceptar su propia oferta.
  assert.equal((await act('proveedor', { type: 'answerOffer', conversationId: conv.id, messageId: offer.id, accept: true })).status, 403)
  assert.equal((await act('emprendedor', { type: 'answerOffer', conversationId: conv.id, messageId: offer.id, accept: true })).status, 200)

  const funded = await act('emprendedor', { type: 'fundEscrow', businessId: 'cafe-umbral', itemId: 'i-mesas', amountMinor: 15000, seller: 'Tostadores del Valle', orderId: 'o-e2e-mesas', buyerWallet: '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU' })
  assert.equal(funded.status, 200)
  const order = funded.body.orders.find((o) => o.id === 'o-e2e-mesas')
  assert.equal(order.state, 'financiada')
  assert.equal(order.buyerWallet, undefined, 'sin firma no se guarda una wallet no verificada')
  assert.match(order.fundSig, /^demo-/, 'el pago sin firma queda marcado como demo')

  // Doble pago y liberación antes del envío: rechazados.
  assert.equal((await act('emprendedor', { type: 'fundEscrow', businessId: 'cafe-umbral', itemId: 'i-mesas', amountMinor: 15000, seller: 'Tostadores del Valle' })).status, 409)
  assert.equal((await act('emprendedor', { type: 'confirmReceipt', orderId: 'o-e2e-mesas' })).status, 409)
  // El emprendedor no puede marcar el envío; el proveedor no puede liberar.
  assert.equal((await act('emprendedor', { type: 'markShipped', orderId: 'o-e2e-mesas' })).status, 403)
  assert.equal((await act('proveedor', { type: 'markShipped', orderId: 'o-e2e-mesas', shipRef: 'LPZ-77' })).status, 200)
  assert.equal((await act('proveedor', { type: 'confirmReceipt', orderId: 'o-e2e-mesas' })).status, 403)

  const done = await act('emprendedor', { type: 'confirmReceipt', orderId: 'o-e2e-mesas' })
  assert.equal(done.status, 200)
  const b = done.body.businesses.find((x) => x.id === 'cafe-umbral')
  assert.equal(b.items.find((i) => i.id === 'i-mesas').state, 'adquirido')
  assert.equal(b.vault.depositedMinor - b.vault.withdrawnMinor, b.vault.availableMinor + b.vault.reservedMinor + b.vault.spentMinor)
  assert.equal((await act('emprendedor', { type: 'confirmReceipt', orderId: 'o-e2e-mesas' })).status, 409, 'se libera una sola vez')
  const provAfter = (await call('proveedor', 'GET', '/state')).body
  assert.ok(provAfter.notices.some((n) => n.text.es.startsWith('Pago liberado')), 'el proveedor recibe el aviso')
})

test('entradas inválidas y firmas sin Solana configurado', async () => {
  assert.equal((await act('emprendedor', { type: 'deposit', businessId: 'cafe-umbral', amountMinor: -5 })).status, 400)
  assert.equal((await act('emprendedor', { type: 'deposit', businessId: 'cafe-umbral', amountMinor: 1.5 })).status, 400)
  assert.equal((await act('emprendedor', { type: 'hackear' })).status, 400)
  assert.equal((await act('emprendedor', { type: 'sendMessage', conversationId: 'c-1', text: 'x'.repeat(3000) })).status, 400)
  const forged = await act('emprendedor', { type: 'deposit', businessId: 'cafe-umbral', amountMinor: 100, signature: '5'.repeat(88) })
  assert.equal(forged.status, 503, 'sin programa configurado no se acepta una firma que no se puede verificar')
  assert.equal((await call('emprendedor', 'POST', '/actions', '{"action":')).status, 400)
})

test('plan con IA: sin claves devuelve una plantilla marcada como demo', async () => {
  const start = await call('emprendedor', 'POST', '/ai/plan', { idea: 'Cafetería pequeña de especialidad', city: 'La Paz, Bolivia' })
  assert.equal(start.status, 202)
  let job
  for (let i = 0; i < 20; i++) {
    job = (await call('emprendedor', 'GET', `/ai/jobs/${start.body.jobId}`)).body
    if (job.status !== 'en_curso') break
    await new Promise((r) => setTimeout(r, 100))
  }
  assert.equal(job.status, 'listo')
  assert.equal(job.result.mode, 'demo')
  assert.ok(job.result.levels.length >= 3)
  assert.ok(job.result.levels.every((l) => l.items.every((i) => i.estimated)), 'sin precios observados, todo es estimación')
  assert.equal((await call('proveedor', 'GET', `/ai/jobs/${start.body.jobId}`)).status, 404, 'el trabajo es privado')
  assert.equal((await call('proveedor', 'POST', '/ai/plan', { city: 'La Paz' })).status, 403)
})
