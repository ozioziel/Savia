import { lazy, Suspense, useEffect, useMemo } from 'react'
import { Navigate, Outlet, useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import AppHeader from '../components/AppHeader'
import TxToast from '../components/TxToast'
import ArrivedBanner from '../components/ArrivedBanner'
import ShojiTransition from '../components/ShojiTransition'
import SceneFallback from '../components/SceneFallback'
import { useDemo } from '../data/store'
import { apiEnabled } from '../data/api'
import { useL } from '../i18n'
import { useReducedMotion } from '../lib/hooks'
import { detectQuality, hasWebGL } from '../lib/quality'
import { useScene } from '../scenes/sceneStore'
import type { L } from '../data/types'

const WorldCanvas = lazy(() => import('../scenes/WorldCanvas'))

/** Con API, la vista se refresca sola: emprendedor y proveedor ven el mismo flujo en vivo. */
function useLiveSync() {
  const sync = useDemo((s) => s.sync)
  useEffect(() => {
    if (!apiEnabled()) return
    void sync()
    const id = setInterval(() => { if (document.visibilityState === 'visible') void sync() }, 4000)
    return () => clearInterval(id)
  }, [sync])
}

/** Marco de la app del emprendedor: cabecera, transición shoji y estado de transacciones. */
export function AppLayout() {
  const role = useDemo((s) => s.role)
  useLiveSync()
  // Cada rol vuelve a su propio inicio: cambiar de rol en la demo no pasa por la pantalla de entrada.
  if (role !== 'emprendedor') return <Navigate to={role === 'proveedor' ? '/proveedor' : '/entrar'} replace />
  return (
    <div className="app">
      <AppHeader />
      <ShojiTransition />
      <Outlet />
      <TxToast />
      <ArrivedBanner />
    </div>
  )
}

export function SupplierLayout() {
  const role = useDemo((s) => s.role)
  useLiveSync()
  if (role !== 'proveedor') return <Navigate to={role === 'emprendedor' ? '/app/negocios' : '/entrar'} replace />
  return (
    <div className="app app-proveedor">
      <AppHeader supplier />
      <ShojiTransition />
      <Outlet />
      <TxToast />
    </div>
  )
}

/**
 * Mis negocios: UN lienzo 3D persistente para el mundo, el detalle y la creación. Así la cámara
 * viaja entre ellos sin volver a montar la escena. Las subrutas solo pintan paneles encima.
 */
export function BusinessesLayout() {
  const { t } = useTranslation()
  const L = useL()
  const reduced = useReducedMotion()
  const quality = useMemo(detectQuality, [])
  const gl = useMemo(hasWebGL, [])
  const businesses = useDemo((s) => s.businesses)
  const celebrated = useDemo((s) => s.celebrated)
  const markCelebrated = useDemo((s) => s.markCelebrated)
  const select = useScene((s) => s.select)
  const nav = useNavigate()

  const itemLabel = (state: string, name: L) => `${L(name)} · ${t(`negocio.estados.${state}`)}`

  return (
    <div className="world">
      {gl ? (
        <Suspense fallback={<SceneFallback note={false} />}>
          <WorldCanvas
            businesses={businesses}
            quality={quality}
            reduced={reduced}
            celebrated={celebrated}
            onEnter={(id) => nav(`/app/negocios/${id}`)}
            onCreate={() => nav('/app/negocios/nuevo')}
            onSelectItem={select}
            onCelebrated={markCelebrated}
            itemLabel={itemLabel}
          />
        </Suspense>
      ) : (
        <div className="absolute inset-0"><SceneFallback /></div>
      )}
      <main id="contenido" className="world-ui">
        <Outlet />
      </main>
    </div>
  )
}
