import { useRef, useState, type MutableRefObject } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { Cafe, type Slots } from './Cafe'
import { Mist, Sky, SoftClouds, type CloudSpec } from './ambient'
import { REVEAL_HIDDEN, REVEAL_SHOWN } from './reveal'
import type { AssetKey } from '../data/types'

/*
  La landing cuenta el producto con la misma casa: primero cerrada entre nubes; al bajar, se abre
  y el local vacío se va equipando capítulo a capítulo. El scroll da un objetivo y el tiempo real
  lo persigue suavizado: el recorrido es reversible y no depende de la velocidad del scroll.
*/

const WINDOWS: Record<AssetKey, [number, number]> = {
  utensilios: [0.3, 0.4],
  molino: [0.46, 0.54],
  cafetera: [0.6, 0.7],
  estantes: [0.74, 0.82],
  mesas: [0.84, 0.92],
}

const CLOUDS: CloudSpec[] = [
  { position: [-16, -1.5, -4], bounds: [8, 2, 6], seed: 11, volume: 9, opacity: 0.85 },
  { position: [20, -1.8, -6], bounds: [9, 2, 6], seed: 12, volume: 9, opacity: 0.85 },
  { position: [4, -2.5, 14], bounds: [14, 2, 4], seed: 13, volume: 9, opacity: 0.8 },
  { position: [-10, 6, -26], bounds: [12, 2, 3], seed: 14, volume: 9, opacity: 0.6, segments: 14 },
  { position: [16, 8, -30], bounds: [12, 2, 3], seed: 15, volume: 9, opacity: 0.55, segments: 14 },
  { position: [30, 3, -12], bounds: [8, 2, 3], seed: 16, volume: 8, opacity: 0.55, segments: 12 },
]

const lerp = THREE.MathUtils.lerp
const smooth = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b)

export default function LandingScene({ progress, reduced, quality, chip }: { progress: MutableRefObject<number>; reduced: boolean; quality: 'high' | 'low'; chip: string }) {
  const { camera, size } = useThree()
  const t = useRef(reduced ? 1 : 0)
  const look = useRef(new THREE.Vector3())
  const [opened, setOpened] = useState(reduced)
  const slots = useRef<Slots>({
    utensilios: { state: 'ahorrando', forced: REVEAL_HIDDEN },
    molino: { state: 'ahorrando', forced: REVEAL_HIDDEN },
    cafetera: { state: 'ahorrando', forced: REVEAL_HIDDEN },
    estantes: { state: 'ahorrando', forced: REVEAL_HIDDEN },
    mesas: { state: 'ahorrando', forced: REVEAL_HIDDEN },
  })
  const chipRef = useRef<HTMLDivElement>(null)

  useFrame((_, dt) => {
    const target = reduced ? 1 : progress.current
    t.current += (target - t.current) * (1 - Math.exp(-Math.min(dt, 0.1) * 5))
    const p = t.current

    // La casa se abre al empezar el recorrido (con histéresis para no parpadear en el umbral).
    if (!opened && p > 0.14) setOpened(true)
    if (opened && p < 0.09 && !reduced) setOpened(false)

    for (const k of Object.keys(WINDOWS) as AssetKey[]) {
      const [a, b] = WINDOWS[k]
      slots.current[k]!.forced = lerp(REVEAL_HIDDEN, REVEAL_SHOWN, smooth(a, b, p))
    }

    const vertical = size.width / size.height < 0.9
    const k = vertical ? 1.6 : 1
    const ang = lerp(0.42, 0.05, p)
    const dist = lerp(25, 17, smooth(0.08, 0.9, p)) * k
    const h = lerp(11.5, 9, p) * (vertical ? 1.15 : 1)
    look.current.set(2.4, lerp(1.6, 1.0, p), -0.4)
    camera.position.set(look.current.x + Math.sin(ang) * dist, h, look.current.z + Math.cos(ang) * dist)
    camera.lookAt(look.current)
    const shift = vertical ? 0 : lerp(0.25, 0, smooth(0.9, 1, p))
    const cam = camera as THREE.PerspectiveCamera
    if (shift > 0.001) cam.setViewOffset(size.width, size.height, -size.width * shift, 0, size.width, size.height)
    else if (cam.view) cam.clearViewOffset()

    if (chipRef.current) chipRef.current.style.opacity = String(1 - smooth(0.06, 0.14, p))
  })

  return (
    <>
      <Sky />
      <Cafe slots={slots.current} open={opened ? 1 : 0} reduced={reduced} quality={quality} />
      {/* La meta real del hero: el producto antes que la promesa. */}
      <Html position={[0.2, 6.4, 1.5]} center zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
        <div ref={chipRef} className="goal-chip">
          <span className="goal-dot" aria-hidden />
          {chip}
        </div>
      </Html>
      <mesh position={[2, -0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[14, 48]} />
        <meshStandardMaterial color="#e9e0d1" roughness={1} />
      </mesh>
      <SoftClouds items={CLOUDS} low={quality === 'low'} />
      <Mist y={-0.6} size={140} opacity={0.7} scale={0.03} speed={0.012} />
      <Mist y={0.4} size={40} opacity={0.2} scale={0.08} speed={0.02} />
    </>
  )
}
