import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, X } from 'lucide-react'
import { useDemo } from '../data/store'
import { useL } from '../i18n'
import ProductImage from './ProductImage'
import { productKeyFor } from '../data/productImages'

/**
 * Une el mercado y el jardín: cuando confirmas la recepción de una compra, el objeto "llega" a tu
 * negocio. Este aviso te lleva a verlo materializarse en su lugar exacto del diorama.
 */
export default function ArrivedBanner() {
  const { t } = useTranslation()
  const L = useL()
  const nav = useNavigate()
  const loc = useLocation()
  const arrived = useDemo((s) => s.arrived)
  const clear = useDemo((s) => s.clearArrived)
  const biz = useDemo((s) => s.businesses.find((b) => b.id === arrived?.businessId))
  const item = biz?.items.find((i) => i.id === arrived?.itemId)
  const here = !!biz && loc.pathname === `/app/negocios/${biz.id}`

  // Si ya estás en ese negocio, la materialización ocurre ahí mismo: el aviso sobra.
  useEffect(() => { if (here && arrived) clear() }, [here, arrived, clear])

  return (
    <AnimatePresence>
      {arrived && biz && item && !here && (
        <motion.aside className="arrived" role="status" aria-live="polite" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }} transition={{ duration: 0.35 }}>
          <ProductImage k={productKeyFor(item.name.es)} caption={false} className="arrived-img" />
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--oro-claro)]">{t('llegada.eyebrow')}</p>
            <p className="font-display text-lg leading-snug">{t('llegada.t', { item: L(item.name), negocio: biz.name })}</p>
            <button type="button" className="btn btn-primario mt-2 !min-h-[38px] text-sm" onClick={() => { clear(); nav(`/app/negocios/${biz.id}?ver=${item.asset ?? ''}`) }}>
              {t('llegada.ver')} <ArrowRight size={15} aria-hidden />
            </button>
          </div>
          <button type="button" className="icon-btn !text-[#f3ead9] self-start" aria-label={t('comun.cerrar')} onClick={clear}><X size={16} aria-hidden /></button>
        </motion.aside>
      )}
    </AnimatePresence>
  )
}
