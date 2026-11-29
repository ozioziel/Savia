import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, ArrowDownToLine, ArrowUpFromLine, PackageCheck, ShieldCheck, ShoppingBag, Truck } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import ProductImage, { ProductStudioHost } from '../components/ProductImage'
import { Seedling } from '../components/illustrations'
import { productKeyFor } from '../data/productImages'
import { useReducedMotion } from '../lib/hooks'
import { Dialog, Liston, StateChip } from '../components/ui'
import { deriveItems, nextGoal, savedPct, useBusiness, useDemo } from '../data/store'
import { useL } from '../i18n'
import { money, pct, shortSig } from '../lib/format'
import { useScene } from '../scenes/sceneStore'
import { registerLabel } from '../scenes/labels'
import type { AssetKey, Business, PlanItem } from '../data/types'
import { SELLER_DEMO } from '../data/mock'
import { solanaEnabled } from '../data/solana'
import { QrButton } from '../components/AppHeader'

function savedOf(b: Business) {
  return b.vault.depositedMinor - b.vault.withdrawnMinor
}

/** Nudos del listón: el porcentaje acumulado donde termina cada nivel. */
function levelNodes(b: Business) {
  let acc = 0
  return b.levels.slice(0, -1).map((l) => { acc += l.targetMinor; return pct(acc, b.goalMinor) })
}

/* ───────────────────────────── Mundo ───────────────────────────── */

const PLAQUE_ACCENTS = ['#b5462e', '#cda3a0', '#3f5678', '#ad8045', '#5b4430']

export function BusinessesWorld() {
  const { t } = useTranslation()
  const L = useL()
  const businesses = useDemo((s) => s.businesses)
  const setView = useScene((s) => s.setView)
  const hoverId = useScene((s) => s.hoverId)
  const setHover = useScene((s) => s.setHover)
  const nav = useNavigate()
  useEffect(() => { setView('mundo') }, [setView])

  return (
    <div className="world-overlay">
      <div className="world-top">
        <h1 className="text-[2rem] font-bold leading-tight md:text-[2.5rem]">{t('mundo.titulo')}</h1>
        <p className="mt-1 text-sm text-[var(--color-texto-2)]">{t('mundo.pista')}</p>
        {/* El jardín tiene cuatro parcelas: el resto de negocios sigue a un clic. */}
        {businesses.length > 4 && (
          <ul className="more-biz" aria-label={t('mundo.mas')}>
            {businesses.slice(4).map((b) => <li key={b.id}><Link to={`/app/negocios/${b.id}`} className="biz-chip-light">{b.name} <span className="tabular opacity-70">{savedPct(b)} %</span></Link></li>)}
          </ul>
        )}
      </div>
      {/* Placas colgadas sobre cada casa: botones reales; la escena solo les da la posición. */}
      <nav aria-label={t('mundo.lista')} className="plaques">
        {businesses.slice(0, 4).map((b, i) => {
          const p = savedPct(b)
          const items = deriveItems(b)
          const action = items.some((x) => x.state === 'listo') ? t('mundo.accionLista') : items.some((x) => x.state === 'en_camino') ? t('mundo.accionCamino') : null
          return (
            <button
              key={b.id}
              ref={registerLabel(b.id)}
              type="button"
              className={`plaque ${hoverId === b.id ? 'is-hover' : ''}`}
              style={{ ['--acento' as string]: PLAQUE_ACCENTS[i % PLAQUE_ACCENTS.length] }}
              onClick={() => nav(`/app/negocios/${b.id}`)}
              onMouseEnter={() => setHover(b.id)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(b.id)}
              onBlur={() => setHover(null)}
              aria-label={`${t('mundo.entrar', { nombre: b.name })} · ${t('mundo.progreso', { p })}${action ? ` · ${action}` : ''}`}
            >
              <strong>{b.name}</strong>
              <span className="plaque-bar" aria-hidden><i style={{ width: `${p}%` }} /></span>
              <small>{p} % · {L(b.kind)}</small>
              {action && <em className="plaque-action">{action}</em>}
            </button>
          )
        })}
        <button
          ref={registerLabel('nuevo')}
          type="button"
          className={`plaque plaque-nuevo ${hoverId === 'nuevo' ? 'is-hover' : ''}`}
          onClick={() => nav('/app/negocios/nuevo')}
          onMouseEnter={() => setHover('nuevo')}
          onMouseLeave={() => setHover(null)}
        >
          <span className="plaque-plus" aria-hidden>+</span>
          <strong>{t('mundo.nuevoT')}</strong>
          <small>{t('mundo.nuevoS')}</small>
        </button>
      </nav>
    </div>
  )
}

/* ───────────────────────────── Detalle ───────────────────────────── */

type Modal = { kind: 'ahorrar' | 'retirar' } | { kind: 'comprar'; item: PlanItem } | { kind: 'confirmar'; item: PlanItem } | null

export function BusinessDetail() {
  const { id } = useParams()
  const { t } = useTranslation()
  const L = useL()
  const b = useBusiness(id)
  const orders = useDemo((s) => s.orders)
  const offers = useDemo((s) => s.offers)
  const tx = useDemo((s) => s.tx)
  const setView = useScene((s) => s.setView)
  const selected = useScene((s) => s.selected)
  const select = useScene((s) => s.select)
  const [modal, setModal] = useState<Modal>(null)
  const [openLevel, setOpenLevel] = useState<string | null>(null)

  const [params] = useSearchParams()
  const ver = params.get('ver')
  useEffect(() => {
    if (!id) return
    setView('negocio', id)
    // Llegada desde una compra: se selecciona el objeto para verlo materializarse.
    if (ver) useScene.getState().select(ver as AssetKey)
  }, [id, setView, ver])

  const items = useMemo(() => (b ? deriveItems(b) : []), [b])
  if (!b) return <div className="world-overlay"><p className="panel-velo p-6">404</p></div>

  const goal = nextGoal(b)
  const ready = items.find((i) => i.state === 'listo')
  const readyAll = items.filter((i) => i.state === 'listo')
  const sel = selected ? items.find((i) => i.asset === selected) : null
  const busy = !!tx && tx.status !== 'confirmada'

  const actionFor = (it: PlanItem, compact = false) => {
    if (it.state === 'listo') return <button type="button" className="btn btn-primario !min-h-[38px] !px-3 text-sm" disabled={busy} onClick={() => setModal({ kind: 'comprar', item: it })}><ShieldCheck size={15} aria-hidden />{t('negocio.accion.comprar')}</button>
    if (it.state === 'en_camino') return <button type="button" className="btn btn-sereno !min-h-[38px] !px-3 text-sm" disabled={busy} onClick={() => setModal({ kind: 'confirmar', item: it })}><PackageCheck size={15} aria-hidden />{t('negocio.accion.confirmar')}</button>
    if (it.state === 'ahorrando' && !compact) return <Link to={`/app/marketplace?item=${it.id}`} className="btn btn-sereno !min-h-[38px] !px-3 text-sm"><ShoppingBag size={15} aria-hidden />{t('negocio.accion.verOfertas')}</Link>
    return null
  }

  const order = (it: PlanItem) => orders.find((o) => o.id === it.orderId)

  return (
    <div className="world-overlay is-detail">
      <ProductStudioHost />
      {/* Un panel breve: lo justo para decidir. La escena sigue siendo la protagonista. */}
      <section className="detail-panel panel-velo" aria-labelledby="biz-name">
        <Link to="/app/negocios" className="back-link"><ArrowLeft size={15} aria-hidden /> {t('mundo.verTodos')}</Link>
        <h1 id="biz-name" className="mt-2 text-[1.75rem] font-bold leading-tight">{b.name}</h1>

        <p className="mt-4 text-xs uppercase tracking-[0.14em] text-[var(--color-texto-2)]">{t('negocio.disponible')}</p>
        <p className="money-hero tabular">{money(b.vault.availableMinor)}</p>
        <p className="money-sub tabular">{t('negocio.reservado')} {money(b.vault.reservedMinor, 'USD', { compact: true })} · {t('negocio.gastado')} {money(b.vault.spentMinor, 'USD', { compact: true })}</p>

        <div className="mt-4">
          <div className="mb-1.5 flex justify-between text-sm"><span>{t('negocio.ahorrado')}</span><span className="tabular text-[var(--color-texto-2)]">{pct(savedOf(b), b.goalMinor)} % · {money(b.goalMinor, 'USD', { compact: true })}</span></div>
          <Liston value={pct(savedOf(b), b.goalMinor)} nodes={levelNodes(b)} label={t('negocio.ahorrado')} />
        </div>

        <p className="goal-line">
          {ready ? <>{t('negocio.listoComprar', { item: '' }).replace(/\s*\.?$/, '')} <strong>{L(ready.name).toLowerCase()}</strong>.</> : goal ? t('negocio.falta', { monto: money(goal.missingMinor, 'USD', { compact: true }), item: L(goal.item.name).toLowerCase() }) : t('negocio.completo')}
        </p>

        {readyAll.length > 0 && (
          <div className="equip">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--color-acento-texto)]">{t('negocio.puedesEquipar')}</p>
            <ul>
              {readyAll.map((it) => (
                <li key={it.id}>
                  <button type="button" onClick={() => it.asset && select(it.asset)}>
                    <ProductImage k={productKeyFor(it.name.es)} caption={false} className="equip-img" />
                    <span className="min-w-0 flex-1 truncate text-left text-sm">{L(it.name)}</span>
                    <span className="tabular text-sm font-bold">{money(it.priceMinor, 'USD', { compact: true })}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" className="btn btn-primario" disabled={busy} onClick={() => setModal({ kind: 'ahorrar' })}><ArrowDownToLine size={16} aria-hidden />{t('negocio.ahorrar')}</button>
          <button type="button" className="btn btn-sereno" disabled={busy || b.vault.availableMinor <= 0} onClick={() => setModal({ kind: 'retirar' })}><ArrowUpFromLine size={16} aria-hidden />{t('negocio.retirar')}</button>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <QrButton mode="pagar" className="qr-mini" />
          <QrButton mode="cobrar" className="qr-mini" />
        </div>
        {b.scene !== 'cafe' && <p className="mt-4 text-sm text-[var(--color-texto-2)]">{t('negocio.sinEscena')}</p>}
      </section>

      {/* Objeto seleccionado en el diorama */}
      {sel && (
        <section className="item-panel panel" aria-label={t('negocio.panelObjeto')}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.14em] text-[var(--color-texto-2)]">{t('negocio.panelObjeto')}</p>
              <h2 className="mt-1 text-xl font-bold leading-snug">{L(sel.name)}</h2>
            </div>
            <button type="button" className="icon-btn icon-btn-tinta" aria-label={t('comun.cerrar')} onClick={() => select(null)}>×</button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <StateChip state={sel.state} />
            <span className="text-sm text-[var(--color-texto-2)]">{t('negocio.nivelDe', { n: b.levels.find((l) => l.id === sel.levelId)?.index })}</span>
          </div>
          <p className="mt-3 text-sm">{t('negocio.precioPlan')}: <strong className="tabular">{money(sel.priceMinor)}</strong></p>
          {sel.state === 'en_camino' && order(sel) && (
            <div className="mt-3 rounded-xl bg-[var(--color-superficie-2)] p-3 text-sm">
              <p className="flex items-center gap-2"><Truck size={15} aria-hidden /> {t('negocio.envio', { ref: order(sel)!.shipRef ?? '—' })}</p>
              <p className="mt-1 text-[var(--color-texto-2)]">{t('negocio.escrowP')}</p>
              {order(sel)!.fundSig && <p className="mt-1 font-mono text-xs text-[var(--color-texto-2)]">{order(sel)!.fundSig!.startsWith('demo') ? t('tx.simulada') : `${shortSig(order(sel)!.fundSig!)} · ${t('comun.devnet')}`}</p>}
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-2">{actionFor(sel)}</div>
        </section>
      )}

      {/* Camino de hitos: piedras que se iluminan con savia a medida que avanza el plan. */}
      <nav className="growth" aria-label={t('negocio.niveles')}>
        <ol>
          {b.levels.map((l, i) => {
            const its = items.filter((x) => x.levelId === l.id)
            const done = its.every((x) => x.state === 'adquirido' || x.state === 'registrado')
            const cum = b.levels.slice(0, i + 1).reduce((a, x) => a + x.targetMinor, 0)
            const prev = cum - l.targetMinor
            const fill = Math.max(0, Math.min(1, (savedOf(b) - prev) / l.targetMinor))
            const state = done ? 'is-done' : fill >= 1 ? 'is-funded' : fill > 0 ? 'is-now' : ''
            return (
              <li key={l.id} className={`stone ${state} ${openLevel === l.id ? 'is-open' : ''}`}>
                <button type="button" aria-expanded={openLevel === l.id} onClick={() => setOpenLevel((o) => (o === l.id ? null : l.id))}>
                  <span className="stone-ring" style={{ ['--fill' as string]: `${Math.round(fill * 100)}` }} aria-hidden>
                    <ProductImage k={productKeyFor(its[0]?.name.es ?? l.title.es)} caption={false} className="stone-img" />
                  </span>
                  <span className="stone-label"><b className="tabular">{String(l.index).padStart(2, '0')}</b> {L(l.title)}</span>
                  <span className="stone-sub tabular">{done ? t('negocio.completoCorto') : `${Math.round(fill * 100)} % · ${money(l.targetMinor, 'USD', { compact: true })}`}</span>
                </button>
                {openLevel === l.id && (
                  <div className="stone-pop panel" role="dialog" aria-label={L(l.title)}>
                    {l.canStartSelling && <p className="mb-2 text-xs font-bold text-[var(--color-acento-texto)]">{t('negocio.puedeVender')}</p>}
                    <ul className="space-y-2">
                      {its.map((it) => (
                        <li key={it.id} className="level-item">
                          <button type="button" className="min-w-0 flex-1 text-left" onClick={() => { if (it.asset) select(it.asset); setOpenLevel(null) }} disabled={!it.asset}>
                            <span className="block truncate text-sm font-medium">{L(it.name)}</span>
                            <span className="text-xs text-[var(--color-texto-2)] tabular">{money(it.priceMinor, 'USD', { compact: true })}</span>
                          </button>
                          {actionFor(it, true) ?? <StateChip state={it.state} />}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </li>
            )
          })}
        </ol>
      </nav>

      <Celebration b={b} />

      <MoneyDialog b={b} modal={modal} onClose={() => setModal(null)} sellerFor={(it) => offers.find((o) => o.itemId === it.id && o.source === 'savia')?.seller ?? SELLER_DEMO} />
    </div>
  )
}


/* ───────────────────────────── Celebración de hitos ───────────────────────────── */

const MARKS = [25, 50, 75, 100]

/**
 * Celebra una sola vez cada hito cruzado (25 · 50 · 75 · 100 % y niveles financiados), comparando
 * con lo último que esta persona vio. Al 100 % la celebración es especial. Se cierra sola o con un toque.
 */
function Celebration({ b }: { b: Business }) {
  const { t } = useTranslation()
  const L = useL()
  const reduced = useReducedMotion()
  const [show, setShow] = useState<{ title: string; sub: string; full: boolean } | null>(null)
  const p = pct(savedOf(b), b.goalMinor)
  useEffect(() => {
    const key = `savia-seen-${b.id}`
    const seen = Number(localStorage.getItem(key) ?? -1)
    localStorage.setItem(key, String(p))
    if (seen < 0 || p <= seen) return
    const mark = [...MARKS].reverse().find((m) => p >= m && seen < m)
    let acc = 0
    const funded = b.levels.find((l) => { acc += l.targetMinor; return savedOf(b) >= acc && (seen / 100) * b.goalMinor < acc })
    if (!mark && !funded) return
    setShow({
      full: p >= 100,
      title: p >= 100 ? t('celebra.completoT') : funded ? t('celebra.nivelT', { n: funded.index }) : t('celebra.marcaT', { p: mark }),
      sub: p >= 100 ? t('celebra.completoP') : funded ? t('celebra.nivelP', { nivel: L(funded.title).toLowerCase() }) : t('celebra.marcaP'),
    })
    const id = window.setTimeout(() => setShow(null), p >= 100 ? 6000 : 4200)
    return () => window.clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p, b.id])
  return (
    <AnimatePresence>
      {show && (
        <motion.div className={`celebra ${show.full ? 'is-full' : ''}`} role="status" aria-live="polite" onClick={() => setShow(null)}
          initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          {!reduced && <div className="celebra-petalos" aria-hidden>{Array.from({ length: show.full ? 36 : 18 }, (_, i) => <i key={i} style={{ ['--i' as string]: i }} />)}</div>}
          <motion.div className="celebra-card" initial={reduced ? false : { y: 24, scale: 0.94 }} animate={{ y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 220, damping: 20 }}>
            <Seedling stage={show.full ? 5 : 3} className="w-28" />
            <p className="font-display text-2xl font-bold">{show.title}</p>
            <p className="mt-1 text-[var(--color-texto-2)]">{show.sub}</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/* ───────────────────────────── Diálogos de dinero ───────────────────────────── */

function MoneyDialog({ b, modal, onClose, sellerFor }: { b: Business; modal: Modal; onClose: () => void; sellerFor: (it: PlanItem) => string }) {
  const { t } = useTranslation()
  const L = useL()
  const { deposit, withdraw, fundEscrow, confirmReceipt } = useDemo()
  const [amount, setAmount] = useState('50')
  const select = useScene((s) => s.select)
  useEffect(() => { setAmount(modal?.kind === 'retirar' ? String(Math.min(50, b.vault.availableMinor / 100)) : '50') }, [modal, b.vault.availableMinor])
  if (!modal) return null

  const minor = Math.round(Number(amount.replace(',', '.')) * 100)
  const valid = Number.isFinite(minor) && minor > 0 && (modal.kind !== 'retirar' || minor <= b.vault.availableMinor)

  if (modal.kind === 'ahorrar' || modal.kind === 'retirar') {
    const dep = modal.kind === 'ahorrar'
    return (
      <Dialog open onClose={onClose} title={t(dep ? 'modal.ahorrarT' : 'modal.retirarT', { nombre: b.name })}>
        <p className="text-sm text-[var(--color-texto-2)]">{t(dep ? 'modal.ahorrarP' : 'modal.retirarP')}</p>
        <form className="mt-5" onSubmit={(e) => { e.preventDefault(); if (!valid) return; onClose(); (dep ? deposit : withdraw)(b.id, minor) }}>
          <label className="field-label" htmlFor="monto">{t('modal.monto')} (USDC)</label>
          <div className="field">
            <span aria-hidden>$</span>
            <input id="monto" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="tabular" aria-describedby="monto-ayuda" />
          </div>
          <p id="monto-ayuda" className="mt-1.5 text-xs text-[var(--color-texto-2)]">
            {dep ? `${t('modal.red')}: ${solanaEnabled() ? 'Solana Devnet' : t('modal.redDemo')}` : t('modal.maximo', { monto: money(b.vault.availableMinor) })}
          </p>
          <div className="mt-3 flex gap-2">
            {(dep ? [20, 50, 100] : [10, 25]).map((v) => <button key={v} type="button" className="chip-btn" onClick={() => setAmount(String(v))}>${v}</button>)}
          </div>
          <button type="submit" className="btn btn-tinta mt-6 w-full" disabled={!valid}>{t('modal.firmar')}</button>
        </form>
      </Dialog>
    )
  }

  if (modal.kind === 'comprar') {
    const it = modal.item
    const seller = sellerFor(it)
    return (
      <Dialog open onClose={onClose} title={t('modal.comprarT', { item: L(it.name).toLowerCase() })}>
        <p className="text-sm text-[var(--color-texto-2)]">{t('modal.comprarP')}</p>
        <dl className="receipt mt-5">
          <div><dt>{t('modal.proveedor')}</dt><dd>{seller} <span className="demo-tag">{t('market.provDemo')}</span></dd></div>
          <div><dt>{t('modal.red')}</dt><dd>{solanaEnabled() ? 'Solana Devnet · USDC' : t('modal.redDemo')}</dd></div>
          <div className="is-total"><dt>{t('modal.total')}</dt><dd className="tabular">{money(it.priceMinor)}</dd></div>
        </dl>
        <button type="button" className="btn btn-tinta mt-6 w-full" onClick={() => { onClose(); fundEscrow(b.id, it.id, it.priceMinor, seller) }}>
          <ShieldCheck size={16} aria-hidden />{t('modal.firmar')}
        </button>
      </Dialog>
    )
  }

  if (modal.kind !== 'confirmar') return null
  const it = modal.item
  return (
    <Dialog open onClose={onClose} title={t('modal.confirmarT')}>
      <p className="text-[var(--color-texto)]">{t('modal.confirmarP', { item: L(it.name).toLowerCase() })}</p>
      <div className="mt-6 flex flex-col gap-2 sm:flex-row-reverse">
        <button type="button" className="btn btn-tinta flex-1" onClick={() => { onClose(); if (it.asset) select(it.asset); if (it.orderId) confirmReceipt(it.orderId) }}>
          <PackageCheck size={16} aria-hidden />{t('modal.confirmarSi')}
        </button>
        <button type="button" className="btn flex-1 border border-[var(--color-borde)]" onClick={onClose}>{t('comun.cancelar')}</button>
      </div>
    </Dialog>
  )
}
