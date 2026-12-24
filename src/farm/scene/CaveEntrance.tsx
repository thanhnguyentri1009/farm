import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { usePbr } from '../../shared/engine/usePbr'
import { addColliders, type Collider } from '../../shared/engine/colliders'
import { CAVE_ENTRANCE } from '../../shared/engine/config'
import { getHeight } from '../world/terrain'
import { StaticMerge } from '../../shared/engine/StaticMerge'

/*
 * Hang đá vào hầm ngục: vách núi đá cao bao quanh, giữa khoét vòm cong, bên trong đen kịt như portal.
 *
 * Bố cục local (mặt vòm quay về +z sau rotY=-π/2 → -x world = về farm):
 *  - GEO_WALL_L, GEO_WALL_R: 2 khối đá hai bên vòm (không chạm giữa, chừa khoảng cho vòm)
 *  - GEO_CLIFF_TOP: khối đá to phía trên vòm (từ y=6 lên 10) → che kín trên đầu
 *  - GEO_PEAK, GEO_CROWN: chóp đá cao thêm cho nét núi
 *  - GEO_ARCH_FRAME: tấm đá có LỖ VÒM CONG (ExtrudeGeometry với Shape + hole)
 *  - GEO_VOID: mặt phẳng đen kịt (MeshBasicMaterial pure black, toneMapped=false) trong lỗ vòm
 *  - GEO_RUBBLE_*: đá vụn rải chân vòm
 */

// ─── Thông số vòm ─────────────────────────────────────────────────────────

const FRAME_W = 4.6
const FRAME_H = 6.2
const FRAME_DEPTH = 1.6
const ARCH_W = 2.6
const ARCH_STRAIGHT = 2.4
const ARCH_PEAK = 4.6

// ─── Hàm tiện ích ─────────────────────────────────────────────────────────

function roughBox(w: number, h: number, d: number, seed: number, noise: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d, 4, 5, 3)
  const pos = g.attributes.position as THREE.BufferAttribute
  const p = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i)
    const n = Math.sin(p.x * 1.1 + seed) * Math.sin(p.y * 0.9 + seed * 1.7) * Math.sin(p.z * 1.3 + seed * 0.3)
    p.x += n * noise * w * 0.09
    p.y += n * noise * h * 0.06
    p.z += n * noise * d * 0.09
    pos.setXYZ(i, p.x, p.y, p.z)
  }
  g.computeVertexNormals()
  return g
}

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

// ─── Vách núi bao quanh (KHÔNG đè lên lỗ vòm) ─────────────────────────────

// Tảng đá to bên trái vòm (x = -3.5 → -7.5)
const GEO_WALL_L = (() => {
  const g = roughBox(4.5, 7, 3.2, 11, 1)
  g.translate(-3.7, 3.4, -0.8)
  return g
})()
// Tảng đá to bên phải vòm (x = 3.5 → 7.5)
const GEO_WALL_R = (() => {
  const g = roughBox(4.5, 7, 3.2, 17, 1)
  g.translate(3.7, 3.4, -0.8)
  return g
})()
// Khối đá phía trên vòm (phủ y = 6 → 10, kín trên đầu vòm)
const GEO_CLIFF_TOP = (() => {
  const g = roughBox(8.5, 4.2, 3.0, 23, 1)
  g.translate(0, 7.8, -0.8)
  return g
})()
// Vách đá bịt phía sau: không cho đi vòng ra sau thấy portal từ ngoài
const GEO_CLIFF_BACK = (() => {
  const g = roughBox(11, 7.5, 2.8, 29, 1)
  g.translate(0, 3.75, -3.9)   // sâu phía sau (z = -5.3 → -2.5)
  return g
})()
// Thêm khối đá bịt sát vòm (chặn thẳng sau lỗ vòm, cách frame 2 m để có cảm giác chiều sâu)
const GEO_BACK_PLUG = (() => {
  const g = roughBox(5, 6, 1.4, 37, 0.8)
  g.translate(0, 3.0, -2.5)
  return g
})()
// Chóp đá nhô cao thêm (phía sau-trên)
const GEO_PEAK = (() => {
  const g = deformedSphere(1, 14, 41, 0.25)
  g.applyMatrix4(new THREE.Matrix4().makeScale(2.6, 2.0, 1.8))
  g.translate(-1.2, 10.4, -1.2)
  return g
})()
const GEO_CROWN = (() => {
  const g = deformedSphere(1, 14, 53, 0.25)
  g.applyMatrix4(new THREE.Matrix4().makeScale(2.2, 1.7, 1.6))
  g.translate(1.6, 10.0, -0.8)
  return g
})()

// ─── Vòm đá có LỖ cắt (ExtrudeGeometry với shape + hole) ──────────────────

const GEO_ARCH_FRAME = (() => {
  const shape = new THREE.Shape()
  shape.moveTo(-FRAME_W / 2, 0)
  shape.lineTo(-FRAME_W / 2, FRAME_H - 0.6)
  shape.quadraticCurveTo(0, FRAME_H + 0.4, FRAME_W / 2, FRAME_H - 0.6)
  shape.lineTo(FRAME_W / 2, 0)
  shape.lineTo(-FRAME_W / 2, 0)

  const hole = new THREE.Path()
  hole.moveTo(-ARCH_W / 2, 0)
  hole.lineTo(-ARCH_W / 2, ARCH_STRAIGHT)
  hole.quadraticCurveTo(-ARCH_W / 2, ARCH_PEAK, 0, ARCH_PEAK)
  hole.quadraticCurveTo(ARCH_W / 2, ARCH_PEAK, ARCH_W / 2, ARCH_STRAIGHT)
  hole.lineTo(ARCH_W / 2, 0)
  hole.lineTo(-ARCH_W / 2, 0)
  shape.holes.push(hole)

  const g = new THREE.ExtrudeGeometry(shape, { depth: FRAME_DEPTH, bevelEnabled: false, curveSegments: 18 })
  // Dời: ExtrudeGeometry extrude từ z=0 → +FRAME_DEPTH; đưa về giữa z, nhô nhẹ về phía trước
  g.translate(0, 0, -FRAME_DEPTH / 2 + 0.5)
  // Biến dạng đỉnh cho trông đá đẽo thô
  const pos = g.attributes.position as THREE.BufferAttribute
  const p = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i)
    const n = Math.sin(p.x * 1.4 + 3.1) * Math.sin(p.y * 1.2 + 1.7) * Math.sin(p.z * 2.0 + 0.9)
    p.x += n * 0.05
    p.y += n * 0.05
    p.z += n * 0.04
    pos.setXYZ(i, p.x, p.y, p.z)
  }
  g.computeVertexNormals()
  return g
})()

// ─── Portal đen kịt: ShapeGeometry khớp 100% hình vòm → không có khe ─────

const GEO_VOID = (() => {
  const shape = new THREE.Shape()
  // Phóng to 2% so với lỗ gốc để che chắc chắn biên, không lộ khe
  const w = (ARCH_W / 2) * 1.02
  const straight = ARCH_STRAIGHT * 1.02
  const peak = ARCH_PEAK * 1.015
  shape.moveTo(-w, 0)
  shape.lineTo(-w, straight)
  shape.quadraticCurveTo(-w, peak, 0, peak)
  shape.quadraticCurveTo(w, peak, w, straight)
  shape.lineTo(w, 0)
  shape.lineTo(-w, 0)
  const g = new THREE.ShapeGeometry(shape, 16)
  // Đặt ngay sát mép sau của frame (frame back ở z = -0.3) để triệt tiêu parallax
  g.translate(0, 0, -FRAME_DEPTH / 2 + 0.5 - 0.02)
  return g
})()
// Màu đen tuyệt đối, không bị ảnh hưởng tone-mapping / HDR → nhìn như portal vào ảo cảnh
const VOID_MAT = new THREE.MeshBasicMaterial({
  color: 0x000000,
  side: THREE.DoubleSide,
  toneMapped: false,
  fog: false,
})

// ─── Đá vụn chân vòm ──────────────────────────────────────────────────────

const GEO_RUBBLE_A = (() => {
  const g = deformedSphere(0.55, 10, 31, 0.25)
  g.applyMatrix4(new THREE.Matrix4().makeScale(1.3, 0.7, 1.0))
  g.translate(-2.4, 0.3, 0.9)
  return g
})()
const GEO_RUBBLE_B = (() => {
  const g = deformedSphere(0.45, 10, 41, 0.25)
  g.applyMatrix4(new THREE.Matrix4().makeScale(1.4, 0.65, 1.1))
  g.translate(2.6, 0.28, 0.8)
  return g
})()
const GEO_RUBBLE_C = (() => {
  const g = deformedSphere(0.38, 10, 53, 0.25)
  g.applyMatrix4(new THREE.Matrix4().makeScale(1.0, 0.8, 1.2))
  g.translate(-1.8, 0.22, 1.6)
  return g
})()
const GEO_RUBBLE_D = (() => {
  const g = deformedSphere(0.32, 10, 67, 0.25)
  g.applyMatrix4(new THREE.Matrix4().makeScale(1.1, 0.7, 0.9))
  g.translate(2.0, 0.2, 1.7)
  return g
})()

// ─── Colliders ────────────────────────────────────────────────────────────

/*
 * Collider: 1 khối vuông bao từ mặt phẳng arch frame (x=48) đến sau lưng cave (x=53).
 * Player đi từ farm (x < 48) sẽ bị chặn ngay trước vòm — đủ gần để trigger prompt.
 * Không cần chia nhỏ vì cave là khối kín, chỉ cần không cho đi xuyên qua.
 */
const COLLIDERS: Collider[] = [
  { kind: 'box', x: CAVE_ENTRANCE.x + 2.5, z: CAVE_ENTRANCE.z, rotY: 0, hw: 2.5, hd: 6 },
]

export function CaveEntrance() {
  const rock = usePbr('rocky_terrain_02', 1.2)
  const rockMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: rock.diff,
        normalMap: rock.nor,
        roughnessMap: rock.arm,
        aoMap: rock.arm,
        roughness: 0.95,
      }),
    [rock],
  )

  useEffect(() => addColliders(COLLIDERS), [])

  const y = getHeight(CAVE_ENTRANCE.x, CAVE_ENTRANCE.z)

  return (
    <group position={[CAVE_ENTRANCE.x, y, CAVE_ENTRANCE.z]} rotation-y={CAVE_ENTRANCE.rotY}>
      <StaticMerge>
        {/* Vách núi bao quanh (chừa khoảng cho vòm giữa) */}
        <mesh geometry={GEO_WALL_L} material={rockMat} castShadow receiveShadow />
        <mesh geometry={GEO_WALL_R} material={rockMat} castShadow receiveShadow />
        <mesh geometry={GEO_CLIFF_TOP} material={rockMat} castShadow receiveShadow />
        <mesh geometry={GEO_CLIFF_BACK} material={rockMat} castShadow receiveShadow />
        <mesh geometry={GEO_BACK_PLUG} material={rockMat} castShadow receiveShadow />
        <mesh geometry={GEO_PEAK} material={rockMat} castShadow />
        <mesh geometry={GEO_CROWN} material={rockMat} castShadow />
        {/* Vòm đá có lỗ cắt */}
        <mesh geometry={GEO_ARCH_FRAME} material={rockMat} castShadow receiveShadow />
        {/* Đá vụn chân */}
        <mesh geometry={GEO_RUBBLE_A} material={rockMat} castShadow receiveShadow />
        <mesh geometry={GEO_RUBBLE_B} material={rockMat} castShadow receiveShadow />
        <mesh geometry={GEO_RUBBLE_C} material={rockMat} castShadow receiveShadow />
        <mesh geometry={GEO_RUBBLE_D} material={rockMat} castShadow receiveShadow />
      </StaticMerge>
      {/* Portal đen kịt (không gộp để giữ material riêng) */}
      <mesh geometry={GEO_VOID} material={VOID_MAT} renderOrder={1} />
    </group>
  )
}
