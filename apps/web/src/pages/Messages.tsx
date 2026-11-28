import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, Ban, Check, Lock, PackageCheck, Repeat2, Send, ShieldCheck, Truck, Unlock, X } from 'lucide-react'
import { useDemo } from '../data/store'
import { useL } from '../i18n'
import { date, money, shortSig, time } from '../lib/format'
import { Dialog } from '../components/ui'
import { CounterDialog, ShipDialog } from '../components/ActionDialogs'
import { EmptyTea, Hanko } from '../components/illustrations'
import ProductImage from '../components/ProductImage'
import { explorerTx } from '../data/solana'
import { productKeyFor } from '../data/productImages'
import { useReducedMotion } from '../lib/hooks'
import type { Conversation, Order } from '../data/types'

/*
  Mensajes: conversaciones humanas ligadas a una necesidad del plan. Cada proveedor tiene su sello;
  las ofertas se responden dentro del hilo; a la derecha, el pedido y el estado del dinero
  protegido (escrow) con sus pasos reales. El proveedor ve la misma conversación desde su lado.
*/

const STEPS = ['oferta', 'pagado', 'enviado', 'recibido', 'liberado'] as const

function stepOf(order: Order | undefined, accepted: boolean) {
  if (!order) return accepted ? 1 : 0
  if (order.state === 'financiada') return 2
  if (order.state === 'enviada') return 3
  if (order.state === 'liberada') return 5
  return 1
}

export default function Messages({ supplier = false }: { supplier?: boolean }) {
  const { t } = useTranslation()
  const L = useL()
  const reduced = useReducedMotion()
  const [params, setParams] = useSearchParams()
  const nav = useNavigate()
  const conversations = useDemo((s) => s.conversations)
  const orders = useDemo((s) => s.orders)
  const businesses = useDemo((s) => s.businesses)
  const tx = useDemo((s) => s.tx)
  const { readConversation, sendMessage, answerOffer, counterOffer, fundEscrow, confirmReceipt, cancelOrder, markShipped } = useDemo()
  const active = params.get('c') ?? (window.matchMedia('(min-width: 900px)').matches ? conversations[0]?.id : null)
  const conv = conversations.find((c) => c.id === active)
  const [text, setText] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [cancel, setCancel] = useState(false)
  const [ship, setShip] = useState(false)
  const [counter, setCounter] = useState<number | null>(null)
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => { if (conv?.unread) readConversation(conv.id) }, [conv, readConversation])
  // Desplaza solo la conversación, nunca la página.
  useEffect(() => { const b = end.current?.parentElement; if (b) b.scrollTop = b.scrollHeight }, [conv?.messages.length, active])

  const mine = (from: string) => (supplier ? from === 'otro' : from === 'yo')
  const other = (c: Conversation) => (supplier ? businesses.find((b) => b.id === c.businessId)?.name ?? '' : c.with)
  const busy = !!tx && tx.status !== 'confirmada'

  const biz = conv && businesses.find((b) => b.id === conv.businessId)
  const item = conv && biz?.items.find((i) => i.id === conv.itemId)
  // Un pedido cancelado no cuenta: el objeto vuelve a poder pagarse.
  const order = conv && orders.filter((o) => o.businessId === conv.businessId && o.itemId === conv.itemId && o.state !== 'cancelada').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
  const offerMsg = conv && [...conv.messages].reverse().find((m) => m.offer)
  const accepted = offerMsg?.offer?.state === 'aceptada'
  const total = offerMsg?.offer ? offerMsg.offer.priceMinor + offerMsg.offer.shippingMinor : 0
  const step = stepOf(order, accepted)
  const simulated = !!order?.fundSig?.startsWith('demo')
  const slide = reduced ? {} : { initial: { opacity: 0, y: 12, scale: 0.98 }, animate: { opacity: 1, y: 0, scale: 1 }, transition: { duration: 0.35, ease: [0.22, 0.8, 0.25, 1] as const } }

  return (
    <main id="contenido" className="page page-chat">
      <div className={`chat3 ${conv ? 'has-conv' : ''}`}>
        {/* Conversaciones */}
        <aside className="chat-list" aria-label={t('chat.titulo')}>
          <div className="chat-list-head">
            <h1 className="text-2xl font-bold">{t('chat.titulo')}</h1>
          </div>
          <ul>
            {conversations.map((c) => {
              const last = c.messages[c.messages.length - 1]
              return (
                <li key={c.id}>
                  <button type="button" className={`conv ${c.id === active ? 'is-on' : ''}`} aria-current={c.id === active ? 'true' : undefined} onClick={() => setParams({ c: c.id })}>
                    <Hanko name={other(c)} color={supplier ? '#3f5678' : '#b5462e'} size={40} />
                    <span className="min-w-0 flex-1 text-left">
                      <span className="flex justify-between gap-2"><strong className="truncate text-sm">{other(c)}</strong><span className="shrink-0 text-xs opacity-70">{time(last.at)}</span></span>
                      <span className="block truncate text-sm text-[var(--color-texto-2)]">{L(c.topic)}</span>
                    </span>
                    {c.unread > 0 && <span className="unread-dot" aria-label={`${c.unread}`} />}
                  </button>
                </li>
              )
            })}
          </ul>
        </aside>

        {/* Hilo */}
        <section className="chat-thread" aria-label={conv ? L(conv.topic) : t('chat.vacio')}>
          {!conv ? (
            <div className="empty m-auto">
              <EmptyTea className="w-52" />
              <p className="mt-3 font-display text-xl">{t('chat.vacioT')}</p>
              <p className="text-sm text-[var(--color-texto-2)]">{t('chat.vacio')}</p>
            </div>
          ) : (
            <>
              <header className="chat-head">
                <button type="button" className="icon-btn only-mobile" aria-label={t('comun.volver')} onClick={() => setParams({})}><ArrowLeft size={18} aria-hidden /></button>
                <Hanko name={other(conv)} color={supplier ? '#3f5678' : '#b5462e'} size={44} />
                <div className="min-w-0">
                  <strong className="block truncate font-display text-lg">{other(conv)}</strong>
                  <span className="block truncate text-sm text-[var(--color-texto-2)]">{supplier ? L(conv.topic) : `${t('chat.responde')} · ${t('market.provDemo')}`}</span>
                </div>
              </header>
              <div className="chat-body" aria-live="polite">
                {conv.messages.map((m) => {
                  if (m.event) return <motion.p key={m.id} className="chat-event" {...slide}><ShieldCheck size={14} aria-hidden /> {L(m.event)} <span className="opacity-60">· {time(m.at)}</span></motion.p>
                  if (m.offer) {
                    const o = m.offer
                    return (
                      <motion.div key={m.id} className={`bubble-row ${mine(m.from) ? 'is-mine' : ''}`} {...slide}>
                        <article className={`offer-ticket is-${o.state}`}>
                          <div className="offer-ticket-img"><ProductImage k={productKeyFor(o.title.es)} caption={false} /></div>
                          <div className="offer-ticket-body">
                            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--color-acento-texto)]">{t('chat.oferta')}</p>
                            <h3 className="font-display text-lg font-bold leading-snug">{L(o.title)}</h3>
                            <p className="mt-1 text-2xl font-bold tabular">{money(o.priceMinor + o.shippingMinor)}</p>
                            <p className="text-xs text-[var(--color-texto-2)] tabular">{money(o.priceMinor)} + {money(o.shippingMinor)} {t('chat.envio').toLowerCase()} · {t('chat.plazo', { d: o.days })} · {t('chat.vence', { fecha: date(o.validUntil) })}</p>
                            {o.state === 'enviada' && !mine(m.from) ? (
                              <div className="mt-3 flex flex-wrap gap-2">
                                <button type="button" className="btn btn-tinta !min-h-[38px] text-sm" onClick={() => answerOffer(conv.id, m.id, true)}><Check size={15} aria-hidden />{t('chat.aceptar')}</button>
                                <button type="button" className="btn btn-sereno !min-h-[38px] text-sm" onClick={() => setCounter(o.priceMinor)}><Repeat2 size={15} aria-hidden />{t('chat.negociar')}</button>
                                <button type="button" className="btn !min-h-[38px] text-sm hover:underline" onClick={() => answerOffer(conv.id, m.id, false)}><X size={14} aria-hidden />{t('chat.rechazar')}</button>
                              </div>
                            ) : (
                              <p className={`mt-3 offer-state is-${o.state}`}>{o.state === 'aceptada' ? t('chat.aceptada') : o.state === 'rechazada' ? t('chat.rechazada') : t('chat.pendiente')}</p>
                            )}
                          </div>
                          {o.state === 'aceptada' && <span className="ticket-stamp" aria-hidden>{t('chat.aceptada')}</span>}
                        </article>
                      </motion.div>
                    )
                  }
                  return (
                    <motion.div key={m.id} className={`bubble-row ${mine(m.from) ? 'is-mine' : ''}`} {...slide}>
                      <p className="bubble">{m.text && L(m.text)}<span className="bubble-time">{time(m.at)}</span></p>
                    </motion.div>
                  )
                })}
                <div ref={end} />
              </div>
              <form className="chat-form" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { sendMessage(conv.id, text.trim()); setText('') } }}>
                <label htmlFor="msg" className="sr-only">{t('chat.escribir')}</label>
                <input id="msg" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('chat.escribir')} autoComplete="off" />
                <button type="submit" className="btn btn-primario !px-4" aria-label={t('chat.enviar')} disabled={!text.trim()}><Send size={17} aria-hidden /></button>
              </form>
            </>
          )}
        </section>

        {/* Pedido y dinero protegido */}
        {conv && item && (
          <aside className="chat-order" aria-label={t('chat.pedidoT')}>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--color-acento-texto)]">{t('chat.resumen')}</p>
            <div className="order-head">
              <ProductImage k={productKeyFor(item.name.es)} caption={false} className="order-thumb" />
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold leading-snug">{L(item.name)}</h2>
                <p className="text-xs text-[var(--color-texto-2)]">{biz?.name}</p>
              </div>
            </div>
            <div className="order-total">
              <span className="font-display text-3xl font-bold tabular">{money(order?.amountMinor ?? total)}</span>
              <span className={`protect-chip ${order ? 'is-on' : ''}`}><ShieldCheck size={13} aria-hidden />{t('chat.pagoProtegido')}</span>
            </div>

            <ol className="track" aria-label={t('chat.seguimiento')}>
              {STEPS.map((s, i) => (
                <li key={s} className={i < step ? 'is-done' : i === step ? 'is-now' : ''}>
                  <span className="track-dot" aria-hidden>{i < step ? <Check size={12} /> : i + 1}</span>
                  <span className="min-w-0">
                    <span className="block">{t(`chat.pasos.${s}`)}</span>
                    {i === step && <span className="block text-xs font-normal text-[var(--color-texto-2)]">{t(`chat.pasosD.${s}`)}</span>}
                  </span>
                </li>
              ))}
            </ol>

            <AnimatePresence mode="wait">
              <motion.div key={`${order?.state}-${accepted}`} className={`escrow-card ${order?.state === 'liberada' ? 'is-released' : order ? 'is-held' : ''}`} {...slide}>
                <div className="flex items-center gap-2">
                  <span className="lock-ico" aria-hidden>{order?.state === 'liberada' ? <Unlock size={18} /> : <Lock size={18} />}</span>
                  <strong className="text-sm">{order?.state === 'liberada' ? t('chat.escrowLiberado') : order ? t('chat.escrowRetenido') : t('chat.escrowAun')}</strong>
                </div>
                <p className="mt-2 font-display text-3xl font-bold tabular">{money(order?.amountMinor ?? total)}</p>
                <p className="mt-1 text-xs opacity-80">{order ? (supplier ? t('chat.escrowProv') : simulated ? t('chat.escrowPDemo') : t('chat.escrowP')) : supplier ? t('chat.escrowAntesProv') : t('chat.escrowAntes')}</p>
                {order?.fundSig && <p className="mt-2 font-mono text-[11px] opacity-70">{simulated ? t('tx.simulada') : <a href={explorerTx(order.fundSig)} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{shortSig(order.fundSig)} · Devnet</a>}</p>}
                {!supplier && accepted && !order && (
                  <button type="button" className="btn btn-primario mt-4 w-full" disabled={busy || !biz || !item} onClick={() => biz && item && fundEscrow(biz.id, item.id, total, conv.with)}><ShieldCheck size={16} aria-hidden />{t('chat.pagarProtegido')}</button>
                )}
                {!supplier && order?.state === 'enviada' && (
                  <button type="button" className="btn btn-primario mt-4 w-full" disabled={busy} onClick={() => setConfirm(true)}><PackageCheck size={16} aria-hidden />{t('negocio.accion.confirmar')}</button>
                )}
                {!supplier && order?.state === 'liberada' && biz && (
                  <a className="btn btn-tinta mt-4 w-full" href={`/app/negocios/${biz.id}?ver=${item.asset ?? ''}`} onClick={(e) => { e.preventDefault(); nav(`/app/negocios/${biz.id}?ver=${item.asset ?? ''}`) }}>{t('llegada.ver')}</a>
                )}
                {!supplier && order?.state === 'financiada' && (
                  <button type="button" className="btn btn-sereno mt-4 w-full" disabled={busy} onClick={() => setCancel(true)}><Ban size={16} aria-hidden />{t('acciones.cancelarPedido')}</button>
                )}
                {supplier && order?.state === 'financiada' && (
                  <button type="button" className="btn btn-primario mt-4 w-full" onClick={() => setShip(true)}><Truck size={16} aria-hidden />{t('prov.marcarEnviado')}</button>
                )}
              </motion.div>
            </AnimatePresence>
            {order?.shipRef && <p className="mt-3 flex items-center gap-2 text-sm text-[var(--color-texto-2)]"><Truck size={15} aria-hidden /> {t('negocio.envio', { ref: order.shipRef })}</p>}
          </aside>
        )}
      </div>

      <CounterDialog open={counter !== null} onClose={() => setCounter(null)} current={counter ?? 0} onSend={(p) => { if (conv) void counterOffer(conv.id, p) }} />
      <ShipDialog open={ship} onClose={() => setShip(false)} onShip={(ref) => { if (order) void markShipped(order.id, ref || undefined) }} />
      <Dialog open={cancel} onClose={() => setCancel(false)} title={t('acciones.cancelarT')}>
        <p>{t('acciones.cancelarP')}</p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row-reverse">
          <button type="button" className="btn btn-tinta flex-1" onClick={() => { setCancel(false); if (order) void cancelOrder(order.id) }}><Ban size={16} aria-hidden />{t('acciones.cancelarSi')}</button>
          <button type="button" className="btn btn-sereno flex-1" onClick={() => setCancel(false)}>{t('comun.volver')}</button>
        </div>
      </Dialog>
      <Dialog open={confirm} onClose={() => setConfirm(false)} title={t('modal.confirmarT')}>
        <p>{item && t('modal.confirmarP', { item: L(item.name).toLowerCase() })}</p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row-reverse">
          <button type="button" className="btn btn-tinta flex-1" onClick={() => { setConfirm(false); if (order) confirmReceipt(order.id) }}><PackageCheck size={16} aria-hidden />{t('modal.confirmarSi')}</button>
          <button type="button" className="btn btn-sereno flex-1" onClick={() => setConfirm(false)}>{t('comun.cancelar')}</button>
        </div>
      </Dialog>
    </main>
  )
}
