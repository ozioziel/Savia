import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'

/*
  Etiquetas DOM proyectadas desde el 3D. Las placas son botones reales del DOM (foco, teclado,
  lector de pantalla); la escena solo les escribe la posición en pantalla cada cuadro, sin
  re-renderizar React. Evita los portales de drei <Html> y mantiene el canvas como decorado.
*/

export const labelAnchors = new Map<string, THREE.Vector3>()
export const labelEls = new Map<string, HTMLElement>()

const v = new THREE.Vector3()

export function setAnchor(id: string, x: number, y: number, z: number) {
  const a = labelAnchors.get(id)
  if (a) a.set(x, y, z)
  else labelAnchors.set(id, new THREE.Vector3(x, y, z))
}

/** Componente dentro del Canvas: proyecta cada ancla y mueve su placa. */
export function LabelProjector({ hidden }: { hidden: boolean }) {
  const { camera, size } = useThree()
  useFrame(() => {
    labelEls.forEach((el, id) => {
      const a = labelAnchors.get(id)
      if (!a || hidden) { el.style.opacity = '0'; el.style.pointerEvents = 'none'; return }
      v.copy(a).project(camera)
      const inView = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1
      const w = el.offsetWidth, h = el.offsetHeight
      // Se mantienen dentro del lienzo: arriba deja espacio a la placa completa.
      const x = Math.min(size.width - w / 2 - 12, Math.max(w / 2 + 12, (v.x * 0.5 + 0.5) * size.width))
      const y = Math.min(size.height - 12, Math.max(h + 16, (-v.y * 0.5 + 0.5) * size.height))
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`
      el.style.opacity = inView ? '1' : '0'
      el.style.pointerEvents = inView ? 'auto' : 'none'
    })
  })
  return null
}

/** Ref callback para registrar el elemento de una placa. */
export const registerLabel = (id: string) => (el: HTMLElement | null) => {
  if (el) labelEls.set(id, el)
  else labelEls.delete(id)
}
