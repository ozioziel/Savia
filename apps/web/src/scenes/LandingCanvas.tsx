import type { MutableRefObject } from 'react'
import SceneCanvas from './SceneCanvas'
import LandingScene from './LandingScene'
import SceneFallback from '../components/SceneFallback'
import type { Quality } from '../lib/quality'

/** Chunk diferido: three, R3F y la escena solo se descargan en la página que los usa. */
export default function LandingCanvas({ progress, reduced, quality, chip }: { progress: MutableRefObject<number>; reduced: boolean; quality: Quality; chip: string }) {
  return (
    <SceneCanvas quality={quality} reduced={reduced} fallback={<SceneFallback note={false} />} className="fixed inset-0" fog={[45, 140]} shadowSpan={10} camera={{ position: [6, 8.6, 17], fov: 34 }}>
      <LandingScene progress={progress} reduced={reduced} quality={quality} chip={chip} />
    </SceneCanvas>
  )
}
