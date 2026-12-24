import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { getHeight } from '../world/terrain'
import { mulberry32 } from '../../shared/engine/random'
import { addColliders, type Collider } from '../../shared/engine/colliders'
import { ISLAND } from '../world/island'
import { RIVER, riverDistance } from '../world/river'
import { HEDGE_X, PARK_Z1 } from '../world/town'
import { guildDistance } from '../../shared/guild/layout'

/*
 * Rừng bao vòng: 2 lớp cây dày đặc bít kín đường chân trời.
 * Lớp 1 (d≈1.00): ngay sát biên clearing, cây cao to, che kín.
 * Lớp 2 (d≈1.14): lớp sau lấp các khoảng trống còn lại, góc lệch nửa bước.
 * Mỗi lớp 220 cây → khoảng cách ~2m/cây, tán lá 6-10m → chồng khít không còn hở.
 */

const RING1_N = 220
const RING2_N = 190
const RING1_D = 1.00
const RING2_D = 1.15

// ─── Leaf sprite (giống Trees.tsx để đồng bộ phong cách) ─────────────────────

function makeLeafSprite(): THREE.Texture {
  const S   = 256
  const cv  = document.createElement('canvas')
  cv.width  = S; cv.height = S
  const ctx = cv.getContext('2d')!
  const rnd = mulberry32(7777)
  const CX  = S / 2, CY = S / 2, R = S * 0.46
  for (let i = 0; i < 140; i++) {
    const angle = rnd() * Math.PI * 2
    const r     = R * Math.sqrt(rnd()) // phân bố đều trong đĩa
    const x     = CX + Math.cos(angle) * r
    const y     = CY + Math.sin(angle) * r
    const dist  = r / R
    const alpha = Math.max(0, 0.92 - dist * 0.76)
    if (alpha < 0.02) continue
    const len = 10 + rnd() * 16
    const wid = len * (0.24 + rnd() * 0.20)
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(rnd() * Math.PI)
    ctx.globalAlpha = alpha
    ctx.fillStyle   = '#ffffff'
    ctx.beginPath()
    ctx.ellipse(0, 0, wid, len, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

const LEAF_TEX = makeLeafSprite()

// ─── Hình học ─────────────────────────────────────────────────────────────────
// 8 mảnh xuyên nhau (mỗi 22.5°) → không còn khoảng trống khi nhìn từ bất kỳ góc nào

const GEO_CANOPY = (() => {
  const parts: THREE.BufferGeometry[] = []
  const PANELS = 8
  for (let i = 0; i < PANELS; i++) {
    const g = new THREE.PlaneGeometry(1, 1)
    g.translate(0, 0.5, 0)                                       // gốc ở đáy tán
    g.applyMatrix4(new THREE.Matrix4().makeRotationY((i * Math.PI) / PANELS))
    parts.push(g)
  }
  // Một mảnh nằm ngang (nhìn từ trên không thấy lỗ)
  const top = new THREE.PlaneGeometry(1, 1)
  top.translate(0, 0.9, 0)
  top.applyMatrix4(new THREE.Matrix4().makeRotationX(-Math.PI / 2))
  parts.push(top)
  return mergeGeometries(parts)!
})()

const GEO_TRUNK = (() => {
  const g = new THREE.CylinderGeometry(0.10, 0.18, 1, 5, 1)
  g.translate(0, 0.5, 0)
  g.deleteAttribute('uv')
  return g
})()

const MAT_LEAF  = new THREE.MeshStandardMaterial({
  color: '#ffffff', map: LEAF_TEX,
  alphaTest: 0.04, side: THREE.DoubleSide, roughness: 0.95,
})
const MAT_TRUNK = new THREE.MeshStandardMaterial({ color: '#6a4c2a', roughness: 0.90 })

// ─── Đặt cây ──────────────────────────────────────────────────────────────────

function buildLayout() {
  const rand = mulberry32(9173)

  const leafMats:   THREE.Matrix4[] = []
  const leafColors: THREE.Color[]   = []
  const trunkMats:  THREE.Matrix4[] = []
  const colliders:  Collider[]      = []

  const q  = new THREE.Quaternion()
  const eu = new THREE.Euler()

  const placeRing = (n: number, dBase: number, angleOffset: number, isInner: boolean) => {
    for (let i = 0; i < n; i++) {
      // Góc đều nhau + offset để lớp 2 lấp vào giữa lớp 1
      const angle = (i / n) * Math.PI * 2 + angleOffset + (rand() - 0.5) * (0.4 / n) * Math.PI * 2
      const dJit  = dBase + (rand() - 0.5) * 0.06
      const x = ISLAND.cx + Math.cos(angle) * ISLAND.rx * dJit + (rand() - 0.5) * 1.5
      const z = ISLAND.cz + Math.sin(angle) * ISLAND.rz * dJit + (rand() - 0.5) * 1.5

      // ── Loại bỏ chỗ không phù hợp ──
      if (riverDistance(x, z) < RIVER.halfWidth + RIVER.bank + 1) continue
      if (Math.abs(x) < HEDGE_X + 2 && z > 14 && z < PARK_Z1 + 2) continue
      // Cave path (trục đông z≈12)
      if (x > 18 && x < 55 && Math.abs(z - 12) < 5) continue
      // Khu chợ + guild (x=36 corridor)
      if (x > 29 && x < 44 && z > 10 && z < 58) continue
      // hội mạo hiểm + sân trước (tán cây to, chừa rộng)
      if (guildDistance(x, z) < 7) continue

      // ── Cây to: tán lá 6-10m để tán lá chồng khít ──
      const trunkH  = 5.5 + rand() * 5.0   // 5.5 – 10.5 m
      const canopyR = 3.2 + rand() * 3.6   // 3.2 – 6.8 m → đường kính 6-14m
      const y       = getHeight(x, z)

      // Chỉ lớp trong mới có collider (đủ để chặn người chơi)
      if (isInner) colliders.push({ kind: 'circle', x, z, r: 0.5 })

      eu.set(0, rand() * Math.PI * 2, 0)
      q.setFromEuler(eu)

      trunkMats.push(new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z), q,
        new THREE.Vector3(canopyR * 0.22, trunkH, canopyR * 0.22),
      ))

      leafMats.push(new THREE.Matrix4().compose(
        new THREE.Vector3(x, y + trunkH * 0.55, z), q,
        new THREE.Vector3(canopyR, trunkH * 0.72, canopyR),
      ))

      // Màu xanh rừng: đa dạng từ xanh lá đậm đến olive
      const v = 0.20 + rand() * 0.18
      const r = v * (0.40 + rand() * 0.20)
      const b = v * (0.14 + rand() * 0.14)
      leafColors.push(new THREE.Color(r, v, b))
    }
  }

  // Lớp 1: d=1.00 (sát biên clearing)
  placeRing(RING1_N, RING1_D, 0, true)
  // Lớp 2: d=1.15, góc lệch nửa bước → lấp vào giữa lớp 1
  placeRing(RING2_N, RING2_D, Math.PI / RING2_N, false)

  return { leafMats, leafColors, trunkMats, colliders }
}

// ─── Component ────────────────────────────────────────────────────────────────

export function HorizonTrees() {
  const leafRef  = useRef<THREE.InstancedMesh>(null)
  const trunkRef = useRef<THREE.InstancedMesh>(null)
  const layout   = useMemo(() => buildLayout(), [])

  useEffect(() => addColliders(layout.colliders), [layout])

  useLayoutEffect(() => {
    const lm = leafRef.current!
    layout.leafMats.forEach((m, i) => {
      lm.setMatrixAt(i, m)
      lm.setColorAt(i, layout.leafColors[i])
    })
    lm.instanceMatrix.needsUpdate = true
    if (lm.instanceColor) lm.instanceColor.needsUpdate = true
    lm.computeBoundingSphere()

    const tm = trunkRef.current!
    layout.trunkMats.forEach((m, i) => tm.setMatrixAt(i, m))
    tm.instanceMatrix.needsUpdate = true
    tm.computeBoundingSphere()
  }, [layout])

  const total = layout.leafMats.length

  return (
    <>
      <instancedMesh ref={leafRef}  args={[GEO_CANOPY, MAT_LEAF,  Math.max(1, total)]} receiveShadow />
      <instancedMesh ref={trunkRef} args={[GEO_TRUNK,  MAT_TRUNK, Math.max(1, total)]} receiveShadow />
    </>
  )
}
