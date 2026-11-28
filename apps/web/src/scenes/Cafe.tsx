import { useMemo, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Html, RoundedBox } from '@react-three/drei'
import type { AssetKey, ItemState } from '../data/types'
import { RevealSlot, sceneTime } from './reveal'
import { Cafetera, Estantes, Mesas, Molino, Utensilios } from './props'
import { Petals, Pond, Rock, Sakura, Steam, StoneLantern } from './ambient'
import House from './House'
import type { Stage } from './buildings'

/*
  Cafetería piloto dentro de la casa japonesa. Interior en coordenadas del piso (8 × 5.6 m):
  barra al fondo, estantes a la izquierda, mesas bajas al frente y un nicho tokonoma.
  Al lado, un jardín mínimo: estanque termal con vapor, un cerezo y una linterna.
*/

export interface SlotInfo { state: ItemState; label?: string; celebrate?: boolean; forced?: number }
export type Slots = Partial<Record<AssetKey, SlotInfo>>

// Escala de diorama: el equipo se exagera un poco para leerse desde lejos.
const SLOT_POS: Record<AssetKey, { p: [number, number, number]; h: number; labelY: number; s: number }> = {
  utensilios: { p: [0.15, 0, -1.9], h: 1.3, labelY: 1.7, s: 1.15 },
  cafetera: { p: [2.3, 1.0, -1.95], h: 0.95, labelY: 1.35, s: 1.3 },
  molino: { p: [1.15, 1.0, -1.95], h: 0.7, labelY: 1.15, s: 1.35 },
  estantes: { p: [-2.75, 0, -2.5], h: 2.2, labelY: 2.6, s: 1.05 },
  mesas: { p: [-1.1, 0, 1.0], h: 0.55, labelY: 1.0, s: 1.15 },
}

const COMP: Record<AssetKey, () => ReactNode> = {
  utensilios: () => <Utensilios />,
  cafetera: () => <Cafetera />,
  molino: () => <Molino />,
  estantes: () => <Estantes />,
  mesas: () => <Mesas />,
}

function useInteriorMats() {
  return useMemo(() => {
    const m = (color: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...o })
    return {
      barra: m('#7a5538', { roughness: 0.6 }),
      cubierta: m('#d8b88c', { roughness: 0.45 }),
      listones: m('#a77e56', { roughness: 0.6 }),
      lampara: m('#fff4df', { emissive: new THREE.Color('#ffcf8f'), emissiveIntensity: 1.1, roughness: 0.8, side: THREE.DoubleSide }),
      cuerda: m('#3a2c21'),
      rollo: m('#f7f1e6', { roughness: 1 }),
      tinta: m('#3a342e', { roughness: 1 }),
      rama: m('#4a3529', { roughness: 0.9 }),
      flor: m('#efb2bd', { roughness: 0.8 }),
      jarron: m('#2f3a45', { roughness: 0.3, metalness: 0.1 }),
      toko: m('#a07650', { roughness: 0.6 }),
      grava: m('#ece4d6', { roughness: 1 }),
      piedra: m('#d3cbbd', { roughness: 0.95 }),
    }
  }, [])
}

function Interior({ slots, reduced, onSelect, onCelebrated, showLabels, selected }: { slots: Slots; reduced?: boolean; onSelect?: (a: AssetKey) => void; onCelebrated?: (a: AssetKey) => void; showLabels?: boolean; selected?: AssetKey | null }) {
  const mats = useInteriorMats()
  const [hover, setHover] = useState<AssetKey | null>(null)
  const steam = useRef<THREE.Group>(null)
  const lamps = useRef<(THREE.Mesh | null)[]>([])

  useFrame(() => {
    // El vapor de la cafetera existe solo si la cafetera es real (o ya se materializó en la landing).
    if (steam.current) {
      const c = slots.cafetera
      steam.current.visible = !!c && (c.state === 'adquirido' || (c.forced ?? 0) > 1.1)
    }
    const t = sceneTime.value
    lamps.current.forEach((l, i) => { if (l) l.rotation.z = Math.sin(t * 0.6 + i) * 0.02 })
  })

  return (
    <group>
      {/* barra */}
      <group position={[1.3, 0, -1.9]}>
        <mesh material={mats.barra} position={[0, 0.47, 0]} castShadow receiveShadow><boxGeometry args={[3.8, 0.94, 0.62]} /></mesh>
        <mesh material={mats.cubierta} position={[0, 0.97, 0.03]} castShadow receiveShadow><boxGeometry args={[3.9, 0.06, 0.72]} /></mesh>
        {Array.from({ length: 30 }, (_, i) => (
          <mesh key={i} material={mats.listones} position={[-1.85 + i * 0.128, 0.46, 0.33]}><boxGeometry args={[0.07, 0.86, 0.03]} /></mesh>
        ))}
      </group>
      {/* lámparas de papel sobre la barra */}
      {[0.5, 1.5, 2.5].map((x, i) => (
        <group key={x} position={[x, 0, -1.9]}>
          <mesh material={mats.cuerda} position={[0, 2.25, 0]}><cylinderGeometry args={[0.006, 0.006, 0.6, 4]} /></mesh>
          <mesh ref={(el) => { lamps.current[i] = el }} material={mats.lampara} position={[0, 1.85, 0]} scale={[1, 0.85, 1]}>
            <sphereGeometry args={[0.2, 18, 12]} />
          </mesh>
        </group>
      ))}
      <pointLight position={[1.5, 1.7, -1.6]} color="#ffd29a" intensity={2.2} distance={5} decay={2} />

      {/* nicho tokonoma en el muro izquierdo */}
      <group position={[-3.85, 0, 0.9]}>
        <mesh material={mats.toko} position={[0.2, 0.1, 0]} castShadow receiveShadow><boxGeometry args={[0.5, 0.2, 1.3]} /></mesh>
        <mesh material={mats.rollo} position={[0.02, 1.45, 0]}><boxGeometry args={[0.01, 0.95, 0.34]} /></mesh>
        <mesh material={mats.tinta} position={[0.03, 1.55, 0.02]} rotation={[0.5, 0, 0]}><boxGeometry args={[0.005, 0.4, 0.02]} /></mesh>
        <mesh material={mats.tinta} position={[0.03, 1.33, -0.04]} rotation={[-0.3, 0, 0]}><boxGeometry args={[0.005, 0.22, 0.015]} /></mesh>
        <mesh material={mats.jarron} position={[0.22, 0.34, 0.32]} castShadow><sphereGeometry args={[0.13, 20, 14]} /></mesh>
        <mesh material={mats.rama} position={[0.25, 0.66, 0.38]} rotation={[0.3, 0, -0.25]}><cylinderGeometry args={[0.008, 0.012, 0.6, 5]} /></mesh>
        {[[0.33, 0.92, 0.47], [0.2, 0.84, 0.54], [0.37, 0.8, 0.35], [0.29, 0.97, 0.4]].map((p, i) => (
          <mesh key={i} material={mats.flor} position={p as [number, number, number]}><icosahedronGeometry args={[0.045, 0]} /></mesh>
        ))}
      </group>

      {/* objetos del plan */}
      {(Object.keys(SLOT_POS) as AssetKey[]).map((k) => {
        const s = slots[k]
        if (!s) return null
        const pos = SLOT_POS[k]
        const showLabel = showLabels && s.label && (hover === k || selected === k)
        return (
          <group
            key={k}
            position={pos.p}
            onPointerOver={(e) => { if (!showLabels) return; e.stopPropagation(); setHover(k); document.body.style.cursor = 'pointer' }}
            onPointerOut={() => { setHover((h) => (h === k ? null : h)); document.body.style.cursor = '' }}
            onClick={(e) => { if (!showLabels) return; e.stopPropagation(); onSelect?.(k) }}
          >
            <RevealSlot state={s.state} height={pos.h * pos.s} forced={s.forced} live={s} celebrate={s.celebrate} reduced={reduced} onCelebrated={() => onCelebrated?.(k)}>
              <group scale={pos.s}>{COMP[k]()}</group>
            </RevealSlot>
            {showLabel && (
              <Html position={[0, pos.labelY, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
                <span className={`slot-label is-${s.state}`}><span className="slot-dot" aria-hidden />{s.label}</span>
              </Html>
            )}
          </group>
        )
      })}
      {!reduced && slots.cafetera && (
        <group ref={steam} position={[2.3 - 0.29, 1.0 + 0.8, -1.95 + 0.32]} visible={false}>
          <Steam count={18} height={0.8} spread={0.04} size={0.8} opacity={0.35} />
        </group>
      )}
    </group>
  )
}

/** Jardín mínimo al costado: grava clara, estanque termal con vapor, cerezo y linterna. */
export function Garden({ low }: { low?: boolean }) {
  const mats = useInteriorMats()
  return (
    <group>
      <RoundedBox args={[4.2, 0.3, 7.6]} radius={0.08} position={[0, 0.15, 0]} material={mats.piedra} receiveShadow castShadow />
      <mesh material={mats.grava} position={[0, 0.31, 0]} receiveShadow><boxGeometry args={[3.9, 0.02, 7.3]} /></mesh>
      <group position={[0.15, 0.3, 1.5]}><Pond radius={0.95} steam low={low} /></group>
      <group position={[0.6, 0.3, -1.6]}><Sakura scale={0.95} seed={2} /></group>
      {!low && <group position={[0.6, 0.3, -1.6]}><Petals count={10} area={2.4} /></group>}
      <group position={[-1.2, 0.3, -0.1]}><StoneLantern /></group>
      <group position={[1.4, 0.3, 3.1]}><Rock size={0.32} /></group>
      <group position={[-1.3, 0.3, 2.9]}><Rock size={0.22} /></group>
    </group>
  )
}

interface CafeProps {
  slots: Slots
  open?: number
  showLabels?: boolean
  selected?: AssetKey | null
  onSelect?: (asset: AssetKey) => void
  onCelebrated?: (asset: AssetKey) => void
  reduced?: boolean
  quality?: 'high' | 'low'
  accent?: string
  stage?: Stage
  garden?: boolean
}

export function Cafe({ slots, open = 1, showLabels, selected, onSelect, onCelebrated, reduced, quality = 'high', accent = '#b5462e', stage = 4, garden = true }: CafeProps) {
  return (
    <group>
      <House W={8} D={5.6} accent={accent} open={open} reduced={reduced} stage={stage}>
        {stage >= 2 && <Interior slots={slots} reduced={reduced} onSelect={onSelect} onCelebrated={onCelebrated} showLabels={showLabels} selected={selected} />}
      </House>
      {garden && <group position={[6.7, 0, 0.55]}><Garden low={quality === 'low'} /></group>}
    </group>
  )
}

/** Casa para negocios sin escena propia: misma arquitectura, interior sereno y vacío. */
export function Pavilion({ accent = '#3f5678', reduced }: { accent?: string; reduced?: boolean }) {
  return (
    <group>
      <House W={6.4} D={4.8} accent={accent} open={0} reduced={reduced} />
      <group position={[-4.6, 0, 2.2]}><Sakura scale={0.85} seed={7} /></group>
      <group position={[4.2, 0, 2.6]}><StoneLantern /></group>
    </group>
  )
}

/** Terreno vacío para un negocio nuevo: estacas y cuerda sobre grava. */
export function EmptyPlot() {
  const mats = useInteriorMats()
  const corners: [number, number][] = [[-3.2, -2.4], [3.2, -2.4], [3.2, 2.4], [-3.2, 2.4]]
  return (
    <group>
      <RoundedBox args={[7.6, 0.3, 6]} radius={0.08} position={[0, 0.15, 0]} material={mats.piedra} receiveShadow />
      <mesh material={mats.grava} position={[0, 0.31, 0]} receiveShadow><boxGeometry args={[7.2, 0.02, 5.6]} /></mesh>
      {corners.map(([x, z], i) => (
        <mesh key={i} material={mats.barra} position={[x, 0.62, z]} castShadow><boxGeometry args={[0.07, 0.62, 0.07]} /></mesh>
      ))}
      {corners.map(([x, z], i) => {
        const [nx, nz] = corners[(i + 1) % 4]
        const len = Math.hypot(nx - x, nz - z)
        return (
          <mesh key={`c${i}`} material={mats.flor} position={[(x + nx) / 2, 0.86, (z + nz) / 2]} rotation={[0, Math.atan2(nx - x, nz - z) + Math.PI / 2, 0]}>
            <boxGeometry args={[len, 0.012, 0.012]} />
          </mesh>
        )
      })}
    </group>
  )
}
