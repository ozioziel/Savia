import { Suspense, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Cloud, Clouds } from '@react-three/drei'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { NOISE_GLSL, sceneTime } from './reveal'

/*
  Ambiente de Savia: mañana de neblina en un jardín de té. Un solo sistema que respira despacio:
  nubes que derivan, vapor que sube, agua con ondas, sakura con pétalos ocasionales.
  Todo procedural: cero descargas, cero texturas externas.
*/

const FBM = /* glsl */ `
${NOISE_GLSL}
float sv_fbm(vec3 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++){ s += a * sv_noise(p); p *= 2.03; a *= .5; } return s; }`

/** Cielo de mañana: cenit gris azulado muy suave, horizonte crema durazno y halo del sol. */
export function Sky({ golden = false }: { golden?: boolean }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: { uGolden: { value: golden ? 1 : 0 } },
        vertexShader: /* glsl */ `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
        fragmentShader: /* glsl */ `
          varying vec3 vDir; uniform float uGolden;
          void main(){
            float h = vDir.y;
            vec3 cenit = mix(vec3(0.52, 0.60, 0.62), vec3(0.58, 0.62, 0.62), uGolden);
            vec3 medio = mix(vec3(0.86, 0.80, 0.70), vec3(0.86, 0.76, 0.62), uGolden);
            vec3 horizonte = mix(vec3(0.98, 0.80, 0.60), vec3(0.96, 0.74, 0.50), uGolden);
            vec3 c = mix(horizonte, medio, smoothstep(0.0, 0.2, h));
            c = mix(c, cenit, smoothstep(0.18, 0.85, h));
            vec3 sol = normalize(vec3(-0.6, 0.18, -0.78));
            float g = pow(max(dot(normalize(vDir), sol), 0.), 10.);
            c += vec3(1.0, 0.72, 0.42) * g * 0.45;
            c = mix(c, vec3(0.92, 0.86, 0.78), smoothstep(0.02, -0.3, h));
            gl_FragColor = vec4(c, 1.);
            #include <colorspace_fragment>
          }`,
      }),
    [],
  )
  return (
    <mesh material={mat} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[400, 32, 16]} />
    </mesh>
  )
}

/** Textura de nube generada en canvas (sustituye la textura remota por defecto de drei). */
let cloudUrl: string | null = null
function cloudTexture() {
  if (cloudUrl) return cloudUrl
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const x = c.getContext('2d')!
  for (let i = 0; i < 26; i++) {
    const px = 128 + (Math.random() - 0.5) * 120
    const py = 128 + (Math.random() - 0.5) * 70
    const r = 40 + Math.random() * 50
    const g = x.createRadialGradient(px, py, 0, px, py, r)
    g.addColorStop(0, 'rgba(255,255,255,0.32)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    x.fillStyle = g
    x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill()
  }
  cloudUrl = c.toDataURL('image/png')
  return cloudUrl
}

export interface CloudSpec { position: [number, number, number]; bounds: [number, number, number]; seed: number; volume?: number; opacity?: number; segments?: number }

/** Nubes volumétricas suaves que derivan muy lento. */
export function SoftClouds({ items, low }: { items: CloudSpec[]; low?: boolean }) {
  return (
    // Las nubes cargan su textura aparte: la casa aparece sin esperarlas.
    <Suspense fallback={null}>
    <Clouds material={THREE.MeshLambertMaterial} texture={cloudTexture()} limit={low ? 120 : 260} frustumCulled={false}>
      {items.map((c, i) => (
        <Cloud
          key={i}
          position={c.position}
          seed={c.seed}
          segments={Math.round((c.segments ?? 22) * (low ? 0.55 : 1))}
          bounds={c.bounds}
          volume={c.volume ?? 8}
          color="#fffaf2"
          opacity={c.opacity ?? 0.75}
          speed={0.06}
          growth={3}
          fade={30}
        />
      ))}
    </Clouds>
    </Suspense>
  )
}

/** Capa de neblina rasante: plano con ruido fbm que deriva despacio. */
export function Mist({ y = 0, size = 60, opacity = 0.5, scale = 0.06, speed = 0.015, color = '#fbf5ea', position = [0, 0, 0] as [number, number, number] }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: sceneTime, uOpacity: { value: opacity }, uScale: { value: scale }, uSpeed: { value: speed }, uColor: { value: new THREE.Color(color) } },
        vertexShader: /* glsl */ `varying vec3 vW; varying vec2 vUv; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: /* glsl */ `
          ${FBM}
          uniform float uTime; uniform float uOpacity; uniform float uScale; uniform float uSpeed; uniform vec3 uColor;
          varying vec3 vW; varying vec2 vUv;
          void main(){
            vec3 p = vec3(vW.x * uScale + uTime * uSpeed, vW.z * uScale, uTime * uSpeed * 0.6);
            float n = sv_fbm(p);
            float a = smoothstep(0.38, 0.75, n);
            float edge = smoothstep(0.5, 0.15, length(vUv - 0.5));
            gl_FragColor = vec4(uColor, a * edge * uOpacity);
            #include <colorspace_fragment>
          }`,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  return (
    <mesh material={mat} position={[position[0], y, position[2]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
      <planeGeometry args={[size, size]} />
    </mesh>
  )
}

/** Vapor: volutas suaves que suben y se disuelven (cafetera, estanque termal, tetera). */
export function Steam({ count = 22, height = 0.9, spread = 0.06, size = 1, opacity = 0.3 }) {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const seeds = new Float32Array(count * 3)
    for (let i = 0; i < count * 3; i++) seeds[i] = Math.random()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3))
    return g
  }, [count])
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: sceneTime, uH: { value: height }, uS: { value: spread }, uSize: { value: size }, uO: { value: opacity } },
        vertexShader: /* glsl */ `
          attribute vec3 aSeed; uniform float uTime; uniform float uH; uniform float uS; uniform float uSize; varying float vA;
          void main(){
            float t = fract(uTime * (0.07 + aSeed.x * 0.05) + aSeed.y);
            vec3 p = vec3((aSeed.z - .5) * uS * 2. + sin(t * 5.0 + aSeed.z * 6.28) * uS * (0.4 + t), t * uH, (aSeed.x - .5) * uS * 2. + cos(t * 4.0 + aSeed.x * 6.28) * uS * t);
            vA = smoothstep(0.0, 0.18, t) * (1.0 - smoothstep(0.5, 1.0, t));
            vec4 mv = modelViewMatrix * vec4(p, 1.);
            gl_PointSize = uSize * (40.0 + 120.0 * t) / -mv.z;
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uO; varying float vA;
          void main(){
            float d = length(gl_PointCoord - .5); float a = smoothstep(.5, .0, d) * vA * uO; gl_FragColor = vec4(1.0, 0.985, 0.96, a);
            #include <colorspace_fragment>
          }`,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  return <points geometry={geo} material={mat} frustumCulled={false} />
}

/** Agua quieta con ondas lentas y reflejo del cielo. */
export function Water({ radius = 1, warm = false }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        uniforms: { uTime: sceneTime, uWarm: { value: warm ? 1 : 0 } },
        vertexShader: /* glsl */ `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
        fragmentShader: /* glsl */ `
          uniform float uTime; uniform float uWarm; varying vec2 vP;
          void main(){
            float d = length(vP);
            float r = sin(d * 22.0 - uTime * 1.1) * 0.5 + 0.5;
            vec3 hondo = mix(vec3(0.30, 0.45, 0.46), vec3(0.42, 0.52, 0.50), uWarm);
            vec3 cielo = vec3(0.84, 0.88, 0.86);
            vec3 c = mix(hondo, cielo, 0.35 + 0.25 * smoothstep(0.2, 1.0, d) + r * 0.08);
            gl_FragColor = vec4(c, 0.94);
            #include <colorspace_fragment>
          }`,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  return (
    <mesh material={mat} rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[radius, 48]} />
    </mesh>
  )
}

/** Estanque redondo con borde de piedra; si es termal, suelta vapor. */
export function Pond({ radius = 1, steam = false, low = false }) {
  const piedra = useMemo(() => new THREE.MeshStandardMaterial({ color: '#d8d1c4', roughness: 0.9 }), [])
  return (
    <group>
      <mesh material={piedra} position={[0, 0.09, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow castShadow>
        <torusGeometry args={[radius + 0.1, 0.16, 10, 48]} />
      </mesh>
      <group position={[0, 0.12, 0]} rotation={[0, 0, 0]}>
        <Water radius={radius} warm={steam} />
      </group>
      {steam && !low && (
        <group position={[0, 0.15, 0]}>
          <Steam count={26} height={1.6} spread={radius * 0.55} size={2.4} opacity={0.22} />
        </group>
      )}
    </group>
  )
}

/** Cerezo en flor: tronco curvo y copas de flores rosadas. El color vivo junto a cada negocio. */
export function Sakura({ scale = 1, seed = 1 }) {
  const tronco = useMemo(() => new THREE.MeshStandardMaterial({ color: '#4d3a2e', roughness: 0.85 }), [])
  const flor = useMemo(() => new THREE.MeshStandardMaterial({ color: '#efb2bd', roughness: 0.8, emissive: new THREE.Color('#f4c3cb'), emissiveIntensity: 0.12 }), [])
  const flor2 = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f6cdd3', roughness: 0.8 }), [])
  const blobs = useMemo(() => {
    let s = seed * 97
    const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280)
    return Array.from({ length: 9 }, (_, i) => {
      const a = (i / 9) * Math.PI * 2 + rnd()
      const r = 0.55 + rnd() * 0.7
      return { p: [Math.cos(a) * r, 2.5 + rnd() * 0.8 - r * 0.25, Math.sin(a) * r] as [number, number, number], s: 0.55 + rnd() * 0.4, alt: i % 3 === 0 }
    })
  }, [seed])
  const ref = useRef<THREE.Group>(null)
  useFrame(() => { if (ref.current) ref.current.rotation.z = Math.sin(sceneTime.value * 0.5 + seed) * 0.012 })
  return (
    <group scale={scale}>
      <mesh material={tronco} position={[0, 0.9, 0]} rotation={[0, 0, 0.12]} castShadow><cylinderGeometry args={[0.1, 0.17, 1.9, 8]} /></mesh>
      <mesh material={tronco} position={[0.3, 2.0, 0.05]} rotation={[0.2, 0, -0.7]} castShadow><cylinderGeometry args={[0.05, 0.09, 1.1, 6]} /></mesh>
      <mesh material={tronco} position={[-0.32, 2.05, -0.05]} rotation={[-0.15, 0, 0.8]} castShadow><cylinderGeometry args={[0.05, 0.08, 1.0, 6]} /></mesh>
      <group ref={ref}>
        {blobs.map((b, i) => (
          <mesh key={i} material={b.alt ? flor2 : flor} position={b.p} scale={[b.s, b.s * 0.78, b.s]} castShadow>
            <icosahedronGeometry args={[0.62, 1]} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

/** Pétalos que caen muy de vez en cuando cerca de un cerezo. */
export function Petals({ count = 14, area = 3, height = 3.4 }) {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const seeds = new Float32Array(count * 3)
    for (let i = 0; i < count * 3; i++) seeds[i] = Math.random()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3))
    return g
  }, [count])
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: sceneTime, uA: { value: area }, uH: { value: height } },
        vertexShader: /* glsl */ `
          attribute vec3 aSeed; uniform float uTime; uniform float uA; uniform float uH; varying float vA;
          void main(){
            float t = fract(uTime * (0.035 + aSeed.x * 0.02) + aSeed.y);
            vec3 p = vec3((aSeed.x - .5) * uA + sin(t * 9.0 + aSeed.z * 6.) * 0.35 + t * 0.8, uH * (1.0 - t), (aSeed.z - .5) * uA + cos(t * 7.0) * 0.25);
            vA = smoothstep(0.0, 0.1, t) * (1.0 - smoothstep(0.85, 1.0, t));
            vec4 mv = modelViewMatrix * vec4(p, 1.);
            gl_PointSize = 18.0 / -mv.z;
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          varying float vA;
          void main(){
            vec2 q = gl_PointCoord - .5; float d = length(q * vec2(1.0, 1.8)); float a = smoothstep(.5, .3, d) * vA; gl_FragColor = vec4(0.96, 0.72, 0.76, a);
            #include <colorspace_fragment>
          }`,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  return <points geometry={geo} material={mat} frustumCulled={false} />
}

/** Linterna de piedra (tōrō) de proporciones clásicas, con papel que brilla tenue. */
export function StoneLantern({ light = false }) {
  const piedra = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b9b2a5', roughness: 0.95 }), [])
  const papel = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fff2d8', emissive: new THREE.Color('#ffc27a'), emissiveIntensity: 0.9, roughness: 0.8 }), [])
  return (
    <group>
      <mesh material={piedra} position={[0, 0.07, 0]} castShadow receiveShadow><cylinderGeometry args={[0.3, 0.34, 0.14, 6]} /></mesh>
      <mesh material={piedra} position={[0, 0.42, 0]} castShadow><cylinderGeometry args={[0.08, 0.1, 0.58, 12]} /></mesh>
      <mesh material={piedra} position={[0, 0.75, 0]} castShadow><cylinderGeometry args={[0.25, 0.2, 0.08, 6]} /></mesh>
      <mesh material={papel} position={[0, 0.92, 0]}><cylinderGeometry args={[0.15, 0.15, 0.24, 6]} /></mesh>
      <mesh material={piedra} position={[0, 1.13, 0]} castShadow><coneGeometry args={[0.4, 0.22, 6]} /></mesh>
      <mesh material={piedra} position={[0, 1.29, 0]}><sphereGeometry args={[0.06, 10, 8]} /></mesh>
      {light && <pointLight position={[0, 0.95, 0]} color="#ffc27a" intensity={0.8} distance={3} decay={2} />}
    </group>
  )
}

/** Follaje de bambú: hojas finas y caídas en racimos, en UNA geometría compartida. */
let leafGeo: THREE.BufferGeometry | null = null
function leafCluster() {
  if (leafGeo) return leafGeo
  const parts: THREE.BufferGeometry[] = []
  let s = 3
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280)
  for (let c = 0; c < 5; c++) {
    const y = -c * 0.36
    for (let i = 0; i < 8; i++) {
      const g = new THREE.PlaneGeometry(0.045, 0.3)
      g.translate(0, -0.15, 0)
      const m = new THREE.Matrix4()
      const yaw = (i / 8) * Math.PI * 2 + c * 0.7 + rnd() * 0.5
      m.makeRotationFromEuler(new THREE.Euler(1.0 + rnd() * 0.5, yaw, 0, 'YXZ'))
      m.setPosition(Math.sin(yaw) * 0.08, y, Math.cos(yaw) * 0.08)
      g.applyMatrix4(m)
      parts.push(g)
    }
  }
  leafGeo = mergeGeometries(parts)!
  return leafGeo
}

export function Bamboo({ count = 6, spread = 0.7, seed = 1 }) {
  const stalks = useMemo(() => {
    let s = seed
    const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280)
    return Array.from({ length: count }, () => ({ x: (rnd() - 0.5) * spread * 2, z: (rnd() - 0.5) * spread * 2, h: 3.0 + rnd() * 2.0, r: 0.05 + rnd() * 0.02, ph: rnd() * 6.28 }))
  }, [count, spread, seed])
  const refs = useRef<(THREE.Group | null)[]>([])
  const tallo = useMemo(() => new THREE.MeshStandardMaterial({ color: '#a7a57a', roughness: 0.5 }), [])
  const hoja = useMemo(() => new THREE.MeshStandardMaterial({ color: '#8f9a6a', roughness: 0.7, side: THREE.DoubleSide }), [])
  useFrame(() => {
    const t = sceneTime.value
    refs.current.forEach((g, i) => {
      if (!g) return
      const st = stalks[i]
      g.rotation.z = Math.sin(t * 0.6 + st.ph) * 0.022
      g.rotation.x = Math.cos(t * 0.5 + st.ph) * 0.014
    })
  })
  return (
    <group>
      {stalks.map((st, i) => (
        <group key={i} position={[st.x, 0, st.z]} ref={(el) => { refs.current[i] = el }}>
          <mesh material={tallo} position={[0, st.h / 2, 0]} castShadow>
            <cylinderGeometry args={[st.r * 0.8, st.r, st.h, 8]} />
          </mesh>
          <mesh geometry={leafCluster()} material={hoja} position={[0, st.h - 0.05, 0]} castShadow />
        </group>
      ))}
    </group>
  )
}

/** Piedra de jardín redondeada. */
export function Rock({ size = 0.4, color = '#c9c1b3' }) {
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true }), [color])
  return (
    <mesh material={mat} position={[0, size * 0.35, 0]} scale={[1.2, 0.7, 1]} castShadow receiveShadow>
      <dodecahedronGeometry args={[size, 1]} />
    </mesh>
  )
}

/** Textura de arena rastrillada (karesansui) en canvas, clara. */
export function useRakedSand(base = '#e7ddcb') {
  return useMemo(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 512
    const x = c.getContext('2d')!
    x.fillStyle = base
    x.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 64; i++) {
      x.strokeStyle = i % 2 ? 'rgba(255,255,255,0.35)' : 'rgba(120,100,75,0.10)'
      x.lineWidth = 3
      x.beginPath()
      for (let px = 0; px <= 512; px += 8) {
        const py = i * 8 + Math.sin((px / 512) * Math.PI * 2) * 2
        if (px === 0) x.moveTo(px, py)
        else x.lineTo(px, py)
      }
      x.stroke()
    }
    const t = new THREE.CanvasTexture(c)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    return t
  }, [base])
}
