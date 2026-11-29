import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { motion } from 'motion/react'
import { ArrowRight, Check, Leaf, Lock, MapPin, MessageCircle, Plus, QrCode, Send, ShieldCheck, Truck, Unlock, Users } from 'lucide-react'
import { QrButton } from '../components/AppHeader'
import { useDemo } from '../data/store'
import { useL } from '../i18n'
import { date, money, shortSig } from '../lib/format'
import { SELLER_DEMO } from '../data/mock'
import { EmptyBasket, EmptyTea, Hanko, MarketStall } from '../components/illustrations'
import ProductImage, { ProductStudioHost } from '../components/ProductImage'
import { OfferDialog, ProductDialog, ShipDialog } from '../components/ActionDialogs'
import { productKeyFor } from '../data/productImages'
import { solanaEnabled } from '../data/solana'
import { useReducedMotion } from '../lib/hooks'
import type { Opportunity, Order } from '../data/types'

/*
  Portal del proveedor: la misma identidad que el lado del emprendedor (banda de madera, sellos,
  renders propios) con un tono comercial. Ve necesidades compartidas y sus pedidos; nunca saldos,
  ahorro ni datos personales de los negocios.
*/

const TONES = ['#efe2cf', '#e8dccb', '#eadfd2', '#e4dccd']

function Band({ eyebrow, title, lead, side }: { eyebrow: string; title: string; lead?: string; side?: ReactNode }) {
  return (
    <section className="band page-band">
      <div className="band-inner prov-band">
        <div className="min-w-0">
          <p className="eyebrow eyebrow-oro">{eyebrow}</p>
          <h1 className="mt-2 text-[clamp(1.9rem,3.6vw,2.8rem)] font-bold leading-tight">{title}</h1>
          {lead && <p className="mt-2 max-w-xl text-[#e7dccb]">{lead}</p>}
        </div>
        {side}
      </div>
    </section>
  )
}

function Empty({ title, text, tea }: { title: string; text: string; tea?: boolean }) {
  return (
    <div className="empty">
      {tea ? <EmptyTea className="w-48" /> : <EmptyBasket className="w-44" />}
      <p className="mt-3 font-display text-xl">{title}</p>
      <p className="text-sm text-[var(--color-texto-2)]">{text}</p>
    </div>
  )
}

const rise = (reduced: boolean, i = 0) => (reduced ? {} : { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.35, delay: Math.min(i, 6) * 0.05, ease: [0.22, 0.8, 0.25, 1] as const } })

export function SupplierHome() {
  const { t } = useTranslation()
  const L = useL()
  const orders = useDemo((s) => s.orders)
  const opportunities = useDemo((s) => s.opportunities)
  const products = useDemo((s) => s.offers)
  const me = useDemo((s) => s.me)
  const shop = me?.supplierName ?? SELLER_DEMO
  const released = orders.filter((o) => o.state === 'liberada').reduce((a, o) => a + o.amountMinor, 0)
  const held = orders.filter((o) => o.state === 'financiada' || o.state === 'enviada').reduce((a, o) => a + o.amountMinor, 0)
  const active = orders.filter((o) => o.state === 'financiada' || o.state === 'enviada')
  const toShip = orders.filter((o) => o.state === 'financiada').length
  const open = opportunities.filter((o) => !o.offered)
  const next = toShip
    ? { text: t('prov.siguienteEnviar', { n: toShip }), to: '/proveedor/pedidos', cta: t('prov.irPedidos'), Icon: Truck }
    : open.length
      ? { text: t('prov.siguienteOfertar', { n: open.length }), to: '/proveedor/oportunidades', cta: t('prov.irOportunidades'), Icon: Send }
      : products.length === 0
        ? { text: t('prov.siguientePublicar'), to: '/proveedor/productos', cta: t('prov.nuevoProducto'), Icon: Plus }
        : { text: t('prov.siguienteCalma'), to: '/proveedor/mensajes', cta: t('nav.prov.mensajes'), Icon: MessageCircle }

  return (
    <>
      <ProductStudioHost />
      <Band
        eyebrow={me ? t('nav.rolProv') : t('market.provDemo')}
        title={t('prov.hola', { nombre: shop })}
        lead={me ? undefined : t('market.provEspecialidad')}
        side={<div className="prov-band-side"><MarketStall className="prov-stall" accent="#b5462e" /><Hanko name={shop} color="#e3b46a" size={64} /></div>}
      />
      <section className="prov-next" aria-labelledby="sig-t">
        <span className="prov-next-ico" aria-hidden><next.Icon size={20} /></span>
        <div className="min-w-0">
          <p id="sig-t" className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--color-acento-texto)]">{t('prov.siguiente')}</p>
          <p className="mt-0.5 font-display text-xl font-bold leading-snug">{next.text}</p>
        </div>
        <Link to={next.to} className="btn btn-tinta ml-auto">{next.cta} <ArrowRight size={16} aria-hidden /></Link>
      </section>
      <dl className="kpis mt-6">
        <div className="kpi"><dt>{t('prov.disponibles')}</dt><dd className="tabular">{money(released)}</dd><p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--color-texto-2)]"><Unlock size={12} aria-hidden /> {t('prov.pasos.liberado')}</p></div>
        <div className="kpi"><dt>{t('prov.pendientes')}</dt><dd className="tabular">{money(held)}</dd><p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--color-texto-2)]"><Lock size={12} aria-hidden /> Escrow · {solanaEnabled() ? 'Devnet' : t('tx.simulada')}</p></div>
        <div className="kpi"><dt>{t('prov.pedidosActivos')}</dt><dd className="tabular">{active.length}</dd></div>
      </dl>
      <section className="qr-strip mt-6" aria-labelledby="qr-franja-t">
        <span className="prov-next-ico" aria-hidden><QrCode size={20} /></span>
        <div className="min-w-0">
          <p id="qr-franja-t" className="font-display text-lg font-bold leading-snug">{t('qr.franjaT')}</p>
          <p className="mt-0.5 text-sm text-[var(--color-texto-2)]">{t('qr.franjaP')}</p>
        </div>
        <QrButton mode="cobrar" className="btn btn-primario ml-auto" />
      </section>
      <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-2">
        <section>
          <div className="mb-3 flex items-end justify-between gap-3">
            <h2 className="font-display text-xl font-bold">{t('prov.oportunidadesT')}</h2>
            <Link to="/proveedor/oportunidades" className="text-sm underline-offset-2 hover:underline">{t('comun.ver')}</Link>
          </div>
          {opportunities.length === 0 ? <Empty title={t('prov.sinOportunidadesT')} text={t('prov.sinOportunidades')} tea /> : (
            <ul className="space-y-3">
              {opportunities.slice(0, 3).map((o, i) => (
                <li key={o.id} className="opp-mini">
                  <ProductImage k={productKeyFor(o.need.es)} tone={TONES[i % 4]} caption={false} className="opp-mini-img" />
                  <div className="min-w-0 flex-1"><strong className="block truncate">{L(o.need)}</strong><span className="text-sm text-[var(--color-texto-2)]">{L(o.milestone)} · {o.region}</span></div>
                  {o.offered ? <span className="order-chip is-enviada">{t('prov.ofertado')}</span> : <span className="order-chip">{t('prov.solicitudes', { n: o.requests })}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <div className="mb-3 flex items-end justify-between gap-3">
            <h2 className="font-display text-xl font-bold">{t('prov.pedidosT')}</h2>
            <Link to="/proveedor/pedidos" className="text-sm underline-offset-2 hover:underline">{t('comun.ver')}</Link>
          </div>
          <OrdersList compact />
        </section>
      </div>
    </>
  )
}

export function SupplierProducts() {
  const { t } = useTranslation()
  const L = useL()
  const reduced = useReducedMotion()
  const offers = useDemo((s) => s.offers)
  const addProduct = useDemo((s) => s.addProduct)
  const [open, setOpen] = useState(false)
  return (
    <>
      <ProductStudioHost />
      <Band eyebrow={t('prov.productosEyebrow')} title={t('prov.productosT')} lead={t('prov.productosP')}
        side={<button type="button" className="btn btn-primario" onClick={() => setOpen(true)}><Plus size={16} aria-hidden />{t('prov.nuevoProducto')}</button>} />
      {offers.length === 0 ? <Empty title={t('prov.sinProductosT')} text={t('prov.sinProductos')} /> : (
        <ul className="prov-products">
          {offers.map((o, i) => (
            <motion.li key={o.id} className="prov-product" {...rise(reduced, i)}>
              <ProductImage k={productKeyFor(o.title.es)} tone={TONES[i % 4]} />
              <div className="p-5">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[var(--color-acento-texto)]"><Leaf size={13} aria-hidden /> {t('prov.publicadoEn')}</p>
                <h3 className="mt-1 font-display text-lg font-bold leading-snug">{L(o.title)}</h3>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-[var(--color-texto-2)]"><MapPin size={13} aria-hidden /> {o.location ?? '—'}</p>
                <div className="mt-4 flex items-end justify-between gap-2">
                  <span className="text-2xl font-bold tabular">{o.priceMinor === null ? '—' : money(o.priceMinor, o.currency)}</span>
                  <span className="text-sm text-[var(--color-texto-2)]">{t('prov.stock')}: {o.availability ? L(o.availability) : '—'}</span>
                </div>
                <p className="mt-3 flex items-center gap-2 text-xs text-[var(--color-texto-2)]"><ShieldCheck size={14} aria-hidden className="text-[var(--color-confirmado)]" /> {t('market.protegido')} · <span className="demo-tag">{t('comun.demo')}</span></p>
              </div>
            </motion.li>
          ))}
          <li>
            <button type="button" className="prov-product prov-product-new" onClick={() => setOpen(true)}>
              <Plus size={28} aria-hidden />
              <strong className="mt-3 font-display text-lg">{t('prov.nuevoProducto')}</strong>
              <span className="text-sm text-[var(--color-texto-2)]">{t('prov.productosP')}</span>
            </button>
          </li>
        </ul>
      )}
      <ProductDialog open={open} onClose={() => setOpen(false)} onSave={(p) => void addProduct(p)} />
    </>
  )
}

export function SupplierOpportunities() {
  const { t } = useTranslation()
  const L = useL()
  const reduced = useReducedMotion()
  const opportunities = useDemo((s) => s.opportunities)
  const conversations = useDemo((s) => s.conversations)
  const sendOffer = useDemo((s) => s.sendOffer)
  const [target, setTarget] = useState<Opportunity | null>(null)
  const convFor = (o: Opportunity) => conversations.find((c) => c.businessId === o.businessId && c.itemId === o.itemId)
  return (
    <>
      <ProductStudioHost />
      <Band eyebrow={t('prov.oportunidadesEyebrow')} title={t('prov.oportunidadesT')} lead={t('prov.oportunidadesP')} />
      <p className="note mb-6"><Lock size={16} aria-hidden className="shrink-0" /> {t('prov.privacidad')}</p>
      {opportunities.length === 0 ? <Empty title={t('prov.sinOportunidadesT')} text={t('prov.sinOportunidades')} tea /> : (
        <ul className="opp-grid">
          {opportunities.map((o, i) => {
            const c = convFor(o)
            return (
              <motion.li key={o.id} className={`opp-card ${o.offered ? 'is-done' : ''}`} {...rise(reduced, i)}>
                <ProductImage k={productKeyFor(o.need.es)} tone={TONES[i % 4]} caption={false} className="opp-img" />
                <div className="opp-body">
                  <p className="text-xs font-mono tracking-[0.14em] text-[var(--color-acento-texto)]">{L(o.category)}</p>
                  <h3 className="mt-1 font-display text-xl font-bold leading-snug">{L(o.need)} <span className="text-base font-normal text-[var(--color-texto-2)]">×{o.quantity}</span></h3>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-[var(--color-texto-2)]"><MapPin size={13} aria-hidden /> {o.region} · {L(o.milestone)}</p>
                  <p className="mt-2 inline-flex items-center gap-1.5 text-sm"><Users size={14} aria-hidden /> {t('prov.solicitudes', { n: o.requests })}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {!o.offered && o.businessId && <button type="button" className="btn btn-primario !min-h-[40px] text-sm" onClick={() => setTarget(o)}><Send size={15} aria-hidden />{t('prov.ofertar')}</button>}
                    {o.offered && <span className="offer-state is-aceptada inline-flex items-center gap-1.5"><Check size={14} aria-hidden />{t('prov.ofertado')}</span>}
                    {c && <Link to={`/proveedor/mensajes?c=${c.id}`} className="btn btn-sereno !min-h-[40px] text-sm"><MessageCircle size={15} aria-hidden />{t('prov.verConversacion')}</Link>}
                  </div>
                </div>
              </motion.li>
            )
          })}
        </ul>
      )}
      <OfferDialog open={!!target} onClose={() => setTarget(null)} need={target ? L(target.need) : ''} onSend={(p, s, d) => { if (target) void sendOffer(target.id, p, s, d) }} />
    </>
  )
}

const TRACK = ['pagado', 'enviado', 'liberado'] as const
const trackStep = (o: Order) => (o.state === 'liberada' ? 3 : o.state === 'enviada' ? 2 : o.state === 'financiada' ? 1 : 0)

function OrdersList({ compact }: { compact?: boolean }) {
  const { t } = useTranslation()
  const L = useL()
  const reduced = useReducedMotion()
  const orders = useDemo((s) => s.orders)
  const businesses = useDemo((s) => s.businesses)
  const conversations = useDemo((s) => s.conversations)
  const markShipped = useDemo((s) => s.markShipped)
  const [ship, setShip] = useState<Order | null>(null)
  const sorted = [...orders].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const list = compact ? sorted.slice(0, 3) : sorted
  if (list.length === 0) return <Empty title={t('prov.sinPedidosT')} text={t('prov.sinPedidos')} />
  return (
    <>
      <ul className={compact ? 'space-y-3' : 'order-grid'}>
        {list.map((o, i) => {
          const b = businesses.find((x) => x.id === o.businessId)
          const it = b?.items.find((x) => x.id === o.itemId)
          const step = trackStep(o)
          const c = conversations.find((x) => x.businessId === o.businessId && x.itemId === o.itemId)
          return (
            <motion.li key={o.id} className={`order-card is-${o.state} ${compact ? 'is-compact' : ''}`} {...rise(reduced, i)}>
              <ProductImage k={productKeyFor(it?.name.es ?? o.itemId)} tone={TONES[i % 4]} caption={false} className="order-card-img" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <strong className="block truncate font-display text-lg">{it ? L(it.name) : o.itemId}</strong>
                    <span className="text-sm text-[var(--color-texto-2)]">{t('prov.para', { negocio: b?.name ?? '—' })} · {date(o.updatedAt)}</span>
                  </div>
                  <span className="text-xl font-bold tabular">{money(o.amountMinor)}</span>
                </div>
                {['financiada', 'enviada', 'liberada'].includes(o.state) ? (
                  <ol className="mini-track" aria-label={t('chat.seguimiento')}>
                    {TRACK.map((s, k) => <li key={s} className={k < step ? 'is-done' : ''}><span aria-hidden>{k < step ? <Check size={11} /> : k + 1}</span>{t(`prov.pasos.${s}`)}</li>)}
                  </ol>
                ) : <p className="mt-2"><span className={`order-chip is-${o.state}`}>{t(`prov.estadosPedido.${o.state}`)}</span></p>}
                {!compact && (
                  <p className="mt-2 space-x-3 font-mono text-[11px] text-[var(--color-texto-2)]">
                    {o.shipRef && <span>{t('prov.refEnvio', { ref: o.shipRef })}</span>}
                    {o.fundSig && <span>{t('prov.firmaPago')}: {o.fundSig.startsWith('demo') ? t('tx.simulada') : `${shortSig(o.fundSig)} · Devnet`}</span>}
                    {o.releaseSig && <span>{t('prov.firmaLiberacion')}: {o.releaseSig.startsWith('demo') ? t('tx.simulada') : `${shortSig(o.releaseSig)} · Devnet`}</span>}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {o.state === 'financiada' && <button type="button" className="btn btn-primario !min-h-[38px] text-sm" onClick={() => setShip(o)}><Truck size={15} aria-hidden />{t('prov.marcarEnviado')}</button>}
                  {!compact && c && <Link to={`/proveedor/mensajes?c=${c.id}`} className="btn btn-sereno !min-h-[38px] text-sm"><MessageCircle size={15} aria-hidden />{t('prov.verConversacion')}</Link>}
                </div>
              </div>
            </motion.li>
          )
        })}
      </ul>
      <ShipDialog open={!!ship} onClose={() => setShip(null)} onShip={(ref) => { if (ship) void markShipped(ship.id, ref || undefined) }} />
    </>
  )
}

export function SupplierOrders() {
  const { t } = useTranslation()
  return (
    <>
      <ProductStudioHost />
      <Band eyebrow={t('prov.pedidosEyebrow')} title={t('prov.pedidosT')} lead={t('prov.pedidosP')} />
      <OrdersList />
    </>
  )
}
