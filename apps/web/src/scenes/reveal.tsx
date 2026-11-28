import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import gsap from 'gsap'
import type { ItemState } from '../data/types'

/*
  Firma visual de Savia en 3D: cada objeto del plan existe primero como silueta de papel washi
  (trama de puntos, sin peso) y se materializa de abajo hacia arriba como savia que sube por la
  veta, con un borde ámbar. El estado viene SIEMPRE de datos confirmados; aquí solo se dibuja.
*/

export const NOISE_GLSL = /* glsl */ `
float sv_hash(vec3 p){ p = fract(p*0.3183099 + .1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float sv_noise(vec3 x){
  vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(sv_hash(i+vec3(0,0,0)), sv_hash(i+vec3(1,0,0)), f.x), mix(sv_hash(i+vec3(0,1,0)), sv_hash(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(sv_hash(i+vec3(0,0,1)), sv_hash(i+vec3(1,0,1)), f.x), mix(sv_hash(i+vec3(0,1,1)), sv_hash(i+vec3(1,1,1)), f.x), f.y), f.z);
}
float sv_bayer(vec2 p){
  ivec2 q = ivec2(mod(p, 4.0)); int i = q.x + q.y*4;
  float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
  return (m[i] + 0.5) / 16.0;
}`

/** Reloj compartido por todos los materiales de la escena. */
export const sceneTime = { value: 0 }

export interface RevealUniforms {
  uReveal: { value: number }
  uReady: { value: number }
  uPending: { value: number }
  uBase: { value: number }
  uHeight: { value: number }
  uTime: { value: number }
}

const RevealCtx = createContext<RevealUniforms | null>(null)

/** Valor de revelado por estado: negativo = todo silueta, >1 = todo sólido. */
export const REVEAL_HIDDEN = -0.2
export const REVEAL_SHOWN = 1.25
const isSolid = (s: ItemState) => s === 'adquirido' || s === 'registrado'
const tmp = new THREE.Vector3()

function patch(mat: THREE.MeshStandardMaterial, u: RevealUniforms) {
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSvWorld;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
#ifdef USE_INSTANCING
  vSvWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
#else
  vSvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vSvWorld;
uniform float uReveal; uniform float uReady; uniform float uPending; uniform float uBase; uniform float uHeight; uniform float uTime;
${NOISE_GLSL}`,
      )
      .replace(
        '#include <tonemapping_fragment>',
        `{
  float svN = clamp((vSvWorld.y - uBase) / uHeight, 0.0, 1.0) * 0.72 + sv_noise(vSvWorld * 5.0) * 0.28;
  vec3 svV = normalize(vViewPosition);
  float svF = pow(1.0 - abs(dot(normal, svV)), 2.0);
  if (svN > uReveal) {
    // Silueta de papel: trama ordenada, más densa si el pedido ya está en camino.
    // Silueta discreta: pocos puntos de papel y un borde suave; el ámbar solo si ya se puede comprar.
    if (sv_bayer(gl_FragCoord.xy) > 0.16 + 0.12 * uPending + 0.1 * uReady) discard;
    vec3 paper = vec3(0.93, 0.89, 0.83);
    float pulse = 0.6 + 0.4 * sin(uTime * 1.4);
    gl_FragColor.rgb = paper * (0.78 + svF * 0.3) + vec3(1.0, 0.62, 0.2) * svF * uReady * pulse * 1.2;
  } else {
    float edge = 1.0 - smoothstep(0.0, 0.07, uReveal - svN);
    gl_FragColor.rgb += vec3(1.0, 0.62, 0.22) * edge * 3.0 * step(uReveal, 1.05);
  }
}
#include <tonemapping_fragment>`,
      )
  }
  mat.customProgramCacheKey = () => 'savia-reveal'
}

/** Material de un objeto del plan: estándar de three + silueta/materialización. */
export function useRevealMaterial(color: string, opts: { roughness?: number; metalness?: number; emissive?: string; emissiveIntensity?: number } = {}) {
  const u = useContext(RevealCtx)
  return useMemo(() => {
    const m = new THREE.MeshStandardMaterial({
      color,
      roughness: opts.roughness ?? 0.7,
      metalness: opts.metalness ?? 0,
      ...(opts.emissive ? { emissive: new THREE.Color(opts.emissive), emissiveIntensity: opts.emissiveIntensity ?? 1 } : {}),
    })
    if (u) patch(m, u)
    return m
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [u, color])
}

interface SlotProps {
  state: ItemState
  /** Altura aproximada del objeto: la savia sube de la base a la punta. */
  height: number
  baseY?: number
  /** Revelado controlado desde fuera (landing por scroll). Ignora el estado. */
  forced?: number
  /** Objeto mutable leído cada cuadro: permite animar `forced` sin re-renderizar React. */
  live?: { forced?: number }
  /** Se llama una sola vez cuando termina la materialización animada. */
  celebrate?: boolean
  onCelebrated?: () => void
  reduced?: boolean
  children: ReactNode
}

/** Ranura del diorama: provee uniforms a sus materiales y anima los cambios de estado. */
export function RevealSlot({ state, height, baseY = 0, forced, live, celebrate, onCelebrated, reduced, children }: SlotProps) {
  const group = useRef<THREE.Group>(null)
  const u = useMemo<RevealUniforms>(
    () => ({
      uReveal: { value: isSolid(state) && !celebrate ? REVEAL_SHOWN : REVEAL_HIDDEN },
      uReady: { value: state === 'listo' ? 1 : 0 },
      uPending: { value: state === 'en_camino' ? 1 : 0 },
      uBase: { value: 0 },
      uHeight: { value: height },
      uTime: sceneTime,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  // Transiciones de estado: solo la llegada a "adquirido" se celebra, y una sola vez.
  useEffect(() => {
    u.uReady.value = state === 'listo' ? 1 : 0
    u.uPending.value = state === 'en_camino' ? 1 : 0
    if (forced !== undefined || live?.forced !== undefined) return
    if (!isSolid(state)) { u.uReveal.value = REVEAL_HIDDEN; return }
    if (!celebrate || reduced) { u.uReveal.value = REVEAL_SHOWN; if (celebrate) onCelebrated?.(); return }
    const tw = gsap.fromTo(u.uReveal, { value: REVEAL_HIDDEN }, { value: REVEAL_SHOWN, duration: 2.4, ease: 'power2.inOut', delay: 0.35, onComplete: () => onCelebrated?.() })
    return () => { tw.kill() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, celebrate, forced, reduced])

  useFrame(() => {
    if (group.current) {
      // La base se mide en mundo: el mismo objeto puede estar en la landing o en el mundo.
      group.current.getWorldPosition(tmp)
      u.uBase.value = tmp.y + baseY
    }
    const f = live?.forced ?? forced
    if (f !== undefined) u.uReveal.value = f
    // Las siluetas no proyectan sombra; lo sólido sí.
    const solid = u.uReveal.value > 1
    group.current?.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = solid })
  })

  return (
    <RevealCtx.Provider value={u}>
      <group ref={group}>{children}</group>
    </RevealCtx.Provider>
  )
}
