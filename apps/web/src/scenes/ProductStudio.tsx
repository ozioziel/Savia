import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer, RoundedBox } from '@react-three/drei'
import { Cafetera, Estantes, Mesas, Molino, Utensilios } from './props'
import { PRODUCT_KEYS, useProductImages, type ProductKey } from '../data/productImages'

/*
  Estudio fotográfico fuera de pantalla: renderiza cada modelo de Savia con luz de estudio y
  fondo transparente, guarda la imagen y pasa al siguiente. Al terminar se desmonta y libera el
  contexto WebGL. Las tarjetas muestran un esqueleto mientras tanto.
*/

function Bolsa() {
  const kraft = useMemo(() => new THREE.MeshStandardMaterial({ color: '#c49a6c', roughness: 0.9 }), [])
  const label = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b5462e', roughness: 0.7 }), [])
  const grano = useMemo(() => new THREE.MeshStandardMaterial({ color: '#5a3820', roughness: 0.6 }), [])
  return (
    <group>
      <RoundedBox args={[0.5, 0.72, 0.3]} radius={0.08} position={[0, 0.36, 0]} material={kraft} />
      <mesh material={kraft} position={[0, 0.76, 0]} rotation={[0, 0, 0]}><boxGeometry args={[0.46, 0.08, 0.05]} /></mesh>
      <mesh material={label} position={[0, 0.38, 0.152]}><boxGeometry args={[0.3, 0.26, 0.005]} /></mesh>
      {Array.from({ length: 14 }, (_, i) => (
        <mesh key={i} material={grano} position={[0.42 + (i % 4) * 0.07, 0.035, -0.12 + Math.floor(i / 4) * 0.08]} rotation={[0, i, 0.4]} scale={[1, 0.7, 1.4]}><sphereGeometry args={[0.03, 8, 6]} /></mesh>
      ))}
    </group>
  )
}

function Horno() {
  const cuerpo = useMemo(() => new THREE.MeshStandardMaterial({ color: '#d9d4cb', roughness: 0.4, metalness: 0.3 }), [])
  const oscuro = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2f2b28', roughness: 0.4 }), [])
  const luz = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffb35c', emissive: new THREE.Color('#ff9a3c'), emissiveIntensity: 0.8 }), [])
  return (
    <group>
      <RoundedBox args={[0.9, 0.75, 0.7]} radius={0.05} position={[0, 0.375, 0]} material={cuerpo} />
      <RoundedBox args={[0.62, 0.48, 0.04]} radius={0.03} position={[-0.08, 0.38, 0.36]} material={oscuro} />
      <mesh material={luz} position={[-0.08, 0.38, 0.385]}><boxGeometry args={[0.5, 0.34, 0.01]} /></mesh>
      {[0.55, 0.38, 0.22].map((y) => <mesh key={y} material={oscuro} position={[0.33, y, 0.37]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.04, 0.04, 0.03, 16]} /></mesh>)}
    </group>
  )
}

function Torno() {
  const base = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3f5678', roughness: 0.5 }), [])
  const plato = useMemo(() => new THREE.MeshStandardMaterial({ color: '#c9ccce', roughness: 0.25, metalness: 0.8 }), [])
  const arcilla = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b8774f', roughness: 0.8 }), [])
  return (
    <group>
      <RoundedBox args={[0.8, 0.4, 0.6]} radius={0.08} position={[0, 0.2, 0]} material={base} />
      <mesh material={plato} position={[0, 0.44, 0]}><cylinderGeometry args={[0.26, 0.26, 0.04, 40]} /></mesh>
      <mesh material={arcilla} position={[0, 0.58, 0]}><cylinderGeometry args={[0.1, 0.14, 0.24, 30]} /></mesh>
    </group>
  )
}

const MODELS: Record<ProductKey, () => ReactNode> = {
  molino: () => <Molino />,
  cafetera: () => <Cafetera />,
  estantes: () => <Estantes />,
  mesas: () => <group scale={0.8}><Mesas /></group>,
  utensilios: () => <group position={[0, -1, 0]}><Utensilios /></group>,
  bolsa: () => <Bolsa />,
  horno: () => <Horno />,
  torno: () => <Torno />,
}

function Shot({ k, onDone }: { k: ProductKey; onDone: (url: string) => void }) {
  const { camera, gl, scene } = useThree()
  const group = useRef<THREE.Group>(null)
  const frames = useRef(0)
  const done = useRef(false)
  useLayoutEffect(() => {
    if (!group.current) return
    // Encuadre automático en tres cuartos: el objeto llena la foto sin cortarse.
    const box = new THREE.Box3().setFromObject(group.current)
    const size = box.getSize(new THREE.Vector3())
    const center = box.getCenter(new THREE.Vector3())
    const r = size.length() * 0.5
    const cam = camera as THREE.PerspectiveCamera
    const dist = r / Math.sin(THREE.MathUtils.degToRad(cam.fov / 2)) * 0.92
    cam.position.set(center.x + dist * 0.55, center.y + dist * 0.38, center.z + dist * 0.75)
    cam.lookAt(center)
    cam.updateProjectionMatrix()
    frames.current = 0
    done.current = false
  }, [k, camera])
  useFrame(() => {
    frames.current += 1
    if (frames.current === 4 && !done.current) {
      done.current = true
      gl.render(scene, camera)
      onDone(gl.domElement.toDataURL('image/webp', 0.86))
    }
  })
  return <group ref={group}>{MODELS[k]()}</group>
}

export default function ProductStudio() {
  const images = useProductImages((s) => s.images)
  const setImage = useProductImages((s) => s.set)
  const pending = PRODUCT_KEYS.filter((k) => !images[k])
  const [k, setK] = useState<ProductKey | undefined>(pending[0])
  if (!k) return null
  return (
    <div aria-hidden="true" style={{ position: 'fixed', left: -2000, top: 0, width: 560, height: 420, pointerEvents: 'none' }}>
      <Canvas dpr={1} gl={{ preserveDrawingBuffer: true, alpha: true, antialias: true, toneMapping: THREE.ACESFilmicToneMapping }} camera={{ fov: 28 }} shadows={false}>
        <hemisphereLight args={['#fff6e8', '#b9a487', 1.1]} />
        <directionalLight position={[-3, 5, 4]} intensity={2.4} color="#fff0d8" />
        <directionalLight position={[4, 2, -3]} intensity={0.9} color="#dfe8ea" />
        <Environment resolution={64} frames={1}>
          <Lightformer form="rect" intensity={2.2} color="#fff1dc" position={[-3, 3, 3]} scale={[4, 3, 1]} />
          <Lightformer form="rect" intensity={1} color="#d6e0e3" position={[3, 2, -3]} scale={[4, 3, 1]} />
        </Environment>
        <Shot
          key={k}
          k={k}
          onDone={(url) => {
            setImage(k, url)
            const rest = PRODUCT_KEYS.filter((x) => x !== k && !useProductImages.getState().images[x])
            setK(rest[0])
          }}
        />
      </Canvas>
    </div>
  )
}
