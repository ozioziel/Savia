import type { Business, Conversation, Notice, Offer, Opportunity, Order } from './types.ts'

/*
  Datos de EJEMPLO para revisar la interfaz antes de conectar backend, Firecrawl y Solana.
  Todo lo que se ve con estos datos lleva la marca "Demo" en pantalla. Los comercios web son
  ficticios (dominios example.com) para no inventar precios de tiendas reales.
*/

// Anclado a la hora en que se cargan los datos (redondeada): la historia de ejemplo siempre es
// reciente y las ofertas pendientes no aparecen vencidas. Estable dentro de un mismo proceso.
const now = Math.floor(Date.now() / 3_600_000) * 3_600_000
const ago = (h: number) => new Date(now - h * 3600_000).toISOString()

export const SELLER_DEMO = 'Tostadores del Valle'

export const seedBusinesses: Business[] = [
  {
    id: 'cafe-umbral',
    name: 'Café Umbral',
    kind: { es: 'Cafetería pequeña', en: 'Small coffee shop' },
    scene: 'cafe',
    style: 'machiya',
    city: 'La Paz, Bolivia',
    currency: 'USD',
    goalMinor: 150_000,
    createdAt: ago(240),
    vault: { depositedMinor: 108_000, withdrawnMinor: 0, availableMinor: 66_000, reservedMinor: 32_000, spentMinor: 10_000 },
    levels: [
      { id: 'n1', index: 1, title: { es: 'Utensilios y materiales básicos', en: 'Basic tools and supplies' }, targetMinor: 10_000 },
      { id: 'n2', index: 2, title: { es: 'Cafetera y equipamiento', en: 'Espresso machine and equipment' }, targetMinor: 40_500, canStartSelling: true },
      { id: 'n3', index: 3, title: { es: 'Inventario inicial', en: 'Starting inventory' }, targetMinor: 25_000 },
      { id: 'n4', index: 4, title: { es: 'Mobiliario', en: 'Furniture' }, targetMinor: 50_000 },
      { id: 'n5', index: 5, title: { es: 'Capital operativo', en: 'Working capital' }, targetMinor: 24_500 },
    ],
    items: [
      { id: 'i-utensilios', levelId: 'n1', asset: 'utensilios', name: { es: 'Utensilios de barra y cajas de insumos', en: 'Bar tools and supply boxes' }, priceMinor: 10_000, state: 'adquirido' },
      { id: 'i-cafetera', levelId: 'n2', asset: 'cafetera', name: { es: 'Cafetera espresso de dos grupos', en: 'Two-group espresso machine' }, priceMinor: 32_000, state: 'en_camino', orderId: 'o-cafetera' },
      { id: 'i-molino', levelId: 'n2', asset: 'molino', name: { es: 'Molino de café', en: 'Coffee grinder' }, priceMinor: 8_500, state: 'ahorrando' },
      { id: 'i-estantes', levelId: 'n3', asset: 'estantes', name: { es: 'Estantes con café en grano e insumos', en: 'Shelves with beans and supplies' }, priceMinor: 25_000, state: 'ahorrando' },
      { id: 'i-mesas', levelId: 'n4', asset: 'mesas', name: { es: 'Mesas bajas y bancos', en: 'Low tables and benches' }, priceMinor: 50_000, state: 'ahorrando' },
      { id: 'i-operativo', levelId: 'n5', name: { es: 'Fondo para el primer mes', en: 'First-month operating fund' }, priceMinor: 24_500, state: 'ahorrando' },
    ],
  },
  {
    id: 'reposteria-nube',
    name: 'Repostería Nube',
    kind: { es: 'Repostería desde casa', en: 'Home bakery' },
    scene: 'pabellon',
    style: 'chaya',
    city: 'La Paz, Bolivia',
    currency: 'USD',
    goalMinor: 60_000,
    createdAt: ago(48),
    vault: { depositedMinor: 9_000, withdrawnMinor: 0, availableMinor: 9_000, reservedMinor: 0, spentMinor: 0 },
    levels: [
      { id: 'r1', index: 1, title: { es: 'Horno y moldes', en: 'Oven and pans' }, targetMinor: 35_000 },
      { id: 'r2', index: 2, title: { es: 'Empaques e insumos', en: 'Packaging and supplies' }, targetMinor: 25_000, canStartSelling: true },
    ],
    items: [
      { id: 'r-horno', levelId: 'r1', name: { es: 'Horno de convección', en: 'Convection oven' }, priceMinor: 28_000, state: 'ahorrando' },
      { id: 'r-moldes', levelId: 'r1', name: { es: 'Set de moldes', en: 'Baking pan set' }, priceMinor: 7_000, state: 'ahorrando' },
      { id: 'r-empaques', levelId: 'r2', name: { es: 'Empaques y etiquetas', en: 'Packaging and labels' }, priceMinor: 25_000, state: 'ahorrando' },
    ],
  },
]

seedBusinesses.push({
  id: 'taller-tsuchi',
  name: 'Taller Tsuchi',
  kind: { es: 'Taller de cerámica', en: 'Ceramics studio' },
  scene: 'pabellon',
  style: 'kura',
  city: 'Cochabamba, Bolivia',
  currency: 'USD',
  goalMinor: 90_000,
  createdAt: ago(120),
  vault: { depositedMinor: 37_000, withdrawnMinor: 0, availableMinor: 37_000, reservedMinor: 0, spentMinor: 0 },
  levels: [
    { id: 't1', index: 1, title: { es: 'Torno y herramientas', en: 'Wheel and tools' }, targetMinor: 40_000 },
    { id: 't2', index: 2, title: { es: 'Horno eléctrico', en: 'Electric kiln' }, targetMinor: 50_000, canStartSelling: true },
  ],
  items: [
    { id: 't-torno', levelId: 't1', name: { es: 'Torno de alfarero', en: "Potter's wheel" }, priceMinor: 32_000, state: 'ahorrando' },
    { id: 't-herr', levelId: 't1', name: { es: 'Herramientas y arcilla', en: 'Tools and clay' }, priceMinor: 8_000, state: 'ahorrando' },
    { id: 't-horno', levelId: 't2', name: { es: 'Horno eléctrico', en: 'Electric kiln' }, priceMinor: 50_000, state: 'ahorrando' },
  ],
})

export const seedOrders: Order[] = [
  { id: 'o-cafetera', businessId: 'cafe-umbral', itemId: 'i-cafetera', seller: SELLER_DEMO, amountMinor: 32_000, state: 'enviada', fundSig: 'demo-fund-5Kq9', shipRef: 'DEMO-2231', updatedAt: ago(5) },
]

export const seedOffers: Offer[] = [
  { id: 'of-1', itemId: 'i-molino', source: 'savia', title: { es: 'Molino cónico de 40 mm', en: '40 mm conical burr grinder' }, seller: SELLER_DEMO, priceMinor: 8_500, currency: 'USD', location: 'La Paz', availability: { es: 'En stock', en: 'In stock' }, observedAt: ago(3), example: true },
  { id: 'of-2', itemId: 'i-molino', source: 'web', title: { es: 'Molino eléctrico de muelas planas', en: 'Electric flat burr grinder' }, seller: 'tienda-ejemplo.example.com', priceMinor: 9_900, currency: 'USD', url: 'https://example.com/molino', location: 'Santa Cruz', availability: { es: 'Sin dato de stock', en: 'Stock unknown' }, observedAt: ago(20), example: true },
  { id: 'of-3', itemId: 'i-molino', source: 'web', title: { es: 'Molino manual de acero', en: 'Steel hand grinder' }, seller: 'cafe-insumos.example.com', priceMinor: null, currency: 'BOB', url: 'https://example.com/manual', location: 'Cochabamba', availability: { es: 'Precio a consultar', en: 'Price on request' }, observedAt: ago(20), example: true },
  { id: 'of-4', itemId: 'i-estantes', source: 'web', title: { es: 'Estante de madera de 5 niveles', en: '5-tier wooden shelf' }, seller: 'muebles-ejemplo.example.com', priceMinor: 14_000, currency: 'USD', url: 'https://example.com/estante', location: 'La Paz', availability: { es: 'En stock', en: 'In stock' }, observedAt: ago(26), example: true },
  { id: 'of-5', itemId: 'i-estantes', source: 'savia', title: { es: 'Café de altura en grano · 10 kg', en: 'High-altitude coffee beans · 10 kg' }, seller: SELLER_DEMO, priceMinor: 11_000, currency: 'USD', location: 'Yungas', availability: { es: 'Tostado por pedido', en: 'Roasted to order' }, observedAt: ago(2), example: true },
  { id: 'of-6', itemId: 'i-mesas', source: 'manual', title: { es: 'Mesas del carpintero del barrio', en: 'Tables from a local carpenter' }, seller: 'Añadido por ti', priceMinor: 42_000, currency: 'USD', observedAt: ago(30), example: true },
  { id: 'of-7', itemId: 'i-mesas', source: 'web', title: { es: 'Juego de mesa baja y dos bancos', en: 'Low table and two benches set' }, seller: 'casa-ejemplo.example.com', priceMinor: 16_500, currency: 'USD', url: 'https://example.com/mesa', location: 'El Alto', availability: { es: 'Sin dato de stock', en: 'Stock unknown' }, observedAt: ago(40), example: true },
]

export const seedConversations: Conversation[] = [
  {
    id: 'c-1',
    with: SELLER_DEMO,
    businessId: 'cafe-umbral',
    itemId: 'i-cafetera',
    topic: { es: 'Cafetera espresso de dos grupos', en: 'Two-group espresso machine' },
    unread: 1,
    messages: [
      { id: 'm1', from: 'sistema', event: { es: 'Compartiste la necesidad «Cafetera espresso» con proveedores.', en: 'You shared the need “Espresso machine” with suppliers.' }, at: ago(72) },
      { id: 'm2', from: 'otro', text: { es: 'Hola, tenemos una de dos grupos revisada, con garantía de 6 meses. Te paso la oferta.', en: 'Hi! We have a serviced two-group machine with a 6-month warranty. Sending the offer.' }, at: ago(70) },
      { id: 'm3', from: 'otro', offer: { title: { es: 'Cafetera espresso de dos grupos', en: 'Two-group espresso machine' }, priceMinor: 30_500, shippingMinor: 1_500, days: 3, validUntil: ago(-48), state: 'aceptada' }, at: ago(69) },
      { id: 'm4', from: 'yo', text: { es: 'Perfecto, la acepto. ¿La envían a Sopocachi?', en: 'Great, I accept. Can you ship to Sopocachi?' }, at: ago(30) },
      { id: 'm5', from: 'sistema', event: { es: 'Pago protegido: 320 USD retenidos en escrow (Devnet).', en: 'Protected payment: 320 USD held in escrow (Devnet).' }, at: ago(29) },
      { id: 'm6', from: 'otro', text: { es: 'Sí, sale hoy. Te dejo la referencia de envío.', en: 'Yes, it ships today. Here is the tracking reference.' }, at: ago(6) },
      { id: 'm7', from: 'sistema', event: { es: 'Envío registrado · Ref. DEMO-2231', en: 'Shipment registered · Ref. DEMO-2231' }, at: ago(5) },
    ],
  },
  {
    id: 'c-2',
    with: SELLER_DEMO,
    businessId: 'cafe-umbral',
    itemId: 'i-molino',
    topic: { es: 'Molino de café', en: 'Coffee grinder' },
    unread: 0,
    messages: [
      { id: 'n1', from: 'sistema', event: { es: 'Compartiste la necesidad «Molino de café».', en: 'You shared the need “Coffee grinder”.' }, at: ago(4) },
      { id: 'n2', from: 'otro', offer: { title: { es: 'Molino cónico de 40 mm', en: '40 mm conical burr grinder' }, priceMinor: 8_000, shippingMinor: 500, days: 2, validUntil: ago(-72), state: 'enviada' }, at: ago(3) },
    ],
  },
]

export const seedNotices: Notice[] = [
  { id: 'nt1', text: { es: 'Tostadores del Valle registró el envío de tu cafetera.', en: 'Tostadores del Valle shipped your espresso machine.' }, at: ago(5), read: false, href: '/app/mensajes?c=c-1', to: 'emprendedor' },
  { id: 'nt2', text: { es: 'Nueva oferta para tu molino: 85 USD con envío.', en: 'New offer for your grinder: 85 USD with shipping.' }, at: ago(3), read: false, href: '/app/mensajes?c=c-2', to: 'emprendedor' },
  { id: 'nt3', text: { es: 'Depósito confirmado: 80 USD en Café Umbral.', en: 'Deposit confirmed: 80 USD into Café Umbral.' }, at: ago(26), read: true, href: '/app/negocios/cafe-umbral', to: 'emprendedor' },
]

export const seedOpportunities: Opportunity[] = [
  { id: 'op1', businessId: 'cafe-umbral', itemId: 'i-molino', need: { es: 'Molino de café', en: 'Coffee grinder' }, category: { es: 'Equipamiento de barra', en: 'Bar equipment' }, quantity: 1, region: 'La Paz', milestone: { es: 'Nivel 2 · Equipamiento', en: 'Level 2 · Equipment' }, requests: 3, offered: true },
  { id: 'op2', businessId: 'cafe-umbral', itemId: 'i-estantes', need: { es: 'Café en grano de altura', en: 'High-altitude coffee beans' }, category: { es: 'Insumos', en: 'Supplies' }, quantity: 10, region: 'La Paz · El Alto', milestone: { es: 'Nivel 3 · Inventario', en: 'Level 3 · Inventory' }, requests: 5, offered: false },
  { id: 'op3', businessId: 'cafe-umbral', itemId: 'i-utensilios', need: { es: 'Vasos compostables 8 oz', en: 'Compostable 8 oz cups' }, category: { es: 'Empaques', en: 'Packaging' }, quantity: 500, region: 'Bolivia', milestone: { es: 'Nivel 1 · Utensilios', en: 'Level 1 · Tools' }, requests: 8, offered: false },
]
