import { Suspense, useEffect, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { useProgress } from '@react-three/drei'
import * as THREE from 'three'
import { Scene } from './components/Scene'
import { TouchControls } from './components/TouchControls'
import { useFarm } from './game/store'
import { IS_MOBILE } from './game/config'

function Hud() {
  const tilled = useFarm((s) => s.tiles.filter((t) => t === 'tilled').length)
  const [locked, setLocked] = useState(false)

  useEffect(() => {
    const onChange = () => setLocked(document.pointerLockElement !== null)
    document.addEventListener('pointerlockchange', onChange)
    return () => document.removeEventListener('pointerlockchange', onChange)
  }, [])

  return (
    <>
      <div className="hud">
        <h1>Nông Trại 3D</h1>
        <p>Đã cuốc: {tilled} ô</p>
        <p className="hint">
          {IS_MOBILE
            ? 'Kéo bên trái để đi · Vuốt bên phải để xoay camera · Đứng trước ô đất rồi bấm Cuốc'
            : 'WASD: đi · Shift: chạy · Chuột: xoay camera · Cuộn: zoom · Click: cuốc ô trước mặt · Esc: thả chuột'}
        </p>
      </div>
      {!IS_MOBILE && !locked && <div className="click-to-play">Bấm vào màn hình để điều khiển nhân vật</div>}
    </>
  )
}

function Loader() {
  const { active, progress } = useProgress()
  if (!active) return null
  return (
    <div className="loader">
      <p>Đang tải nông trại… {Math.round(progress)}%</p>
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
        dpr={IS_MOBILE ? [1, 1.5] : [1, 2]}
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
