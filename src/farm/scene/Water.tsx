import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { WATER_LEVEL } from '../../shared/engine/config'

const SIZE = 1400 // phủ quá tầm sương (400 m) theo mọi hướng

/**
 * Biển quanh đảo: không vẽ lại cảnh để phản chiếu, chỉ dùng normal map sóng trôi chậm.
 * Ánh trời hoàng hôn trên mặt nước lấy từ ảnh bầu trời (environment) nên gần như không tốn thêm.
 */
export function Water() {
  const shared = useTexture('/assets/textures/water/waternormals.jpg')
  // bản sao dùng chung ảnh với mặt sông (không tải thêm) nhưng có lặp / trôi riêng
  const normals = useMemo(() => {
    const t = shared.clone()
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(SIZE / 12, SIZE / 12)
    t.needsUpdate = true
    return t
  }, [shared])

  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        // xanh biển đậm, phản chiếu trời vừa phải để không lẫn vào sương chân trời
        color: '#1a6878',
        roughness: 0.22,
        metalness: 0,
        normalMap: normals,
        normalScale: new THREE.Vector2(0.5, 0.5),
        envMapIntensity: 0.75,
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
