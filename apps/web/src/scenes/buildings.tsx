import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { sceneTime } from './reveal'
import { Steam } from './ambient'
import type { BuildingStyle } from '../data/types'

/*
  Arquitectura de Savia. Tres casas con personalidad propia y cinco etapas que siguen el ahorro:
    0 terreno marcado · 1 estructura y andamio · 2 muros y techo · 3 casa vestida (noren, faroles)
    4 casa plena (letrero, estandarte, luz).
  Paleta: madera oscura #302820, bambú #8A6A48, arena #E8DDC7, oro #AD8045, sakura #CDA3A0.
*/

export type Stage = 0 | 1 | 2 | 3 | 4
export const FLOOR_Y = 0.5
export const WALL_H = 2.55

/* ───────────────────────── texturas en canvas (sin descargas) ───────────────────────── */

const texCache = new Map<string, THREE.Texture>()
function canvasTex(key: string, w: number, h: number, draw: (x: CanvasRenderingContext2D) => void) {
  const hit = texCache.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  texCache.set(key, t)
  return t
}

export const tilesTex = () => canvasTex('tiles', 128, 128, (x) => {
  const g = x.createLinearGradient(0, 0, 128, 0)
  g.addColorStop(0, '#2f3338'); g.addColorStop(0.35, '#5d636a'); g.addColorStop(0.55, '#4a4f56'); g.addColorStop(1, '#2c3035')
  x.fillStyle = g; x.fillRect(0, 0, 128, 128)
  x.fillStyle = 'rgba(15,17,20,0.45)'
  for (let y = 0; y < 128; y += 32) x.fillRect(0, y, 128, 4)
})

export const thatchTex = () => canvasTex('thatch', 256, 256, (x) => {
  x.fillStyle = '#9c7c4c'; x.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 1400; i++) {
    const px = Math.random() * 256, py = Math.random() * 256
    x.strokeStyle = Math.random() > 0.5 ? 'rgba(70,50,25,0.35)' : 'rgba(225,195,140,0.35)'
    x.lineWidth = 1
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + (Math.random() - 0.5) * 3, py + 10 + Math.random() * 10); x.stroke()
  }
  x.fillStyle = 'rgba(50,35,20,0.25)'
  for (let y = 0; y < 256; y += 42) x.fillRect(0, y, 256, 3)
})

export const plankTex = () => canvasTex('planks', 256, 256, (x) => {
  const tones = ['#b8946a', '#ad885e', '#c09d72', '#b38f64']
  for (let i = 0; i < 8; i++) {
    x.fillStyle = tones[i % tones.length]; x.fillRect(0, i * 32, 256, 32)
    x.fillStyle = 'rgba(80,55,30,0.12)'
    for (let k = 0; k < 6; k++) x.fillRect(0, i * 32 + 4 + k * 5, 256, 1)
    x.fillStyle = 'rgba(48,40,32,0.45)'; x.fillRect(0, i * 32, 256, 1.5)
    x.fillRect(((i * 97) % 200) + 20, i * 32, 1.5, 32)
  }
})

/** Muro namako: rombos de teja gris con juntas blancas (almacén kura). */
export const namakoTex = () => canvasTex('namako', 128, 128, (x) => {
  x.fillStyle = '#ece6da'; x.fillRect(0, 0, 128, 128)
  x.save(); x.translate(64, 64); x.rotate(Math.PI / 4)
  x.fillStyle = '#4b4f55'
  for (let i = -3; i < 3; i++) for (let j = -3; j < 3; j++) x.fillRect(i * 32 + 3, j * 32 + 3, 26, 26)
  x.restore()
})

export const stoneWallTex = () => canvasTex('stonewall', 256, 128, (x) => {
  x.fillStyle = '#6d675e'; x.fillRect(0, 0, 256, 128)
  let y = 0
  while (y < 128) {
    const h = 18 + Math.random() * 14
    let px = -Math.random() * 30
    while (px < 256) {
      const w = 26 + Math.random() * 30
      const v = 110 + Math.floor(Math.random() * 40)
      x.fillStyle = `rgb(${v + 12},${v + 6},${v - 4})`
      x.beginPath(); x.roundRect(px + 2, y + 2, w - 4, h - 4, 5); x.fill()
      px += w
    }
    y += h
  }
})

function norenTex(color: string, mark: 'gota' | 'circulo' | 'onda') {
  return canvasTex(`noren-${color}-${mark}`, 256, 192, (x) => {
    x.fillStyle = color; x.fillRect(0, 0, 256, 192)
    x.fillStyle = 'rgba(255,248,236,0.95)'; x.strokeStyle = 'rgba(255,248,236,0.95)'
    if (mark === 'gota') {
      x.beginPath(); x.moveTo(128, 46); x.bezierCurveTo(150, 82, 160, 98, 160, 116); x.arc(128, 116, 32, 0, Math.PI); x.bezierCurveTo(96, 98, 106, 82, 128, 46); x.fill()
    } else if (mark === 'circulo') {
      x.lineWidth = 9; x.beginPath(); x.arc(128, 100, 38, 0.3, Math.PI * 2 - 0.2); x.stroke()
    } else {
      x.lineWidth = 8
      for (let k = 0; k < 3; k++) { x.beginPath(); x.arc(128, 128 + k * 2, 22 + k * 16, Math.PI, Math.PI * 2); x.stroke() }
    }
    x.fillStyle = 'rgba(0,0,0,0.12)'
    x.fillRect(84, 0, 3, 192); x.fillRect(169, 0, 3, 192)
  })
}

/* ───────────────────────── geometría de techos ───────────────────────── */

/**
 * Techo a cuatro aguas construido por faldones (aristas limpias).
 * `curve` > 1 da la curva cóncava "sori" de las tejas; < 1 da el volumen convexo de la paja.
 */
export function hipRoof(W: number, D: number, H: number, over: number, lift: number, curve = 1.45) {
  const hw = W / 2 + over
  const hd = D / 2 + over
  const r = Math.max(0.01, hw - hd)
  const nu = 18, nv = 12
  const faces: THREE.BufferGeometry[] = []
  const V = (a: number, b: number) => new THREE.Vector2(a, b)
  const defs: [THREE.Vector2, THREE.Vector2, THREE.Vector2, THREE.Vector2][] = [
    [V(-r, 0), V(r, 0), V(-hw, hd), V(hw, hd)],
    [V(r, 0), V(-r, 0), V(hw, -hd), V(-hw, -hd)],
    [V(r, 0), V(r, 0), V(hw, hd), V(hw, -hd)],
    [V(-r, 0), V(-r, 0), V(-hw, -hd), V(-hw, hd)],
  ]
  for (const [t0, t1, b0, b1] of defs) {
    const pos: number[] = [], uv: number[] = [], idx: number[] = []
    const eave = b0.distanceTo(b1)
    for (let j = 0; j <= nv; j++) {
      const v = j / nv
      for (let i = 0; i <= nu; i++) {
        const u = i / nu
        const p = t0.clone().lerp(t1, u).lerp(b0.clone().lerp(b1, u), v)
        const corner = Math.pow(Math.abs(u * 2 - 1), 4)
        const y = H * Math.pow(1 - v, curve) + lift * Math.pow(v, 5) * (0.35 + corner * 0.9)
        pos.push(p.x, y, p.y)
        uv.push(u * eave * 3.2, v * 7)
      }
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1
      idx.push(a, c, b, b, c, d)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    g.computeVertexNormals()
    if (g.attributes.normal.getY(Math.floor(g.attributes.normal.count / 2)) < 0) {
      g.setIndex(idx.map((_, k) => idx[k - (k % 3) + (2 - (k % 3))]))
      g.computeVertexNormals()
    }
    faces.push(g)
  }
  return mergeGeometries(faces)!
}

/** Techo a dos aguas (kirizuma) con leve curva, para el almacén. */
function gableRoof(W: number, D: number, H: number, over: number) {
  const hw = W / 2 + over, hd = D / 2 + over * 0.7
  const parts: THREE.BufferGeometry[] = []
  for (const s of [1, -1]) {
    const g = new THREE.PlaneGeometry(hw * 2, Math.hypot(hd, H), 12, 8)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const v = THREE.MathUtils.clamp(p.getY(i) / Math.hypot(hd, H) + 0.5, 0, 1) // 0 alero · 1 cumbrera
      const z = s * hd * (1 - v)
      const y = H * Math.pow(v, 0.85)
      p.setXYZ(i, p.getX(i), y, z)
    }
    g.computeVertexNormals()
    // Normales hacia arriba en ambos faldones (el material de tejas es de una cara).
    if (g.attributes.normal.getY(Math.floor(g.attributes.normal.count / 2)) < 0) {
      g.setIndex(Array.from(g.index!.array).map((_, k, arr) => arr[k - (k % 3) + (2 - (k % 3))]))
      g.computeVertexNormals()
    }
    parts.push(g)
  }
  return mergeGeometries(parts)!
}

/* ───────────────────────── materiales ───────────────────────── */

export function useBuildMats(accent: string, mark: 'gota' | 'circulo' | 'onda' = 'gota') {
  return useMemo(() => {
    const m = (color: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o })
    const planks = plankTex().clone(); planks.repeat.set(2, 1.4); planks.needsUpdate = true
    const stone = stoneWallTex().clone(); stone.repeat.set(3, 0.6); stone.needsUpdate = true
    return {
      piedra: m('#ffffff', { map: stone, roughness: 0.95 }),
      piedraLisa: m('#8f887c', { roughness: 0.9 }),
      madera: m('#302820', { roughness: 0.6 }),
      maderaMedia: m('#5b4430', { roughness: 0.65 }),
      bambu: m('#8a6a48', { roughness: 0.55 }),
      piso: m('#ffffff', { map: planks, roughness: 0.55 }),
      revoque: m('#efe6d4', { roughness: 0.95 }),
      zocalo: m('#4a3a2c', { roughness: 0.7 }),
      papel: m('#fbf4e6', { roughness: 0.9, emissive: new THREE.Color('#ffcf8f'), emissiveIntensity: 0.0 }),
      papelLuz: m('#fbf4e6', { roughness: 0.9, emissive: new THREE.Color('#ffcf8f'), emissiveIntensity: 0.45 }),
      teja: m('#ffffff', { map: tilesTex(), roughness: 0.5, metalness: 0.2, transparent: true }),
      paja: m('#ffffff', { map: thatchTex(), roughness: 1, transparent: true }),
      alero: m('#3a2c20', { roughness: 0.7, side: THREE.BackSide, transparent: true }),
      cumbrera: m('#26292d', { roughness: 0.45, metalness: 0.25, transparent: true }),
      namako: (() => { const t = namakoTex().clone(); t.repeat.set(3, 1); t.needsUpdate = true; return m('#ffffff', { map: t, roughness: 0.8 }) })(),
      blanco: m('#f3efe7', { roughness: 0.92 }),
      noren: m('#ffffff', { map: norenTex(accent, mark), roughness: 1, side: THREE.DoubleSide }),
      farol: m('#d8643a', { emissive: new THREE.Color('#ff9a5c'), emissiveIntensity: 0.9, roughness: 0.75 }),
      farolTapa: m('#2a2420', { roughness: 0.6 }),
      oro: m('#ad8045', { roughness: 0.35, metalness: 0.7 }),
      acento: m(accent, { roughness: 0.8 }),
      andamio: m('#a88b62', { roughness: 0.7 }),
      cuerda: m('#ad8045', { roughness: 0.6 }),
    }
  }, [accent, mark])
}
type Mats = ReturnType<typeof useBuildMats>

/* ───────────────────────── piezas ───────────────────────── */

/** Aparición suave de piezas nuevas (cuando el ahorro hace avanzar la etapa). */
export function Grow({ children, reduced, delay = 0 }: { children: ReactNode; reduced?: boolean; delay?: number }) {
  const ref = useRef<THREE.Group>(null)
  const t = useRef(reduced ? 1 : -delay)
  useEffect(() => { t.current = reduced ? 1 : -delay }, [reduced, delay])
  useFrame((_, dt) => {
    if (!ref.current || t.current >= 1) return
    t.current = Math.min(1, t.current + dt / 1.4)
    const k = Math.max(0, t.current)
    const e = 1 - Math.pow(1 - k, 3)
    ref.current.scale.set(1, Math.max(0.001, e), 1)
  })
  return <group ref={ref} scale={[1, reduced ? 1 : 0.001, 1]}>{children}</group>
}

function Shoji({ w, h, mats, lit }: { w: number; h: number; mats: Mats; lit: boolean }) {
  return (
    <group>
      <mesh material={lit ? mats.papelLuz : mats.papel}><boxGeometry args={[w, h, 0.03]} /></mesh>
      {[-w / 2 + 0.025, w / 2 - 0.025].map((x) => <mesh key={x} material={mats.madera} position={[x, 0, 0.02]}><boxGeometry args={[0.05, h, 0.04]} /></mesh>)}
      {[-h / 2 + 0.025, h / 2 - 0.025].map((y) => <mesh key={y} material={mats.madera} position={[0, y, 0.02]}><boxGeometry args={[w, 0.05, 0.04]} /></mesh>)}
      {[1, 2].map((i) => <mesh key={`c${i}`} material={mats.madera} position={[-w / 2 + (i * w) / 3, 0.1, 0.025]}><boxGeometry args={[0.018, h - 0.25, 0.02]} /></mesh>)}
      {[1, 2, 3].map((i) => <mesh key={`r${i}`} material={mats.madera} position={[0, -h / 2 + 0.25 + (i * (h - 0.25)) / 4, 0.025]}><boxGeometry args={[w - 0.05, 0.018, 0.02]} /></mesh>)}
      <mesh material={mats.zocalo} position={[0, -h / 2 + 0.12, 0.02]}><boxGeometry args={[w - 0.06, 0.2, 0.03]} /></mesh>
    </group>
  )
}

function Wall({ len, mats, h = WALL_H }: { len: number; mats: Mats; h?: number }) {
  return (
    <group>
      <mesh material={mats.zocalo} position={[0, 0.45, 0]} receiveShadow castShadow><boxGeometry args={[len, 0.9, 0.14]} /></mesh>
      <mesh material={mats.revoque} position={[0, 0.9 + (h - 0.9) / 2, 0]} receiveShadow castShadow><boxGeometry args={[len, h - 0.9, 0.12]} /></mesh>
    </group>
  )
}

function Chochin({ mats, phase = 0 }: { mats: Mats; phase?: number }) {
  const ref = useRef<THREE.Group>(null)
  useFrame(() => { if (ref.current) ref.current.rotation.z = Math.sin(sceneTime.value * 0.9 + phase) * 0.05 })
  return (
    <group ref={ref}>
      <mesh material={mats.farolTapa} position={[0, -0.12, 0]}><cylinderGeometry args={[0.005, 0.005, 0.24, 4]} /></mesh>
      <mesh material={mats.farolTapa} position={[0, -0.25, 0]}><cylinderGeometry args={[0.09, 0.09, 0.04, 14]} /></mesh>
      <mesh material={mats.farol} position={[0, -0.47, 0]} scale={[1, 1.3, 1]}><sphereGeometry args={[0.16, 18, 14]} /></mesh>
      <mesh material={mats.farolTapa} position={[0, -0.69, 0]}><cylinderGeometry args={[0.08, 0.08, 0.04, 14]} /></mesh>
    </group>
  )
}

function Noren({ mats, w = 1.5 }: { mats: Mats; w?: number }) {
  const geo = useMemo(() => { const g = new THREE.PlaneGeometry(w, 0.85, 12, 6); g.translate(0, -0.425, 0); return g }, [w])
  const base = useMemo(() => Float32Array.from(geo.attributes.position.array), [geo])
  useFrame(() => {
    const p = geo.attributes.position, t = sceneTime.value
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(t * 1.1 + base[i * 3] * 3) * 0.025 * -base[i * 3 + 1])
    p.needsUpdate = true
  })
  return <mesh geometry={geo} material={mats.noren} />
}

/** Estandarte vertical (nobori) que ondea: la casa en su etapa plena. */
function Nobori({ mats }: { mats: Mats }) {
  const geo = useMemo(() => { const g = new THREE.PlaneGeometry(0.5, 1.7, 4, 10); g.translate(0.25, -0.85, 0); return g }, [])
  const base = useMemo(() => Float32Array.from(geo.attributes.position.array), [geo])
  useFrame(() => {
    const p = geo.attributes.position, t = sceneTime.value
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(t * 1.6 + base[i * 3 + 1] * 2.2) * 0.06 * base[i * 3])
    p.needsUpdate = true
  })
  return (
    <group>
      <mesh material={mats.madera} position={[0, 1.4, 0]} castShadow><cylinderGeometry args={[0.03, 0.035, 2.8, 8]} /></mesh>
      <mesh geometry={geo} material={mats.acento} position={[0.03, 2.65, 0]} />
    </group>
  )
}

/** Andamio de bambú con cuerdas y una pila de madera: casa en construcción. */
function Scaffold({ W, D, mats }: { W: number; D: number; mats: Mats }) {
  const poles: [number, number][] = [[-W / 2 - 0.4, D / 2 + 0.4], [W / 2 + 0.4, D / 2 + 0.4], [W / 2 + 0.4, -D / 2 - 0.4], [-W / 2 - 0.4, -D / 2 - 0.4], [0, D / 2 + 0.4]]
  return (
    <group>
      {poles.map(([x, z], i) => <mesh key={i} material={mats.andamio} position={[x, 1.9, z]} castShadow><cylinderGeometry args={[0.045, 0.05, 3.8, 6]} /></mesh>)}
      {[1.2, 2.6].map((y) => (
        <group key={y}>
          <mesh material={mats.andamio} position={[0, y, D / 2 + 0.4]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.035, 0.035, W + 0.8, 6]} /></mesh>
          <mesh material={mats.andamio} position={[W / 2 + 0.4, y, 0]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.035, 0.035, D + 0.8, 6]} /></mesh>
        </group>
      ))}
      {/* pila de tablas y vigas */}
      <group position={[W / 2 + 1.3, 0, D / 2 + 1.2]} rotation={[0, 0.3, 0]}>
        {[0, 1, 2].map((k) => <mesh key={k} material={mats.bambu} position={[0, 0.08 + k * 0.13, 0]} castShadow><boxGeometry args={[1.8, 0.12, 0.5 - k * 0.08]} /></mesh>)}
      </group>
    </group>
  )
}

/** Etapa 0: terreno marcado con piedras de cimiento, estacas y cuerda dorada. */
export function Foundation({ W, D, mats }: { W: number; D: number; mats: Mats }) {
  const corners: [number, number][] = [[-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2], [-W / 2, D / 2]]
  return (
    <group>
      {corners.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh material={mats.piedraLisa} position={[0, 0.1, 0]} castShadow receiveShadow><cylinderGeometry args={[0.32, 0.38, 0.2, 7]} /></mesh>
          <mesh material={mats.madera} position={[0, 0.55, 0]} castShadow><boxGeometry args={[0.08, 0.7, 0.08]} /></mesh>
        </group>
      ))}
      {corners.map(([x, z], i) => {
        const [nx, nz] = corners[(i + 1) % 4]
        const len = Math.hypot(nx - x, nz - z)
        return <mesh key={`c${i}`} material={mats.cuerda} position={[(x + nx) / 2, 0.82, (z + nz) / 2]} rotation={[0, Math.atan2(nx - x, nz - z) + Math.PI / 2, 0]}><boxGeometry args={[len, 0.015, 0.015]} /></mesh>
      })}
    </group>
  )
}

/** Base común: zócalo de piedra, piso de madera, engawa y escalón. */
function Base({ W, D, mats }: { W: number; D: number; mats: Mats }) {
  return (
    <group>
      <mesh material={mats.piedra} position={[0, FLOOR_Y / 2, 0.45]} receiveShadow castShadow><boxGeometry args={[W + 0.9, FLOOR_Y, D + 1.8]} /></mesh>
      <mesh material={mats.piso} position={[0, FLOOR_Y + 0.02, 0]} receiveShadow><boxGeometry args={[W, 0.04, D]} /></mesh>
      <mesh material={mats.bambu} position={[0, FLOOR_Y + 0.02, D / 2 + 0.6]} receiveShadow castShadow><boxGeometry args={[W + 0.4, 0.06, 1.1]} /></mesh>
      <RoundedBox args={[1.6, 0.22, 0.5]} radius={0.05} position={[-W / 4, 0.11, D / 2 + 1.6]} material={mats.piedraLisa} receiveShadow castShadow />
    </group>
  )
}

function Frame({ W, D, mats, front }: { W: number; D: number; mats: Mats; front: boolean }) {
  const xs = [-W / 2, -W / 4, 0, W / 4, W / 2]
  const posts: [number, number][] = front ? [...xs.map((x) => [x, D / 2] as [number, number]), [W / 2, 0]] : [...xs.map((x) => [x, -D / 2] as [number, number]), [-W / 2, 0]]
  return (
    <group>
      {posts.map(([x, z], i) => <mesh key={i} material={mats.madera} position={[x, FLOOR_Y + WALL_H / 2, z]} castShadow><boxGeometry args={[0.16, WALL_H, 0.16]} /></mesh>)}
      {front ? (
        <>
          <mesh material={mats.madera} position={[0, FLOOR_Y + WALL_H, D / 2]} castShadow><boxGeometry args={[W + 0.2, 0.18, 0.2]} /></mesh>
          <mesh material={mats.madera} position={[W / 2, FLOOR_Y + WALL_H, 0]} castShadow><boxGeometry args={[0.2, 0.18, D + 0.2]} /></mesh>
        </>
      ) : (
        <>
          <mesh material={mats.madera} position={[0, FLOOR_Y + WALL_H, -D / 2]} castShadow><boxGeometry args={[W + 0.2, 0.18, 0.2]} /></mesh>
          <mesh material={mats.madera} position={[-W / 2, FLOOR_Y + WALL_H, 0]} castShadow><boxGeometry args={[0.2, 0.18, D + 0.2]} /></mesh>
        </>
      )}
    </group>
  )
}

/* ───────────────────────── casas ───────────────────────── */

interface CommonProps {
  stage: Stage
  accent?: string
  reduced?: boolean
}

/**
 * Machiya (cafetería): techo de tejas con curva sori, frente de shoji, noren y farolillos.
 * `open` (0..1) eleva el techo y baja el frente para ver el interior en corte.
 */
export function Machiya({ stage, accent = '#b5462e', reduced, open = 0, W = 8, D = 5.6, children }: CommonProps & { open?: number; W?: number; D?: number; children?: ReactNode }) {
  const mats = useBuildMats(accent, 'gota')
  const roofGeo = useMemo(() => hipRoof(W + 0.3, D + 0.3, 1.75, 0.95, 0.32), [W, D])
  const roof = useRef<THREE.Group>(null)
  const front = useRef<THREE.Group>(null)
  const target = useRef(open)
  target.current = open
  const cur = useRef(open)
  useFrame((_, dt) => {
    cur.current += (target.current - cur.current) * (1 - Math.exp(-Math.min(dt, 0.1) * (reduced ? 60 : 2.4)))
    const o = cur.current
    if (roof.current) {
      roof.current.position.y = FLOOR_Y + WALL_H + 0.12 + o * 6
      roof.current.visible = o < 0.97
      mats.teja.opacity = mats.alero.opacity = mats.cumbrera.opacity = 1 - o
    }
    if (front.current) { front.current.position.y = -o * (WALL_H + 0.3); front.current.visible = o < 0.97 }
  })
  if (stage === 0) return <Foundation W={W} D={D} mats={mats} />
  const bay = W / 4
  const lit = stage >= 3
  return (
    <group>
      <Base W={W} D={D} mats={mats} />
      <Frame W={W} D={D} mats={mats} front={false} />
      {stage === 1 && <><Frame W={W} D={D} mats={mats} front /><Scaffold W={W} D={D} mats={mats} /></>}
      {stage >= 2 && (
        <Grow reduced={reduced}>
          <group position={[0, FLOOR_Y, -D / 2]}><Wall len={W} mats={mats} /></group>
          <group position={[-W / 2, FLOOR_Y, 0]} rotation={[0, Math.PI / 2, 0]}><Wall len={D} mats={mats} /></group>
        </Grow>
      )}
      <group position={[0, FLOOR_Y + 0.04, 0]}>{children}</group>
      {stage >= 2 && (
        <group ref={front}>
          <Frame W={W} D={D} mats={mats} front />
          {[0, 2, 3].map((i) => (
            <group key={i} position={[-W / 2 + bay * (i + 0.5), FLOOR_Y + WALL_H / 2 - 0.05, D / 2]}><Shoji w={bay - 0.18} h={WALL_H - 0.12} mats={mats} lit={lit} /></group>
          ))}
          <group position={[W / 2, FLOOR_Y, 0]} rotation={[0, -Math.PI / 2, 0]}><Wall len={D} mats={mats} /></group>
          {stage >= 3 && (
            <>
              <group position={[-W / 2 + bay * 1.5, FLOOR_Y + WALL_H - 0.08, D / 2 + 0.05]}><Noren mats={mats} w={bay - 0.22} /></group>
              <group position={[-W / 2 + bay * 0.95 - 0.25, FLOOR_Y + WALL_H + 0.05, D / 2 + 1.05]}><Chochin mats={mats} /></group>
              <group position={[-W / 2 + bay * 2.05 + 0.25, FLOOR_Y + WALL_H + 0.05, D / 2 + 1.05]}><Chochin mats={mats} phase={1.3} /></group>
            </>
          )}
          {stage >= 4 && (
            <>
              {/* letrero kanban sobre la entrada */}
              <mesh material={mats.madera} position={[-W / 2 + bay * 1.5, FLOOR_Y + WALL_H + 0.42, D / 2 + 0.25]} castShadow><boxGeometry args={[1.8, 0.42, 0.08]} /></mesh>
              <mesh material={mats.oro} position={[-W / 2 + bay * 1.5, FLOOR_Y + WALL_H + 0.42, D / 2 + 0.3]}><boxGeometry args={[1.6, 0.06, 0.02]} /></mesh>
              <group position={[W / 2 + 0.9, FLOOR_Y, D / 2 + 1.1]}><Nobori mats={mats} /></group>
            </>
          )}
        </group>
      )}
      {stage >= 2 && (
        <Grow reduced={reduced} delay={0.4}>
          <group ref={roof} position={[0, FLOOR_Y + WALL_H + 0.12, 0]}>
            <mesh geometry={roofGeo} material={mats.teja} castShadow receiveShadow />
            <mesh geometry={roofGeo} material={mats.alero} position={[0, -0.09, 0]} />
            <RoundedBox args={[Math.max(0.6, W - D) + 0.9, 0.24, 0.32]} radius={0.06} position={[0, 1.8, 0]} material={mats.cumbrera} castShadow />
            {[-1, 1].map((s) => <RoundedBox key={s} args={[0.26, 0.4, 0.36]} radius={0.06} position={[s * ((Math.max(0.6, W - D) + 0.9) / 2), 1.88, 0]} material={mats.cumbrera} />)}
          </group>
        </Grow>
      )}
    </group>
  )
}

/** Chaya (repostería): casa de té con techo de paja grueso y ventana redonda marumado. */
export function Chaya({ stage, accent = '#cda3a0', reduced }: CommonProps) {
  const W = 6.2, D = 4.6
  const mats = useBuildMats(accent, 'circulo')
  const roofGeo = useMemo(() => hipRoof(W + 0.2, D + 0.2, 2.5, 0.8, 0.05, 0.75), [])
  if (stage === 0) return <Foundation W={W} D={D} mats={mats} />
  const lit = stage >= 3
  return (
    <group>
      <Base W={W} D={D} mats={mats} />
      <Frame W={W} D={D} mats={mats} front={false} />
      <Frame W={W} D={D} mats={mats} front />
      {stage === 1 && <Scaffold W={W} D={D} mats={mats} />}
      {stage >= 2 && (
        <>
          <Grow reduced={reduced}>
            <group position={[0, FLOOR_Y, -D / 2]}><Wall len={W} mats={mats} /></group>
            <group position={[-W / 2, FLOOR_Y, 0]} rotation={[0, Math.PI / 2, 0]}><Wall len={D} mats={mats} /></group>
            <group position={[W / 2, FLOOR_Y, 0]} rotation={[0, -Math.PI / 2, 0]}><Wall len={D} mats={mats} /></group>
            {/* frente: muro con ventana redonda y puerta corrediza */}
            <group position={[-W / 4 - 0.3, FLOOR_Y, D / 2]}><Wall len={W / 2 - 0.6} mats={mats} /></group>
            <group position={[W / 4 + 0.75, FLOOR_Y + WALL_H / 2 - 0.05, D / 2]}><Shoji w={1.4} h={WALL_H - 0.12} mats={mats} lit={lit} /></group>
            <group position={[-W / 4 - 0.3, FLOOR_Y + 1.65, D / 2 + 0.08]}>
              <mesh material={lit ? mats.papelLuz : mats.papel}><circleGeometry args={[0.52, 32]} /></mesh>
              <mesh material={mats.madera} position={[0, 0, 0.02]}><torusGeometry args={[0.55, 0.06, 10, 36]} /></mesh>
              <mesh material={mats.bambu} position={[0, 0, 0.03]}><boxGeometry args={[0.03, 1.0, 0.02]} /></mesh>
              <mesh material={mats.bambu} position={[0, 0, 0.03]}><boxGeometry args={[1.0, 0.03, 0.02]} /></mesh>
            </group>
          </Grow>
          <Grow reduced={reduced} delay={0.4}>
            <group position={[0, FLOOR_Y + WALL_H + 0.1, 0]}>
              <mesh geometry={roofGeo} material={mats.paja} castShadow receiveShadow />
              <mesh geometry={roofGeo} material={mats.alero} position={[0, -0.12, 0]} />
              <RoundedBox args={[W - D + 1.2, 0.34, 0.5]} radius={0.12} position={[0, 2.5, 0]} material={mats.madera} castShadow />
            </group>
          </Grow>
        </>
      )}
      {stage >= 3 && (
        <>
          <group position={[W / 4 + 0.75, FLOOR_Y + WALL_H - 0.08, D / 2 + 0.08]}><Noren mats={mats} w={1.3} /></group>
          <group position={[W / 2 + 0.3, FLOOR_Y + WALL_H, D / 2 + 0.9]}><Chochin mats={mats} /></group>
        </>
      )}
      {stage >= 4 && <group position={[-W / 2 - 0.8, FLOOR_Y, D / 2 + 1]}><Nobori mats={mats} /></group>}
    </group>
  )
}

/** Kura (taller): almacén de muros blancos, zócalo namako, techo a dos aguas y chimenea de horno. */
export function Kura({ stage, accent = '#3f5678', reduced }: CommonProps) {
  const W = 5.4, D = 4.4, H = 3.6
  const mats = useBuildMats(accent, 'onda')
  const roofGeo = useMemo(() => gableRoof(W, D, 1.6, 0.6), [])
  if (stage === 0) return <Foundation W={W} D={D} mats={mats} />
  const lit = stage >= 3
  return (
    <group>
      <mesh material={mats.piedra} position={[0, FLOOR_Y / 2, 0.3]} receiveShadow castShadow><boxGeometry args={[W + 0.8, FLOOR_Y, D + 1.4]} /></mesh>
      {stage === 1 && (
        <>
          {[[-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2], [-W / 2, D / 2]].map(([x, z], i) => (
            <mesh key={i} material={mats.madera} position={[x, FLOOR_Y + H / 2, z]} castShadow><boxGeometry args={[0.2, H, 0.2]} /></mesh>
          ))}
          <Scaffold W={W} D={D} mats={mats} />
        </>
      )}
      {stage >= 2 && (
        <>
          <Grow reduced={reduced}>
            <mesh material={mats.namako} position={[0, FLOOR_Y + 0.6, 0]} castShadow receiveShadow><boxGeometry args={[W, 1.2, D]} /></mesh>
            <mesh material={mats.blanco} position={[0, FLOOR_Y + 1.2 + (H - 1.2) / 2, 0]} castShadow receiveShadow><boxGeometry args={[W - 0.04, H - 1.2, D - 0.04]} /></mesh>
            <mesh material={mats.madera} position={[0, FLOOR_Y + H, 0]} castShadow><boxGeometry args={[W + 0.2, 0.16, D + 0.2]} /></mesh>
            {/* puerta pesada y ventanita */}
            <mesh material={mats.madera} position={[0.9, FLOOR_Y + 1.05, D / 2 + 0.03]} castShadow><boxGeometry args={[1.3, 2.1, 0.08]} /></mesh>
            <mesh material={mats.oro} position={[0.9, FLOOR_Y + 1.05, D / 2 + 0.08]}><boxGeometry args={[0.06, 0.4, 0.02]} /></mesh>
            <mesh material={lit ? mats.papelLuz : mats.madera} position={[-1.3, FLOOR_Y + 2.6, D / 2 + 0.03]}><boxGeometry args={[0.7, 0.55, 0.06]} /></mesh>
          </Grow>
          <Grow reduced={reduced} delay={0.4}>
            <group position={[0, FLOOR_Y + H + 0.05, 0]}>
              <mesh geometry={roofGeo} material={mats.teja} castShadow receiveShadow />
              <mesh geometry={roofGeo} material={mats.alero} position={[0, -0.08, 0]} />
              <RoundedBox args={[W + 1.3, 0.22, 0.3]} radius={0.06} position={[0, 1.62, 0]} material={mats.cumbrera} castShadow />
            </group>
            {/* chimenea del horno */}
            <mesh material={mats.piedraLisa} position={[-W / 2 + 0.8, FLOOR_Y + H + 1.2, -0.6]} castShadow><boxGeometry args={[0.55, 2.4, 0.55]} /></mesh>
          </Grow>
        </>
      )}
      {stage >= 3 && (
        <>
          <group position={[0.9, FLOOR_Y + 2.15, D / 2 + 0.1]}><Noren mats={mats} w={1.3} /></group>
          {!reduced && <group position={[-W / 2 + 0.8, FLOOR_Y + H + 2.45, -0.6]}><Steam count={16} height={2.2} spread={0.12} size={2.2} opacity={0.25} /></group>}
        </>
      )}
      {stage >= 4 && <group position={[W / 2 + 0.8, 0, D / 2 + 0.8]}><Nobori mats={mats} /></group>}
    </group>
  )
}

/** Elige la arquitectura del negocio. La huella sirve para colocar etiquetas y cámaras. */
export function Building({ style, stage, accent, reduced }: { style: BuildingStyle } & CommonProps) {
  if (style === 'chaya') return <Chaya stage={stage} accent={accent} reduced={reduced} />
  if (style === 'kura') return <Kura stage={stage} accent={accent} reduced={reduced} />
  return <Machiya stage={stage} accent={accent} reduced={reduced} />
}

export const ROOF_TOP: Record<BuildingStyle, number> = { machiya: 5.4, chaya: 5.8, kura: 6.4 }
