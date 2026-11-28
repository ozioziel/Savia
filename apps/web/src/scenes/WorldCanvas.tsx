import type { ComponentProps } from 'react'
import SceneCanvas from './SceneCanvas'
import WorldScene from './WorldScene'
import SceneFallback from '../components/SceneFallback'

type Props = ComponentProps<typeof WorldScene>

/** Chunk diferido del mundo de Mis negocios. */
export default function WorldCanvas(props: Props) {
  return (
    <SceneCanvas quality={props.quality} reduced={props.reduced} fallback={<SceneFallback />} className="absolute inset-0" fog={[85, 210]} light="golden" camera={{ position: [40, 60, 70], fov: 26 }}>
      <WorldScene {...props} />
    </SceneCanvas>
  )
}
