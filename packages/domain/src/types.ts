/** Texto de contenido en ambos idiomas (lo genera la IA en el idioma de la persona). */
export type L = { es: string; en: string }

/** Ranuras del diorama de la cafetería. Cada una tiene un modelo y una posición fija. */
export type AssetKey = 'utensilios' | 'cafetera' | 'molino' | 'estantes' | 'mesas'

/**
 * Estado de un objeto del plan. El 3D solo lo deriva de aquí: ahorrar no compra.
 *  - ahorrando: aún no hay fondos suficientes (silueta de papel)
 *  - listo: hay saldo disponible para comprarlo (silueta con borde de savia)
 *  - en_camino: pago retenido en escrow, pendiente de recepción
 *  - adquirido: recepción confirmada y pago liberado on-chain
 *  - registrado: compra externa registrada por la persona (sin verificación on-chain)
 */
export type ItemState = 'ahorrando' | 'listo' | 'en_camino' | 'adquirido' | 'registrado'

export type SourceType = 'web' | 'savia' | 'manual'

export interface PlanItem {
  id: string
  /** Oferta elegida para esta meta (no reserva fondos). */
  chosenOfferId?: string
  /** Compra externa registrada por la persona: monto real pagado fuera de Savia. */
  externalMinor?: number
  levelId: string
  asset?: AssetKey
  name: L
  priceMinor: number
  state: ItemState
  orderId?: string
}

export interface Level {
  id: string
  index: number
  title: L
  targetMinor: number
  canStartSelling?: boolean
}

export interface Vault {
  /** Todo en unidades mínimas; en producción sale de la cuenta on-chain. */
  depositedMinor: number
  withdrawnMinor: number
  availableMinor: number
  reservedMinor: number
  spentMinor: number
}

/** Arquitectura de la casa en el mundo: cada negocio tiene su personalidad. */
export type BuildingStyle = 'machiya' | 'chaya' | 'kura'

export interface Business {
  id: string
  /** Dueño (perfil de Supabase). En la demo, 'demo-emprendedor'. */
  ownerId?: string
  name: string
  kind: L
  scene: 'cafe' | 'pabellon'
  style?: BuildingStyle
  city: string
  currency: 'USD'
  goalMinor: number
  vault: Vault
  levels: Level[]
  items: PlanItem[]
  createdAt: string
}

export interface Offer {
  id: string
  itemId: string
  source: SourceType
  title: L
  seller: string
  priceMinor: number | null
  currency: string
  url?: string
  location?: string
  availability?: L
  observedAt: string
  /** Ejemplo de interfaz mientras no hay investigación real conectada. */
  example?: boolean
}

export type OrderState = 'pendiente_fondos' | 'financiada' | 'enviada' | 'liberada' | 'cancelada' | 'reembolsada' | 'en_disputa'

export interface Order {
  id: string
  /** Wallet del comprador en Solana (para derivar la bóveda y el pedido on-chain). */
  buyerWallet?: string
  businessId: string
  itemId: string
  seller: string
  amountMinor: number
  state: OrderState
  fundSig?: string
  shipRef?: string
  releaseSig?: string
  updatedAt: string
}

export interface Message {
  id: string
  from: 'yo' | 'otro' | 'sistema'
  text?: L
  offer?: { title: L; priceMinor: number; shippingMinor: number; days: number; validUntil: string; state: 'enviada' | 'aceptada' | 'rechazada' }
  event?: L
  at: string
}

export interface Conversation {
  id: string
  with: string
  businessId: string
  /** Necesidad del plan a la que responde la conversación. */
  itemId: string
  topic: L
  /** No leídos del lado del emprendedor. */
  unread: number
  /** No leídos del lado del proveedor. */
  unreadProv?: number
  messages: Message[]
}

export interface Notice {
  id: string
  /** Rol destinatario del aviso. */
  to?: 'emprendedor' | 'proveedor'
  /** Proveedor concreto (nombre comercial). Sin él, el aviso es para todos los proveedores. */
  seller?: string
  /** Usuario concreto (dueño del negocio). Sin él, el aviso es para todo el rol. */
  toUser?: string
  text: L
  at: string
  read: boolean
  href: string
}

export interface Opportunity {
  id: string
  /** Necesidad compartida por el emprendedor (el proveedor no ve saldos ni datos personales). */
  businessId?: string
  itemId?: string
  need: L
  category: L
  quantity: number
  region: string
  milestone: L
  requests: number
  offered: boolean
}

export type Role = 'emprendedor' | 'proveedor'

/** Todo el estado de negocio que la API guarda y la web muestra. */
export interface World {
  businesses: Business[]
  orders: Order[]
  offers: Offer[]
  conversations: Conversation[]
  notices: Notice[]
  opportunities: Opportunity[]
}
