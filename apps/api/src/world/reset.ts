import { seedWorld, type World } from '@savia/domain'

/**
 * Mundo tras reiniciar la demo: se reemplaza SOLO lo de las cuentas de demostración por los datos
 * de ejemplo. Todo lo ligado a negocios de usuarios reales se conserva (pedidos, conversaciones y
 * necesidades incluidos, aunque el otro lado sea el proveedor demo), igual que los productos y
 * avisos de proveedores reales.
 */
export function resetDemoData(w: World, demoSeller: string): World {
  const real = new Set(w.businesses.filter((b) => b.ownerId && !b.ownerId.startsWith('demo-')).map((b) => b.id))
  const realItems = new Set(w.businesses.filter((b) => real.has(b.id)).flatMap((b) => b.items.map((i) => i.id)))
  const seed = seedWorld()
  return {
    businesses: [...w.businesses.filter((b) => real.has(b.id)), ...seed.businesses],
    orders: [...w.orders.filter((o) => real.has(o.businessId)), ...seed.orders],
    conversations: [...w.conversations.filter((c) => real.has(c.businessId)), ...seed.conversations],
    opportunities: [...w.opportunities.filter((o) => o.businessId && real.has(o.businessId)), ...seed.opportunities],
    offers: [...w.offers.filter((o) => (o.source === 'savia' ? o.seller !== demoSeller && !o.example : realItems.has(o.itemId))), ...seed.offers],
    notices: [...w.notices.filter((n) => (n.toUser ? !n.toUser.startsWith('demo-') : n.to === 'proveedor' && !!n.seller && n.seller !== demoSeller)), ...seed.notices],
  }
}
