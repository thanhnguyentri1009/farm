import { Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import { useProgress } from '@react-three/drei'
import * as THREE from 'three'
import { Scene } from './scene/Scene'
import { TouchControls } from '../shared/engine/TouchControls'
import { Hud } from './ui/Hud'
import { IS_MOBILE } from '../shared/engine/config'

function Loader() {
  const { active, progress } = useProgress()
  if (!active) return null
  return (
    <div className="loader">
      <p>Loading farm… {Math.round(progress)}%</p>
      <div className="bar">
        <div style={{ width: `${progress}%` }} />
      </div>
    </div>
  )
}

export default function App() {
  return (
    <>
      <Canvas
        shadows
        dpr={IS_MOBILE ? [1, 1.25] : [1, 1.5]}
        camera={{ fov: 70, near: 0.1, far: 5000 }}
        gl={{ toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.95 }}
      >
        <Suspense fallback={null}>
          <Scene />
        </Suspense>
      </Canvas>
      {IS_MOBILE && <TouchControls />}
      <Hud />
      <Loader />
    </>
  )
}
