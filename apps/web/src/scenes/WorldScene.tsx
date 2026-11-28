import { useEffect, useMemo, useRef, type ComponentRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, Sparkles } from '@react-three/drei'
import gsap from 'gsap'
import type { AssetKey, Business, BuildingStyle, L } from '../data/types'
import { deriveItems, savedPct, stageFor } from '../data/store'
import { Cafe, type Slots } from './Cafe'
import { Building, Foundation, ROOF_TOP, useBuildMats } from './buildings'
import { Mist, Petals, Sky, SoftClouds, type CloudSpec } from './ambient'
import { Bed, Boulder, Bridge, DarkBamboo, Fence, GardenLantern, Ground, Karesansui, MomijiTree, PineTree, Pond, SakuraTree, Shrub, Steps, SteppingPath, Terrace } from './garden'
import { sceneTime } from './reveal'
import { useScene } from './sceneStore'
import { LabelProjector, setAnchor } from './labels'

/*
  Mis negocios: un jardín japonés diseñado como diorama, visto casi en isométrico al atardecer.
  Cada negocio tiene su arquitectura y su terreno; la casa evoluciona con el ahorro. Sendas de
  piedra, un estanque con puente y koi, terrazas, karesansui, bambú oscuro y faroles conectan todo.
  Nombre y progreso viven sobre cada casa; la parcela libre invita a crear un negocio nuevo.
*/

export const ACCENTS = ['#b5462e', '#cda3a0', '#3f5678', '#ad8045', '#5b4430']

/** Terreno de cada negocio en el jardín (y = altura de su terraza). */
const LOTS: { p: [number, number, number]; rot: number }[] = [
  { p: [-1, 0, 3], rot: 0 },
  { p: [-15, 1.2, -8.5], rot: 0.28 },
  { p: [13, 0, -9], rot: -0.32 },
  { p: [-12.5, 0, 12], rot: 0.3 },
]
const NEW_LOT: [number, number, number] = [15, 0, 8.5]

export function plotFor(index: number) {
  return LOTS[index]?.p ?? NEW_LOT
}

const styleOf = (b: Business): BuildingStyle => b.style ?? (b.scene === 'cafe' ? 'machiya' : 'chaya')

/* ───────────────────────── cámara ───────────────────────── */

const AZ = 0.62
const EL = 0.58

function poseFor(mode: string, focus: [number, number, number] | null, aspect: number) {
  const k = aspect < 0.9 ? 1.7 : aspect < 1.25 ? 1.25 : 1
  let target = new THREE.Vector3(0, 0.5, -2.6)
  let dist = 63
  if (mode === 'negocio' && focus) { target = new THREE.Vector3(focus[0] - (aspect < 0.9 ? 0 : 3.2), focus[1] + 1, focus[2] + (aspect < 0.9 ? 0 : 1.2)); dist = 31 }
  if (mode === 'crear' && focus) { target = new THREE.Vector3(focus[0] - 3.5, focus[1] + 0.5, focus[2] - 1); dist = 38 }
  const dir = new THREE.Vector3(Math.sin(AZ) * Math.cos(EL), Math.sin(EL), Math.cos(AZ) * Math.cos(EL))
  return { pos: target.clone().addScaledVector(dir, dist * k), target }
}

function CameraDirector({ focus, reduced, intro }: { focus: [number, number, number] | null; reduced: boolean; intro: boolean }) {
  const { camera, size } = useThree()
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const mode = useScene((s) => s.mode)
  const setFlying = useScene((s) => s.setFlying)
  const setIntroPlayed = useScene((s) => s.setIntroPlayed)
  const tl = useRef<gsap.core.Timeline | null>(null)
  const first = useRef(true)

  useEffect(() => {
    const p = poseFor(mode, focus, size.width / Math.max(1, size.height))
    const c = controls.current
    tl.current?.progress(1).kill()
    if (reduced) {
      camera.position.copy(p.pos); c?.target.copy(p.target); c?.update()
      setFlying(false); first.current = false
      return
    }
    const target = c ? c.target : new THREE.Vector3()
    const playIntro = first.current && intro
    if (playIntro) {
      // Intro: la cámara baja desde las nubes hasta el jardín. Se salta con clic, tecla o rueda.
      camera.position.copy(p.pos.clone().add(new THREE.Vector3(-20, 40, 30)))
      target.copy(p.target.clone().add(new THREE.Vector3(0, 8, -6)))
    }
    first.current = false
    setFlying(true)
    if (c) c.enabled = false
    const t = gsap.timeline({
      defaults: { ease: 'power2.inOut', duration: playIntro ? 3.4 : 1.6 },
      onUpdate: () => c?.update(),
      onComplete: () => { if (c) c.enabled = true; setFlying(false); setIntroPlayed() },
    })
    t.to(camera.position, { x: p.pos.x, y: p.pos.y, z: p.pos.z }, 0)
    t.to(target, { x: p.target.x, y: p.target.y, z: p.target.z }, 0)
    tl.current = t
    const skip = () => t.progress(1)
    if (playIntro) {
      window.addEventListener('pointerdown', skip, { once: true })
      window.addEventListener('keydown', skip, { once: true })
      window.addEventListener('wheel', skip, { once: true, passive: true })
    }
    return () => {
      window.removeEventListener('pointerdown', skip)
      window.removeEventListener('keydown', skip)
      window.removeEventListener('wheel', skip)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, focus?.[0], focus?.[2], size.width > size.height])

  useEffect(() => () => { tl.current?.kill() }, [])
  const detail = mode !== 'mundo'
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enablePan={false}
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={0.4}
      zoomSpeed={0.6}
      minDistance={detail ? 18 : 55}
      maxDistance={detail ? 42 : 100}
      minPolarAngle={Math.PI / 2 - EL - 0.18}
      maxPolarAngle={Math.PI / 2 - EL + 0.16}
      minAzimuthAngle={AZ - 0.5}
      maxAzimuthAngle={AZ + 0.5}
    />
  )
}

/* ───────────────────────── jardín ───────────────────────── */

const CLOUDS: CloudSpec[] = [
  { position: [-30, 6, -58], bounds: [20, 3, 5], seed: 5, volume: 12, opacity: 0.7, segments: 20 },
  { position: [24, 9, -62], bounds: [22, 3, 5], seed: 6, volume: 12, opacity: 0.6, segments: 20 },
  { position: [-60, 4, -20], bounds: [10, 3, 14], seed: 8, volume: 12, opacity: 0.6, segments: 16 },
]

function GardenLayout({ quality }: { quality: 'high' | 'low' }) {
  const low = quality === 'low'
  return (
    <group>
      <Ground />
      {/* camas de grava clara bajo cada casa: la figura se separa del fondo */}
      <group position={[-0.5, 0.0, 3.3]}><Bed w={12} d={10} r={2} /></group>
      <group position={[13, 0.0, -8.6]} rotation={[0, -0.32, 0]}><Bed w={9.5} d={9} r={1.8} /></group>
      <group position={[15, 0.0, 8.5]}><Bed w={9} d={8} r={2} /></group>
      {/* cerca de bambú al fondo */}
      <group position={[-4, 0, -22.5]}><Fence length={26} /></group>
      <group position={[18, 0, -21]} rotation={[0, -0.25, 0]}><Fence length={14} /></group>
      {/* arbustos podados y azaleas guiando las sendas */}
      <group position={[-5.6, 0, 7.2]}><Shrub seed={1} /></group>
      <group position={[3.8, 0, 8.4]}><Shrub seed={2} flower /></group>
      <group position={[-6.4, 0, -1.6]}><Shrub seed={3} size={1.2} /></group>
      <group position={[4.8, 0, -3.8]}><Shrub seed={4} flower size={0.9} /></group>
      <group position={[10.4, 0, 3.4]}><Shrub seed={5} size={0.8} /></group>
      <group position={[17.5, 0, -5.8]}><Shrub seed={6} size={1.1} /></group>
      <group position={[8.6, 0, -6.5]}><Shrub seed={7} flower /></group>
      <group position={[-12, 0, 5.5]}><Shrub seed={8} size={1.3} /></group>
      <group position={[-20, 1.2, -12]}><Shrub seed={9} size={1.1} flower /></group>
      <group position={[-9.5, 1.2, -13]}><Shrub seed={10} size={1.2} /></group>
      <group position={[20, 0, 4.5]}><Shrub seed={11} size={1.4} /></group>
      <group position={[-19, 0, 15]}><Shrub seed={12} size={1.3} flower /></group>
      <group position={[6, 0, 13.5]}><Shrub seed={13} size={1.2} /></group>
      <group position={[-24, 0, 2]}><Shrub seed={14} size={1.5} /></group>
      <group position={[24, 0, -1]}><PineTree seed={13} scale={0.85} /></group>
      <group position={[-25, 0, -4]}><SakuraTree seed={8} scale={0.9} /></group>
      {/* terraza de la repostería, con escalones */}
      <Terrace w={13} d={11} h={1.2} position={[-15, 0, -8.5]} />
      <Steps position={[-11.5, 0, -2.6]} count={3} />
      {/* estanque con puente lacado */}
      <group position={[7.5, 0, -0.5]}>
        <Pond r={2.8} seed={4} koi={low ? 3 : 5} />
        <Bridge length={8.2} width={1.3} rise={0.9} />
      </group>
      {/* sendas de piedra */}
      <SteppingPath points={[[-4.5, 0, 9], [-8, 0, 6], [-11, 0, 2], [-11.5, 0, -1.6]]} seed={3} />
      <SteppingPath points={[[3.5, 0, 6.5], [3.2, 0, 2.5], [3.3, 0, -0.5]]} seed={7} />
      <SteppingPath points={[[11.8, 0, -0.5], [12.5, 0, -3.5], [12.8, 0, -5.5]]} seed={11} />
      <SteppingPath points={[[1, 0, 9.5], [6, 0, 10.5], [10.5, 0, 9.5]]} seed={13} />
      <SteppingPath points={[[-15, 1.2, -2.5], [-15.5, 1.2, -4.2]]} seed={17} />
      {/* karesansui detrás de la cafetería */}
      <group position={[1.5, 0, -10.5]} rotation={[0, -0.12, 0]}><Karesansui /></group>
      {/* árboles: color vivo junto a los negocios, oscuros para enmarcar */}
      <group position={[-7.6, 0, 0.5]}><SakuraTree seed={1} scale={1.1} /></group>
      {!low && <group position={[-7.6, 0, 0.5]}><Petals count={12} area={3} height={3.6} /></group>}
      <group position={[-20.5, 1.2, -4.5]}><SakuraTree seed={4} scale={0.95} /></group>
      <group position={[11.5, 0, 4.2]}><MomijiTree seed={2} scale={1.05} /></group>
      <group position={[-4.5, 0, -13]}><PineTree seed={5} scale={1.1} /></group>
      <group position={[19.5, 0, -3]}><PineTree seed={9} scale={0.9} /></group>
      {/* bambú oscuro al fondo */}
      <group position={[-6, 0, -19]}><DarkBamboo count={low ? 10 : 18} spread={4} seed={7} /></group>
      <group position={[9, 0, -19]}><DarkBamboo count={low ? 9 : 16} spread={4} seed={12} /></group>
      <group position={[-23, 1.2, -13]}><DarkBamboo count={low ? 6 : 10} spread={2} seed={21} /></group>
      <group position={[22, 0, -15]}><DarkBamboo count={low ? 6 : 10} spread={2.2} seed={31} /></group>
      {/* faroles a lo largo de las sendas */}
      <group position={[-6.2, 0, 8.6]}><GardenLantern light={!low} seed={1} /></group>
      <group position={[4.6, 0, 3.4]}><GardenLantern light={!low} seed={2} /></group>
      <group position={[-10, 1.2, -4.4]}><GardenLantern seed={3} /></group>
      <group position={[11.2, 0, 10.6]}><GardenLantern light={!low} seed={4} /></group>
      {/* rocas sueltas */}
      <group position={[4.2, 0, 6.5]}><Boulder size={0.55} seed={3} /></group>
      <group position={[15.5, 0, 2.5]}><Boulder size={0.8} seed={8} /></group>
      <group position={[-6.5, 0, 12.5]}><Boulder size={0.5} seed={12} /></group>
    </group>
  )
}

/* ───────────────────────── parcela libre ───────────────────────── */

/** Parcela para un negocio nuevo: estacas con cuerda dorada y un anillo que respira. */
function NewLot({ onCreate, flying }: { onCreate: () => void; flying: boolean }) {
  const mats = useBuildMats('#ad8045')
  const hover = useScene((st) => st.hoverId === 'nuevo')
  const setHover = (h: boolean) => useScene.getState().setHover(h ? 'nuevo' : null)
  const ring = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: sceneTime, uHover: { value: 0 } },
        vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
        fragmentShader: /* glsl */ `
          uniform float uTime; uniform float uHover; varying vec2 vUv;
          void main(){
            float d = length(vUv - .5) * 2.0;
            float pulse = fract(uTime * 0.25);
            float ringA = smoothstep(0.06, 0.0, abs(d - pulse)) * (1.0 - pulse);
            float glow = smoothstep(1.0, 0.2, d) * (0.10 + 0.15 * uHover);
            gl_FragColor = vec4(0.82, 0.58, 0.28, ringA * (0.45 + 0.4 * uHover) + glow);
            #include <colorspace_fragment>
          }`,
      }),
    [],
  )
  useFrame(() => { ring.uniforms.uHover.value += ((hover ? 1 : 0) - ring.uniforms.uHover.value) * 0.1 })
  return (
    <group
      position={NEW_LOT}
      onClick={(e) => { if (flying) return; e.stopPropagation(); onCreate() }}
      onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = 'pointer' }}
      onPointerOut={() => { setHover(false); document.body.style.cursor = '' }}
    >
      <mesh material={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <planeGeometry args={[11, 11]} />
      </mesh>
      <Foundation W={6} D={4.6} mats={mats} />
      <Sparkles count={14} scale={[5, 2.5, 4]} position={[0, 1.2, 0]} size={3} speed={0.3} opacity={0.7} color="#e2b06a" />
    </group>
  )
}

/* ───────────────────────── escena ───────────────────────── */

interface WorldProps {
  businesses: Business[]
  quality: 'high' | 'low'
  reduced: boolean
  celebrated: string[]
  onEnter: (id: string) => void
  onCreate: () => void
  onSelectItem: (a: AssetKey) => void
  onCelebrated: (itemId: string) => void
  itemLabel: (state: string, name: L) => string
}

export default function WorldScene({ businesses, quality, reduced, celebrated, onEnter, onCreate, onSelectItem, onCelebrated, itemLabel }: WorldProps) {
  const mode = useScene((s) => s.mode)
  const focusId = useScene((s) => s.focusId)
  const selected = useScene((s) => s.selected)
  const introPlayed = useScene((s) => s.introPlayed)
  const flying = useScene((s) => s.flying)
  const intro = useRef(!introPlayed && !reduced).current
  const setHover = useScene((st) => st.setHover)

  const shown = businesses.slice(0, LOTS.length)
  setAnchor('nuevo', NEW_LOT[0], NEW_LOT[1] + 2.6, NEW_LOT[2])
  const focusIndex = shown.findIndex((b) => b.id === focusId)
  const focus: [number, number, number] | null = mode === 'crear' ? NEW_LOT : focusIndex >= 0 ? plotFor(focusIndex) : null

  return (
    <>
      <Sky golden />
      <CameraDirector focus={focus} reduced={reduced} intro={intro} />
      <GardenLayout quality={quality} />
      <SoftClouds items={CLOUDS} low={quality === 'low'} />
      <Mist y={0.3} size={140} opacity={0.18} scale={0.03} speed={0.012} color="#f4e8d4" />
      {!reduced && <Sparkles count={quality === 'high' ? 45 : 20} scale={[44, 6, 30]} position={[0, 3.5, -2]} size={2.4} speed={0.15} opacity={0.55} color="#e8c27a" />}

      {shown.map((b, i) => {
        const lot = LOTS[i]
        const style = styleOf(b)
        const accent = ACCENTS[i % ACCENTS.length]
        const stage = stageFor(savedPct(b))
        const isFocus = b.id === focusId && mode === 'negocio'
        setAnchor(b.id, lot.p[0], lot.p[1] + ROOF_TOP[style] + 1.1, lot.p[2])
        const inner = b.scene === 'cafe' && style === 'machiya'
        let cafe = null
        if (inner) {
          const items = deriveItems(b)
          const slots: Slots = {}
          for (const it of items) {
            if (!it.asset) continue
            slots[it.asset] = { state: it.state, label: itemLabel(it.state, it.name), celebrate: it.state === 'adquirido' && !celebrated.includes(it.id) }
          }
          cafe = (
            <Cafe
              slots={slots}
              accent={accent}
              stage={stage}
              garden={false}
              open={isFocus ? 1 : 0}
              showLabels={isFocus && !flying}
              selected={isFocus ? selected : null}
              reduced={reduced}
              quality={quality}
              onSelect={onSelectItem}
              onCelebrated={(asset) => { const it = items.find((v) => v.asset === asset); if (it) onCelebrated(it.id) }}
            />
          )
        }
        return (
          <group key={b.id} position={lot.p}>
            {i === 3 && <group rotation={[0, lot.rot, 0]}><Bed w={10} d={8.5} r={1.8} /></group>}
            <group
              rotation={[0, lot.rot, 0]}
              onClick={(e) => { if (mode !== 'negocio' && !flying) { e.stopPropagation(); onEnter(b.id) } }}
              onPointerOver={(e) => { if (mode === 'negocio') return; e.stopPropagation(); setHover(b.id); document.body.style.cursor = 'pointer' }}
              onPointerOut={() => { if (useScene.getState().hoverId === b.id) setHover(null); document.body.style.cursor = '' }}
            >
              {cafe ?? <Building style={style} stage={stage} accent={accent} reduced={reduced} />}
            </group>
          </group>
        )
      })}
      {mode !== 'negocio' && <NewLot onCreate={onCreate} flying={flying} />}
      <LabelProjector hidden={mode !== 'mundo' || flying} />
    </>
  )
}
