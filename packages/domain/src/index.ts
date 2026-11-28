export * from './types.ts'
export * from './rules.ts'
export * from './actions.ts'
export * from './seed.ts'

import type { World } from './types.ts'
import { seedBusinesses, seedConversations, seedNotices, seedOffers, seedOpportunities, seedOrders } from './seed.ts'

/** Mundo inicial de la demo: datos de ejemplo claramente marcados en la interfaz. */
export function seedWorld(): World {
  return structuredClone({
    businesses: seedBusinesses.map((b) => ({ ...b, ownerId: 'demo-emprendedor' })),
    orders: seedOrders,
    offers: seedOffers,
    conversations: seedConversations,
    notices: seedNotices.map((n) => (n.to === 'emprendedor' ? { ...n, toUser: 'demo-emprendedor' } : n)),
    opportunities: seedOpportunities,
  })
}
