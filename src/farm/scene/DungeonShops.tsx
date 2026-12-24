import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { usePbr } from '../../shared/engine/usePbr'
import { addColliders, type Collider } from '../../shared/engine/colliders'
import { ORE_SHOP, PICKAXE_SHOP, WEAPON_SHOP } from '../../shared/engine/config'
import { canvasTexture } from '../../shared/engine/meshUtils'
import { StaticMerge } from '../../shared/engine/StaticMerge'
import { getHeight } from '../world/terrain'

/*
 * 3 cửa hàng fantasy, mỗi shop có theme riêng:
 *  - Ore Market: tường đá xám, 2 crystal phát sáng xanh cyan, pile ore trước cửa
 *  - Weapon Shop: tường đá tối + ngói đỏ, forge + ống khói đang bốc khói đỏ, swords cắm phía trước
 *  - Pickaxe Shop: tường gỗ + copper trim, lantern vàng, grinding wheel + anvil gỗ
 * Tất cả mặt tiền (+z) quay về cave sau rotY=π (world -z = toward cave).
 */

// ─── Kích thước chung ─────────────────────────────────────────────────────

const SHOP_W = 4.6
const SHOP_D = 3.6
const SHOP_H = 3.0
const DOOR_W = 1.5

// ─── Hình học body + roof (shared) ───────────────────────────────────────

const GEO_FLOOR = (() => {
  const g = new THREE.BoxGeometry(SHOP_W + 0.6, 0.25, SHOP_D + 0.6)
  g.translate(0, 0.125, 0)
  return g
})()

const GEO_WALL_BACK = (() => {
  const g = new THREE.BoxGeometry(SHOP_W, SHOP_H, 0.2)
  g.translate(0, SHOP_H / 2 + 0.25, -SHOP_D / 2)
  return g
})()
const GEO_WALL_L = (() => {
  const g = new THREE.BoxGeometry(0.2, SHOP_H, SHOP_D)
  g.translate(-SHOP_W / 2, SHOP_H / 2 + 0.25, 0)
  return g
})()
const GEO_WALL_R = (() => {
  const g = new THREE.BoxGeometry(0.2, SHOP_H, SHOP_D)
  g.translate(SHOP_W / 2, SHOP_H / 2 + 0.25, 0)
  return g
})()
const GEO_WALL_FL = (() => {
  const g = new THREE.BoxGeometry((SHOP_W - DOOR_W) / 2, SHOP_H, 0.2)
  g.translate(-(SHOP_W + DOOR_W) / 4, SHOP_H / 2 + 0.25, SHOP_D / 2)
  return g
})()
const GEO_WALL_FR = (() => {
  const g = new THREE.BoxGeometry((SHOP_W - DOOR_W) / 2, SHOP_H, 0.2)
  g.translate((SHOP_W + DOOR_W) / 4, SHOP_H / 2 + 0.25, SHOP_D / 2)
  return g
})()
const GEO_LINTEL = (() => {
  const g = new THREE.BoxGeometry(DOOR_W + 0.4, 0.5, 0.3)
  g.translate(0, SHOP_H + 0.25 - 0.25, SHOP_D / 2)
  return g
})()

// Mái dốc kiểu nhà thờ (đỉnh ở giữa)
const GEO_ROOF_L = (() => {
  const g = new THREE.BoxGeometry(SHOP_W + 0.8, 0.15, SHOP_D / 2 + 0.8)
  g.applyMatrix4(new THREE.Matrix4().makeRotationX(-Math.PI / 4.5))
  g.translate(0, SHOP_H + 0.9, -SHOP_D / 4 - 0.1)
  return g
})()
const GEO_ROOF_R = (() => {
  const g = new THREE.BoxGeometry(SHOP_W + 0.8, 0.15, SHOP_D / 2 + 0.8)
  g.applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 4.5))
  g.translate(0, SHOP_H + 0.9, SHOP_D / 4 + 0.1)
  return g
})()

// Cột hiên trước (trụ gỗ 2 bên khe cửa)
const GEO_POST_L = (() => {
  const g = new THREE.BoxGeometry(0.22, SHOP_H + 0.6, 0.22)
  g.translate(-SHOP_W / 2 + 0.2, (SHOP_H + 0.6) / 2 + 0.25, SHOP_D / 2 + 0.3)
  return g
})()
const GEO_POST_R = (() => {
  const g = new THREE.BoxGeometry(0.22, SHOP_H + 0.6, 0.22)
  g.translate(SHOP_W / 2 - 0.2, (SHOP_H + 0.6) / 2 + 0.25, SHOP_D / 2 + 0.3)
  return g
})()
// Xà ngang nối 2 cột (trên khe cửa)
const GEO_PORCH_BEAM = (() => {
  const g = new THREE.BoxGeometry(SHOP_W - 0.4, 0.2, 0.2)
  g.translate(0, SHOP_H + 0.75, SHOP_D / 2 + 0.3)
  return g
})()
// Bậc thềm 2 nấc
const GEO_STEP1 = (() => {
  const g = new THREE.BoxGeometry(DOOR_W + 0.4, 0.15, 0.4)
  g.translate(0, 0.075, SHOP_D / 2 + 0.3)
  return g
})()
const GEO_STEP2 = (() => {
  const g = new THREE.BoxGeometry(DOOR_W + 0.2, 0.15, 0.3)
  g.translate(0, 0.22, SHOP_D / 2 + 0.15)
  return g
})()

// ─── Deformed sphere (cho mound, rock, crystal) ───────────────────────────

function deformedSphere(radius: number, segs: number, seed: number, noise: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(radius, segs, segs)
  const pos = g.attributes.position as THREE.BufferAttribute
  const p = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i)
    const n = Math.sin(p.x * 1.1 + seed) * Math.sin(p.y * 1.4 + seed * 1.7) * Math.sin(p.z * 1.2 + seed * 0.6)
    p.multiplyScalar(1 + noise * n)
    pos.setXYZ(i, p.x, p.y, p.z)
  }
  g.computeVertexNormals()
  return g
}

// ─── Biển hiệu (lớn, có khung + glow) ─────────────────────────────────────

function makeSignTexture(emoji: string, title: string, bg: string, tint: string, accent: string): THREE.CanvasTexture {
  return canvasTexture(1024, 384, (ctx) => {
    // Background gradient
    ctx.fillStyle = '#1a0f05'
    ctx.fillRect(0, 0, 1024, 384)
    const grd = ctx.createLinearGradient(0, 0, 0, 384)
    grd.addColorStop(0, bg)
    grd.addColorStop(0.5, 'rgba(60, 40, 20, 0.9)')
    grd.addColorStop(1, '#2a180a')
    ctx.fillStyle = grd
    ctx.fillRect(24, 24, 976, 336)
    // Viền vàng ngoài + ánh sáng
    ctx.strokeStyle = accent
    ctx.lineWidth = 10
    ctx.strokeRect(32, 32, 960, 320)
    ctx.strokeStyle = tint
    ctx.lineWidth = 3
    ctx.strokeRect(50, 50, 924, 284)
    // Corner ornaments (hình thoi)
    ctx.fillStyle = accent
    for (const [cx, cy] of [[32, 32], [992, 32], [32, 352], [992, 352]] as const) {
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(Math.PI / 4)
      ctx.fillRect(-14, -14, 28, 28)
      ctx.restore()
    }
    // Emoji to bên trái
    ctx.font = '180px serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    // Glow
    ctx.shadowColor = accent
    ctx.shadowBlur = 24
    ctx.fillText(emoji, 170, 192)
    ctx.shadowBlur = 0
    // Tên to
    ctx.font = 'bold 86px Georgia, serif'
    ctx.textAlign = 'left'
    ctx.fillStyle = tint
    ctx.shadowColor = '#000'
    ctx.shadowBlur = 8
    ctx.fillText(title, 330, 192)
    ctx.shadowBlur = 0
    // Sao decor
    ctx.font = '32px serif'
    ctx.fillStyle = accent
    ctx.textAlign = 'right'
    ctx.fillText('★', 950, 110)
    ctx.fillText('★', 950, 280)
  })
}

const SIGN_GEO = (() => {
  const g = new THREE.PlaneGeometry(3.6, 1.35)
  g.translate(0, SHOP_H + 1.3, SHOP_D / 2 + 0.47)
  return g
})()

// Materials cho biển (module-level cache)
const SIGN_ORE_TEX     = makeSignTexture('💎', 'ORE MARKET', 'rgba(50, 90, 140, 0.95)', '#a0e8ff', '#60c8ff')
const SIGN_WEAPON_TEX  = makeSignTexture('⚔️', 'ARMORY',    'rgba(120, 30, 20, 0.95)', '#ffd8a0', '#ff6040')
const SIGN_PICKAXE_TEX = makeSignTexture('🔨', 'TOOLSMITH', 'rgba(90, 60, 20, 0.95)', '#ffe0a0', '#ffa040')

// ─── Theme materials từng shop ───────────────────────────────────────────

type ShopTheme = {
  wallColor: number
  roofColor: number
  accentColor: number     // màu cho các props trang trí
  glowColor: number       // màu đèn đi kèm
  pbrName: 'weathered_planks' | 'red_brick' | 'rocky_terrain_02'
}

const THEMES = {
  ore:     { wallColor: 0x8a9db0, roofColor: 0x3a5880, accentColor: 0x60c8ff, glowColor: 0x40b0ff, pbrName: 'rocky_terrain_02' } as ShopTheme,
  weapon:  { wallColor: 0x4a3028, roofColor: 0xa02020, accentColor: 0xff6040, glowColor: 0xff4020, pbrName: 'red_brick' } as ShopTheme,
  pickaxe: { wallColor: 0xa0784a, roofColor: 0x5a3820, accentColor: 0xffa040, glowColor: 0xffb060, pbrName: 'weathered_planks' } as ShopTheme,
}

// ─── Props riêng từng shop (ngoài StaticMerge để giữ emissive) ───────────

// Crystal cho Ore Market: 3 khối pha lê xếp pyramid, phát sáng
const GEO_CRYSTAL = (() => {
  const g = new THREE.ConeGeometry(0.22, 0.75, 6)
  g.translate(0, 0.38, 0)
  return g
})()

// Anvil cho Weapon Shop
const GEO_ANVIL = (() => {
  const g = new THREE.BoxGeometry(0.6, 0.35, 0.3)
  g.translate(0, 0.5, 0)
  return g
})()
const GEO_ANVIL_BASE = (() => {
  const g = new THREE.CylinderGeometry(0.22, 0.28, 0.5, 8)
  g.translate(0, 0.25, 0)
  return g
})()

// Ống khói cho Weapon Shop (trên mái)
const GEO_CHIMNEY = (() => {
  const g = new THREE.BoxGeometry(0.5, 1.2, 0.5)
  g.translate(SHOP_W / 2 - 0.9, SHOP_H + 1.6, -SHOP_D / 2 + 0.5)
  return g
})()

// Grinding wheel cho Pickaxe Shop (bánh mài)
const GEO_WHEEL = (() => {
  const g = new THREE.CylinderGeometry(0.35, 0.35, 0.12, 12)
  g.applyMatrix4(new THREE.Matrix4().makeRotationZ(Math.PI / 2))
  g.translate(0, 0.52, 0)
  return g
})()
const GEO_WHEEL_POST = (() => {
  const g = new THREE.BoxGeometry(0.12, 0.6, 0.12)
  g.translate(0, 0.3, 0)
  return g
})()

// Lantern (cho shop pickaxe - đèn gỗ đồng)
const GEO_LANTERN_BODY = (() => {
  const g = new THREE.BoxGeometry(0.22, 0.32, 0.22)
  g.translate(0, 0.16, 0)
  return g
})()

// Pile đá nhỏ (cho ore shop — mound đá cục)
const PILE_ROCK_GEO = deformedSphere(1, 10, 71, 0.2)

// ─── Shop component (body chung + props theme riêng) ─────────────────────

type ShopProps = {
  x: number
  z: number
  rotY: number
  theme: ShopTheme
  signTex: THREE.CanvasTexture
  variant: 'ore' | 'weapon' | 'pickaxe'
}

function Shop({ x, z, rotY, theme, signTex, variant }: ShopProps) {
  const pbr = usePbr(theme.pbrName, 2)
  const wallMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: pbr.diff,
        normalMap: pbr.nor,
        roughnessMap: pbr.arm,
        aoMap: pbr.arm,
        roughness: 0.88,
        color: theme.wallColor,
      }),
    [pbr, theme.wallColor],
  )
  const roofMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: theme.roofColor,
        roughness: 0.85,
        metalness: 0.1,
      }),
    [theme.roofColor],
  )
  const woodMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: 0x5a3820, roughness: 0.9 }),
    [],
  )
  const accentMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: theme.accentColor,
        emissive: theme.glowColor,
        emissiveIntensity: 0.9,
        roughness: 0.3,
        metalness: 0.4,
        toneMapped: false,
      }),
    [theme.accentColor, theme.glowColor],
  )
  const metalMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: 0x3a3838, roughness: 0.4, metalness: 0.85 }),
    [],
  )
  const stoneMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: 0x7a7570, roughness: 0.9 }),
    [],
  )
  const signMat = useMemo(() => new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4, emissive: 0x201510, emissiveIntensity: 0.2 }), [signTex])

  // Animation: grinding wheel xoay, lantern flicker
  const wheelRef = useRef<THREE.Mesh>(null)
  const lightRef = useRef<THREE.PointLight>(null)
  useFrame(({ clock }) => {
    if (variant === 'pickaxe' && wheelRef.current) {
      wheelRef.current.rotation.x = clock.elapsedTime * 2.5
    }
    if (lightRef.current) {
      const t = clock.elapsedTime + x * 0.3
      lightRef.current.intensity = 1.2 + Math.sin(t * 6) * 0.15
    }
  })

  const groundY = getHeight(x, z)
  return (
    <group position={[x, groundY, z]} rotation-y={rotY}>
      {/* Thân nhà + mái (gộp vào StaticMerge) */}
      <StaticMerge>
        <mesh geometry={GEO_FLOOR} material={stoneMat} receiveShadow />
        <mesh geometry={GEO_WALL_BACK} material={wallMat} castShadow />
        <mesh geometry={GEO_WALL_L} material={wallMat} castShadow />
        <mesh geometry={GEO_WALL_R} material={wallMat} castShadow />
        <mesh geometry={GEO_WALL_FL} material={wallMat} castShadow />
        <mesh geometry={GEO_WALL_FR} material={wallMat} castShadow />
        <mesh geometry={GEO_LINTEL} material={woodMat} castShadow />
        <mesh geometry={GEO_POST_L} material={woodMat} castShadow />
        <mesh geometry={GEO_POST_R} material={woodMat} castShadow />
        <mesh geometry={GEO_PORCH_BEAM} material={woodMat} castShadow />
        <mesh geometry={GEO_ROOF_L} material={roofMat} castShadow />
        <mesh geometry={GEO_ROOF_R} material={roofMat} castShadow />
        <mesh geometry={GEO_STEP1} material={stoneMat} receiveShadow />
        <mesh geometry={GEO_STEP2} material={stoneMat} receiveShadow />
        {variant === 'weapon' && <mesh geometry={GEO_CHIMNEY} material={stoneMat} castShadow />}
      </StaticMerge>

      {/* Biển hiệu to */}
      <mesh geometry={SIGN_GEO} material={signMat} />

      {/* Đèn theme chiếu sáng biển hiệu */}
      <pointLight
        ref={lightRef}
        position={[0, SHOP_H + 1.3, SHOP_D / 2 + 0.9]}
        color={theme.glowColor}
        intensity={1.2}
        distance={6}
        decay={1.5}
      />

      {/* Props theme riêng */}
      {variant === 'ore' && (
        <>
          {/* 2 crystal glowing 2 bên biển */}
          <mesh geometry={GEO_CRYSTAL} material={accentMat} position={[-SHOP_W / 2 - 0.15, SHOP_H + 0.7, SHOP_D / 2 + 0.3]} castShadow />
          <mesh geometry={GEO_CRYSTAL} material={accentMat} position={[SHOP_W / 2 + 0.15, SHOP_H + 0.7, SHOP_D / 2 + 0.3]} castShadow />
          {/* Pile đá cục trước cửa */}
          <mesh geometry={PILE_ROCK_GEO} material={stoneMat} position={[-1.6, 0.35, SHOP_D / 2 + 0.8]} scale={[0.6, 0.4, 0.6]} castShadow />
          <mesh geometry={PILE_ROCK_GEO} material={stoneMat} position={[-1.3, 0.3, SHOP_D / 2 + 1.1]} scale={[0.45, 0.35, 0.45]} castShadow />
          <mesh geometry={PILE_ROCK_GEO} material={accentMat} position={[-1.5, 0.6, SHOP_D / 2 + 0.95]} scale={[0.25, 0.2, 0.25]} castShadow />
          {/* Ánh sáng xanh toả ra từ crystal */}
          <pointLight position={[-SHOP_W / 2 - 0.15, SHOP_H + 0.9, SHOP_D / 2 + 0.3]} color={theme.glowColor} intensity={1.4} distance={4} decay={2} />
          <pointLight position={[SHOP_W / 2 + 0.15, SHOP_H + 0.9, SHOP_D / 2 + 0.3]} color={theme.glowColor} intensity={1.4} distance={4} decay={2} />
        </>
      )}

      {variant === 'weapon' && (
        <>
          {/* Anvil + đế trước cửa */}
          <mesh geometry={GEO_ANVIL_BASE} material={woodMat} position={[1.6, 0, SHOP_D / 2 + 0.9]} castShadow />
          <mesh geometry={GEO_ANVIL} material={metalMat} position={[1.6, 0, SHOP_D / 2 + 0.9]} castShadow />
          {/* Sword cắm trên anvil (hình box dài ánh kim) */}
          <mesh position={[1.6, 1, SHOP_D / 2 + 0.9]} castShadow>
            <boxGeometry args={[0.08, 0.6, 0.015]} />
            <meshStandardMaterial color={0xc0c8d0} metalness={0.9} roughness={0.2} />
          </mesh>
          <mesh position={[1.6, 0.65, SHOP_D / 2 + 0.9]}>
            <boxGeometry args={[0.28, 0.08, 0.05]} />
            <meshStandardMaterial color={theme.accentColor} metalness={0.5} roughness={0.5} />
          </mesh>
          {/* Khói từ ống khói — chỉ point light cam giả nhiệt (hiệu ứng particle sẽ sau) */}
          <pointLight position={[SHOP_W / 2 - 0.9, SHOP_H + 2.3, -SHOP_D / 2 + 0.5]} color={0xff5020} intensity={1.2} distance={3} decay={1.5} />
          {/* 2 đuốc 2 bên cửa */}
          <mesh position={[-SHOP_W / 2 - 0.1, SHOP_H / 2, SHOP_D / 2 + 0.2]} castShadow>
            <sphereGeometry args={[0.12, 8, 6]} />
            <meshStandardMaterial color={0xff8040} emissive={0xff6020} emissiveIntensity={1.5} toneMapped={false} />
          </mesh>
          <mesh position={[SHOP_W / 2 + 0.1, SHOP_H / 2, SHOP_D / 2 + 0.2]} castShadow>
            <sphereGeometry args={[0.12, 8, 6]} />
            <meshStandardMaterial color={0xff8040} emissive={0xff6020} emissiveIntensity={1.5} toneMapped={false} />
          </mesh>
          <pointLight position={[-SHOP_W / 2 - 0.1, SHOP_H / 2, SHOP_D / 2 + 0.2]} color={0xff6020} intensity={1.2} distance={4} decay={2} />
          <pointLight position={[SHOP_W / 2 + 0.1, SHOP_H / 2, SHOP_D / 2 + 0.2]} color={0xff6020} intensity={1.2} distance={4} decay={2} />
        </>
      )}

      {variant === 'pickaxe' && (
        <>
          {/* Grinding wheel xoay */}
          <mesh geometry={GEO_WHEEL_POST} material={woodMat} position={[-1.6, 0, SHOP_D / 2 + 0.9]} castShadow />
          <mesh geometry={GEO_WHEEL_POST} material={woodMat} position={[-1.3, 0, SHOP_D / 2 + 0.9]} castShadow />
          <mesh ref={wheelRef} geometry={GEO_WHEEL} material={stoneMat} position={[-1.45, 0, SHOP_D / 2 + 0.9]} castShadow />
          {/* Pickaxe dựa vào tường */}
          <mesh position={[1.4, 0.85, SHOP_D / 2 + 0.1]} rotation={[0, 0, -0.3]} castShadow>
            <boxGeometry args={[0.06, 1.5, 0.06]} />
            <meshStandardMaterial color={0x6a4020} roughness={0.9} />
          </mesh>
          <mesh position={[1.55, 1.5, SHOP_D / 2 + 0.1]} rotation={[0, 0, -0.3]} castShadow>
            <boxGeometry args={[0.5, 0.1, 0.1]} />
            <meshStandardMaterial color={0x8a7050} metalness={0.5} roughness={0.5} />
          </mesh>
          {/* Lantern vàng treo bên trái cửa */}
          <mesh geometry={GEO_LANTERN_BODY} material={accentMat} position={[-DOOR_W / 2 - 0.2, SHOP_H + 0.1, SHOP_D / 2 + 0.3]} castShadow />
          <pointLight position={[-DOOR_W / 2 - 0.2, SHOP_H + 0.3, SHOP_D / 2 + 0.3]} color={theme.glowColor} intensity={1.6} distance={5} decay={1.5} />
        </>
      )}
    </group>
  )
}

// ─── Colliders (vòng ngoài nhà) ──────────────────────────────────────────

function shopColliders(x: number, z: number): Collider[] {
  return [{ kind: 'box', x, z, rotY: 0, hw: SHOP_W / 2 + 0.3, hd: SHOP_D / 2 + 0.3 }]
}

const ALL_COLLIDERS: Collider[] = [
  ...shopColliders(ORE_SHOP.x, ORE_SHOP.z),
  ...shopColliders(WEAPON_SHOP.x, WEAPON_SHOP.z),
  ...shopColliders(PICKAXE_SHOP.x, PICKAXE_SHOP.z),
]

export function DungeonShops() {
  useEffect(() => addColliders(ALL_COLLIDERS), [])
  return (
    <>
      <Shop x={ORE_SHOP.x}     z={ORE_SHOP.z}     rotY={ORE_SHOP.rotY}     theme={THEMES.ore}     signTex={SIGN_ORE_TEX}     variant="ore" />
      <Shop x={WEAPON_SHOP.x}  z={WEAPON_SHOP.z}  rotY={WEAPON_SHOP.rotY}  theme={THEMES.weapon}  signTex={SIGN_WEAPON_TEX}  variant="weapon" />
      <Shop x={PICKAXE_SHOP.x} z={PICKAXE_SHOP.z} rotY={PICKAXE_SHOP.rotY} theme={THEMES.pickaxe} signTex={SIGN_PICKAXE_TEX} variant="pickaxe" />
    </>
  )
}
