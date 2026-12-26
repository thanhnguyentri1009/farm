import * as THREE from 'three'
import type { Collider } from '../../shared/engine/colliders'
import { GeoKit, at } from '../../shared/engine/geoKit'
import { mulberry32 } from '../../shared/engine/random'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { C, type GuildMat, type Kit, ball, box, cyl, placedKit } from '../../shared/guild/kit'
import { OUT } from '../data/outskirts'

/*
 * Mặt ngoài tường thành nhìn từ ngoại ô: tường đá răng cưa, tháp canh, cổng vòm hai tháp tròn, nóc nhà nhô phía sau.
 * Người chơi đứng ở phía -z nên mặt tiền quay về -z. Gộp mỗi vật liệu một mesh, dựng một lần khi vào scene.
 */

export const WALL_Z = 1.6
/** Nửa bề rộng lối cổng (giữa hai tháp tròn) */
export const GATE_HALF = 2.4
const H = 5
const FRONT = WALL_Z - 0.6
const X1 = OUT.x1 + 4
/** Tháp tròn hai bên cổng */
export const TOWER = { x: GATE_HALF + 1.8, r: 1.9, h: 8.2 }
/** Tháp canh vuông dọc tường (đối xứng hai bên) */
const WATCH = { xs: [19, 36, 53], half: 1.8, front: FRONT - 1, h: 6.8 }
const ARCH = { r: 2, spring: 2.2 }
/** Cánh cổng: bản lề ở x = ±r, mặt trước ở z */
export const DOOR = { r: ARCH.r, z: WALL_Z + 0.1 }

/** Mặt này khuất nắng nên dùng đá sáng hơn bên trong thành */
const STONE = '#bdb3a2'
const TRIM = '#d8cebb'
const BASE = '#938a7c'
const LEAF = new THREE.TetrahedronGeometry(1.25, 0)
const IVY = new THREE.Color()

export type Palette = { roof: THREE.Color; awning: string }

/** Trụ đá có UV tính theo mét để gạch không bị kéo giãn */
function drum(k: Kit, color: string, x: number, y: number, r: number, h: number, r2 = r, mat: GuildMat = 'stone') {
  const g = new THREE.CylinderGeometry(r2, r, h, 18)
  const uv = g.getAttribute('uv')
  // chỉ mặt bên; hai nắp giữ nguyên
  for (let i = 0; i < 19 * 2; i++) uv.setXY(i, uv.getX(i) * Math.round(Math.PI * r), (uv.getY(i) * h) / 2)
  k.add(mat, g, color, at(x, y + h / 2, WALL_Z))
}

/** Hàng con sơn đá đỡ lan can nhô ra */
function corbels(k: Kit, x0: number, x1: number, y: number, z: number, step = 0.95) {
  const n = Math.max(2, Math.round((x1 - x0) / step))
  for (let i = 0; i < n; i++) {
    const x = x0 + ((i + 0.5) * (x1 - x0)) / n
    box(k, 'plaster', TRIM, x - 0.13, x + 0.13, y - 0.34, y, z - 0.2, z)
    box(k, 'plaster', '#a59b8b', x - 0.13, x + 0.13, y - 0.6, y - 0.34, z - 0.1, z)
  }
}

/** Hàng răng cưa dọc trục x, có phiến đá đậy trên đầu */
function merlons(k: Kit, x0: number, x1: number, y: number, z0: number, z1: number) {
  const n = Math.max(2, Math.round((x1 - x0) / 1.7))
  const step = (x1 - x0) / n
  for (let i = 0; i < n; i++) {
    const a = x0 + i * step + step * 0.2
    const b = a + step * 0.6
    box(k, 'stone', STONE, a, b, y, y + 0.75, z0, z1)
    box(k, 'plaster', TRIM, a - 0.06, b + 0.06, y + 0.75, y + 0.88, z0 - 0.06, z1 + 0.06)
  }
}

/** Khe bắn tên có viền đá sáng */
function slit(k: Kit, x: number, y: number, z: number) {
  box(k, 'plaster', TRIM, x - 0.26, x + 0.26, y - 0.65, y + 0.65, z - 0.06, z)
  box(k, 'paint', '#1c1a1d', x - 0.1, x + 0.1, y - 0.5, y + 0.5, z - 0.08, z)
}

/** Cờ dài treo trên tường: thân màu thành phố, viền vàng, đuôi nhọn */
function banner(k: Kit, x: number, top: number, z: number, color: string, w = 0.95, h = 2.6) {
  box(k, 'wood', C.darkWood, x - w / 2 - 0.15, x + w / 2 + 0.15, top, top + 0.1, z - 0.14, z - 0.02, 'x')
  box(k, 'paint', C.brass, x - w / 2, x + w / 2, top - h, top, z - 0.07, z - 0.03)
  box(k, 'paint', color, x - w / 2 + 0.09, x + w / 2 - 0.09, top - h, top, z - 0.1, z - 0.06)
  const tail = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, -0.6)])
  k.add('paint', new THREE.ExtrudeGeometry(tail, { depth: 0.05, bevelEnabled: false }), color, at(x, top - h, z - 0.09))
  // huy hiệu hình thoi
  k.add('paint', new THREE.BoxGeometry(0.36, 0.36, 0.03), C.brass, at(x, top - h * 0.45, z - 0.11, 0, 0, Math.PI / 4))
}

function torch(k: Kit, x: number, y: number, z: number) {
  box(k, 'brass', C.iron, x - 0.05, x + 0.05, y - 0.35, y - 0.25, z - 0.35, z)
  cyl(k, 'brass', C.iron, x, y - 0.3, z - 0.35, 0.09, 0.35, 8, 0.17)
  ball(k, 'fire', C.fire, x, y + 0.18, z - 0.35, 0.16, 1.7)
}

/** Đoạn tường: chân loe, trụ ốp có mái dốc, khe bắn tên, hàng con sơn, lan can răng cưa */
export function curtain(k: Kit, x0: number, x1: number) {
  const back = WALL_Z + 0.6
  box(k, 'stone', STONE, x0, x1, 0, H, FRONT, back)
  box(k, 'stone', BASE, x0, x1, 0, 0.7, FRONT - 0.3, FRONT)
  // mặt trên chân tường vát xuống cho nước chảy
  k.add('plaster', new THREE.BoxGeometry(x1 - x0, 0.09, 0.42), '#9c9282', at((x0 + x1) / 2, 0.76, FRONT - 0.13, -0.5))
  const n = Math.max(1, Math.round((x1 - x0) / 6.2))
  const step = (x1 - x0) / n
  for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * step
    box(k, 'stone', STONE, x - 0.55, x + 0.55, 0, H - 1.5, FRONT - 0.42, FRONT)
    k.add('plaster', new THREE.BoxGeometry(1.2, 0.1, 0.66), TRIM, at(x, H - 1.32, FRONT - 0.2, -0.75))
    if (i < n - 1) slit(k, x + step / 2, 2.7, FRONT)
  }
  corbels(k, x0, x1, H - 0.25, FRONT)
  box(k, 'plaster', TRIM, x0, x1, H - 0.25, H - 0.1, FRONT - 0.26, FRONT + 0.2)
  box(k, 'stone', STONE, x0, x1, H - 0.1, H + 0.35, FRONT - 0.22, FRONT + 0.25)
  merlons(k, x0, x1, H + 0.35, FRONT - 0.22, FRONT + 0.25)
}

function watchTower(k: Kit, x: number, p: Palette, flag: boolean) {
  const { half: w, front: z, h } = WATCH
  const back = WALL_Z + 1.4
  box(k, 'stone', STONE, x - w, x + w, 0, h, z, back)
  box(k, 'stone', BASE, x - w - 0.2, x + w + 0.2, 0, 0.8, z - 0.2, back)
  // đá góc so le
  for (let i = 0; i < 9; i++) {
    const y = 0.8 + i * 0.62
    const s = i % 2 ? 0.55 : 0.34
    for (const e of [-1, 1]) box(k, 'plaster', i % 2 ? TRIM : '#b9ae9c', x + e * (w + 0.05), x + e * (w - s), y, y + 0.55, z - 0.05, z + 0.3)
  }
  corbels(k, x - w, x + w, h, z, 0.7)
  box(k, 'plaster', TRIM, x - w - 0.2, x + w + 0.2, h, h + 0.3, z - 0.2, back + 0.2)
  merlons(k, x - w - 0.2, x + w + 0.2, h + 0.3, z - 0.2, z + 0.2)
  if (flag) banner(k, x, h - 0.5, z, p.awning, 1.2, 3.2)
  else for (const y of [2.6, 5]) slit(k, x, y, z)
}

export function gate(k: Kit, p: Palette, doors = true) {
  const { r, spring } = ARCH
  const top = 6.6
  const z0 = FRONT - 0.2
  const z1 = WALL_Z + 0.6
  // sân lát đá trước cổng
  box(k, 'ground', '#b3a896', -3.4, 3.4, -0.05, 0.03, FRONT - 7, WALL_Z + 0.6)
  // khối cổng khoét vòm
  const face = new THREE.Shape([new THREE.Vector2(-GATE_HALF, 0), new THREE.Vector2(-GATE_HALF, top), new THREE.Vector2(GATE_HALF, top), new THREE.Vector2(GATE_HALF, 0)])
  face.lineTo(r, 0)
  face.lineTo(r, spring)
  face.absarc(0, spring, r, 0, Math.PI, false)
  face.lineTo(-r, 0)
  const g = new THREE.ExtrudeGeometry(face, { depth: z1 - z0, bevelEnabled: false, curveSegments: 14 })
  const uv = g.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2, uv.getY(i) / 2)
  k.add('stone', g, STONE, at(0, 0, z0))
  // đá vòm; viên khoá ở đỉnh to hơn
  const n = 13
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI
    const key = i === (n - 1) / 2
    k.add('plaster', new THREE.BoxGeometry(key ? 0.78 : 0.56, 0.48, 0.34), i % 2 ? TRIM : '#9d9485', at(Math.cos(a) * (r + 0.2), spring + Math.sin(a) * (r + 0.2), z0 - 0.06, 0, 0, a))
  }
  box(k, 'plaster', TRIM, -GATE_HALF, GATE_HALF, top, top + 0.25, z0 - 0.15, z1)
  merlons(k, -GATE_HALF, GATE_HALF, top + 0.25, z0 - 0.15, z0 + 0.25)

  // hai cánh cổng gỗ lùi vào trong vòm (phần vòm trên bị khối đá che mép)
  if (doors) for (const s of [-1, 1] as const) doorLeaf(placedKit(k, s * r, 0, 0, 0), s)

  for (const s of [-1, 1]) {
    const x = s * TOWER.x
    drum(k, BASE, x, 0, TOWER.r + 0.25, 0.8, TOWER.r + 0.05)
    drum(k, STONE, x, 0.8, TOWER.r, TOWER.h - 0.8)
    drum(k, TRIM, x, 4.6, TOWER.r + 0.08, 0.25, TOWER.r + 0.08, 'plaster')
    // tầng trên loe ra, đỡ mái
    drum(k, TRIM, x, TOWER.h - 0.4, TOWER.r, 0.4, TOWER.r + 0.3, 'plaster')
    drum(k, STONE, x, TOWER.h, TOWER.r + 0.3, 1.1)
    for (const a of [-0.7, 0, 0.7]) box(k, 'paint', '#1c1a1d', x + Math.sin(a) * 2.2 - 0.17, x + Math.sin(a) * 2.2 + 0.17, TOWER.h + 0.25, TOWER.h + 0.85, WALL_Z - Math.cos(a) * 2.2 - 0.06, WALL_Z - Math.cos(a) * 2.2 + 0.1)
    k.add('roof', new THREE.ConeGeometry(TOWER.r + 0.75, 3.8, 18), p.roof, at(x, TOWER.h + 3, WALL_Z))
    // cột cờ
    cyl(k, 'brass', C.brass, x, TOWER.h + 4.8, WALL_Z, 0.04, 1.5, 6)
    const pennant = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0, 0.6), new THREE.Vector2(1.1, 0.3)])
    k.add('paint', new THREE.ExtrudeGeometry(pennant, { depth: 0.04, bevelEnabled: false }), p.awning, at(x, TOWER.h + 5.6, WALL_Z))
    banner(k, x, 4.4, WALL_Z - TOWER.r - 0.02, p.awning)
    slit(k, x, 6.3, WALL_Z - TOWER.r + 0.02)
    torch(k, s * (GATE_HALF - 0.12), 2.9, z0 - 0.06)
  }
}

/** Một cánh cổng, toạ độ tính từ bản lề (x = 0): cánh trái (s = -1) chìa sang +x, cánh phải sang -x */
function doorLeaf(k: Kit, s: -1 | 1) {
  const { r, spring } = ARCH
  const dz = DOOR.z
  const e = -s // hướng từ bản lề vào giữa cổng
  for (let i = 0; i < 4; i++) {
    const a = i * (r / 4)
    const x0 = e > 0 ? a : -a - r / 4
    box(k, 'wood', (i + (s > 0 ? 1 : 0)) % 2 ? '#a87f58' : '#96704c', x0 + 0.015, x0 + r / 4 - 0.015, 0, spring + r, dz, dz + 0.16)
  }
  const [b0, b1] = e > 0 ? [0, r] : [-r, 0]
  for (const y of [0.7, 2, 3.2]) box(k, 'brass', C.iron, b0, b1, y, y + 0.16, dz - 0.05, dz)
  k.add('brass', new THREE.TorusGeometry(0.17, 0.035, 6, 14), C.brass, at(e * (r - 0.32), 1.5, dz - 0.06))
  for (const y of [0.78, 2.08, 3.28]) for (const x of [0.4, 0.95, 1.5]) ball(k, 'brass', C.brass, e * (r - x), y, dz - 0.06, 0.05)
}

/** Cánh cổng tách riêng để mở / đóng (thế giới lớn): gộp gỗ + sắt thành một geometry màu đỉnh, gốc ở bản lề */
export function doorLeafGeometry(s: -1 | 1): THREE.BufferGeometry {
  const k = new GeoKit<GuildMat>()
  doorLeaf(k, s)
  const parts = Object.values(k.build()).filter((g): g is THREE.BufferGeometry => !!g)
  // gốc toạ độ đặt đúng trục bản lề (x = 0, z = DOOR.z) để xoay mở quanh bản lề
  const g = mergeGeometries(parts)!.translate(0, 0, -DOOR.z)
  parts.forEach((x) => x.dispose())
  return g
}

/** Nóc nhà trong thành nhô lên sau tường: chỉ để nhìn, người chơi không tới được */
function skyline(k: Kit, p: Palette, hall = true, maxX = Infinity) {
  const rand = mulberry32(777)
  const walls = [C.plaster, '#d9c7a0', '#cdbfa6']
  const house = (x: number, z: number, w: number, d: number, h: number, rh: number) => {
    box(k, 'plaster', walls[Math.floor(rand() * 3)], x - w / 2, x + w / 2, 0, h, z - d / 2, z + d / 2)
    for (const e of [-1, 0, 1]) box(k, 'wood', C.darkWood, x + e * (w / 2 - 0.1) - 0.1, x + e * (w / 2 - 0.1) + 0.1, 0, h, z - d / 2 - 0.06, z - d / 2)
    box(k, 'wood', C.darkWood, x - w / 2, x + w / 2, h - 0.2, h, z - d / 2 - 0.08, z - d / 2, 'x')
    // mái dốc hai bên, sống mái dọc trục x
    const tri = new THREE.Shape([new THREE.Vector2(-d / 2 - 0.5, 0), new THREE.Vector2(d / 2 + 0.5, 0), new THREE.Vector2(0, rh)])
    k.add('roof', new THREE.ExtrudeGeometry(tri, { depth: w + 0.8, bevelEnabled: false }), p.roof, at(x - w / 2 - 0.4, h, z, 0, Math.PI / 2, 0))
    const cx = x + (rand() - 0.5) * w * 0.6
    box(k, 'stone', STONE, cx - 0.4, cx + 0.4, h, h + rh + 0.7, z + 0.6, z + 1.4)
  }
  for (let i = 0; i < 12; i++) {
    const x = -55 + i * 10 + (rand() - 0.5) * 3
    if (Math.abs(x) < 9 || Math.abs(x) > maxX) continue
    house(x, 9 + rand() * 6, 6.5 + rand() * 2.5, 6, 4.8 + rand() * 1.8, 2.8 + rand())
  }
  if (!hall) return
  // hội mạo hiểm ở giữa: mái lớn + tháp chuông
  house(0, 22, 18, 11, 8.5, 5)
  box(k, 'stone', STONE, 5, 8.6, 0, 16, 20, 23.6)
  k.add('roof', new THREE.ConeGeometry(3.3, 4.5, 4), p.roof, at(6.8, 18.2, 21.8, 0, Math.PI / 4, 0))
}

/** Bụi cây, dây leo và hoa dưới chân tường (chừa lối cổng) */
function greenery(k: Kit) {
  const rand = mulberry32(4242)
  const green = ['#4f7a3a', '#5d8a40', '#456f34']
  for (let i = 0; i < 34; i++) {
    const x = (i % 2 ? 1 : -1) * (7.5 + rand() * (X1 - 9))
    if (WATCH.xs.some((w) => Math.abs(Math.abs(x) - w) < WATCH.half + 0.6)) continue
    const r = 0.35 + rand() * 0.4
    for (let j = 0; j < 26; j++) {
      const a = rand() * 6.28
      const d = Math.sqrt(rand()) * r * 1.3
      const w = 0.1 + rand() * 0.12
      IVY.set(green[(i + j) % 3]).multiplyScalar(0.65 + rand() * 0.8)
      k.add('paint', LEAF, '#' + IVY.getHexString(), at(x + Math.cos(a) * d, 0.08 + rand() * r * 1.3 * (1 - d / (r * 1.6)), FRONT - 0.75 + Math.sin(a) * d * 0.55, rand() * 3, rand() * 3, 0, w, w * 0.35, w * 1.3))
    }
    if (i % 3 === 0) ball(k, 'paint', ['#d94f5c', '#f2c14e', '#f6f1e9'][i % 9 === 0 ? 0 : i % 2 ? 1 : 2], x + 0.15, r * 1.3, FRONT - 0.85, 0.07)
    // dây leo: lá nhỏ áp sát tường, thưa dần lên cao, sắc xanh thay đổi từng lá
    if (i % 4 === 0)
      for (let j = 0; j < 150; j++) {
        const u = (j / 150) ** 1.3
        const w = 0.07 + rand() * 0.07
        const spread = 2.6 * (1 - u * 0.7)
        const px = x + (rand() - 0.5) * spread + Math.sin(u * 5 + i) * 0.4
        IVY.set(green[(i + j) % 3]).multiplyScalar(0.7 + rand() * 0.75)
        k.add('paint', LEAF, '#' + IVY.getHexString(), at(px, 0.9 + u * 3.6, FRONT - 0.03, rand() * 0.8, rand() * 0.8, rand() * 3, w, w * 1.25, 0.03))
      }
  }
}

export function buildOuterWall(city: { roof: string; awning: string }): Partial<Record<GuildMat, THREE.BufferGeometry>> {
  // texture ngói rất tối: nhân sáng màu mái để còn thấy màu riêng của thành phố
  const p: Palette = { roof: new THREE.Color(city.roof).multiplyScalar(2.6), awning: city.awning }
  const k = new GeoKit<GuildMat>()
  const inner = TOWER.x + 1
  curtain(k, inner, X1)
  curtain(k, -X1, -inner)
  WATCH.xs.forEach((x, i) => {
    for (const s of [-1, 1]) watchTower(k, s * x, p, i % 2 === 0)
  })
  gate(k, p)
  skyline(k, p)
  greenery(k)
  return k.build()
}

export function outerWallColliders(): Collider[] {
  const inner = TOWER.x
  const half = (X1 - inner) / 2
  return [
    ...[-1, 1].flatMap((s): Collider[] => [
      { kind: 'box', x: s * (inner + half), z: WALL_Z - 0.1, rotY: 0, hw: half, hd: 0.8 },
      { kind: 'circle', x: s * TOWER.x, z: WALL_Z, r: TOWER.r + 0.2 },
      ...WATCH.xs.map((x): Collider => ({ kind: 'box', x: s * x, z: (WATCH.front - 0.2 + WALL_Z) / 2, rotY: 0, hw: WATCH.half + 0.2, hd: (WALL_Z - WATCH.front + 0.2) / 2 })),
    ]),
    // cánh cổng đóng: không đi xuyên ra khỏi scene
    { kind: 'box', x: 0, z: WALL_Z + 0.4, rotY: 0, hw: GATE_HALF, hd: 0.4 },
  ]
}

/** Một mặt tường thành trong toà độ cục bộ của thành (tâm thành ở gốc): gốc mặt ở (ox, oz), quay rotY */
export type WallSide = { ox: number; oz: number; rot: number }

/**
 * Tường thành bao quanh (thế giới lớn): ghép đủ các mặt tường cũ quanh tâm thành, cánh cổng tách riêng để mở được,
 * nhà trong thành nhô sau mỗi mặt, hội mạo hiểm ở giữa. Toạ độ cục bộ, tâm thành ở gốc.
 */
export function buildCityRing(city: { roof: string; awning: string }, sides: WallSide[]): Partial<Record<GuildMat, THREE.BufferGeometry>> {
  const p: Palette = { roof: new THREE.Color(city.roof).multiplyScalar(2.6), awning: city.awning }
  const k = new GeoKit<GuildMat>()
  const inner = TOWER.x + 1
  for (const s of sides) {
    const w = placedKit(k, s.ox, 0, s.oz, s.rot)
    curtain(w, inner, X1)
    curtain(w, -X1, -inner)
    WATCH.xs.forEach((x, i) => {
      for (const e of [-1, 1]) watchTower(w, e * x, p, i % 2 === 0)
    })
    gate(w, p, false)
    gatehouse(w)
    // chừa góc: hàng nhà của mặt bên cạnh đã nằm ở đó
    skyline(w, p, false, 44)
    greenery(w)
  }
  // hội mạo hiểm (mái lớn + tháp chuông) ở giữa thành
  skylineHall(placedKit(k, 0, 0, -22, 0), p)
  return k.build()
}

/**
 * Đường hầm cổng sau vòm: hai vách đá, trần, nền lát, cuối hầm là cửa gỗ lớn vào thành. Đứng ngoài nhìn qua
 * cổng (cánh ngoài đã mở) thấy cửa thành thay vì bãi trống bên trong tường.
 */
function gatehouse(k: Kit) {
  const { r, spring } = ARCH
  const z0 = WALL_Z + 0.5
  const z1 = WALL_Z + 6.5
  const top = spring + r
  for (const s of [-1, 1]) box(k, 'stone', BASE, s > 0 ? r : -r - 0.7, s > 0 ? r + 0.7 : -r, 0, top + 0.6, z0, z1 + 0.3)
  box(k, 'stone', STONE, -r - 0.7, r + 0.7, top, top + 0.8, z0, z1 + 0.3)
  box(k, 'ground', '#a69b88', -r, r, -0.04, 0.03, z0 - 0.2, z1)
  // cửa thành: ván gỗ sẫm, nẹp sắt, vòng kéo, khung đá, hai đuốc hai bên
  const dz = z1 - 0.2
  box(k, 'stone', TRIM, -r, r, top - 0.35, top, dz - 0.1, z1)
  for (let i = 0; i < 8; i++) {
    const a = -r + i * (r / 4)
    box(k, 'wood', i % 2 ? '#8f6b49' : '#80603f', a + 0.015, a + r / 4 - 0.015, 0, top - 0.35, dz, dz + 0.16)
  }
  for (const y of [0.8, 2.1, 3.3]) box(k, 'brass', C.iron, -r, r, y, y + 0.16, dz - 0.05, dz)
  box(k, 'brass', C.iron, -0.03, 0.03, 0, top - 0.35, dz - 0.06, dz)
  for (const s of [-1, 1]) {
    k.add('brass', new THREE.TorusGeometry(0.2, 0.04, 6, 14), C.brass, at(s * 0.35, 1.5, dz - 0.08))
    torch(k, s * (r - 0.35), 2.9, dz - 0.02)
  }
}

function skylineHall(k: Kit, p: Palette) {
  const walls = C.plaster
  const x = 0
  const z = 22
  const w = 18
  const d = 11
  const h = 8.5
  const rh = 5
  box(k, 'plaster', walls, x - w / 2, x + w / 2, 0, h, z - d / 2, z + d / 2)
  const tri = new THREE.Shape([new THREE.Vector2(-d / 2 - 0.5, 0), new THREE.Vector2(d / 2 + 0.5, 0), new THREE.Vector2(0, rh)])
  k.add('roof', new THREE.ExtrudeGeometry(tri, { depth: w + 0.8, bevelEnabled: false }), p.roof, at(x - w / 2 - 0.4, h, z, 0, Math.PI / 2, 0))
  box(k, 'stone', STONE, 5, 8.6, 0, 16, 20, 23.6)
  k.add('roof', new THREE.ConeGeometry(3.3, 4.5, 4), p.roof, at(6.8, 18.2, 21.8, 0, Math.PI / 4, 0))
}

/** Collider của một mặt tường (không gồm cánh cổng), toạ độ cục bộ của mặt */
export function wallSideColliders(): Collider[] {
  return outerWallColliders().slice(0, -1)
}
/** Collider chắn khe cổng khi cửa đóng, toạ độ cục bộ của mặt */
export const DOOR_BLOCK: Collider = { kind: 'box', x: 0, z: WALL_Z + 0.4, rotY: 0, hw: GATE_HALF, hd: 0.4 }

