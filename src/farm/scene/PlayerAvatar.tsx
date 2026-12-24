import { Suspense, useEffect, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { ChibiFarmer, type ChibiMotion } from '../../shared/character/ChibiFarmer'
import { headGeometry } from '../../shared/character/farmerHead'

/** Ảnh chân dung đã chụp (giữ lại để không phải dựng lại khi HUD render lại) */
let cachedPortrait: string | null = null

const SIZE = 160 // px của ảnh chụp

/**
 * Dựng nhân vật trong một canvas nhỏ, đưa camera vào sát mặt, chờ vài khung hình
 * cho tư thế đứng yên rồi chụp lại thành ảnh.
 */
function PortraitRig({ onShot }: { onShot: (url: string) => void }) {
  const motion = useRef<ChibiMotion>({ speed: 0, busy: 0 })
  const root = useRef<THREE.Group>(null)
  const { camera, gl } = useThree()
  const frames = useRef(0)

  useFrame(() => {
    frames.current++
    if (frames.current === 6 && root.current) {
      // tìm đầu nhân vật để đặt camera nhìn thẳng vào mặt
      let head: THREE.Object3D | null = null
      root.current.traverse((o) => {
        if ((o as THREE.Mesh).geometry === headGeometry) head = o
      })
      if (head) {
        const c = new THREE.Vector3()
        ;(head as THREE.Object3D).getWorldPosition(c)
        c.y += 0.06 // lệch lên chút để thấy cả vành mũ
        camera.position.set(c.x, c.y + 0.02, c.z + 1.15)
        camera.lookAt(c)
      }
    }
    if (frames.current === 12) onShot(gl.domElement.toDataURL('image/png'))
  })

  return (
    <group ref={root}>
      <ChibiFarmer motion={motion} />
    </group>
  )
}

/** Avatar tròn lấy theo mặt nhân vật; trong lúc chưa chụp xong thì hiện emoji tạm */
export function PlayerAvatar() {
  const [url, setUrl] = useState(cachedPortrait)

  useEffect(() => {
    if (url) cachedPortrait = url
  }, [url])

  if (url) return <img className="avatar-img" src={url} alt="Player" draggable={false} />

  return (
    <>
      <span className="avatar-fallback">🧑‍🌾</span>
      {/* canvas dựng ảnh: ẩn khỏi tầm nhìn, gỡ ra ngay sau khi chụp để giải phóng WebGL */}
      <div className="avatar-studio">
        <Canvas
          frameloop="always"
          dpr={1}
          style={{ width: SIZE, height: SIZE }}
          camera={{ fov: 30, near: 0.05, far: 20, position: [0, 1.3, 1.5] }}
          gl={{
            preserveDrawingBuffer: true,
            alpha: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 0.95,
          }}
        >
          <hemisphereLight args={['#fff4dc', '#8a6a4a', 1.4]} />
          <directionalLight position={[1.5, 2, 3]} intensity={2.2} />
          <directionalLight position={[-2, 1, 1]} intensity={0.6} color="#cfe0ff" />
          <Suspense fallback={null}>
            <PortraitRig onShot={setUrl} />
          </Suspense>
        </Canvas>
      </div>
    </>
  )
}
