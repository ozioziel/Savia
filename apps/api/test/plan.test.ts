import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildPlan, toUsdMinor, type Draft, type Source } from '../src/ai/plan.ts'

/* Conversión de precios observados y presupuesto determinista del plan. */

test('toUsdMinor: USD y bolivianos explícitos', () => {
  assert.equal(toUsdMinor(10, 'USD', 6.96), 1000)
  assert.equal(toUsdMinor(69.6, 'BOB', 6.96), 1000)
  assert.equal(toUsdMinor(69.6, 'Bs.', 6.96), 1000)
  assert.equal(toUsdMinor(0, 'USD', 6.96), null)
  assert.equal(toUsdMinor(5, 'EUR', 6.96), null)
})

test('toUsdMinor: "$" suelto depende del país de la tienda', () => {
  assert.equal(toUsdMinor(69.6, '$', 6.96, 'https://tienda.com.bo/x'), 1000, 'en .bo es boliviano')
  assert.equal(toUsdMinor(5000, '$', 6.96, 'https://buscacafe.cl/x'), null, 'en .cl es peso chileno')
  assert.equal(toUsdMinor(12, '$', 6.96, 'https://store.example.com/x'), 1200, 'en .com se toma como dólar')
  assert.equal(toUsdMinor(12, '$', 6.96, 'no-es-url'), 1200)
})

const draft: Draft = {
  name: 'Panadería Aurora',
  kind: { es: 'Panadería', en: 'Bakery' },
  levels: [
    { title: { es: 'Equipo', en: 'Equipment' }, items: [{ name: { es: 'Espátula', en: 'Spatula' }, quantity: 1, query: 'espatula', estimateUsd: 10 }] },
    { title: { es: 'Insumos', en: 'Supplies' }, items: [{ name: { es: 'Harina', en: 'Flour' }, quantity: 2, query: 'harina', estimateUsd: 20 }] },
  ],
  assumptions: [],
}
const src = (priceMinor: number): Source => ({ title: 'x', url: 'https://x.example', priceMinor, currency: 'USD', originalPrice: priceMinor / 100, observedAt: '2026-11-29T00:00:00Z' })

test('buildPlan descarta precios observados inverosímiles frente a la estimación', () => {
  const observed = new Map<string, Source[]>([
    ['espatula', [src(13_678)]], // 136,78: casi seguro bolivianos sin convertir u otro producto
    ['harina', [src(1_800), src(2_200), src(500_000)]],
  ])
  const plan = buildPlan(draft, observed, 'ia')
  const [esp] = plan.levels[0].items
  const [har] = plan.levels[1].items
  assert.equal(esp.estimated, true)
  assert.equal(esp.priceMinor, 1_000, 'vuelve a la estimación marcada')
  assert.equal(har.estimated, false)
  assert.equal(har.sources.length, 2)
  assert.equal(har.priceMinor, 2 * 2_000, 'mediana de los plausibles × cantidad')
  assert.equal(plan.sourceCount, 2)
  assert.equal(plan.name, 'Panadería Aurora')
})
