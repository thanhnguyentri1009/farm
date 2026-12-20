import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { CropId } from '../game/crops'
import { cropGeometry, cropMaterial, stageOf, windTime } from '../game/cropModels'

const MARKER = new THREE.OctahedronGeometry(0.07)
const MARKER_MAT = new THREE.MeshStandardMaterial({ color: '#ffd84a', emissive: '#ffb400', emissiveIntensity: 0.8 })

/** Cây trồng trên một ô đất; g = tiến độ lớn 0..1. Khi chín có dấu vàng nhấp nhô phía trên. */
export function Crop({ crop, g, variant, seed }: { crop: CropId; g: number; variant: number; seed: number }) {
  const marker = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    windTime.value = clock.elapsedTime
    if (!marker.current) return
    const t = clock.elapsedTime + seed
    marker.current.position.y = 0.95 + Math.sin(t * 3) * 0.05
    marker.current.rotation.y = t * 1.5
  })
  return (
    <group>
      <mesh geometry={cropGeometry(crop, stageOf(g), variant)} material={cropMaterial} castShadow receiveShadow />
      {g >= 1 && <mesh ref={marker} geometry={MARKER} material={MARKER_MAT} />}
    </group>
  )
}
