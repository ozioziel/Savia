import { lazy, Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { PRODUCT_KEYS, useProductImages, type ProductKey } from '../data/productImages'
import { hasWebGL } from '../lib/quality'

const ProductStudio = lazy(() => import('../scenes/ProductStudio'))

/** Monta el estudio solo si faltan imágenes y hay WebGL. */
export function ProductStudioHost() {
  const images = useProductImages((s) => s.images)
  const missing = PRODUCT_KEYS.some((k) => !images[k])
  if (!missing || !hasWebGL()) return null
  return <Suspense fallback={null}><ProductStudio /></Suspense>
}

/** Imagen de producto (render propio) sobre un fondo de color con esqueleto mientras se genera. */
export default function ProductImage({ k, tone = '#efe6d6', className = '', caption = true }: { k: ProductKey; tone?: string; className?: string; caption?: boolean }) {
  const { t } = useTranslation()
  const src = useProductImages((s) => s.images[k])
  return (
    <div className={`product-img ${className}`} style={{ ['--tono' as string]: tone }}>
      {src ? <img src={src} alt="" draggable={false} /> : <span className="product-img-skel" aria-hidden />}
      {caption && <span className="product-img-cap">{t('market.ilustracion')}</span>}
    </div>
  )
}
