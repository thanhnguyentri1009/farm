import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { usePbr } from '../game/usePbr'
import { canvasTexture } from '../game/meshUtils'
import { addColliders, type Collider } from '../game/colliders'
import { FARM_STALL } from '../game/config'
import { StaticMerge } from './StaticMerge'
import { useFarm, type StallListing } from '../game/store'
import { itemInfo } from '../game/items'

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

// ─── Màu trái / hàng hoá theo item key ──────────────────────────────────────

const ITEM_COLORS: Record<string, number> = {
  wheat: 0xd4a030, carrot: 0xf06010, cabbage: 0x40a030, tomato: 0xe02010,
  corn: 0xf0d020, pumpkin: 0xe07010, strawberry: 0xe03050, blueberry: 0x3040c0,
  apple: 0xc02020, orange: 0xf08010, peach: 0xf0a060, mango: 0xf0b020,
  egg: 0xf0e0a0, wool: 0xe8e8e0, milk: 0xf8f8f0, soil: 0x8b6040, bait: 0xd0a060,
  boot: 0x4a3828, gudgeon: 0x6090c0, minnow: 0x50a0d0, shrimp: 0xe08060,
  carp: 0x607050, perch: 0x7080a0, roach: 0x9090a0, crab: 0xe05010,
  tench: 0x608060, catfish: 0x706080, trout: 0xf08060, snakehead: 0x608040,
  bass: 0x60a080, pike: 0x506878, salmon: 0xe08858, eel: 0x504840,
  ghostfish: 0xa0c8f0, sturgeon: 0x6070a0, koi: 0xf0a820, leviathan: 0x406050,
}

// ─── Thao gỗ tròn và trái cây 3D ────────────────────────────────────────────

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

// Sprite nổi phía trên thao, luôn quay về camera → hiện emoji + số lượng rõ ràng
const SPRITE_Y = BASKET_Y + 0.22   // ngay trên vành thao (vành ở y=1.09)
const SPRITE_SCALE = 0.30          // 30 cm worldspace

function drawSpriteCanvas(ctx: CanvasRenderingContext2D, listing: StallListing | undefined) {
  const W = 256, H = 256
  ctx.clearRect(0, 0, W, H)
  if (!listing) return
  const { icon } = itemInfo(listing.item)
  const hex = ITEM_COLORS[listing.item] ?? 0xd0a060
  const r = (hex >> 16) & 0xff, g = (hex >> 8) & 0xff, b = hex & 0xff

  // Vòng tròn nền mờ
  ctx.beginPath()
  ctx.arc(128, 128, 118, 0, Math.PI * 2)
  const grad = ctx.createRadialGradient(108, 100, 10, 128, 128, 118)
  grad.addColorStop(0, `rgba(${Math.min(r + 60, 255)},${Math.min(g + 50, 255)},${Math.min(b + 40, 255)},0.92)`)
  grad.addColorStop(1, `rgba(${r},${g},${b},0.80)`)
  ctx.fillStyle = grad
  ctx.fill()
  // Viền sáng
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'
  ctx.lineWidth = 5
  ctx.stroke()

  // Emoji icon
  const iconText = (!icon.startsWith('data:') && !icon.startsWith('/') && !icon.startsWith('http')) ? icon : '🎁'
  ctx.font = '112px serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(iconText, 128, 112)

  // Số lượng
  ctx.font = 'bold 36px sans-serif'
  ctx.fillStyle = 'rgba(0,0,0,0.70)'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(`×${listing.qty}`, 128, 236)
}

// ─── Colliders (rotY=0 → local z = world z) ─────────────────────────────────

const COLLIDERS: Collider[] = [
  { kind: 'box', x: FARM_STALL.x, z: FARM_STALL.z + 0.3, rotY: 0, hw: 1.8, hd: 0.4 },
  { kind: 'box', x: FARM_STALL.x, z: FARM_STALL.z - 0.28, rotY: 0, hw: 1.74, hd: 0.08 },
]

// ─── Component trưng bày ─────────────────────────────────────────────────────

function StallDisplay({ woodMat }: { woodMat: THREE.MeshStandardMaterial }) {
  const stallListings = useFarm((s) => s.stallListings)
  const crateRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  // Cập nhật thao gỗ (ẩn/hiện theo slot)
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

  // Tạo textures + materials một lần (deps=[]) để tránh vi phạm immutability rule
  const { textures, spriteMats } = useMemo(() => {
    const txs = Array.from({ length: 6 }, () => {
      const canvas = document.createElement('canvas')
      canvas.width = 256; canvas.height = 256
      const tex = new THREE.CanvasTexture(canvas)
      tex.colorSpace = THREE.SRGBColorSpace
      return tex
    })
    const mats = txs.map((tex) => new THREE.SpriteMaterial({ map: tex, transparent: true, sizeAttenuation: true }))
    return { textures: txs, spriteMats: mats }
  }, [])

  useEffect(() => {
    textures.forEach((tex, i) => {
      const ctx = (tex.image as HTMLCanvasElement).getContext('2d')!
      drawSpriteCanvas(ctx, stallListings[i])
      tex.needsUpdate = true
    })
  }, [stallListings, textures])

  useEffect(
    () => () => {
      textures.forEach((t) => t.dispose())
      spriteMats.forEach((m) => m.dispose())
    },
    [textures, spriteMats],
  )

  return (
    <>
      <instancedMesh ref={crateRef} args={[BASKET_GEO, woodMat, 6]} castShadow />
      {stallListings.map((listing, i) =>
        listing ? (
          <sprite
            key={i}
            material={spriteMats[i]}
            position={[BASKET_X[i], SPRITE_Y, BASKET_Z]}
            scale={[SPRITE_SCALE, SPRITE_SCALE, 1]}
          />
        ) : null,
      )}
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
