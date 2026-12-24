import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { CROPS, type CropId } from '../data/crops'
import { cropGeometry, cropMaterial, stageOf, treeMaterial, windTime, type FruitSpot } from '../world/cropModels'
import { CROP_FRUIT_MODEL } from '../world/fruitModels'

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
  const { geometry, fruits } = cropGeometry(crop, stageOf(grow), variant, perennial && fruit !== null ? stageOf(fruit) : null)
  const top = Math.max(0.7, geometry.boundingBox!.max.y + 0.25)
  useFrame(({ clock }) => {
    windTime.value = clock.elapsedTime
    if (!marker.current) return
    const t = clock.elapsedTime + seed
    marker.current.position.y = top + Math.sin(t * 3) * 0.05
    marker.current.rotation.y = t * 1.5
  })
  const modelPath = CROP_FRUIT_MODEL[crop]
  return (
    <group>
      <mesh geometry={geometry} material={CROPS[crop].kind === 'tree' ? treeMaterial : cropMaterial} castShadow receiveShadow />
      {modelPath && fruits.length > 0 && <CropFruits path={modelPath} spots={fruits} />}
      {ready && <mesh ref={marker} geometry={MARKER} material={MARKER_MAT} position-y={top} />}
    </group>
  )
}

/**
 * Hiển thị trái GLB trên ô đất: trích mesh đầu tiên, chuẩn hoá về size 1m (đáy ở y=0, tâm XZ gốc)
 * rồi InstancedMesh ở các vị trí trong `spots`. Scale của spot = kích thước thế giới thật (m).
 */
function CropFruits({ path, spots }: { path: string; spots: FruitSpot[] }) {
  const { scene } = useGLTF(path)
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  const normalized = useMemo(() => {
    scene.updateMatrixWorld(true)
    let srcMesh: THREE.Mesh | null = null
    scene.traverse((obj) => {
      if (!srcMesh && obj instanceof THREE.Mesh) srcMesh = obj
    })
    if (!srcMesh) return null
    const mesh = srcMesh as THREE.Mesh
    // Clone + bake transform cục bộ
    const geo = mesh.geometry.clone()
    geo.applyMatrix4(mesh.matrixWorld)
    // Scale về size 1 (chiều lớn nhất = 1m)
    geo.computeBoundingBox()
    const box = geo.boundingBox!
    const size = box.getSize(new THREE.Vector3())
    const unit = 1 / Math.max(size.x, size.y, size.z)
    geo.applyMatrix4(new THREE.Matrix4().makeScale(unit, unit, unit))
    // Dời sao cho đáy ở y=0, tâm XZ về (0,0)
    geo.computeBoundingBox()
    const b2 = geo.boundingBox!
    const cx = (b2.min.x + b2.max.x) / 2
    const cz = (b2.min.z + b2.max.z) / 2
    geo.applyMatrix4(new THREE.Matrix4().makeTranslation(-cx, -b2.min.y, -cz))
    const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
    return { geometry: geo, material }
  }, [scene])

  useLayoutEffect(() => {
    const inst = meshRef.current
    if (!inst || !normalized) return
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i]
      dummy.position.set(s.x, s.y, s.z)
      dummy.rotation.set(0, s.rotY, 0)
      dummy.scale.setScalar(s.scale)
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    }
    inst.count = spots.length
    inst.instanceMatrix.needsUpdate = true
    inst.computeBoundingSphere()
  }, [spots, normalized, dummy])

  if (!normalized) return null
  return (
    <instancedMesh
      ref={meshRef}
      args={[normalized.geometry, normalized.material, spots.length]}
      castShadow
      receiveShadow
    />
  )
}
