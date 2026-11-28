import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { Check, Clock, ExternalLink, Globe, Leaf, MapPin, Megaphone, PenLine, Plus, Search, ShieldCheck, Star, X } from 'lucide-react'
import { useDemo, deriveItems, savedPct } from '../data/store'
import { useL } from '../i18n'
import { date, money, pct } from '../lib/format'
import { Liston, StateChip } from '../components/ui'
import { EmptyBasket, Hanko, MarketStall } from '../components/illustrations'
import ProductImage, { ProductStudioHost } from '../components/ProductImage'
import { productKeyFor } from '../data/productImages'
import { PurchaseDialog } from '../components/ActionDialogs'
import { SELLER_DEMO } from '../data/mock'
import { useReducedMotion } from '../lib/hooks'
import type { ItemState, Offer, SourceType } from '../data/types'

/*
  El mercado de Savia: un mercado de artesanos con la facilidad de un comercio moderno.
  Cabecera editorial por negocio, categorías visuales de lo que falta, tarjetas con composición
  distinta según el origen (Savia / internet / tuyo) y comparación de alternativas.
  Las imágenes son ilustraciones propias (renders de Savia), nunca fotos atribuidas a tiendas.
*/

const ICON: Record<SourceType, typeof Globe> = { web: Globe, savia: Leaf, manual: PenLine }
const TONES = ['#efe2cf', '#e8dccb', '#eadfd2', '#e4dccd']

export default function Marketplace() {
  const { t } = useTranslation()
  const L = useL()
  const reduced = useReducedMotion()
  const [params] = useSearchParams()
  const businesses = useDemo((s) => s.businesses)
  const offers = useDemo((s) => s.offers)
  const [bizId, setBizId] = useState(businesses[0]?.id)
  const [filter, setFilter] = useState<'todos' | SourceType>('todos')
  const [need, setNeed] = useState<string | 'todo'>(params.get('item') ?? 'todo')
  const [q, setQ] = useState('')
  const [compare, setCompare] = useState<string[]>([])
  const [comparing, setComparing] = useState(false)

  const biz = businesses.find((b) => b.id === bizId) ?? businesses[0]
  const items = useMemo(() => (biz ? deriveItems(biz) : []), [biz])
  // Solo lo que se compra: el capital operativo no es un producto del mercado.
  const needs = items.filter((i) => (i.state === 'ahorrando' || i.state === 'listo' || i.state === 'en_camino') && !/fondo|fund|capital/i.test(i.name.es))
  const nextLevel = biz?.levels.find((l) => items.some((i) => i.levelId === l.id && (i.state === 'ahorrando' || i.state === 'listo')))
  const levelItems = items.filter((i) => i.levelId === nextLevel?.id)
  const levelDone = levelItems.filter((i) => i.state !== 'ahorrando' && i.state !== 'listo').reduce((a, i) => a + i.priceMinor, 0)
  const levelMissing = nextLevel ? Math.max(0, nextLevel.targetMinor - levelDone - biz!.vault.availableMinor) : 0
  const fundEscrow = useDemo((s) => s.fundEscrow)
  const { shareNeed, registerPurchase, chooseOffer } = useDemo()
  const opportunities = useDemo((s) => s.opportunities)
  const [purchase, setPurchase] = useState<{ itemId: string; suggested: number | null } | null>(null)
  const tx = useDemo((s) => s.tx)
  const busy = !!tx && tx.status !== 'confirmada'

  const visible = offers.filter((o) =>
    needs.some((n) => n.id === o.itemId) &&
    (need === 'todo' || o.itemId === need) &&
    (filter === 'todos' || o.source === filter) &&
    (!q || L(o.title).toLowerCase().includes(q.toLowerCase())),
  )
  const toggleCompare = (id: string) => setCompare((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= 3 ? c : [...c, id]))
  const compared = offers.filter((o) => compare.includes(o.id))
  // Herramientas: actúan sobre la necesidad elegida o, en «todo», sobre la primera que falta.
  const focus = needs.find((n) => n.id === need) ?? needs.find((n) => n.state !== 'en_camino')
  const shared = !!focus && opportunities.some((o) => o.itemId === focus.id)
  const anim = reduced ? {} : { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -8 }, transition: { duration: 0.32, ease: [0.22, 0.8, 0.25, 1] as const } }

  if (!biz) return null
  return (
    <main id="contenido" className="market">
      <ProductStudioHost />

      {/* Cabecera editorial: cambia con el negocio elegido */}
      <section className="band market-hero">
        <div className="market-hero-inner">
          <div className="market-hero-copy">
            <p className="eyebrow eyebrow-oro">{t('market.heroEyebrow')}</p>
            <h1 className="mt-3 text-[clamp(2rem,4vw,3.3rem)] font-bold leading-[1.06]">{t('market.heroT')}</h1>
            <AnimatePresence mode="wait">
              <motion.p key={biz.id} className="mt-3 max-w-md text-[1.05rem] text-[#e7dccb]" {...anim}>
                {t('market.heroP', { nombre: biz.name })}
              </motion.p>
            </AnimatePresence>
            <div className="mt-6 flex flex-wrap gap-2" role="radiogroup" aria-label={t('market.negocio')}>
              {businesses.map((b) => (
                <button key={b.id} type="button" role="radio" aria-checked={b.id === biz.id} className={`biz-chip ${b.id === biz.id ? 'is-on' : ''}`} onClick={() => { setBizId(b.id); setNeed('todo'); setCompare([]) }}>
                  {b.name} <span className="tabular opacity-70">{savedPct(b)} %</span>
                </button>
              ))}
            </div>
          </div>
          <MarketStall className="market-stall" accent={['#b5462e', '#cda3a0', '#3f5678', '#ad8045'][businesses.indexOf(biz) % 4]} />
        </div>
      </section>

      <div className="market-body">
        {/* Próximo objetivo */}
        {nextLevel && (
          <section className="objective" aria-labelledby="obj-t">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--color-acento-texto)]">{t('market.objetivo')} · {t('comun.nivel', { n: nextLevel.index })}</p>
              <h2 id="obj-t" className="mt-1 text-2xl font-bold">{L(nextLevel.title)}</h2>
            </div>
            <div className="objective-bar">
              <p className="objective-big">
                {levelMissing > 0
                  ? <>{t('market.faltan')} <strong className="tabular">{money(levelMissing, 'USD', { compact: true })}</strong></>
                  : <strong>{t('market.alcanza')}</strong>}
              </p>
              <Liston value={pct(levelDone + Math.min(biz.vault.availableMinor, nextLevel.targetMinor - levelDone), nextLevel.targetMinor)} label={L(nextLevel.title)} tone="papel" size="sm" />
            </div>
          </section>
        )}

        {/* Categorías visuales de lo que necesita el negocio */}
        <section aria-labelledby="cat-t" className="mt-10">
          <h2 id="cat-t" className="sr-only">{t('market.categorias')}</h2>
          <LayoutGroup>
            <div className="cats" role="tablist" aria-label={t('market.categorias')}>
              <button type="button" role="tab" aria-selected={need === 'todo'} className={`cat ${need === 'todo' ? 'is-on' : ''}`} onClick={() => setNeed('todo')}>
                <span className="cat-all" aria-hidden>{needs.length}</span>
                <span className="cat-name">{t('market.todo')}</span>
                {need === 'todo' && <motion.span layoutId="cat-sel" className="cat-sel" />}
              </button>
              {needs.map((n, i) => (
                <button key={n.id} type="button" role="tab" aria-selected={need === n.id} className={`cat ${need === n.id ? 'is-on' : ''}`} onClick={() => setNeed(n.id)}>
                  <ProductImage k={productKeyFor(n.name.es)} tone={TONES[i % TONES.length]} className="cat-img" caption={false} />
                  <span className="cat-name">{L(n.name)}</span>
                  <StateChip state={n.state} />
                  {need === n.id && <motion.span layoutId="cat-sel" className="cat-sel" />}
                </button>
              ))}
            </div>
          </LayoutGroup>
        </section>

        <div className="toolbar mt-8">
          <div className="search">
            <Search size={17} aria-hidden />
            <label htmlFor="buscar" className="sr-only">{t('market.buscar')}</label>
            <input id="buscar" placeholder={t('market.buscarPh')} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="seg" role="radiogroup" aria-label={t('market.origenT')}>
            {(['todos', 'savia', 'web', 'manual'] as const).map((f) => (
              <button key={f} type="button" role="radio" aria-checked={filter === f} className={`seg-btn ${filter === f ? 'is-on' : ''}`} onClick={() => setFilter(f)}>{t(`market.filtros.${f}`)}</button>
            ))}
          </div>
        </div>
        <p className="note"><ShieldCheck size={16} aria-hidden className="shrink-0" /> {t('market.nota')}</p>

        {/* Ofertas */}
        <AnimatePresence mode="popLayout">
          {visible.length === 0 ? (
            <motion.div key="vacio" className="empty" {...anim}>
              <EmptyBasket className="w-44" />
              <p className="mt-3 font-display text-xl">{t('market.sinResultados')}</p>
              <p className="text-sm text-[var(--color-texto-2)]">{t('market.sinResultadosP')}</p>
            </motion.div>
          ) : (
            <motion.ul key={`${biz.id}-${need}-${filter}`} className="offers" {...anim}>
              {visible.map((o, i) => (
                <OfferCard key={o.id} o={o} tone={TONES[i % TONES.length]} selected={compare.includes(o.id)} onCompare={() => toggleCompare(o.id)} needName={L(items.find((x) => x.id === o.itemId)!.name)}
                  itemState={items.find((x) => x.id === o.itemId)!.state} canBuy={!busy && o.priceMinor !== null && o.priceMinor <= biz.vault.availableMinor}
                  onBuy={() => o.priceMinor !== null && fundEscrow(biz.id, o.itemId, o.priceMinor, o.seller)}
                  chosen={items.find((x) => x.id === o.itemId)!.chosenOfferId === o.id}
                  onSecondary={() => (o.source === 'manual' ? setPurchase({ itemId: o.itemId, suggested: o.priceMinor }) : void chooseOffer(biz.id, o.itemId, o.id))} />
              ))}
              <li className="offer-tools">
                <button type="button" className="tool-btn" disabled={!focus || focus.state === 'en_camino'} onClick={() => focus && setPurchase({ itemId: focus.id, suggested: null })}><PenLine size={18} aria-hidden /> {t('market.agregar')}{focus ? ` · ${L(focus.name)}` : ''}</button>
                <button type="button" className="tool-btn" disabled={!focus || shared} onClick={() => focus && void shareNeed(biz.id, focus.id)}>{shared ? <Check size={18} aria-hidden /> : <Megaphone size={18} aria-hidden />} {shared ? t('acciones.yaCompartido') : t('market.compartir')}{focus ? ` · ${L(focus.name)}` : ''}</button>
              </li>
            </motion.ul>
          )}
        </AnimatePresence>

        {/* Proveedores en Savia */}
        <section className="suppliers" aria-labelledby="prov-t">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow">{t('market.proveedoresEyebrow')}</p>
              <h2 id="prov-t" className="mt-2 text-3xl font-bold">{t('market.proveedoresT')}</h2>
              <p className="mt-1 max-w-xl text-[var(--color-texto-2)]">{t('market.proveedoresP')}</p>
            </div>
          </div>
          <div className="supplier-grid">
            <article className="supplier">
              <div className="supplier-banner">
                <ProductImage k="bolsa" tone="transparent" caption={false} className="supplier-banner-img" />
              </div>
              <div className="supplier-body">
                <div className="flex items-center gap-3">
                  <Hanko name={SELLER_DEMO} color="#b5462e" size={48} />
                  <div>
                    <h3 className="font-display text-xl font-bold">{SELLER_DEMO}</h3>
                    <p className="text-sm text-[var(--color-texto-2)]">{t('market.provEspecialidad')}</p>
                  </div>
                  <span className="demo-tag ml-auto">{t('market.provDemo')}</span>
                </div>
                <p className="mt-4 text-[0.95rem] leading-relaxed">{t('market.provHistoria')}</p>
                <dl className="supplier-facts">
                  <div><dt><Star size={14} aria-hidden /> {t('market.reputacion')}</dt><dd>4,8 · 23 {t('market.pedidos')}</dd></div>
                  <div><dt><Clock size={14} aria-hidden /> {t('market.entrega')}</dt><dd>2–3 {t('market.dias')}</dd></div>
                  <div><dt><MapPin size={14} aria-hidden /> {t('market.zona')}</dt><dd>La Paz · Yungas</dd></div>
                </dl>
                <p className="mt-3 text-xs text-[var(--color-texto-2)]">{t('market.provNota')}</p>
              </div>
            </article>
            <article className="supplier supplier-invite">
              <Plus size={26} aria-hidden />
              <h3 className="mt-3 font-display text-xl font-bold">{t('market.invitar')}</h3>
              <p className="mt-1 text-sm text-[var(--color-texto-2)]">{t('market.invitarP')}</p>
            </article>
          </div>
        </section>
      </div>

      <PurchaseDialog open={!!purchase} onClose={() => setPurchase(null)} item={purchase ? L(items.find((x) => x.id === purchase.itemId)?.name ?? { es: '', en: '' }) : ''} suggestedMinor={purchase?.suggested} onSave={(m) => { if (purchase) void registerPurchase(biz.id, purchase.itemId, m) }} />

      {/* Bandeja de comparación */}
      <AnimatePresence>
        {compare.length > 0 && (
          <motion.div className="compare-tray" initial={reduced ? false : { y: 90, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={reduced ? {} : { y: 90, opacity: 0 }} transition={{ duration: 0.3 }}>
            <span className="text-sm">{t('market.compararN', { n: compare.length })}</span>
            <div className="flex gap-2">
              {compared.map((o) => <ProductImage key={o.id} k={productKeyFor(o.title.es)} className="tray-thumb" caption={false} />)}
            </div>
            <button type="button" className="btn btn-primario !min-h-[40px]" disabled={compare.length < 2} onClick={() => setComparing(true)}>{t('market.comparar')}</button>
            <button type="button" className="icon-btn !text-[#f3ead9]" aria-label={t('market.limpiar')} onClick={() => setCompare([])}><X size={18} aria-hidden /></button>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {comparing && (
          <motion.div className="dialog-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => { if (e.target === e.currentTarget) setComparing(false) }}>
            <motion.div role="dialog" aria-modal="true" aria-label={t('market.comparar')} className="compare panel" initial={reduced ? false : { y: 24, scale: 0.98 }} animate={{ y: 0, scale: 1 }}>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-2xl font-bold">{t('market.comparar')}</h2>
                <button type="button" className="icon-btn" aria-label={t('comun.cerrar')} onClick={() => setComparing(false)}><X size={18} aria-hidden /></button>
              </div>
              <div className="compare-cols" style={{ gridTemplateColumns: `repeat(${compared.length}, minmax(0, 1fr))` }}>
                {compared.map((o) => (
                  <div key={o.id} className="compare-col">
                    <ProductImage k={productKeyFor(o.title.es)} className="compare-img" />
                    <span className={`origin origin-${o.source}`}>{t(`market.origen.${o.source}`)}</span>
                    <h3 className="mt-1 font-display text-lg font-bold leading-snug">{L(o.title)}</h3>
                    <dl className="receipt mt-3">
                      <div><dt>{t('chat.precio')}</dt><dd className="tabular">{o.priceMinor === null ? t('market.precioConsultar') : money(o.priceMinor, o.currency)}</dd></div>
                      <div><dt>{t('market.vendedor')}</dt><dd>{o.seller}</dd></div>
                      <div><dt>{t('market.disponibilidad')}</dt><dd>{o.availability ? L(o.availability) : '—'}</dd></div>
                      <div><dt>{t('market.protegido')}</dt><dd>{o.source === 'savia' ? <Check size={16} className="inline text-[var(--color-confirmado)]" aria-label="sí" /> : <span className="text-[var(--color-texto-2)]">{t('market.no')}</span>}</dd></div>
                      <div><dt>{t('market.consultadoT')}</dt><dd>{date(o.observedAt)}</dd></div>
                    </dl>
                  </div>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  )
}

function OfferCard({ o, tone, selected, onCompare, needName, itemState, canBuy, onBuy, chosen, onSecondary }: { o: Offer; tone: string; selected: boolean; onCompare: () => void; needName: string; itemState: ItemState; canBuy: boolean; onBuy: () => void; chosen: boolean; onSecondary: () => void }) {
  const { t } = useTranslation()
  const L = useL()
  const Icon = ICON[o.source]
  return (
    <motion.li layout className={`offer-card-x is-${o.source}`}>
      <div className="offer-media">
        <ProductImage k={productKeyFor(o.title.es)} tone={o.source === 'savia' ? '#f3e3c8' : tone} />
        <span className={`origin-badge origin-${o.source}`}><Icon size={13} aria-hidden /> {t(`market.origen.${o.source}`)}</span>
        <button type="button" className={`compare-toggle ${selected ? 'is-on' : ''}`} aria-pressed={selected} onClick={onCompare}>
          {selected ? <Check size={14} aria-hidden /> : <Plus size={14} aria-hidden />} {t('market.compararUno')}
        </button>
      </div>
      <div className="offer-info">
        <p className="text-xs text-[var(--color-texto-2)]">{needName}</p>
        <h3 className="mt-0.5 font-display text-[1.15rem] font-bold leading-snug">{L(o.title)}</h3>
        <div className="mt-2 flex items-center gap-2 text-sm">
          {o.source === 'savia' ? <Hanko name={o.seller} size={24} /> : null}
          <span className="truncate text-[var(--color-texto-2)]">{o.seller}{o.location ? ` · ${o.location}` : ''}</span>
        </div>
        <div className="mt-3 flex items-end justify-between gap-2">
          <p className="text-2xl font-bold tabular">{o.priceMinor === null ? <span className="text-base font-medium">{t('market.precioConsultar')}</span> : money(o.priceMinor, o.currency)}</p>
          {o.source !== 'savia' && <span className="unverified">{o.source === 'web' ? t('market.sinVerificar') : t('market.tuyo')}</span>}
          {o.source === 'savia' && <span className="demo-tag">{t('market.provDemo')}</span>}
        </div>
        <p className="mt-1 text-xs text-[var(--color-texto-2)]">{o.availability ? `${L(o.availability)} · ` : ''}{t('market.consultado', { fecha: date(o.observedAt) })}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {o.source === 'savia' && itemState === 'en_camino' && <span className="en-camino"><ShieldCheck size={15} aria-hidden />{t('market.enCamino')}</span>}
          {o.source === 'savia' && itemState !== 'en_camino' && <button type="button" className="btn btn-tinta !min-h-[40px] text-sm" disabled={!canBuy} onClick={onBuy} title={canBuy ? undefined : t('market.sinFondos')}><ShieldCheck size={15} aria-hidden />{t('market.comprar')}</button>}
          {o.source === 'web' && o.url && <a className="btn btn-sereno !min-h-[40px] text-sm" href={o.url} target="_blank" rel="noopener noreferrer">{t('market.verTienda')} <ExternalLink size={14} aria-hidden /></a>}
          {o.source === 'web' && chosen && <span className="offer-state is-aceptada inline-flex items-center gap-1.5"><Check size={14} aria-hidden />{t('acciones.elegido')}</span>}
          {o.source !== 'savia' && !chosen && itemState !== 'en_camino' && itemState !== 'registrado' && itemState !== 'adquirido' && <button type="button" className="btn btn-sereno !min-h-[40px] text-sm" onClick={onSecondary}>{o.source === 'manual' ? t('market.registrar') : t('market.elegir')}</button>}
        </div>
      </div>
    </motion.li>
  )
}
