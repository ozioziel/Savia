/**
 * Calidad de la escena por niveles. 'low' en pantallas pequeñas o táctiles: menos partículas,
 * sin sombras suaves ni postproceso. Se puede forzar con ?hd=1 / ?sd=1.
 */
export type Quality = 'high' | 'low'

export function detectQuality(): Quality {
  if (typeof window === 'undefined') return 'low'
  const q = new URLSearchParams(window.location.search)
  if (q.has('hd')) return 'high'
  if (q.has('sd')) return 'low'
  const coarse = matchMedia('(pointer: coarse)').matches
  const small = Math.min(window.innerWidth, window.innerHeight) < 700
  return coarse || small ? 'low' : 'high'
}

/** DPR limitado: 1.75 con puntero fino, 1.5 en táctil. */
export function dprCap(): number {
  const coarse = typeof window !== 'undefined' && matchMedia('(pointer: coarse)').matches
  return coarse ? 1.5 : 1.75
}

let cached: boolean | null = null
/** Comprueba WebGL una sola vez; si falla, la app usa la vista 2D y sigue completa. */
export function hasWebGL(): boolean {
  if (cached !== null) return cached
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('nogl')) return (cached = false)
  try {
    const c = document.createElement('canvas')
    cached = !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    cached = false
  }
  return cached
}
