import { Component, Suspense, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import { Bloom, EffectComposer, N8AO, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { sceneTime } from './reveal'
import { dprCap, type Quality } from '../lib/quality'
import { usePageVisible } from '../lib/hooks'
import { SaviaLoader } from '../components/brand'

/** Avanza el reloj compartido; con movimiento reducido el mundo queda quieto. */
function Ticker({ still }: { still: boolean }) {
  useFrame((_, dt) => {
    if (!still) sceneTime.value += Math.min(dt, 0.1)
  })
  return null
}

/** Luz de mañana con neblina: sol cálido y bajo, cielo claro que rebota, sombras suaves. */
function MorningLights({ quality, shadowSpan = 18 }: { quality: Quality; shadowSpan?: number }) {
  return (
    <>
      <hemisphereLight args={['#fff4e3', '#d8c5a8', 1.35]} />
      <directionalLight
        position={[-12, 16, 10]}
        intensity={2.6}
        color="#ffe7c7"
        castShadow={quality === 'high'}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-radius={6}
        shadow-camera-left={-shadowSpan}
        shadow-camera-right={shadowSpan}
        shadow-camera-top={shadowSpan}
        shadow-camera-bottom={-shadowSpan}
        shadow-camera-far={90}
      />
      {/* Reflejos para cobre y cromo: luces de estudio generadas, sin descargar HDR. */}
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={2} color="#fff1dc" position={[-5, 5, 3]} scale={[7, 4, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#dfe8e6" position={[5, 4, -4]} scale={[6, 4, 1]} />
        <Lightformer form="rect" intensity={0.8} color="#ffd9a8" position={[0, -2, 5]} scale={[8, 2, 1]} />
      </Environment>
    </>
  )
}

/** Avisa cuando la escena ya pintó sus primeros cuadros (tras compilar shaders y cargar). */
function FirstFrames({ onReady }: { onReady: () => void }) {
  const n = useRef(0)
  useFrame(() => {
    n.current += 1
    if (n.current === 3) onReady()
  })
  return null
}

/** Luz dorada de tarde para el mundo: sol bajo desde la izquierda, contraste y sombras largas. */
function GoldenLights({ quality }: { quality: Quality }) {
  return (
    <>
      <hemisphereLight args={['#f3e2c7', '#4a3c30', 0.7]} />
      <directionalLight
        position={[-30, 28, 24]}
        intensity={3.6}
        color="#ffd29c"
        castShadow
        shadow-mapSize={quality === 'high' ? [2048, 2048] : [1024, 1024]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.04}
        shadow-radius={5}
        shadow-camera-left={-36}
        shadow-camera-right={36}
        shadow-camera-top={36}
        shadow-camera-bottom={-36}
        shadow-camera-far={140}
      />
      <directionalLight position={[22, 14, -28]} intensity={0.55} color="#c8d4e0" />
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={1.8} color="#ffe2b8" position={[-6, 5, 4]} scale={[8, 4, 1]} />
        <Lightformer form="rect" intensity={0.9} color="#d6e0e3" position={[6, 4, -5]} scale={[6, 4, 1]} />
      </Environment>
    </>
  )
}

class GLBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(e: unknown) { console.warn('[savia] escena desactivada:', e) }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

interface Props {
  quality: Quality
  reduced: boolean
  fallback: ReactNode
  children: ReactNode
  fog?: [number, number]
  shadowSpan?: number
  className?: string
  camera?: { position: [number, number, number]; fov?: number }
  light?: 'morning' | 'golden'
}

/**
 * Lienzo 3D de Savia. Decorativo para lectores de pantalla (aria-hidden): todo lo importante
 * existe también en el DOM. Se pausa con la pestaña oculta y se cae con gracia a la vista 2D.
 */
export default function SceneCanvas({ quality, reduced, fallback, children, fog = [26, 150], shadowSpan, className, camera, light = 'morning' }: Props) {
  const visible = usePageVisible()
  const [ready, setReady] = useState(false)
  return (
    <GLBoundary fallback={fallback}>
      <div className={className} aria-hidden="true">
        {/* Velo de neblina mientras la escena prepara sus shaders: nunca un hueco vacío. */}
        <div className={`scene-loading ${ready ? 'is-ready' : ''}`}><SaviaLoader /></div>
        <Canvas
          shadows={light === 'golden' ? true : quality === 'high' ? 'soft' : false}
          dpr={[1, dprCap()]}
          frameloop={visible ? 'always' : 'never'}
          camera={{ position: camera?.position ?? [0, 42, 64], fov: camera?.fov ?? 32, near: 0.1, far: 900 }}
          gl={{ antialias: quality !== 'high', powerPreference: 'high-performance', toneMapping: quality === 'high' ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping }}
          onCreated={({ gl }) => { gl.toneMappingExposure = 1.0 }}
        >
          <color attach="background" args={[light === 'golden' ? '#e6d8c2' : '#efe6d8']} />
          <fog attach="fog" args={[light === 'golden' ? '#e4d5bd' : '#f1e8da', fog[0], fog[1]]} />
          <Ticker still={reduced} />
          {light === 'golden' ? <GoldenLights quality={quality} /> : <MorningLights quality={quality} shadowSpan={shadowSpan} />}
          <Suspense fallback={null}>
            {children}
            <FirstFrames onReady={() => setReady(true)} />
          </Suspense>
          {quality === 'high' && light === 'golden' && (
            <EffectComposer multisampling={4}>
              <N8AO halfRes aoRadius={1.6} intensity={2.4} distanceFalloff={0.8} color="#2b2118" />
              <Bloom intensity={0.3} luminanceThreshold={0.9} luminanceSmoothing={0.2} mipmapBlur />
              <Vignette offset={0.32} darkness={0.42} />
              <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
            </EffectComposer>
          )}
          {quality === 'high' && light !== 'golden' && (
            <EffectComposer multisampling={4}>
              <Bloom intensity={0.35} luminanceThreshold={0.9} luminanceSmoothing={0.2} mipmapBlur />
              <Vignette offset={0.35} darkness={0.28} />
              <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
            </EffectComposer>
          )}
        </Canvas>
      </div>
    </GLBoundary>
  )
}
