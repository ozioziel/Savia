import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { sceneTime } from './reveal'
import { stoneWallTex } from './buildings'

/*
  Jardín japonés de Savia: estanque de borde natural con koi, puente arqueado, sendas de piedras,
  terrazas con muro de piedra, karesansui y árboles estilizados de silueta facetada.
  Todo procedural y con pocas llamadas de dibujo (geometrías fusionadas por elemento).
*/

let seedState = 1
const rnd = () => ((seedState = (seedState * 9301 + 49297) % 233280) / 233280)
const seeded = (s: number) => { seedState = s * 7919 + 13 }

/* ───────────────────────── suelo ───────────────────────── */

/** Arena clara con grano muy fino, extendida hasta perderse en la neblina. */
export function Ground() {
  const mat = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 256
    const x = c.getContext('2d')!
    x.fillStyle = '#cdbb9b'; x.fillRect(0, 0, 256, 256)
    const img = x.getImageData(0, 0, 256, 256)
    for (let i = 0; i < img.data.length; i += 4) { const n = (Math.random() - 0.5) * 10; img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n }
    x.putImageData(img, 0, 0)
    const t = new THREE.CanvasTexture(c)
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(40, 40); t.colorSpace = THREE.SRGBColorSpace
    return new THREE.MeshStandardMaterial({ map: t, roughness: 1 })
  }, [])
  return (
    <mesh material={mat} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
      <circleGeometry args={[160, 64]} />
    </mesh>
  )
}

/** Terraza elevada con muro de piedra (desnivel del jardín). */
export function Terrace({ w, d, h, position }: { w: number; d: number; h: number; position: [number, number, number] }) {
  const muro = useMemo(() => { const t = stoneWallTex().clone(); t.repeat.set(w / 3, h / 1.4); t.needsUpdate = true; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }) }, [w, h])
  const top = useMemo(() => new THREE.MeshStandardMaterial({ color: '#e3d6bd', roughness: 1 }), [])
  return (
    <group position={position}>
      <mesh material={[muro, muro, top, top, muro, muro]} position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
      </mesh>
    </group>
  )
}

/** Escalones de piedra para subir a una terraza. */
export function Steps({ position, rotation = 0, count = 3, rise = 0.4 }: { position: [number, number, number]; rotation?: number; count?: number; rise?: number }) {
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#8b857a', roughness: 0.9 }), [])
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      {Array.from({ length: count }, (_, i) => (
        <mesh key={i} material={mat} position={[0, rise * (i + 0.5), -i * 0.55]} castShadow receiveShadow>
          <boxGeometry args={[1.8, rise, 0.6]} />
        </mesh>
      ))}
    </group>
  )
}

/* ───────────────────────── piedras ───────────────────────── */

/** Roca natural: icosaedro deformado con sombreado facetado. */
export function Boulder({ size = 1, seed = 1, color = '#7d776d', squash = 0.65 }: { size?: number; seed?: number; color?: string; squash?: number }) {
  const geo = useMemo(() => {
    seeded(seed)
    const g = new THREE.IcosahedronGeometry(size, 1)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, i)
      v.multiplyScalar(0.82 + rnd() * 0.32)
      v.y *= squash
      p.setXYZ(i, v.x, v.y, v.z)
    }
    g.computeVertexNormals()
    return g
  }, [size, seed, squash])
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true }), [color])
  return <mesh geometry={geo} material={mat} position={[0, size * squash * 0.55, 0]} castShadow receiveShadow />
}

/** Senda de piedras planas a lo largo de una curva. */
export function SteppingPath({ points, seed = 3, gap = 0.95 }: { points: [number, number, number][]; seed?: number; gap?: number }) {
  const geo = useMemo(() => {
    seeded(seed)
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal')
    const n = Math.max(2, Math.floor(curve.getLength() / gap))
    const parts: THREE.BufferGeometry[] = []
    for (let i = 0; i <= n; i++) {
      const p = curve.getPointAt(i / n)
      const r = 0.36 + rnd() * 0.16
      const g = new THREE.CylinderGeometry(r, r * 1.05, 0.09, 7)
      const m = new THREE.Matrix4().compose(new THREE.Vector3(p.x + (rnd() - 0.5) * 0.25, p.y + 0.045, p.z + (rnd() - 0.5) * 0.25), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rnd() * 3, 0)), new THREE.Vector3(1 + rnd() * 0.3, 1, 0.8 + rnd() * 0.3))
      g.applyMatrix4(m)
      parts.push(g)
    }
    return mergeGeometries(parts)!
  }, [points, seed, gap])
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#7a746a', roughness: 0.9, flatShading: true }), [])
  return <mesh geometry={geo} material={mat} castShadow receiveShadow />
}

/** Karesansui: lecho de grava con anillos rastrillados alrededor de tres rocas. */
export function Karesansui({ w = 7, d = 4.5, seed = 2 }: { w?: number; d?: number; seed?: number }) {
  const grava = useMemo(() => new THREE.MeshStandardMaterial({ color: '#efe7d6', roughness: 1 }), [])
  const surco = useMemo(() => new THREE.MeshStandardMaterial({ color: '#d9ccb3', roughness: 1 }), [])
  const borde = useMemo(() => new THREE.MeshStandardMaterial({ color: '#6d675e', roughness: 0.9 }), [])
  const rocks: [number, number, number][] = [[-1.8, -0.4, 0.75], [0.9, 0.6, 0.55], [2.2, -0.9, 0.35]]
  return (
    <group>
      <mesh material={borde} position={[0, 0.05, 0]} receiveShadow><boxGeometry args={[w + 0.3, 0.1, d + 0.3]} /></mesh>
      <mesh material={grava} position={[0, 0.11, 0]} receiveShadow><boxGeometry args={[w, 0.04, d]} /></mesh>
      {Array.from({ length: 9 }, (_, i) => (
        <mesh key={`l${i}`} material={surco} position={[0, 0.135, -d / 2 + 0.25 + i * (d - 0.5) / 8]}><boxGeometry args={[w - 0.2, 0.012, 0.05]} /></mesh>
      ))}
      {rocks.map(([x, z, s], i) => (
        <group key={i} position={[x, 0.12, z]}>
          {[1.5, 2.0, 2.5].map((k) => (
            <mesh key={k} material={grava} position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[s * k - 0.06, s * k, 40]} /></mesh>
          ))}
          <Boulder size={s} seed={seed + i * 3} color="#5f5a52" squash={0.8} />
        </group>
      ))}
    </group>
  )
}

/* ───────────────────────── agua ───────────────────────── */

function pondShape(r: number, seed: number) {
  seeded(seed)
  const k1 = rnd() * 6, k2 = rnd() * 6
  const pts: THREE.Vector2[] = []
  const N = 40
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2
    const rr = r * (1 + Math.sin(a * 2 + k1) * 0.18 + Math.sin(a * 3 + k2) * 0.1)
    pts.push(new THREE.Vector2(Math.cos(a) * rr * 1.35, Math.sin(a) * rr))
  }
  return pts
}

/** Estanque de borde natural, piedras alrededor y koi nadando despacio. */
export function Pond({ r = 3, seed = 4, koi = 4 }: { r?: number; seed?: number; koi?: number }) {
  const pts = useMemo(() => pondShape(r, seed), [r, seed])
  const waterGeo = useMemo(() => { const g = new THREE.ShapeGeometry(new THREE.Shape(pts), 1); g.rotateX(-Math.PI / 2); return g }, [pts])
  const waterMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: sceneTime, uR: { value: r } },
        vertexShader: /* glsl */ `varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
        fragmentShader: /* glsl */ `
          uniform float uTime; uniform float uR; varying vec2 vP;
          void main(){
            float d = length(vP / vec2(1.35, 1.0)) / uR;
            float rip = sin(length(vP - vec2(0.8, -0.4)) * 7.0 - uTime * 1.2) * 0.5 + 0.5;
            vec3 hondo = vec3(0.10, 0.17, 0.18);
            vec3 orilla = vec3(0.32, 0.40, 0.39);
            vec3 c = mix(hondo, orilla, smoothstep(0.35, 1.05, d));
            c += vec3(0.85, 0.82, 0.72) * rip * 0.035;
            c += vec3(1.0, 0.86, 0.62) * pow(max(0.0, 1.0 - length(vP - vec2(-uR * 0.5, uR * 0.2)) / uR), 3.0) * 0.18;
            gl_FragColor = vec4(c, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    [r],
  )
  const edge = useMemo(() => {
    seeded(seed + 9)
    const parts: THREE.BufferGeometry[] = []
    pts.forEach((p, i) => {
      if (i % 2) return
      const s = 0.28 + rnd() * 0.32
      const g = new THREE.IcosahedronGeometry(s, 0)
      g.scale(1.2, 0.55, 1)
      g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(p.x * 1.04, s * 0.2, -p.y * 1.04), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rnd() * 3, 0)), new THREE.Vector3(1, 1, 1)))
      parts.push(g)
    })
    return mergeGeometries(parts)!
  }, [pts, seed])
  const edgeMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#77716a', roughness: 0.95, flatShading: true }), [])
  return (
    <group>
      <mesh geometry={waterGeo} material={waterMat} position={[0, 0.04, 0]} />
      <mesh geometry={edge} material={edgeMat} castShadow receiveShadow />
      <Koi count={koi} r={r * 0.6} />
    </group>
  )
}

/** Koi: pequeñas siluetas naranjas y blancas que trazan órbitas lentas. */
function Koi({ count, r }: { count: number; r: number }) {
  const fish = useMemo(() => Array.from({ length: count }, (_, i) => ({ r: r * (0.5 + (i % 3) * 0.22), sp: 0.12 + i * 0.03, ph: i * 1.7, dir: i % 2 ? 1 : -1, c: i % 3 === 0 ? '#f2efe8' : i % 3 === 1 ? '#e0703a' : '#d9a441' })), [count, r])
  const refs = useRef<(THREE.Group | null)[]>([])
  const mats = useMemo(() => fish.map((f) => new THREE.MeshStandardMaterial({ color: f.c, roughness: 0.5 })), [fish])
  useFrame(() => {
    const t = sceneTime.value
    fish.forEach((f, i) => {
      const g = refs.current[i]
      if (!g) return
      const a = t * f.sp * f.dir + f.ph
      const wob = Math.sin(t * 0.7 + f.ph) * 0.3
      g.position.set(Math.cos(a) * (f.r + wob) * 1.3, 0.03, Math.sin(a) * (f.r + wob))
      g.rotation.y = -a + (f.dir > 0 ? -Math.PI / 2 : Math.PI / 2)
      g.children[1].rotation.y = Math.sin(t * 5 + f.ph) * 0.5
    })
  })
  return (
    <group>
      {fish.map((_, i) => (
        <group key={i} ref={(el) => { refs.current[i] = el }}>
          <mesh material={mats[i]} scale={[0.09, 0.05, 0.28]}><sphereGeometry args={[1, 10, 8]} /></mesh>
          <mesh material={mats[i]} position={[0, 0, -0.3]} scale={[0.1, 0.02, 0.1]}><coneGeometry args={[1, 1.4, 4]} /></mesh>
        </group>
      ))}
    </group>
  )
}

/** Puente arqueado de madera lacada (taikobashi). */
export function Bridge({ length = 5, width = 1.3, rise = 0.9 }: { length?: number; width?: number; rise?: number }) {
  const laca = useMemo(() => new THREE.MeshStandardMaterial({ color: '#a8432b', roughness: 0.55 }), [])
  const tabla = useMemo(() => new THREE.MeshStandardMaterial({ color: '#5b4430', roughness: 0.7 }), [])
  const n = 16
  const arc = (t: number) => rise * Math.sin(Math.PI * t)
  return (
    <group>
      {Array.from({ length: n }, (_, i) => {
        const t = (i + 0.5) / n
        const x = -length / 2 + t * length
        const y = arc(t)
        const dy = rise * Math.PI * Math.cos(Math.PI * t) / length
        return <mesh key={i} material={tabla} position={[x, y + 0.1, 0]} rotation={[0, 0, Math.atan(dy)]} castShadow receiveShadow><boxGeometry args={[length / n + 0.02, 0.08, width]} /></mesh>
      })}
      {[-1, 1].map((s) => (
        <group key={s} position={[0, 0, s * (width / 2)]}>
          {Array.from({ length: 5 }, (_, i) => {
            const t = i / 4
            return <mesh key={i} material={laca} position={[-length / 2 + t * length, arc(t) + 0.45, 0]} castShadow><boxGeometry args={[0.1, 0.75, 0.1]} /></mesh>
          })}
          {Array.from({ length: n }, (_, i) => {
            const t = (i + 0.5) / n
            const dy = rise * Math.PI * Math.cos(Math.PI * t) / length
            return <mesh key={`r${i}`} material={laca} position={[-length / 2 + t * length, arc(t) + 0.78, 0]} rotation={[0, 0, Math.atan(dy)]}><boxGeometry args={[length / n + 0.03, 0.07, 0.07]} /></mesh>
          })}
        </group>
      ))}
    </group>
  )
}

/* ───────────────────────── árboles ───────────────────────── */

function trunkGeo(seed: number, h: number, lean: number) {
  seeded(seed)
  const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(lean * 0.3, h * 0.35, 0.1), new THREE.Vector3(lean * 0.9, h * 0.7, -0.15), new THREE.Vector3(lean * 1.2, h, 0)]
  const main = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.16, 7, false)
  const parts: THREE.BufferGeometry[] = [main]
  for (let b = 0; b < 3; b++) {
    const a = b * 2.1 + rnd()
    const start = pts[2].clone().lerp(pts[3], rnd() * 0.5)
    const end = start.clone().add(new THREE.Vector3(Math.cos(a) * 1.3, 0.7 + rnd() * 0.4, Math.sin(a) * 1.3))
    parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([start, start.clone().lerp(end, 0.5).add(new THREE.Vector3(0, 0.25, 0)), end]), 6, 0.06, 5, false))
  }
  return mergeGeometries(parts)!
}

/** Copa facetada: lóbulos fusionados en una sola geometría, más ancha que alta (paraguas). */
function canopyGeo(seed: number, spread: number, height: number, lobes: number) {
  seeded(seed)
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < lobes; i++) {
    const a = rnd() * Math.PI * 2
    const r = Math.sqrt(rnd()) * spread
    const s = 0.55 + rnd() * 0.5
    const g = new THREE.IcosahedronGeometry(s, 0)
    g.scale(1.25, 0.8, 1.25)
    g.translate(Math.cos(a) * r, height + (rnd() - 0.5) * 0.6 - (r / spread) * 0.45, Math.sin(a) * r)
    parts.push(g)
  }
  const g = mergeGeometries(parts)!
  // Variación de tono por vértice para que la copa no se vea plana.
  const colors = new Float32Array(g.attributes.position.count * 3)
  for (let i = 0; i < g.attributes.position.count; i++) {
    const y = g.attributes.position.getY(i)
    const k = 0.82 + 0.18 * THREE.MathUtils.clamp((y - height + 0.8) / 1.6, 0, 1) + (rnd() - 0.5) * 0.06
    colors.set([k, k, k], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return g
}

function Tree({ seed, color, trunk = '#3e2f24', h = 2.4, spread = 1.6, lobes = 14, sway = 0.012, scale = 1 }: { seed: number; color: string; trunk?: string; h?: number; spread?: number; lobes?: number; sway?: number; scale?: number }) {
  const tg = useMemo(() => trunkGeo(seed, h, 0.5), [seed, h])
  const cg = useMemo(() => canopyGeo(seed + 5, spread, h + 0.7, lobes), [seed, spread, h, lobes])
  const tm = useMemo(() => new THREE.MeshStandardMaterial({ color: trunk, roughness: 0.85 }), [trunk])
  const cm = useMemo(() => new THREE.MeshStandardMaterial({ color, roughness: 0.75, flatShading: true, vertexColors: true }), [color])
  const ref = useRef<THREE.Mesh>(null)
  useFrame(() => { if (ref.current) ref.current.rotation.z = Math.sin(sceneTime.value * 0.5 + seed) * sway })
  return (
    <group scale={scale}>
      <mesh geometry={tg} material={tm} castShadow />
      <mesh ref={ref} geometry={cg} material={cm} castShadow />
    </group>
  )
}

export const SakuraTree = (p: { seed?: number; scale?: number }) => <Tree seed={p.seed ?? 1} color="#d8aaa6" scale={p.scale} h={2.3} spread={1.7} lobes={16} />
export const MomijiTree = (p: { seed?: number; scale?: number }) => <Tree seed={p.seed ?? 2} color="#b8532f" trunk="#3a2b22" scale={p.scale} h={2.1} spread={1.4} lobes={13} />

/** Pino podado en nubes (niwaki): almohadillas horizontales oscuras sobre un tronco torcido. */
export function PineTree({ seed = 5, scale = 1 }: { seed?: number; scale?: number }) {
  const tg = useMemo(() => trunkGeo(seed, 2.6, 1.0), [seed])
  const pads = useMemo(() => {
    seeded(seed + 2)
    const parts: THREE.BufferGeometry[] = []
    const spots: [number, number, number, number][] = [[1.25, 2.7, 0, 0.95], [0.1, 3.2, 0.3, 0.8], [1.9, 2.2, -0.6, 0.7], [-0.6, 2.4, -0.4, 0.65], [1.3, 3.6, 0.1, 0.55]]
    for (const [x, y, z, s] of spots) {
      const g = new THREE.IcosahedronGeometry(s, 1)
      g.scale(1.35, 0.42, 1.2)
      g.translate(x, y, z)
      parts.push(g)
    }
    return mergeGeometries(parts)!
  }, [seed])
  const tm = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3a2c22', roughness: 0.85 }), [])
  const pm = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3c4234', roughness: 0.85, flatShading: true }), [])
  return (
    <group scale={scale}>
      <mesh geometry={tg} material={tm} castShadow />
      <mesh geometry={pads} material={pm} castShadow />
    </group>
  )
}

/** Bosquecillo de bambú: cañas oscuras y follaje en masas facetadas que se mecen juntas. */
export function DarkBamboo({ count = 14, spread = 2, seed = 7 }: { count?: number; spread?: number; seed?: number }) {
  const { stalks, leaves } = useMemo(() => {
    seeded(seed)
    const s: THREE.BufferGeometry[] = []
    const l: THREE.BufferGeometry[] = []
    for (let i = 0; i < count; i++) {
      const x = (rnd() - 0.5) * spread * 2, z = (rnd() - 0.5) * spread
      const h = 4.5 + rnd() * 3, r = 0.06 + rnd() * 0.03
      const g = new THREE.CylinderGeometry(r * 0.8, r, h, 6)
      g.translate(x, h / 2, z)
      s.push(g)
      // nudos
      for (let k = 1; k < h / 0.7; k++) { const n = new THREE.CylinderGeometry(r * 1.12, r * 1.12, 0.05, 6); n.translate(x, k * 0.7, z); s.push(n) }
      // follaje: 3-4 masas alargadas en el tercio superior
      const masses = 3 + Math.floor(rnd() * 2)
      for (let k = 0; k < masses; k++) {
        const m = new THREE.IcosahedronGeometry(0.55 + rnd() * 0.35, 0)
        m.scale(1.5, 0.75, 1.1)
        const a = rnd() * Math.PI * 2
        m.translate(x + Math.cos(a) * 0.45, h - 0.4 - k * 0.75, z + Math.sin(a) * 0.45)
        l.push(m)
      }
    }
    return { stalks: mergeGeometries(s)!, leaves: mergeGeometries(l)! }
  }, [count, spread, seed])
  const sm = useMemo(() => new THREE.MeshStandardMaterial({ color: '#6b6440', roughness: 0.5 }), [])
  const lm = useMemo(() => new THREE.MeshStandardMaterial({ color: '#5d6342', roughness: 0.8, flatShading: true }), [])
  const ref = useRef<THREE.Group>(null)
  useFrame(() => { if (ref.current) { const t = sceneTime.value; ref.current.rotation.z = Math.sin(t * 0.55 + seed) * 0.012; ref.current.rotation.x = Math.cos(t * 0.45 + seed) * 0.008 } })
  return (
    <group ref={ref}>
      <mesh geometry={stalks} material={sm} castShadow />
      <mesh geometry={leaves} material={lm} castShadow />
    </group>
  )
}

/** Arbusto podado (karikomi) o azalea en flor: masas redondeadas bajas que guían la mirada. */
export function Shrub({ seed = 1, size = 1, flower = false }: { seed?: number; size?: number; flower?: boolean }) {
  const geo = useMemo(() => {
    seeded(seed)
    const parts: THREE.BufferGeometry[] = []
    const n = 3 + Math.floor(rnd() * 3)
    for (let i = 0; i < n; i++) {
      const g = new THREE.IcosahedronGeometry((0.45 + rnd() * 0.35) * size, 1)
      g.scale(1.25, 0.72, 1.1)
      g.translate((rnd() - 0.5) * 1.1 * size, 0.32 * size + rnd() * 0.15, (rnd() - 0.5) * 0.8 * size)
      parts.push(g)
    }
    return mergeGeometries(parts)!
  }, [seed, size])
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: flower ? '#c98a92' : '#4f5538', roughness: 0.85, flatShading: true }), [flower])
  return <mesh geometry={geo} material={mat} castShadow receiveShadow />
}

/** Lecho de grava clara de esquinas redondeadas (figura sobre el fondo de tierra). */
export function Bed({ w, d, r = 1.2 }: { w: number; d: number; r?: number }) {
  const geo = useMemo(() => {
    const s = new THREE.Shape()
    const x = -w / 2, y = -d / 2
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r)
    s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d)
    s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r)
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y)
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.08, bevelSegments: 2 })
    g.rotateX(-Math.PI / 2)
    return g
  }, [w, d, r])
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ebe2d0', roughness: 1 }), [])
  return <mesh geometry={geo} material={mat} receiveShadow />
}

/** Cerca de bambú (takegaki) que enmarca el fondo del jardín. */
export function Fence({ length = 10 }: { length?: number }) {
  const geo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    const posts = Math.max(2, Math.round(length / 1.8))
    for (let i = 0; i <= posts; i++) {
      const g = new THREE.CylinderGeometry(0.06, 0.07, 1.3, 6)
      g.translate(-length / 2 + (i * length) / posts, 0.65, 0)
      parts.push(g)
    }
    for (const y of [0.35, 0.75, 1.1]) {
      const g = new THREE.CylinderGeometry(0.035, 0.035, length, 6)
      g.rotateZ(Math.PI / 2)
      g.translate(0, y, 0.05)
      parts.push(g)
    }
    for (let i = 0; i < length / 0.35; i++) {
      const g = new THREE.BoxGeometry(0.05, 0.9, 0.03)
      g.rotateZ(i % 2 ? 0.6 : -0.6)
      g.translate(-length / 2 + i * 0.35 + 0.15, 0.72, 0.07)
      parts.push(g)
    }
    return mergeGeometries(parts)!
  }, [length])
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#8a6a48', roughness: 0.6 }), [])
  return <mesh geometry={geo} material={mat} castShadow receiveShadow />
}

/** Farol de piedra con luz dorada que respira (opcionalmente con punto de luz real). */
export function GardenLantern({ light = false, seed = 0 }: { light?: boolean; seed?: number }) {
  const piedra = useMemo(() => new THREE.MeshStandardMaterial({ color: '#8f887c', roughness: 0.95, flatShading: true }), [])
  const papel = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fff1d6', emissive: new THREE.Color('#ffb860'), emissiveIntensity: 1.6, roughness: 0.8 }), [])
  const l = useRef<THREE.PointLight>(null)
  useFrame(() => {
    const t = sceneTime.value
    const b = 0.9 + Math.sin(t * 1.3 + seed) * 0.06 + Math.sin(t * 3.1 + seed) * 0.03
    papel.emissiveIntensity = 1.6 * b
    if (l.current) l.current.intensity = 1.2 * b
  })
  return (
    <group>
      <mesh material={piedra} position={[0, 0.08, 0]} castShadow receiveShadow><cylinderGeometry args={[0.32, 0.38, 0.16, 6]} /></mesh>
      <mesh material={piedra} position={[0, 0.46, 0]} castShadow><cylinderGeometry args={[0.09, 0.11, 0.62, 8]} /></mesh>
      <mesh material={piedra} position={[0, 0.8, 0]} castShadow><cylinderGeometry args={[0.27, 0.22, 0.09, 6]} /></mesh>
      <mesh material={papel} position={[0, 0.98, 0]}><cylinderGeometry args={[0.16, 0.16, 0.26, 6]} /></mesh>
      <mesh material={piedra} position={[0, 1.2, 0]} castShadow><coneGeometry args={[0.44, 0.24, 6]} /></mesh>
      <mesh material={piedra} position={[0, 1.37, 0]}><sphereGeometry args={[0.07, 8, 6]} /></mesh>
      {light && <pointLight ref={l} position={[0, 1.0, 0]} color="#ffb860" intensity={1.2} distance={4} decay={2} />}
    </group>
  )
}
