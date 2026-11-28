import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { useReducedMotion } from '../lib/hooks'

/**
 * Transición firma entre secciones: dos paneles shoji que se abren desde el centro y dejan ver
 * la pantalla nueva. La navegación ya ocurrió: los paneles no bloquean toques (pointer-events: none).
 * Solo se ejecuta al cambiar de sección principal, no entre subvistas de un mismo negocio.
 */
export default function ShojiTransition() {
  const loc = useLocation()
  const reduced = useReducedMotion()
  const section = loc.pathname.split('/').slice(0, 3).join('/')
  const prev = useRef(section)
  const [run, setRun] = useState(0)

  useEffect(() => {
    if (prev.current === section) return
    prev.current = section
    if (!reduced) setRun((r) => r + 1)
  }, [section, reduced])

  if (!run) return null
  return (
    <div key={run} className="shoji" aria-hidden="true">
      <div className="shoji-panel shoji-izq" />
      <div className="shoji-panel shoji-der" />
    </div>
  )
}
