import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { getHeight, mulberry32 } from '../game/terrain'
import { WORLD_LIMIT } from '../game/config'
import { addColliders, type Collider } from '../game/colliders'
import { ISLAND, coastDistance } from '../game/island'
import { RIVER, riverDistance } from '../game/river'
import { HEDGE_X, PARK_Z1 } from '../game/town'

const COUNT = 90 // thưa: đứng trong vùng chơi vẫn thấy biển qua kẽ cây

/*
 * Texture cụm lá: 120 hình elip nhỏ (hình lá thật) xếp ngẫu nhiên trong vòng tròn.
 * Trắng trên nền trong suốt → instance color sẽ tô màu đúng loài cây.
 * Seed cố định → texture giống nhau mỗi lần load.
 */
function makeLeafSprite(): THREE.Texture {
  const S   = 256
  const cv  = document.createElement('canvas')
  cv.width  = S; cv.height = S
  const ctx = cv.getContext('2d')!
  const rnd = mulberry32(7777)
  const CX  = S / 2, CY = S / 2, R = S * 0.46

  for (let i = 0; i < 120; i++) {
    const angle = rnd() * Math.PI * 2
    const r     = R * rnd()           // phân bố đều trong vòng
    const x     = CX + Math.cos(angle) * r
    const y     = CY + Math.sin(angle) * r
    const dist  = r / R               // 0 = tâm, 1 = rìa
    const alpha = Math.max(0, 0.88 - dist * 0.72)
    if (alpha < 0.02) continue

    const len = 11 + rnd() * 14       // lá: 11-25 px
    const wid = len * (0.26 + rnd() * 0.18)
    const rot = rnd() * Math.PI

    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(rot)
    ctx.globalAlpha = alpha
    ctx.fillStyle   = '#ffffff'       // trắng thuần để instance color nhân lên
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

/*
 * Loại A: Sồi / cây rụng lá
 * 6 bảng dọc (30° nhau) + 1 bảng ngang = phủ kín mọi góc nhìn.
 * Từ cạnh thấy 6 lớp lá chồng nhau; từ trên thấy bảng ngang.
 */
const GEO_OAK = (() => {
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < 6; i++) {
    const g = new THREE.PlaneGeometry(1.8, 1.6)
    g.translate(0, 0.8, 0)
    g.applyMatrix4(new THREE.Matrix4().makeRotationY((i * Math.PI) / 6))
    parts.push(g)
  }
  const top = new THREE.PlaneGeometry(1.6, 1.6)
  top.translate(0, 1.25, 0)
  top.applyMatrix4(new THREE.Matrix4().makeRotationX(-Math.PI / 2))
  parts.push(top)
  return mergeGeometries(parts)!
})()

/*
 * Loại B: Thông — 5 vòng nón xếp tầng.
 * Hình nón đã là đặc trưng của thông, không cần texture lá.
 */
const GEO_PINE = (() => {
  const tiers: [number, number, number][] = [
    [1.10, 0.75, 0.00],
    [0.82, 0.65, 0.55],
    [0.58, 0.58, 1.05],
    [0.36, 0.50, 1.48],
    [0.18, 0.42, 1.80],
  ]
  const parts = tiers.map(([r, h, yBase]) => {
    const g = new THREE.ConeGeometry(r, h, 7, 1)
    g.translate(0, yBase + h / 2, 0)
    g.deleteAttribute('uv')
    return g
  })
  return mergeGeometries(parts)!
})()

/*
 * Loại C: Keo / tán ô
 * 4 bảng dọc ngắn (45° nhau) + 1 bảng ngang rộng = tán ngang như cây keo thật.
 */
const GEO_ACACIA = (() => {
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < 4; i++) {
    const g = new THREE.PlaneGeometry(2.0, 0.85)
    g.translate(0, 0.42, 0)
    g.applyMatrix4(new THREE.Matrix4().makeRotationY((i * Math.PI) / 4))
    parts.push(g)
  }
  const top = new THREE.PlaneGeometry(2.0, 2.0)
  top.translate(0, 0.70, 0)
  top.applyMatrix4(new THREE.Matrix4().makeRotationX(-Math.PI / 2))
  parts.push(top)
  return mergeGeometries(parts)!
})()

const GEO_TRUNK = (() => {
  const g = new THREE.CylinderGeometry(0.12, 0.18, 1, 5, 1)
  g.translate(0, 0.5, 0)
  g.deleteAttribute('uv')
  return g
})()

// Tán lá: màu trắng + leaf texture; instance color tô xanh/olive theo loài
const MAT_OAK = new THREE.MeshStandardMaterial({
  color: '#ffffff', map: LEAF_TEX,
  alphaTest: 0.04, side: THREE.DoubleSide, roughness: 0.95,
})
const MAT_ACACIA = new THREE.MeshStandardMaterial({
  color: '#ffffff', map: LEAF_TEX,
  alphaTest: 0.04, side: THREE.DoubleSide, roughness: 0.95,
})
const MAT_PINE  = new THREE.MeshStandardMaterial({ color: '#1e5a1e', roughness: 0.95, flatShading: true })
const MAT_TRUNK = new THREE.MeshStandardMaterial({ color: '#7a5c3a', roughness: 0.90 })

function buildLayout() {
  const rand = mulberry32(9173)

  const oakMats:      THREE.Matrix4[] = []
  const oakColors:    THREE.Color[]   = []
  const pineMats:     THREE.Matrix4[] = []
  const pineColors:   THREE.Color[]   = []
  const acaciaMats:   THREE.Matrix4[] = []
  const acaciaColors: THREE.Color[]   = []
  const trunkMats:    THREE.Matrix4[] = []
  const colliders:    Collider[]      = []

  const q = new THREE.Quaternion()
  const e = new THREE.Euler()

  let placed = 0, tries = 0
  while (placed < COUNT && tries < COUNT * 30) {
    tries++
    // Rừng phần còn lại của đảo: ngoài vùng đi lại, chưa tới bãi cát, tránh sông và thị trấn
    const x = ISLAND.cx + (rand() * 2 - 1) * ISLAND.rx * 1.1
    const z = ISLAND.cz + (rand() * 2 - 1) * ISLAND.rz * 1.1
    if (Math.hypot(x, z) < WORLD_LIMIT + 7) continue
    if (coastDistance(x, z) > -ISLAND.beach - 1.5) continue
    if (riverDistance(x, z) < RIVER.halfWidth + RIVER.bank + 1.5) continue
    if (Math.abs(x) < HEDGE_X + 1.5 && z > 12 && z < PARK_Z1 + 1.5) continue

    const trunkH  = 1.4 + rand() * 2.2
    const canopyR = 1.1 + rand() * 1.5
    const y       = getHeight(x, z)
    colliders.push({ kind: 'circle', x, z, r: 0.35 }) // thân cây: đi khắp đảo nên không cho đi xuyên

    e.set(0, rand() * Math.PI * 2, 0)
    q.setFromEuler(e)

    trunkMats.push(new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      q,
      new THREE.Vector3(canopyR * 0.28, trunkH, canopyR * 0.28),
    ))

    const roll = rand()
    if (roll < 0.50) {
      const sx = canopyR * (0.90 + rand() * 0.25)
      const sy = canopyR * (0.75 + rand() * 0.35)
      oakMats.push(new THREE.Matrix4().compose(
        new THREE.Vector3(x, y + trunkH, z),
        q,
        new THREE.Vector3(sx, sy, sx * (0.88 + rand() * 0.24)),
      ))
      const v = 0.28 + rand() * 0.12   // xanh lá rừng
      oakColors.push(new THREE.Color(v * 0.56, v, v * 0.24))
    } else if (roll < 0.80) {
      const sx = canopyR * 0.60
      const sy = canopyR * (1.15 + rand() * 0.30)
      pineMats.push(new THREE.Matrix4().compose(
        new THREE.Vector3(x, y + trunkH, z),
        q,
        new THREE.Vector3(sx, sy, sx * (0.90 + rand() * 0.20)),
      ))
      const v = 0.12 + rand() * 0.08
      pineColors.push(new THREE.Color(v * 0.38, v, v * 0.38))
    } else {
      const sx = canopyR * (1.15 + rand() * 0.30)
      const sy = canopyR * (0.60 + rand() * 0.25)
      acaciaMats.push(new THREE.Matrix4().compose(
        new THREE.Vector3(x, y + trunkH, z),
        q,
        new THREE.Vector3(sx, sy, sx * (0.90 + rand() * 0.20)),
      ))
      const v = 0.28 + rand() * 0.14   // xanh ô liu
      acaciaColors.push(new THREE.Color(v * 0.68, v, v * 0.18))
    }

    placed++
  }

  return { oakMats, oakColors, pineMats, pineColors, acaciaMats, acaciaColors, trunkMats, colliders }
}

export function HorizonTrees() {
  const oakRef    = useRef<THREE.InstancedMesh>(null)
  const pineRef   = useRef<THREE.InstancedMesh>(null)
  const acaciaRef = useRef<THREE.InstancedMesh>(null)
  const trunkRef  = useRef<THREE.InstancedMesh>(null)
  const layout    = useMemo(() => buildLayout(), [])

  useEffect(() => addColliders(layout.colliders), [layout])

  useLayoutEffect(() => {
    const fill = (mesh: THREE.InstancedMesh, mats: THREE.Matrix4[], colors?: THREE.Color[]) => {
      mats.forEach((m, i) => {
        mesh.setMatrixAt(i, m)
        if (colors) mesh.setColorAt(i, colors[i])
      })
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      mesh.computeBoundingSphere()
    }
    fill(oakRef.current!,    layout.oakMats,    layout.oakColors)
    fill(pineRef.current!,   layout.pineMats,   layout.pineColors)
    fill(acaciaRef.current!, layout.acaciaMats, layout.acaciaColors)
    fill(trunkRef.current!,  layout.trunkMats)
  }, [layout])

  return (
    <>
      <instancedMesh ref={oakRef}    args={[GEO_OAK,    MAT_OAK,    layout.oakMats.length]}    receiveShadow />
      <instancedMesh ref={pineRef}   args={[GEO_PINE,   MAT_PINE,   layout.pineMats.length]}   receiveShadow />
      <instancedMesh ref={acaciaRef} args={[GEO_ACACIA, MAT_ACACIA, layout.acaciaMats.length]} receiveShadow />
      <instancedMesh ref={trunkRef}  args={[GEO_TRUNK,  MAT_TRUNK,  layout.trunkMats.length]}  receiveShadow />
    </>
  )
}
