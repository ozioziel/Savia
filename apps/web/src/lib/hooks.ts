import { useEffect, useRef, useState } from 'react'

const REDUCED = '(prefers-reduced-motion: reduce)'

/** Movimiento reducido del sistema o forzado con ?reduced=1 para probar sin tocar el SO. */
export function useReducedMotion() {
  const forced = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('reduced')
  const [reduce, setReduce] = useState(() => forced || (typeof window !== 'undefined' && matchMedia(REDUCED).matches))
  useEffect(() => {
    if (forced) return
    const mq = matchMedia(REDUCED)
    const on = () => setReduce(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [forced])
  return reduce
}

/** Escucha un media query y reacciona a cambios (rotar la tablet no debe romper el modo). */
export function useMedia(query: string) {
  const [match, setMatch] = useState(() => typeof window !== 'undefined' && matchMedia(query).matches)
  useEffect(() => {
    const mq = matchMedia(query)
    const on = () => setMatch(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [query])
  return match
}

/** true mientras la pestaña está visible: las escenas se pausan cuando no. */
export function usePageVisible() {
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || !document.hidden)
  useEffect(() => {
    const on = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])
  return visible
}

/** setTimeout que se limpia solo al desmontar. */
export function useTimers() {
  const ids = useRef<number[]>([])
  useEffect(() => () => ids.current.forEach(clearTimeout), [])
  return (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms)
    ids.current.push(id)
    return id
  }
}
