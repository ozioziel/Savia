import { z } from 'zod'
import type { Action } from '@savia/domain'

/*
  Validación de entrada de cada acción (forma, tamaños y montos). Las reglas de negocio (rol,
  propiedad, estados, saldos) las aplica después @savia/domain.
*/

const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/)
const minor = z.number().int().positive().max(100_000_000)
const sig = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{64,90}$/)
const wallet = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/)
const L = z.object({ es: z.string().trim().min(1).max(160), en: z.string().trim().min(1).max(160) })

const business = z.object({
  id: z.string().regex(/^[a-z0-9-]{3,64}$/),
  name: z.string().trim().min(1).max(80),
  kind: L,
  scene: z.enum(['cafe', 'pabellon']),
  style: z.enum(['machiya', 'chaya', 'kura']).optional(),
  city: z.string().trim().min(2).max(120),
  currency: z.literal('USD'),
  goalMinor: z.number().int().min(0).max(1_000_000_000),
  createdAt: z.iso.datetime(),
  vault: z.object({ depositedMinor: z.number(), withdrawnMinor: z.number(), availableMinor: z.number(), reservedMinor: z.number(), spentMinor: z.number() }),
  levels: z.array(z.object({ id, index: z.number().int().min(1).max(20), title: L, targetMinor: z.number().int().min(0).max(1_000_000_000), canStartSelling: z.boolean().optional() })).min(1).max(8),
  items: z.array(z.object({
    id, levelId: id, name: L, priceMinor: z.number().int().min(0).max(1_000_000_000),
    state: z.enum(['ahorrando', 'listo', 'en_camino', 'adquirido', 'registrado']),
    asset: z.enum(['utensilios', 'cafetera', 'molino', 'estantes', 'mesas']).optional(),
  })).min(1).max(40),
})

const researchOffer = z.object({
  id, itemId: id, source: z.literal('web'), title: L, seller: z.string().trim().min(1).max(120),
  priceMinor: z.number().int().min(0).max(1_000_000_000).nullable(), currency: z.string().max(8),
  url: z.url().refine((u) => /^https?:\/\//.test(u)).optional(), location: z.string().max(120).optional(),
  observedAt: z.iso.datetime(),
})

export const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('createBusiness'), business, offers: z.array(researchOffer).max(60).optional() }),
  z.object({ type: z.literal('deposit'), businessId: id, amountMinor: minor, signature: sig.optional() }),
  z.object({ type: z.literal('withdraw'), businessId: id, amountMinor: minor, signature: sig.optional() }),
  z.object({ type: z.literal('shareNeed'), businessId: id, itemId: id }),
  z.object({ type: z.literal('sendOffer'), opportunityId: id, priceMinor: minor, shippingMinor: z.number().int().min(0).max(10_000_000), days: z.number().int().min(1).max(120) }),
  z.object({ type: z.literal('counterOffer'), conversationId: id, priceMinor: minor }),
  z.object({ type: z.literal('answerOffer'), conversationId: id, messageId: id, accept: z.boolean() }),
  z.object({ type: z.literal('sendMessage'), conversationId: id, text: z.string().trim().min(1).max(2000) }),
  z.object({ type: z.literal('fundEscrow'), businessId: id, itemId: id, amountMinor: minor, seller: z.string().trim().min(1).max(80), signature: sig.optional(), orderId: z.string().regex(/^o-[A-Za-z0-9_-]{3,40}$/).optional(), buyerWallet: wallet.optional() }),
  z.object({ type: z.literal('markShipped'), orderId: id, shipRef: z.string().trim().max(80).optional(), signature: sig.optional() }),
  z.object({ type: z.literal('confirmReceipt'), orderId: id, signature: sig.optional() }),
  z.object({ type: z.literal('cancelOrder'), orderId: id, signature: sig.optional() }),
  z.object({ type: z.literal('addProduct'), title: z.string().trim().min(3).max(120), priceMinor: minor, location: z.string().trim().min(1).max(120), stock: z.string().trim().min(1).max(60), itemHint: z.string().trim().max(60).optional() }),
  z.object({ type: z.literal('registerPurchase'), businessId: id, itemId: id, amountMinor: minor }),
  z.object({ type: z.literal('chooseOffer'), businessId: id, itemId: id, offerId: id }),
  z.object({ type: z.literal('readNotices') }),
  z.object({ type: z.literal('readConversation'), conversationId: id }),
])

export const parseAction = (raw: unknown): Action => actionSchema.parse(raw) as Action

export const profileSchema = z.object({
  role: z.enum(['emprendedor', 'proveedor']),
  displayName: z.string().trim().min(1).max(80).optional(),
  supplierName: z.string().trim().min(2).max(80).optional(),
}).refine((p) => p.role !== 'proveedor' || !!p.supplierName, { message: 'El proveedor necesita un nombre comercial', path: ['supplierName'] })

export const walletLinkSchema = z.object({ address: wallet, message: z.string().min(20).max(400), signature: z.string().min(40).max(200) })
