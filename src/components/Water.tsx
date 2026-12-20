import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { WATER_LEVEL } from '../game/config'

const SIZE = 800

/**
 * Mặt nước biển nhẹ: không vẽ lại cảnh để phản chiếu, chỉ dùng normal map sóng trôi chậm.
 * Ánh trời hoàng hôn trên mặt nước lấy từ ảnh bầu trời (environment) nên gần như không tốn thêm.
 */
export function Water() {
  const normals = useTexture('/assets/textures/water/waternormals.jpg', (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(SIZE / 12, SIZE / 12)
  })

  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#14505c',
        roughness: 0.12,
        metalness: 0,
        normalMap: normals,
        normalScale: new THREE.Vector2(0.35, 0.35),
        envMapIntensity: 1.2,
      }),
    [normals],
  )

  // Sóng trôi
  useFrame((_, dt) => {
    normals.offset.x += dt * 0.006
    normals.offset.y += dt * 0.004
  })

  return (
    <mesh rotation-x={-Math.PI / 2} position-y={WATER_LEVEL} material={material}>
      <planeGeometry args={[SIZE, SIZE]} />
    </mesh>
  )
}
