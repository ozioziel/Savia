import { RoundedBox } from '@react-three/drei'
import { useRevealMaterial } from './reveal'

/*
  Objetos del plan modelados con geometría propia (sin assets de terceros).
  Unidades en metros; cada objeto apoya su base en y = 0 de su ranura.
  Paleta: madera oscura, latón tostado, cerámica washi, kraft.
*/

const C = {
  esmalte: '#f1e6d2',
  carbon: '#2f2b28',
  cobre: '#c27a48',
  cromo: '#d6d8d9',
  madera: '#5a3f2b',
  hinoki: '#cfae84',
  nogal: '#6e4c33',
  ceramica: '#fbf7f0',
  kraft: '#c49a6c',
  arpillera: '#b39673',
  grano: '#6a4126',
  vidrio: '#bcd0cc',
  sakura: '#e3a3ad',
  indigo: '#4b5d7c',
  ambar: '#e3a857',
}

export function Cafetera() {
  const cuerpo = useRevealMaterial(C.esmalte, { roughness: 0.28, metalness: 0.05 })
  const laton = useRevealMaterial(C.cobre, { roughness: 0.25, metalness: 0.9 })
  const cromo = useRevealMaterial(C.cromo, { roughness: 0.15, metalness: 0.95 })
  const madera = useRevealMaterial(C.nogal, { roughness: 0.5 })
  const taza = useRevealMaterial(C.ceramica, { roughness: 0.4 })
  const base = useRevealMaterial(C.carbon, { roughness: 0.4, metalness: 0.3 })
  const dial = useRevealMaterial('#fffaf0', { roughness: 0.3 })
  return (
    <group>
      {/* cuerpo */}
      <RoundedBox args={[0.92, 0.52, 0.52]} radius={0.05} position={[0, 0.36, 0]} material={cuerpo} />
      {/* paneles laterales de latón */}
      <RoundedBox args={[0.04, 0.46, 0.5]} radius={0.015} position={[-0.47, 0.36, 0]} material={laton} />
      <RoundedBox args={[0.04, 0.46, 0.5]} radius={0.015} position={[0.47, 0.36, 0]} material={laton} />
      {/* base y bandeja de goteo */}
      <RoundedBox args={[0.96, 0.1, 0.56]} radius={0.03} position={[0, 0.05, 0]} material={base} />
      <RoundedBox args={[0.86, 0.04, 0.3]} radius={0.015} position={[0, 0.11, 0.2]} material={cromo} />
      {/* caldera de cobre */}
      <mesh material={laton} position={[0, 0.7, -0.08]}><sphereGeometry args={[0.2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
      <mesh material={laton} position={[0, 0.92, -0.08]}><sphereGeometry args={[0.04, 12, 8]} /></mesh>
      {/* dos grupos con portafiltros de madera */}
      {[-0.22, 0.22].map((x) => (
        <group key={x} position={[x, 0.2, 0.24]}>
          <mesh material={cromo}><cylinderGeometry args={[0.065, 0.075, 0.08, 24]} /></mesh>
          <mesh material={madera} position={[0, -0.05, 0.13]} rotation={[Math.PI / 2.2, 0, 0]}><cylinderGeometry args={[0.018, 0.022, 0.22, 12]} /></mesh>
        </group>
      ))}
      {/* manómetro */}
      <mesh material={dial} position={[0, 0.5, 0.262]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.055, 0.055, 0.015, 32]} /></mesh>
      {/* lanza de vapor */}
      <mesh material={cromo} position={[0.4, 0.2, 0.28]} rotation={[0.25, 0, 0]}><cylinderGeometry args={[0.011, 0.011, 0.3, 10]} /></mesh>
      {/* tazas calentándose arriba */}
      {[-0.32, -0.2, 0.2, 0.32].map((x) => (
        <mesh key={x} material={taza} position={[x, 0.66, 0.1]}><cylinderGeometry args={[0.045, 0.036, 0.07, 18]} /></mesh>
      ))}
    </group>
  )
}

export function Molino() {
  const cuerpo = useRevealMaterial(C.carbon, { roughness: 0.45, metalness: 0.3 })
  const laton = useRevealMaterial(C.cromo, { roughness: 0.15, metalness: 0.95 })
  const grano = useRevealMaterial(C.grano, { roughness: 0.85 })
  return (
    <group>
      <RoundedBox args={[0.24, 0.12, 0.28]} radius={0.03} position={[0, 0.06, 0]} material={cuerpo} />
      <mesh material={cuerpo} position={[0, 0.27, -0.03]}><cylinderGeometry args={[0.085, 0.095, 0.3, 28]} /></mesh>
      <mesh material={laton} position={[0, 0.43, -0.03]}><cylinderGeometry args={[0.1, 0.1, 0.03, 28]} /></mesh>
      {/* tolva con granos */}
      <mesh material={grano} position={[0, 0.55, -0.03]}><cylinderGeometry args={[0.13, 0.07, 0.22, 28]} /></mesh>
      <mesh material={laton} position={[0, 0.2, 0.08]}><boxGeometry args={[0.06, 0.04, 0.05]} /></mesh>
    </group>
  )
}

export function Utensilios() {
  const ceramica = useRevealMaterial(C.ceramica, { roughness: 0.4 })
  const laton = useRevealMaterial(C.cobre, { roughness: 0.25, metalness: 0.9 })
  const carbon = useRevealMaterial(C.carbon, { roughness: 0.4, metalness: 0.4 })
  const kraft = useRevealMaterial(C.kraft, { roughness: 0.9 })
  return (
    <group>
      {/* sobre la barra (la barra mide 1.0 m) */}
      <group position={[0, 1.0, 0]}>
        {/* tetera de cuello de cisne */}
        <group position={[-0.3, 0, 0]}>
          <mesh material={laton} position={[0, 0.11, 0]}><cylinderGeometry args={[0.07, 0.09, 0.2, 24]} /></mesh>
          <mesh material={laton} position={[0.1, 0.16, 0]} rotation={[0, 0, -0.9]}><cylinderGeometry args={[0.008, 0.012, 0.24, 8]} /></mesh>
          <mesh material={carbon} position={[-0.09, 0.15, 0]} rotation={[0, 0, Math.PI / 2]}><torusGeometry args={[0.05, 0.01, 8, 18, Math.PI]} /></mesh>
        </group>
        {/* goteros de cerámica */}
        {[0.02, 0.22].map((x) => (
          <group key={x} position={[x, 0, 0.02]}>
            <mesh material={ceramica} position={[0, 0.04, 0]}><cylinderGeometry args={[0.045, 0.04, 0.08, 20]} /></mesh>
            <mesh material={ceramica} position={[0, 0.13, 0]}><cylinderGeometry args={[0.07, 0.03, 0.09, 20]} /></mesh>
          </group>
        ))}
        {/* balanza */}
        <RoundedBox args={[0.18, 0.025, 0.14]} radius={0.008} position={[0.44, 0.012, 0.05]} material={carbon} />
      </group>
      {/* cajas de insumos en el piso */}
      <RoundedBox args={[0.5, 0.36, 0.4]} radius={0.015} position={[-1.3, 0.18, 0.62]} material={kraft} />
      <RoundedBox args={[0.42, 0.3, 0.36]} radius={0.015} position={[-1.28, 0.51, 0.6]} rotation={[0, 0.2, 0]} material={kraft} />
    </group>
  )
}

export function Estantes() {
  const madera = useRevealMaterial(C.hinoki, { roughness: 0.6 })
  const vidrio = useRevealMaterial(C.vidrio, { roughness: 0.12, metalness: 0.1 })
  const grano = useRevealMaterial(C.grano, { roughness: 0.85 })
  const kraft = useRevealMaterial(C.kraft, { roughness: 0.9 })
  const arpillera = useRevealMaterial(C.arpillera, { roughness: 1 })
  const etiquetas = [useRevealMaterial(C.sakura, { roughness: 0.8 }), useRevealMaterial(C.indigo, { roughness: 0.8 }), useRevealMaterial(C.ambar, { roughness: 0.8 })]
  const w = 1.8
  const shelves = [0.06, 0.62, 1.18, 1.74]
  return (
    <group>
      <mesh material={madera} position={[-w / 2, 1.1, 0]}><boxGeometry args={[0.05, 2.2, 0.36]} /></mesh>
      <mesh material={madera} position={[w / 2, 1.1, 0]}><boxGeometry args={[0.05, 2.2, 0.36]} /></mesh>
      {shelves.map((y) => (
        <mesh key={y} material={madera} position={[0, y, 0]}><boxGeometry args={[w, 0.045, 0.36]} /></mesh>
      ))}
      {/* frascos con grano */}
      {[-0.6, -0.35, -0.1].map((x, i) => (
        <group key={x} position={[x, 1.2, 0.02]}>
          <mesh material={vidrio} position={[0, 0.13, 0]}><cylinderGeometry args={[0.08, 0.08, 0.26, 20]} /></mesh>
          <mesh material={grano} position={[0, 0.08 + i * 0.01, 0]}><cylinderGeometry args={[0.07, 0.07, 0.15 + i * 0.02, 20]} /></mesh>
        </group>
      ))}
      {/* bolsas de café */}
      {[0.2, 0.42, 0.64].map((x, i) => (
        <group key={x} position={[x, 0.8, 0.04]}>
          <RoundedBox args={[0.16, 0.3, 0.1]} radius={0.03} material={kraft} />
          <mesh material={etiquetas[i]} position={[0, 0.02, 0.052]}><boxGeometry args={[0.11, 0.1, 0.005]} /></mesh>
        </group>
      ))}
      {[-0.55, -0.15, 0.3].map((x) => (
        <RoundedBox key={x} args={[0.22, 0.2, 0.16]} radius={0.04} position={[x, 1.86, 0.02]} material={kraft} />
      ))}
      {/* sacos de arpillera abajo */}
      <RoundedBox args={[0.6, 0.36, 0.34]} radius={0.12} position={[-0.42, 0.26, 0.04]} material={arpillera} />
      <RoundedBox args={[0.56, 0.32, 0.32]} radius={0.12} position={[0.34, 0.24, 0.04]} material={arpillera} />
    </group>
  )
}

function Juego({ x, z, r = 0 }: { x: number; z: number; r?: number }) {
  const madera = useRevealMaterial(C.hinoki, { roughness: 0.55 })
  const oscura = useRevealMaterial(C.nogal, { roughness: 0.6 })
  const cojin = useRevealMaterial(C.sakura, { roughness: 0.95 })
  const cojin2 = useRevealMaterial(C.indigo, { roughness: 0.95 })
  const taza = useRevealMaterial(C.ceramica, { roughness: 0.45 })
  return (
    <group position={[x, 0, z]} rotation={[0, r, 0]}>
      <RoundedBox args={[1.1, 0.06, 0.66]} radius={0.02} position={[0, 0.44, 0]} material={madera} />
      {[[-0.48, -0.26], [0.48, -0.26], [-0.48, 0.26], [0.48, 0.26]].map(([lx, lz]) => (
        <mesh key={`${lx}${lz}`} material={oscura} position={[lx, 0.2, lz]}><boxGeometry args={[0.06, 0.4, 0.06]} /></mesh>
      ))}
      {[-0.62, 0.62].map((bz, i) => (
        <group key={bz} position={[0, 0, bz]}>
          <RoundedBox args={[1.0, 0.05, 0.3]} radius={0.015} position={[0, 0.3, 0]} material={oscura} />
          <mesh material={oscura} position={[-0.42, 0.14, 0]}><boxGeometry args={[0.05, 0.28, 0.24]} /></mesh>
          <mesh material={oscura} position={[0.42, 0.14, 0]}><boxGeometry args={[0.05, 0.28, 0.24]} /></mesh>
          <RoundedBox args={[0.38, 0.06, 0.26]} radius={0.03} position={[-0.22, 0.355, 0]} material={i ? cojin : cojin2} />
          <RoundedBox args={[0.38, 0.06, 0.26]} radius={0.03} position={[0.22, 0.355, 0]} material={i ? cojin2 : cojin} />
        </group>
      ))}
      <mesh material={taza} position={[0.2, 0.505, 0.05]}><cylinderGeometry args={[0.04, 0.034, 0.07, 16]} /></mesh>
    </group>
  )
}

export function Mesas() {
  return (
    <group>
      <Juego x={-0.9} z={0} r={0.08} />
      <Juego x={1.5} z={0.35} r={-0.12} />
    </group>
  )
}
