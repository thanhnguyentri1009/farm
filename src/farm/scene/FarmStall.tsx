import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useGLTF } from '@react-three/drei'
import { usePbr } from '../../shared/engine/usePbr'
import { canvasTexture } from '../../shared/engine/meshUtils'
import { addColliders, type Collider } from '../../shared/engine/colliders'
import { FARM_STALL } from '../../shared/engine/config'
import { StaticMerge } from '../../shared/engine/StaticMerge'
import { useFarm, type StallListing } from '../state/farmStore'
import { FOOD_MODELS } from '../world/foodModels'

/*
 * Gian hàng nông trại: rotY=0 → mặt trước (+z) quay về phía nam (thị trấn).
 * Người chơi đứng phía bắc nhấn E để mở bảng quản lý; khách từ thị trấn đến mua hàng thấy kệ trưng bày.
 */

// ─── Hình học gỗ ────────────────────────────────────────────────────────────

const GEO_COUNTER = (() => {
  const g = new THREE.BoxGeometry(3.6, 1.0, 0.75)
  g.translate(0, 0.5, 0.3)
  return g
})()
const GEO_SIDE_L = (() => {
  const g = new THREE.BoxGeometry(0.08, 1.0, 0.75)
  g.translate(-1.72, 0.5, 0.3)
  return g
})()
const GEO_SIDE_R = (() => {
  const g = new THREE.BoxGeometry(0.08, 1.0, 0.75)
  g.translate(1.72, 0.5, 0.3)
  return g
})()
const GEO_BACK_LOW = (() => {
  const g = new THREE.BoxGeometry(3.44, 0.5, 0.09)
  g.translate(0, 1.25, -0.28)
  return g
})()
const GEO_BOARD = (() => {
  const g = new THREE.BoxGeometry(3.44, 0.9, 0.09)
  g.translate(0, 1.95, -0.28)
  return g
})()
const GEO_POST_L = (() => {
  const g = new THREE.BoxGeometry(0.16, 3.15, 0.16)
  g.translate(-1.74, 1.575, -0.08)
  return g
})()
const GEO_POST_R = (() => {
  const g = new THREE.BoxGeometry(0.16, 3.15, 0.16)
  g.translate(1.74, 1.575, -0.08)
  return g
})()
const GEO_TOP_BEAM = (() => {
  const g = new THREE.BoxGeometry(3.52, 0.16, 0.16)
  g.translate(0, 3.1, -0.08)
  return g
})()
const GEO_ROOF = (() => {
  const g = new THREE.BoxGeometry(4.1, 0.12, 1.7)
  g.applyMatrix4(new THREE.Matrix4().makeRotationX(-0.1))
  g.translate(0, 3.1, 0.52)
  return g
})()

// ─── Kệ bậc thang phía trước (hướng +z, phía khách hàng) ───────────────────

const GEO_STEP_LOW = (() => {
  const g = new THREE.BoxGeometry(3.56, 0.055, 0.3)
  g.translate(0, 0.36, 0.825)
  return g
})()
const GEO_STEP_MID = (() => {
  const g = new THREE.BoxGeometry(3.56, 0.055, 0.17)
  g.translate(0, 0.66, 0.76)
  return g
})()
const GEO_STEP_END_L = (() => {
  const g = new THREE.BoxGeometry(0.055, 0.67, 0.3)
  g.translate(-1.78, 0.335, 0.825)
  return g
})()
const GEO_STEP_END_R = (() => {
  const g = new THREE.BoxGeometry(0.055, 0.67, 0.3)
  g.translate(1.78, 0.335, 0.825)
  return g
})()
const GEO_STEP_DIV_L = (() => {
  const g = new THREE.BoxGeometry(0.04, 0.67, 0.3)
  g.translate(-0.56, 0.335, 0.825)
  return g
})()
const GEO_STEP_DIV_R = (() => {
  const g = new THREE.BoxGeometry(0.04, 0.67, 0.3)
  g.translate(0.56, 0.335, 0.825)
  return g
})()
const GEO_STEP_BACK = (() => {
  const g = new THREE.BoxGeometry(3.56, 0.36, 0.055)
  g.translate(0, 0.18, 0.675)
  return g
})()

// ─── Hiên vải sọc xanh lá ───────────────────────────────────────────────────

const bannerTex = canvasTexture(256, 64, (ctx) => {
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2d8a4e' : '#f0e8c0'
    ctx.fillRect(i * 32, 0, 32, 64)
  }
})
const bannerMat = new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.95 })

const GEO_BANNER = (() => {
  const g = new THREE.BoxGeometry(3.9, 0.34, 0.05)
  g.translate(0, 2.93, 1.3)
  return g
})()

// ─── Biển tên ────────────────────────────────────────────────────────────────

const GEO_SIGN = (() => {
  const g = new THREE.PlaneGeometry(3.1, 0.72)
  g.translate(0, 1.95, -0.225)
  return g
})()

const signTex = canvasTexture(1024, 256, (ctx) => {
  ctx.fillStyle = '#2a1200'
  ctx.fillRect(0, 0, 1024, 256)
  const grd = ctx.createRadialGradient(512, 128, 50, 512, 128, 440)
  grd.addColorStop(0, 'rgba(100, 55, 15, 0.55)')
  grd.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = grd
  ctx.fillRect(0, 0, 1024, 256)
  ctx.strokeStyle = '#d4903a'
  ctx.lineWidth = 8
  ctx.strokeRect(10, 10, 1004, 236)
  ctx.strokeStyle = '#f0c868'
  ctx.lineWidth = 2
  ctx.strokeRect(20, 20, 984, 216)
  ctx.font = 'bold 108px Georgia, serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = '#8a4800'
  ctx.fillText('FARM STAND', 514, 150)
  ctx.fillStyle = '#ffe8a0'
  ctx.fillText('FARM STAND', 512, 148)
  ctx.font = 'italic 32px Georgia, serif'
  ctx.fillStyle = '#c09040'
  ctx.fillText('~ fresh from the farm ~', 512, 196)
  ctx.font = '30px sans-serif'
  ctx.fillStyle = '#d4903a'
  ctx.fillText('★', 68, 150)
  ctx.fillText('★', 956, 150)
})

const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.75 })

// ─── Thao gỗ tròn ────────────────────────────────────────────────────────────

/*
 * LatheGeometry: quay profile quanh trục Y tạo hình thao tròn.
 * Profile (r, y): đáy trong phẳng ở y=0.025, thành nghiêng lên, vành ngoài ở y=0.090.
 * Đáy ngoài hở (y=0) vì thao đặt trên quầy, không nhìn thấy.
 */
const THAO_PROFILE = [
  new THREE.Vector2(0.00, 0.025), // trung tâm đáy trong
  new THREE.Vector2(0.13, 0.025), // mép đáy trong
  new THREE.Vector2(0.17, 0.065), // thành nghiêng
  new THREE.Vector2(0.20, 0.088), // vành trong
  new THREE.Vector2(0.21, 0.090), // vành ngoài trên
  new THREE.Vector2(0.21, 0.000), // vành ngoài dưới (tiếp mặt quầy)
]
const BASKET_GEO = new THREE.LatheGeometry(THAO_PROFILE, 14)

// Đặt gốc thao (y=0 cục bộ) lên mặt quầy (world y=1.0)
// Counter z: -0.075 → 0.675; đặt thao ở z=0.3 (giữa quầy), thấy từ hai phía
const BASKET_X = [-1.4, -0.84, -0.28, 0.28, 0.84, 1.4] as const
const BASKET_Y = 1.0
const BASKET_Z = 0.3

// ─── Vật thể 3D trong thao (load từ Kenney Food Kit) ────────────────────────

const MAX_DISPLAY = 9                // tối đa 9 vật thể mỗi slot
const FOOD_SIZE = 0.11               // kích thước chuẩn hoá cho mọi model (m)
const FOOD_FLOOR_Y = BASKET_Y + 0.025  // đáy trong thao = 1.025

/*
 * Vị trí đống vật thể trong thao, đáy từng vật ở y=0 (layer 1) → 0.10 (layer 2) → 0.20 (đỉnh).
 * Offset (x, y, z) so với tâm thao, đơn vị m.
 */
const PILE_POS: [number, number, number][] = [
  [ 0.000, 0.000,  0.000],  // 1 trung tâm
  [ 0.075, 0.000, -0.005],  // 2
  [-0.072, 0.000,  0.010],  // 3
  [ 0.005, 0.000,  0.075],  // 4
  [-0.012, 0.000, -0.070],  // 5
  [-0.035, 0.100,  0.030],  // 6 layer 2
  [ 0.040, 0.100, -0.025],  // 7 layer 2
  [-0.020, 0.100, -0.040],  // 8 layer 2
  [ 0.000, 0.200,  0.000],  // 9 đỉnh
]

/**
 * Trích mesh đầu tiên trong GLB, bake world matrix vào geometry,
 * chuẩn hoá về kích thước mục tiêu và đưa đáy xuống y=0, tâm XZ về gốc.
 */
function extractAndNormalize(scene: THREE.Object3D, targetSize: number): { geometry: THREE.BufferGeometry; material: THREE.Material } | null {
  scene.updateMatrixWorld(true)
  let found: THREE.Mesh | null = null
  scene.traverse((obj) => {
    if (!found && obj instanceof THREE.Mesh) found = obj
  })
  if (!found) return null
  const srcMesh = found as THREE.Mesh

  // Clone geometry, bake transform cục bộ của mesh vào vị trí/scale/rot của geometry
  const geo = srcMesh.geometry.clone()
  geo.applyMatrix4(srcMesh.matrixWorld)

  // Scale về kích thước chuẩn (giữ tỉ lệ model)
  geo.computeBoundingBox()
  const box = geo.boundingBox!
  const size = box.getSize(new THREE.Vector3())
  const scale = targetSize / Math.max(size.x, size.y, size.z)
  geo.applyMatrix4(new THREE.Matrix4().makeScale(scale, scale, scale))

  // Dời sao cho đáy ở y=0, tâm XZ về (0,0)
  geo.computeBoundingBox()
  const box2 = geo.boundingBox!
  const cx = (box2.min.x + box2.max.x) / 2
  const cz = (box2.min.z + box2.max.z) / 2
  geo.applyMatrix4(new THREE.Matrix4().makeTranslation(-cx, -box2.min.y, -cz))

  const material = Array.isArray(srcMesh.material) ? srcMesh.material[0] : srcMesh.material
  return { geometry: geo, material }
}

// ─── Colliders (rotY=0 → local z = world z) ─────────────────────────────────

const COLLIDERS: Collider[] = [
  { kind: 'box', x: FARM_STALL.x, z: FARM_STALL.z + 0.3, rotY: 0, hw: 1.8, hd: 0.4 },
  { kind: 'box', x: FARM_STALL.x, z: FARM_STALL.z - 0.28, rotY: 0, hw: 1.74, hd: 0.08 },
]

// ─── Component trưng bày ─────────────────────────────────────────────────────

/** Đống vật thể 3D thật (GLB) cho một slot. Dùng InstancedMesh để tiết kiệm draw call. */
function FoodPile({ slotIndex, listing, path }: { slotIndex: number; listing: StallListing; path: string }) {
  const { scene } = useGLTF(path)
  const ref = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  const extracted = useMemo(() => extractAndNormalize(scene, FOOD_SIZE), [scene])

  useLayoutEffect(() => {
    const inst = ref.current
    if (!inst || !extracted) return
    const displayCount = Math.min(listing.qty, MAX_DISPLAY)
    for (let f = 0; f < MAX_DISPLAY; f++) {
      if (f < displayCount) {
        const [ox, oy, oz] = PILE_POS[f]
        dummy.position.set(BASKET_X[slotIndex] + ox, FOOD_FLOOR_Y + oy, BASKET_Z + oz)
        // Xoay quanh trục Y để biến hoá hướng của mỗi vật thể (giả ngẫu nhiên nhưng bền vững)
        dummy.rotation.set(0, ((slotIndex * 37 + f * 53) % 100) * 0.0628, 0)
        dummy.scale.setScalar(1)
      } else {
        dummy.position.set(0, -100, 0)
        dummy.scale.setScalar(0)
      }
      dummy.updateMatrix()
      inst.setMatrixAt(f, dummy.matrix)
    }
    inst.instanceMatrix.needsUpdate = true
  }, [listing, slotIndex, extracted, dummy])

  if (!extracted) return null
  return (
    <instancedMesh
      ref={ref}
      args={[extracted.geometry, extracted.material, MAX_DISPLAY]}
      castShadow
      receiveShadow
    />
  )
}

function StallDisplay({ woodMat }: { woodMat: THREE.MeshStandardMaterial }) {
  const stallListings = useFarm((s) => s.stallListings)
  const crateRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  // Ẩn/hiện thao theo listing
  useLayoutEffect(() => {
    const crates = crateRef.current
    if (!crates) return
    for (let i = 0; i < 6; i++) {
      dummy.position.set(BASKET_X[i], BASKET_Y, BASKET_Z)
      dummy.scale.setScalar(stallListings[i] ? 1 : 0)
      dummy.rotation.set(0, 0, 0)
      dummy.updateMatrix()
      crates.setMatrixAt(i, dummy.matrix)
    }
    crates.instanceMatrix.needsUpdate = true
  }, [stallListings, dummy])

  return (
    <>
      <instancedMesh ref={crateRef} args={[BASKET_GEO, woodMat, 6]} castShadow />
      {stallListings.map((listing, i) => {
        if (!listing) return null
        const path = FOOD_MODELS[listing.item]
        if (!path) return null
        return <FoodPile key={`${i}-${listing.item}`} slotIndex={i} listing={listing} path={path} />
      })}
    </>
  )
}

export function FarmStall() {
  const wood = usePbr('weathered_planks', 1)
  const woodMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: wood.diff,
        normalMap: wood.nor,
        roughnessMap: wood.arm,
        roughness: 0.9,
      }),
    [wood],
  )

  useEffect(() => addColliders(COLLIDERS), [])

  return (
    <group position={[FARM_STALL.x, 0, FARM_STALL.z]} rotation-y={FARM_STALL.rotY}>
      <StaticMerge>
        <mesh geometry={GEO_COUNTER} material={woodMat} castShadow receiveShadow />
        <mesh geometry={GEO_SIDE_L} material={woodMat} castShadow />
        <mesh geometry={GEO_SIDE_R} material={woodMat} castShadow />
        <mesh geometry={GEO_BACK_LOW} material={woodMat} castShadow />
        <mesh geometry={GEO_BOARD} material={woodMat} castShadow />
        <mesh geometry={GEO_STEP_LOW} material={woodMat} castShadow receiveShadow />
        <mesh geometry={GEO_STEP_MID} material={woodMat} castShadow receiveShadow />
        <mesh geometry={GEO_STEP_END_L} material={woodMat} castShadow />
        <mesh geometry={GEO_STEP_END_R} material={woodMat} castShadow />
        <mesh geometry={GEO_STEP_DIV_L} material={woodMat} castShadow />
        <mesh geometry={GEO_STEP_DIV_R} material={woodMat} castShadow />
        <mesh geometry={GEO_STEP_BACK} material={woodMat} />
        <mesh geometry={GEO_POST_L} material={woodMat} castShadow />
        <mesh geometry={GEO_POST_R} material={woodMat} castShadow />
        <mesh geometry={GEO_TOP_BEAM} material={woodMat} castShadow />
        <mesh geometry={GEO_ROOF} material={woodMat} castShadow receiveShadow />
        <mesh geometry={GEO_BANNER} material={bannerMat} castShadow />
        <mesh geometry={GEO_SIGN} material={signMat} />
      </StaticMerge>
      <StallDisplay woodMat={woodMat} />
    </group>
  )
}
