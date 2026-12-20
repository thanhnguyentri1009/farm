import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CROPS, type CropId } from '../game/crops'
import { cropGeometry, cropMaterial, stageOf, treeMaterial, windTime } from '../game/cropModels'

const MARKER = new THREE.OctahedronGeometry(0.07)
const MARKER_MAT = new THREE.MeshStandardMaterial({ color: '#ffd84a', emissive: '#ffb400', emissiveIntensity: 0.8 })

type Props = {
  crop: CropId
  grow: number // cây lớn 0..1
  fruit: number | null // lứa quả 0..1 (cây lâu năm), null = chưa ra quả
  ready: boolean
  variant: number
  seed: number
}

/** Cây trồng trên một ô đất. Khi hái được có dấu vàng nhấp nhô phía trên ngọn. */
export function Crop({ crop, grow, fruit, ready, variant, seed }: Props) {
  const marker = useRef<THREE.Mesh>(null)
  const perennial = CROPS[crop].kind !== 'crop'
  const geometry = cropGeometry(crop, stageOf(grow), variant, perennial && fruit !== null ? stageOf(fruit) : null)
  const top = Math.max(0.7, geometry.boundingBox!.max.y + 0.25)
  useFrame(({ clock }) => {
    windTime.value = clock.elapsedTime
    if (!marker.current) return
    const t = clock.elapsedTime + seed
    marker.current.position.y = top + Math.sin(t * 3) * 0.05
    marker.current.rotation.y = t * 1.5
  })
  return (
    <group>
      <mesh geometry={geometry} material={CROPS[crop].kind === 'tree' ? treeMaterial : cropMaterial} castShadow receiveShadow />
      {ready && <mesh ref={marker} geometry={MARKER} material={MARKER_MAT} position-y={top} />}
    </group>
  )
}
