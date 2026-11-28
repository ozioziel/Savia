import type { Business, Conversation, ItemState, Message, Notice, Offer, Order, Role, World } from './types.ts'

/*
  Reductor de acciones de Savia: cada cambio de negocio pasa por aquí, con validación de rol,
  estado y montos. La API lo usa como autoridad (y verifica la firma on-chain antes de aplicar
  los pasos de dinero); la web lo usa en modo demo sin servidor.
*/

export interface Actor {
  role: Role
  /** Id del perfil. Demo: 'demo-emprendedor' / 'demo-proveedor'. */
  userId: string
  /** Nombre comercial del proveedor (para ofertas y pedidos). */
  supplierName?: string
}

export type Action =
  | { type: 'createBusiness'; business: Business; offers?: Offer[] }
  | { type: 'deposit'; businessId: string; amountMinor: number; signature?: string }
  | { type: 'withdraw'; businessId: string; amountMinor: number; signature?: string }
  | { type: 'shareNeed'; businessId: string; itemId: string }
  | { type: 'sendOffer'; opportunityId: string; priceMinor: number; shippingMinor: number; days: number }
  | { type: 'counterOffer'; conversationId: string; priceMinor: number }
  | { type: 'answerOffer'; conversationId: string; messageId: string; accept: boolean }
  | { type: 'sendMessage'; conversationId: string; text: string }
  | { type: 'fundEscrow'; businessId: string; itemId: string; amountMinor: number; seller: string; signature?: string; orderId?: string; buyerWallet?: string }
  | { type: 'markShipped'; orderId: string; shipRef?: string; signature?: string }
  | { type: 'confirmReceipt'; orderId: string; signature?: string }
  | { type: 'cancelOrder'; orderId: string; signature?: string }
  | { type: 'addProduct'; title: string; priceMinor: number; location: string; stock: string; itemHint?: string }
  | { type: 'registerPurchase'; businessId: string; itemId: string; amountMinor: number }
  | { type: 'chooseOffer'; businessId: string; itemId: string; offerId: string }
  | { type: 'readNotices' }
  | { type: 'readConversation'; conversationId: string }

export class DomainError extends Error {
  code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

export interface Ctx { now: string; id: () => string }

const fail = (code: string, msg: string): never => { throw new DomainError(code, msg) }
const int = (n: number, what: string) => { if (!Number.isInteger(n) || n <= 0) fail('monto_invalido', `${what}: monto entero positivo requerido`) }

function mapBiz(w: World, id: string, f: (b: Business) => Business): World {
  if (!w.businesses.some((b) => b.id === id)) fail('no_encontrado', 'Negocio inexistente')
  return { ...w, businesses: w.businesses.map((b) => (b.id === id ? f(b) : b)) }
}
const setItem = (b: Business, itemId: string, patch: Partial<Business['items'][number]>): Business => ({ ...b, items: b.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)) })
/** Aviso para un rol. Al proveedor se dirige por nombre comercial; al emprendedor, por dueño del negocio. */
const note = (ctx: Ctx, to: Role, es: string, en: string, href: string, seller?: string, owner?: string): Notice => ({ id: ctx.id(), to, ...(to === 'proveedor' && seller ? { seller } : {}), ...(to === 'emprendedor' && owner ? { toUser: owner } : {}), text: { es, en }, at: ctx.now, read: false, href })
const ownerOf = (w: World, businessId?: string) => w.businesses.find((b) => b.id === businessId)?.ownerId
const sys = (ctx: Ctx, es: string, en: string): Message => ({ id: ctx.id(), from: 'sistema', event: { es, en }, at: ctx.now })
const usd = (m: number) => `${(m / 100).toFixed(2)} USD`

function owns(actor: Actor, b: Business) {
  if (actor.role !== 'emprendedor') fail('rol', 'Solo el emprendedor puede hacer esto')
  if (b.ownerId && b.ownerId !== actor.userId) fail('ajeno', 'Este negocio no es tuyo')
}
function biz(w: World, id: string) { return w.businesses.find((b) => b.id === id) ?? fail('no_encontrado', 'Negocio inexistente') }
function order(w: World, id: string) { return w.orders.find((o) => o.id === id) ?? fail('no_encontrado', 'Pedido inexistente') }
function conv(w: World, id: string) { return w.conversations.find((c) => c.id === id) ?? fail('no_encontrado', 'Conversación inexistente') }
const addMsg = (w: World, cid: string, ...msgs: Message[]): World => ({ ...w, conversations: w.conversations.map((c) => (c.id === cid ? { ...c, messages: [...c.messages, ...msgs] } : c)) })
const isSeller = (actor: Actor, seller: string) => actor.role === 'proveedor' && (!actor.supplierName || actor.supplierName === seller)
/** Solo las dos partes de una conversación pueden leerla, escribir o negociar en ella. */
function party(actor: Actor, w: World, c: Conversation) {
  if (actor.role === 'emprendedor') owns(actor, biz(w, c.businessId))
  else if (!isSeller(actor, c.with)) fail('ajeno', 'Esta conversación no es tuya')
}
/** Suma un no leído al lado contrario de quien escribe. */
const bump = (w: World, cid: string, by: Role): World => ({ ...w, conversations: w.conversations.map((c) => (c.id !== cid ? c : by === 'emprendedor' ? { ...c, unreadProv: (c.unreadProv ?? 0) + 1 } : { ...c, unread: c.unread + 1 })) })
const noticeVisible = (n: Notice, actor: Actor) => (actor.role === 'emprendedor' ? (!n.to || n.to === 'emprendedor') && (!n.toUser || n.toUser === actor.userId) : n.to === 'proveedor' && (!n.seller || !actor.supplierName || n.seller === actor.supplierName))

/** Aplica una acción y devuelve el nuevo mundo. Lanza DomainError si no es válida. */
export function apply(w: World, a: Action, actor: Actor, ctx: Ctx): World {
  switch (a.type) {
    case 'createBusiness': {
      if (actor.role !== 'emprendedor') fail('rol', 'Solo el emprendedor crea negocios')
      const ids = new Set([...w.businesses.map((x) => x.id), ...w.businesses.flatMap((x) => [...x.items.map((i) => i.id), ...x.levels.map((l) => l.id)])])
      if ([a.business.id, ...a.business.items.map((i) => i.id), ...a.business.levels.map((l) => l.id)].some((id) => ids.has(id))) fail('duplicado', 'Ese identificador ya existe')
      if (!a.business.items.every((i) => a.business.levels.some((l) => l.id === i.levelId))) fail('plan', 'Cada objeto debe pertenecer a un nivel del plan')
      // El negocio nace sin saldo y sin compras: la bóveda y los estados los mueve solo el dominio.
      const b: Business = { ...a.business, ownerId: actor.userId, vault: { depositedMinor: 0, withdrawnMinor: 0, availableMinor: 0, reservedMinor: 0, spentMinor: 0 }, items: a.business.items.map((i) => ({ ...i, state: 'ahorrando' as ItemState, orderId: undefined, chosenOfferId: undefined, externalMinor: undefined })) }
      b.goalMinor = b.items.reduce((s, i) => s + i.priceMinor, 0)
      // Resultados de la investigación: solo referencias de internet, ligadas a objetos de este plan.
      const itemIds = new Set(b.items.map((i) => i.id))
      const research = (a.offers ?? []).filter((o) => o.source === 'web' && itemIds.has(o.itemId)).map((o) => ({ ...o, id: `${b.id}-${o.id}`, example: false }))
      return { ...w, businesses: [...w.businesses, b], offers: [...w.offers, ...research] }
    }

    case 'deposit': {
      int(a.amountMinor, 'Depósito')
      owns(actor, biz(w, a.businessId))
      const nw = mapBiz(w, a.businessId, (b) => ({ ...b, vault: { ...b.vault, depositedMinor: b.vault.depositedMinor + a.amountMinor, availableMinor: b.vault.availableMinor + a.amountMinor } }))
      const b = biz(w, a.businessId)
      return { ...nw, notices: [note(ctx, 'emprendedor', `Depósito confirmado: ${usd(a.amountMinor)} en ${b.name}.`, `Deposit confirmed: ${usd(a.amountMinor)} into ${b.name}.`, `/app/negocios/${b.id}`, undefined, b.ownerId), ...nw.notices] }
    }

    case 'withdraw': {
      int(a.amountMinor, 'Retiro')
      const b = biz(w, a.businessId)
      owns(actor, b)
      // Lo retenido en escrow no se puede retirar: solo el saldo libre.
      if (a.amountMinor > b.vault.availableMinor) fail('saldo_insuficiente', 'Solo puedes retirar el saldo disponible')
      return mapBiz(w, a.businessId, (x) => ({ ...x, vault: { ...x.vault, withdrawnMinor: x.vault.withdrawnMinor + a.amountMinor, availableMinor: x.vault.availableMinor - a.amountMinor } }))
    }

    case 'shareNeed': {
      const b = biz(w, a.businessId)
      owns(actor, b)
      const it = b.items.find((i) => i.id === a.itemId) ?? fail('no_encontrado', 'Necesidad inexistente')
      if (w.opportunities.some((o) => o.itemId === a.itemId)) return w
      const level = b.levels.find((l) => l.id === it.levelId)
      // El proveedor ve la necesidad y la región, nunca saldos, capacidad de ahorro ni datos personales.
      return {
        ...w,
        opportunities: [{ id: ctx.id(), businessId: b.id, itemId: it.id, need: it.name, category: level?.title ?? it.name, quantity: 1, region: b.city.split(',')[0], milestone: { es: `Nivel ${level?.index ?? 1}`, en: `Level ${level?.index ?? 1}` }, requests: 1, offered: false }, ...w.opportunities],
        notices: [note(ctx, 'proveedor', `Nueva oportunidad: ${it.name.es} en ${b.city.split(',')[0]}.`, `New opportunity: ${it.name.en} in ${b.city.split(',')[0]}.`, '/proveedor/oportunidades'), ...w.notices],
      }
    }

    case 'sendOffer': {
      if (actor.role !== 'proveedor') fail('rol', 'Solo un proveedor envía ofertas')
      int(a.priceMinor, 'Precio')
      if (!Number.isInteger(a.shippingMinor) || a.shippingMinor < 0) fail('monto_invalido', 'Envío inválido')
      const op = w.opportunities.find((o) => o.id === a.opportunityId) ?? fail('no_encontrado', 'Oportunidad inexistente')
      if (!op.businessId || !op.itemId) fail('no_encontrado', 'Oportunidad sin negocio')
      const seller = actor.supplierName ?? 'Proveedor'
      const offerMsg: Message = { id: ctx.id(), from: 'otro', offer: { title: op.need, priceMinor: a.priceMinor, shippingMinor: a.shippingMinor, days: a.days, validUntil: new Date(Date.parse(ctx.now) + 7 * 864e5).toISOString(), state: 'enviada' }, at: ctx.now }
      let c = w.conversations.find((x) => x.businessId === op.businessId && x.itemId === op.itemId && x.with === seller)
      let nw: World = w
      if (!c) {
        c = { id: ctx.id(), with: seller, businessId: op.businessId!, itemId: op.itemId!, topic: op.need, unread: 0, messages: [sys(ctx, `Necesidad compartida: «${op.need.es}».`, `Shared need: “${op.need.en}”.`)] }
        nw = { ...nw, conversations: [c, ...nw.conversations] }
      }
      nw = bump(addMsg(nw, c.id, offerMsg), c.id, 'proveedor')
      return {
        ...nw,
        opportunities: nw.opportunities.map((o) => (o.id === op.id ? { ...o, offered: true } : o)),
        notices: [note(ctx, 'emprendedor', `${seller} te envió una oferta: ${usd(a.priceMinor + a.shippingMinor)}.`, `${seller} sent you an offer: ${usd(a.priceMinor + a.shippingMinor)}.`, `/app/mensajes?c=${c.id}`, undefined, ownerOf(w, op.businessId)), ...nw.notices],
      }
    }

    case 'counterOffer': {
      int(a.priceMinor, 'Contraoferta')
      const c = conv(w, a.conversationId)
      party(actor, w, c)
      const last = [...c.messages].reverse().find((m) => m.offer)
      if (!last?.offer) fail('sin_oferta', 'No hay oferta que negociar')
      if (last!.offer!.state === 'aceptada') fail('estado', 'La oferta ya fue aceptada')
      const from = actor.role === 'emprendedor' ? 'yo' : 'otro'
      // Las versiones no reemplazan en silencio la anterior: la previa queda rechazada y visible.
      let nw: World = { ...w, conversations: w.conversations.map((x) => (x.id !== c.id ? x : { ...x, messages: x.messages.map((m) => (m.id === last!.id && m.offer?.state === 'enviada' ? { ...m, offer: { ...m.offer, state: 'rechazada' as const } } : m)) })) }
      nw = bump(addMsg(nw, c.id, { id: ctx.id(), from, offer: { ...last!.offer!, priceMinor: a.priceMinor, state: 'enviada', validUntil: new Date(Date.parse(ctx.now) + 3 * 864e5).toISOString() }, at: ctx.now }), c.id, actor.role)
      const to: Role = actor.role === 'emprendedor' ? 'proveedor' : 'emprendedor'
      return { ...nw, notices: [note(ctx, to, `Contraoferta: ${usd(a.priceMinor)} por ${c.topic.es}.`, `Counteroffer: ${usd(a.priceMinor)} for ${c.topic.en}.`, to === 'proveedor' ? `/proveedor/mensajes?c=${c.id}` : `/app/mensajes?c=${c.id}`, c.with, ownerOf(w, c.businessId)), ...nw.notices] }
    }

    case 'answerOffer': {
      const c = conv(w, a.conversationId)
      party(actor, w, c)
      const m = c.messages.find((x) => x.id === a.messageId) ?? fail('no_encontrado', 'Oferta inexistente')
      if (!m.offer || m.offer.state !== 'enviada') fail('estado', 'La oferta ya fue respondida')
      // Responde quien la recibe: el emprendedor las del proveedor y viceversa.
      const author: Role = m.from === 'otro' ? 'proveedor' : 'emprendedor'
      if (author === actor.role) fail('rol', 'No puedes responder tu propia oferta')
      const state = a.accept ? ('aceptada' as const) : ('rechazada' as const)
      let nw: World = { ...w, conversations: w.conversations.map((x) => (x.id !== c.id ? x : { ...x, messages: x.messages.map((y) => (y.id === m.id ? { ...y, offer: { ...y.offer!, state } } : y)) })) }
      nw = bump(addMsg(nw, c.id, a.accept ? sys(ctx, 'Oferta aceptada. Los términos quedaron fijos en el pedido.', 'Offer accepted. Terms are now fixed in the order.') : sys(ctx, 'Oferta rechazada.', 'Offer declined.')), c.id, actor.role)
      const to: Role = actor.role === 'emprendedor' ? 'proveedor' : 'emprendedor'
      return { ...nw, notices: [note(ctx, to, a.accept ? `Oferta aceptada: ${c.topic.es}.` : `Oferta rechazada: ${c.topic.es}.`, a.accept ? `Offer accepted: ${c.topic.en}.` : `Offer declined: ${c.topic.en}.`, to === 'proveedor' ? `/proveedor/mensajes?c=${c.id}` : `/app/mensajes?c=${c.id}`, c.with, ownerOf(w, c.businessId)), ...nw.notices] }
    }

    case 'sendMessage': {
      const text = a.text.trim().slice(0, 2000)
      if (!text) fail('vacio', 'Mensaje vacío')
      party(actor, w, conv(w, a.conversationId))
      return bump(addMsg(w, a.conversationId, { id: ctx.id(), from: actor.role === 'emprendedor' ? 'yo' : 'otro', text: { es: text, en: text }, at: ctx.now }), a.conversationId, actor.role)
    }

    case 'fundEscrow': {
      int(a.amountMinor, 'Pago protegido')
      const b = biz(w, a.businessId)
      owns(actor, b)
      const it = b.items.find((i) => i.id === a.itemId) ?? fail('no_encontrado', 'Objeto inexistente')
      if (it.state === 'en_camino' || it.state === 'adquirido') fail('estado', 'Este objeto ya tiene un pedido')
      if (a.amountMinor > b.vault.availableMinor) fail('saldo_insuficiente', 'Saldo disponible insuficiente para el escrow')
      if (w.orders.some((o) => o.businessId === b.id && o.itemId === it.id && ['financiada', 'enviada'].includes(o.state))) fail('doble_pago', 'Ya existe un pedido activo para este objeto')
      const id = a.orderId ?? `o-${ctx.id()}`
      const o: Order = { id, businessId: b.id, itemId: it.id, seller: a.seller, amountMinor: a.amountMinor, state: 'financiada', fundSig: a.signature ?? `demo-fund-${ctx.id()}`, buyerWallet: a.buyerWallet, updatedAt: ctx.now }
      let nw = mapBiz(w, b.id, (x) => ({ ...setItem(x, it.id, { state: 'en_camino' as ItemState, orderId: id }), vault: { ...x.vault, availableMinor: x.vault.availableMinor - a.amountMinor, reservedMinor: x.vault.reservedMinor + a.amountMinor } }))
      nw = { ...nw, orders: [...nw.orders, o] }
      const c = nw.conversations.find((x) => x.businessId === b.id && x.itemId === it.id && x.with === a.seller)
      if (c) nw = addMsg(nw, c.id, sys(ctx, `Pago protegido: ${usd(a.amountMinor)} retenidos en escrow.`, `Protected payment: ${usd(a.amountMinor)} held in escrow.`))
      return { ...nw, notices: [note(ctx, 'proveedor', `Pedido pagado en escrow: ${it.name.es}. Prepara el envío.`, `Order paid into escrow: ${it.name.en}. Prepare shipment.`, '/proveedor/pedidos', a.seller), ...nw.notices] }
    }

    case 'markShipped': {
      const o = order(w, a.orderId)
      if (!isSeller(actor, o.seller)) fail('rol', 'Solo el vendedor registra el envío')
      if (o.state !== 'financiada') fail('estado', 'El pedido debe estar pagado en escrow')
      const ref = a.shipRef?.trim() || `DEMO-${Math.floor(1000 + Math.random() * 8999)}`
      let nw: World = { ...w, orders: w.orders.map((x) => (x.id === o.id ? { ...x, state: 'enviada' as const, shipRef: ref, updatedAt: ctx.now } : x)) }
      const c = nw.conversations.find((x) => x.businessId === o.businessId && x.itemId === o.itemId)
      if (c) nw = addMsg(nw, c.id, sys(ctx, `Envío registrado · Ref. ${ref}`, `Shipment registered · Ref. ${ref}`))
      return { ...nw, notices: [note(ctx, 'emprendedor', `${o.seller} registró el envío de tu pedido.`, `${o.seller} shipped your order.`, c ? `/app/mensajes?c=${c.id}` : '/app/mensajes', undefined, ownerOf(w, o.businessId)), ...nw.notices] }
    }

    case 'confirmReceipt': {
      const o = order(w, a.orderId)
      const b = biz(w, o.businessId)
      owns(actor, b)
      // Se libera exactamente una vez y solo después del envío.
      if (o.state !== 'enviada') fail('estado', o.state === 'liberada' ? 'El pago ya fue liberado' : 'Aún no se registró el envío')
      let nw: World = { ...w, orders: w.orders.map((x) => (x.id === o.id ? { ...x, state: 'liberada' as const, releaseSig: a.signature ?? `demo-release-${ctx.id()}`, updatedAt: ctx.now } : x)) }
      nw = mapBiz(nw, b.id, (x) => ({ ...setItem(x, o.itemId, { state: 'adquirido' as ItemState }), vault: { ...x.vault, reservedMinor: x.vault.reservedMinor - o.amountMinor, spentMinor: x.vault.spentMinor + o.amountMinor } }))
      const c = nw.conversations.find((x) => x.businessId === o.businessId && x.itemId === o.itemId)
      if (c) nw = addMsg(nw, c.id, sys(ctx, `Recepción confirmada. Pago liberado: ${usd(o.amountMinor)}.`, `Delivery confirmed. Payment released: ${usd(o.amountMinor)}.`))
      return { ...nw, notices: [note(ctx, 'proveedor', `Pago liberado: ${usd(o.amountMinor)}.`, `Payment released: ${usd(o.amountMinor)}.`, '/proveedor/pedidos', o.seller), ...nw.notices] }
    }

    case 'cancelOrder': {
      const o = order(w, a.orderId)
      const b = biz(w, o.businessId)
      owns(actor, b)
      // Regla del escrow: el comprador cancela solo antes del envío; el dinero vuelve a la bóveda.
      if (o.state !== 'financiada') fail('estado', 'Solo se cancela antes del envío')
      let nw: World = { ...w, orders: w.orders.map((x) => (x.id === o.id ? { ...x, state: 'cancelada' as const, updatedAt: ctx.now } : x)) }
      nw = mapBiz(nw, b.id, (x) => ({ ...setItem(x, o.itemId, { state: 'ahorrando' as ItemState, orderId: undefined }), vault: { ...x.vault, reservedMinor: x.vault.reservedMinor - o.amountMinor, availableMinor: x.vault.availableMinor + o.amountMinor } }))
      return { ...nw, notices: [note(ctx, 'proveedor', 'Un pedido fue cancelado antes del envío.', 'An order was cancelled before shipping.', '/proveedor/pedidos', o.seller), ...nw.notices] }
    }

    case 'addProduct': {
      if (actor.role !== 'proveedor') fail('rol', 'Solo un proveedor publica productos')
      int(a.priceMinor, 'Precio')
      const title = a.title.trim()
      if (title.length < 3) fail('titulo', 'Nombre de producto muy corto')
      const target = w.businesses.flatMap((b) => b.items).find((i) => a.itemHint && i.name.es.toLowerCase().includes(a.itemHint.toLowerCase()))
      return { ...w, offers: [{ id: ctx.id(), itemId: target?.id ?? '', source: 'savia', title: { es: title, en: title }, seller: actor.supplierName ?? 'Proveedor', priceMinor: a.priceMinor, currency: 'USD', location: a.location, availability: { es: a.stock, en: a.stock }, observedAt: ctx.now }, ...w.offers] }
    }

    case 'registerPurchase': {
      int(a.amountMinor, 'Compra externa')
      const b = biz(w, a.businessId)
      owns(actor, b)
      const it = b.items.find((i) => i.id === a.itemId) ?? fail('no_encontrado', 'Objeto inexistente')
      if (it.state === 'adquirido' || it.state === 'en_camino') fail('estado', 'Este objeto ya tiene una compra')
      // Compra fuera de Savia: se registra con su monto real, sin tocar la bóveda ni fingir verificación on-chain.
      return mapBiz(w, b.id, (x) => setItem(x, it.id, { state: 'registrado' as ItemState, externalMinor: a.amountMinor }))
    }

    case 'chooseOffer': {
      const b = biz(w, a.businessId)
      owns(actor, b)
      if (!w.offers.some((o) => o.id === a.offerId)) fail('no_encontrado', 'Oferta inexistente')
      return mapBiz(w, b.id, (x) => setItem(x, a.itemId, { chosenOfferId: a.offerId }))
    }

    case 'readNotices':
      return { ...w, notices: w.notices.map((n) => (noticeVisible(n, actor) ? { ...n, read: true } : n)) }

    case 'readConversation':
      party(actor, w, conv(w, a.conversationId))
      return { ...w, conversations: w.conversations.map((c: Conversation) => (c.id !== a.conversationId ? c : actor.role === 'emprendedor' ? { ...c, unread: 0 } : { ...c, unreadProv: 0 })) }
  }
}

/**
 * Lo que cada rol puede ver. El proveedor nunca recibe saldos, bóvedas ni negocios ajenos a sus
 * pedidos y conversaciones: solo nombre, ciudad y los objetos implicados.
 */
export function viewFor(w: World, actor: Actor): World {
  if (actor.role === 'emprendedor') {
    const mine = new Set(w.businesses.filter((b) => !b.ownerId || b.ownerId === actor.userId).map((b) => b.id))
    return {
      businesses: w.businesses.filter((b) => mine.has(b.id)),
      orders: w.orders.filter((o) => mine.has(o.businessId)),
      // Catálogo de proveedores de Savia para todos; resultados de investigación solo para su dueño.
      offers: w.offers.filter((o) => o.source === 'savia' || w.businesses.some((b) => mine.has(b.id) && b.items.some((i) => i.id === o.itemId))),
      conversations: w.conversations.filter((c) => mine.has(c.businessId)),
      notices: w.notices.filter((n) => noticeVisible(n, actor)),
      opportunities: w.opportunities.filter((o) => !o.businessId || mine.has(o.businessId)),
    }
  }
  const seller = actor.supplierName
  // Del lado del proveedor, el contador de no leídos es el suyo.
  const conversations = w.conversations.filter((c) => !seller || c.with === seller).map((c) => ({ ...c, unread: c.unreadProv ?? 0 }))
  const orders = w.orders.filter((o) => !seller || o.seller === seller)
  const related = new Set([...conversations.map((c) => c.businessId), ...orders.map((o) => o.businessId)])
  const empty = { depositedMinor: 0, withdrawnMinor: 0, availableMinor: 0, reservedMinor: 0, spentMinor: 0 }
  return {
    businesses: w.businesses.filter((b) => related.has(b.id)).map((b) => ({ ...b, ownerId: undefined, vault: empty, goalMinor: 0 })),
    orders,
    offers: w.offers.filter((o) => o.source === 'savia' && (!seller || o.seller === seller)),
    conversations,
    notices: w.notices.filter((n) => noticeVisible(n, actor)),
    opportunities: w.opportunities,
  }
}
