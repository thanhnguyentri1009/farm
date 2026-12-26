import * as THREE from 'three'
import { at, tubeBetween } from '../../../shared/engine/geoKit'
import { C, type GuildMat, type Kit, box, boxAt, cyl } from '../../../shared/guild/kit'

/*
 * Chi tiết kiến trúc dùng chung cho nhà trong thành, cối xay và trại: mái lợp từng hàng ngói, khung gỗ, cửa sổ có cánh chớp,
 * cửa đi, ống khói, đèn lồng, thùng hàng. Đá đẽo phẳng (viền, bậc, gờ) dùng vật liệu vữa tô màu đá để không lộ vân gạch xây.
 */

/** Gỗ khung nhà: ảnh ván rất tối nên màu nhân phải sáng hơn màu muốn thấy */
export const TIMBER = '#94704f'
export const PLANK = '#b08a62'
/** Đá đẽo phẳng */
export const DRESSED = '#a8a296'
const SOIL = '#4a3524'

/** Mẩu tròn thô (hoa, quả, lá): 20 tam giác, chỉ dùng cho vật nhỏ */
const BIT = new THREE.IcosahedronGeometry(1, 0)
export const bit = (k: Kit, color: string, x: number, y: number, z: number, r: number, sy = 1) => k.add('paint', BIT, color, at(x, y, z, 0, x * 7, 0, r, r * sy, r))

const V = (x: number, y: number) => new THREE.Vector2(x, y)

/** Khối đá đẽo (viền cửa, bậc, gờ tường) */
export const dressed = (k: Kit, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color = DRESSED) => box(k, 'plaster', color, x0, x1, y0, y1, z0, z1)

/** Thanh gỗ nối hai điểm trên mặt đứng (mặt phẳng xy ở độ sâu z); `t` = bề rộng, `d` = độ nhô */
export function beam(k: Kit, x0: number, y0: number, x1: number, y1: number, z: number, t = 0.16, d = 0.1, color = TIMBER) {
  const len = Math.hypot(x1 - x0, y1 - y0)
  boxAt(k, 'wood', color, t, len, d, at((x0 + x1) / 2, (y0 + y1) / 2, z + d / 2, 0, 0, -Math.atan2(x1 - x0, y1 - y0)))
}

/** Khối xoay quanh trục đứng theo biên dạng [bán kính, cao]; UV tính theo mét để ảnh đá không giãn */
export function lathe(k: Kit, mat: GuildMat, color: string, x: number, y: number, z: number, pts: [number, number][], seg = 28, uvTile = 2) {
  const g = new THREE.LatheGeometry(pts.map(([r, h]) => V(r, h)), seg)
  const uv = g.getAttribute('uv')
  const rMax = Math.max(...pts.map((p) => p[0]))
  const around = Math.max(1, Math.round((2 * Math.PI * rMax) / uvTile))
  let run = 0
  const along = pts.map((p, i) => (run += i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0))
  for (let i = 0; i <= seg; i++) for (let j = 0; j < pts.length; j++) uv.setXY(i * pts.length + j, (i / seg) * around, along[j] / uvTile)
  k.add(mat, g, color, at(x, y, z))
}

export type Roof = {
  /** nửa bề rộng nhà theo x cục bộ (sống mái chạy dọc z) */
  half: number
  z0: number
  z1: number
  /** cao độ đầu tường */
  y: number
  /** nóc cao hơn đầu tường */
  rise: number
  color: string
  over?: number
  /** mặt hồi nào cần diềm + khung gỗ */
  gables?: ('front' | 'back')[]
}

/** Mái hai dốc lợp từng hàng ngói chồng mép (mép mái thấy bậc ngói thật), diềm gỗ, đuôi kèo, ngói nóc */
export function tiledRoof(k: Kit, { half, z0, z1, y, rise, color, over = 0.45, gables = ['front', 'back'] }: Roof) {
  const pitch = Math.atan2(rise, half)
  const slope = Math.hypot(half, rise) + over
  const zf = z1 + 0.42
  const zb = z0 - 0.42
  const rows = Math.max(4, Math.round(slope / 0.5))
  const step = slope / rows
  const cs = Math.cos(pitch)
  const sn = Math.sin(pitch)
  for (const s of [-1, 1]) {
    for (let i = 0; i < rows; i++) {
      // mỗi hàng nghênh nhẹ, mép dưới đè lên hàng kế
      const mid = (i + 0.5) * step
      const g = new THREE.BoxGeometry(step + 0.09, 0.07, zf - zb)
      const uv = g.getAttribute('uv')
      const p = g.getAttribute('position')
      for (let v = 0; v < uv.count; v++) uv.setXY(v, p.getZ(v) / 2, -(mid + p.getX(v) * 1) / 2)
      k.add('roof', g, color, at(s * mid * cs, y + rise - mid * sn + 0.12, (zf + zb) / 2, 0, s < 0 ? Math.PI : 0, -(pitch - 0.075)))
    }
    // đuôi kèo dưới mép mái
    const ex = (half + over * cs * 0.55) * s
    const ey = y - over * sn * 0.55 - 0.03
    for (let z = z0 + 0.3; z <= z1 - 0.2; z += 0.75) boxAt(k, 'wood', TIMBER, over * 1.5, 0.12, 0.09, at(ex - s * 0.1, ey, z, 0, 0, -s * pitch), 'x')
    // diềm gỗ chạy theo mép hồi
    for (const gb of gables) {
      const z = gb === 'front' ? zf : zb
      const len = slope
      boxAt(k, 'wood', TIMBER, len, 0.24, 0.07, at((s * len * cs) / 2, y + rise - (len * sn) / 2 - 0.04, z, 0, 0, -s * pitch), 'x')
    }
  }
  // ngói úp nóc
  const cap = new THREE.CylinderGeometry(0.15, 0.17, 0.46, 6, 1, true, -Math.PI / 2, Math.PI)
  const n = Math.round((zf - zb) / 0.42)
  for (let i = 0; i < n; i++) k.add('roof', cap, color, at(0, y + rise + 0.12, zb + ((i + 0.5) * (zf - zb)) / n, Math.PI / 2, Math.PI, 0))
}

/** Tường hồi tam giác, UV theo mét */
export function gableWall(k: Kit, half: number, y: number, rise: number, z: number, color: string, depth = 0.1) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape([V(-half, 0), V(half, 0), V(0, rise)]), { depth, bevelEnabled: false })
  const uv = g.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 3, uv.getY(i) / 3)
  k.add('plaster', g, color, at(0, y, z))
}

export type WindowOpt = { shutter?: string; flowers?: boolean }
/** Cửa sổ mặt tiền (tâm x, y; mặt tường ở z): khung nhô, kính ô chì thụt vào, đố chữ thập, bệ, cánh chớp mở */
export function casement(k: Kit, x: number, y: number, z: number, w: number, h: number, { shutter, flowers }: WindowOpt = {}) {
  const pane = new THREE.PlaneGeometry(w, h)
  const uv = pane.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * 4, uv.getY(i) * h * 4)
  k.add('glass', pane, '#ffffff', at(x, y, z + 0.02))
  const hw = w / 2
  const hh = h / 2
  for (const s of [-1, 1]) box(k, 'wood', TIMBER, x + s * (hw + 0.05) - 0.06, x + s * (hw + 0.05) + 0.06, y - hh, y + hh, z, z + 0.13)
  box(k, 'wood', TIMBER, x - hw - 0.17, x + hw + 0.17, y + hh, y + hh + 0.14, z, z + 0.16, 'x')
  box(k, 'wood', TIMBER, x - hw - 0.2, x + hw + 0.2, y - hh - 0.12, y - hh, z, z + 0.22, 'x')
  box(k, 'wood', TIMBER, x - 0.025, x + 0.025, y - hh, y + hh, z, z + 0.07)
  box(k, 'wood', TIMBER, x - hw, x + hw, y + h * 0.14, y + h * 0.14 + 0.05, z, z + 0.07, 'x')
  if (shutter)
    for (const s of [-1, 1]) {
      // cánh mở hờ, xoay quanh mép khung
      const leaf = at(x + s * (hw + 0.12 + w * 0.24), y, z + 0.12, 0, s * -0.22, 0)
      boxAt(k, 'wood', shutter, w * 0.46, h + 0.06, 0.045, leaf)
      for (const dy of [-0.3, 0.3]) boxAt(k, 'wood', TIMBER, w * 0.46, 0.08, 0.075, leaf.clone().multiply(at(0, dy * h, 0)), 'x')
    }
  if (flowers) {
    box(k, 'wood', PLANK, x - hw - 0.05, x + hw + 0.05, y - hh - 0.36, y - hh - 0.12, z + 0.02, z + 0.3, 'x')
    const n = Math.round(w / 0.17)
    for (let i = 0; i < n; i++) {
      const fx = x - hw + ((i + 0.5) * w) / n
      bit(k, i % 2 ? '#46702f' : '#577f38', fx, y - hh - 0.08, z + 0.17, 0.12, 0.8)
      bit(k, ['#d9434e', '#f1ead9', '#e8a33a'][i % 3], fx + 0.04, y - hh + 0.01, z + 0.22 + (i % 2) * 0.05, 0.05)
    }
  }
}

/** Cửa đi: khung đá đẽo có đá vòm, cánh ván đai sắt, tay nắm, hai bậc */
export function plankDoor(k: Kit, x: number, z: number, w: number, h: number, color = '#8a6040') {
  const hw = w / 2
  for (const s of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const e = i % 2 ? 0.36 : 0.25
      const x0 = x + s * hw
      dressed(k, Math.min(x0, x0 + s * e), Math.max(x0, x0 + s * e), (i * h) / 6 + 0.012, ((i + 1) * h) / 6 - 0.012, z, z + 0.14, i % 2 ? '#b3aa9a' : DRESSED)
    }
  const n = 7
  for (let i = 0; i < n; i++) {
    const a = ((i - (n - 1) / 2) / n) * 0.42
    const px = x + ((i - (n - 1) / 2) * (w + 0.55)) / n
    boxAt(k, 'plaster', i % 2 ? '#b3aa9a' : DRESSED, (w + 0.55) / n - 0.02, i === 3 ? 0.44 : 0.36, 0.16, at(px, h + 0.17, z + 0.08, 0, 0, -a))
  }
  const planks = Math.round(w / 0.24)
  for (let i = 0; i < planks; i++) box(k, 'wood', i % 2 ? color : '#7c5638', x - hw + (i * w) / planks + 0.008, x - hw + ((i + 1) * w) / planks - 0.008, 0.18, h, z - 0.02, z + 0.06)
  for (const y of [0.55, h - 0.5]) box(k, 'brass', C.iron, x - hw, x + hw, y, y + 0.09, z + 0.06, z + 0.09, 'x')
  k.add('brass', new THREE.TorusGeometry(0.09, 0.018, 5, 12), C.brass, at(x + hw - 0.24, 1.15, z + 0.11))
  dressed(k, x - hw - 0.35, x + hw + 0.35, 0, 0.18, z, z + 0.42)
  dressed(k, x - hw - 0.55, x + hw + 0.55, 0, 0.09, z + 0.42, z + 0.8, '#958c7d')
}

/** Ống khói: thân đá, gờ, hai ống gốm */
export function chimneyStack(k: Kit, x: number, z: number, y0: number, y1: number, w = 0.9) {
  const h = w / 2
  box(k, 'stone', C.stone, x - h, x + h, y0, y1, z - h * 0.8, z + h * 0.8)
  dressed(k, x - h - 0.1, x + h + 0.1, y1, y1 + 0.14, z - h * 0.8 - 0.1, z + h * 0.8 + 0.1)
  dressed(k, x - h - 0.03, x + h + 0.03, y1 + 0.14, y1 + 0.26, z - h * 0.8 - 0.03, z + h * 0.8 + 0.03, '#8d8475')
  for (const s of [-1, 1]) cyl(k, 'paint', '#8b5a44', x + s * w * 0.22, y1 + 0.26, z, 0.13, 0.42, 9, 0.1)
}

/** Đèn lồng treo (tâm x, y, z): nắp chóp, bốn thanh, lõi lửa */
export function lantern(k: Kit, x: number, y: number, z: number, s = 1) {
  box(k, 'fire', C.fire, x - 0.07 * s, x + 0.07 * s, y - 0.13 * s, y + 0.12 * s, z - 0.07 * s, z + 0.07 * s)
  for (const a of [-1, 1]) for (const b of [-1, 1]) box(k, 'brass', C.iron, x + a * 0.1 * s - 0.012, x + a * 0.1 * s + 0.012, y - 0.16 * s, y + 0.15 * s, z + b * 0.1 * s - 0.012, z + b * 0.1 * s + 0.012)
  box(k, 'brass', C.iron, x - 0.13 * s, x + 0.13 * s, y - 0.19 * s, y - 0.15 * s, z - 0.13 * s, z + 0.13 * s)
  k.add('brass', new THREE.ConeGeometry(0.2 * s, 0.17 * s, 4), C.iron, at(x, y + 0.23 * s, z, 0, Math.PI / 4, 0))
  k.add('brass', new THREE.TorusGeometry(0.045 * s, 0.01, 4, 8), C.iron, at(x, y + 0.35 * s, z))
}

/** Tay đỡ sắt uốn chìa ra +z từ mặt tường */
export function ironBracket(k: Kit, x: number, y: number, z: number, len: number) {
  box(k, 'brass', C.iron, x - 0.02, x + 0.02, y, y + 0.04, z, z + len)
  k.add('brass', tubeBetween({ x, y: y - 0.42, z }, { x, y, z: z + len * 0.55 }, 0.016, 5), C.iron)
}

const BARREL: [number, number][] = [[0, 0], [0.27, 0], [0.33, 0.2], [0.345, 0.42], [0.33, 0.64], [0.27, 0.84], [0.25, 0.84], [0.25, 0.79], [0, 0.79]]
export function barrel(k: Kit, x: number, y: number, z: number, s = 1) {
  lathe(k, 'wood', '#a87c52', x, y, z, BARREL.map(([r, h]) => [r * s, h * s]), 14, 1)
  for (const h of [0.13, 0.31, 0.53, 0.7]) {
    const r = (0.29 + 0.055 * Math.sin((h / 0.84) * Math.PI)) * s + 0.008
    k.add('brass', new THREE.CylinderGeometry(r, r, 0.045 * s, 14, 1, true), C.iron, at(x, y + h * s, z))
  }
}

/** Thùng gỗ có nẹp viền */
export function crate(k: Kit, x: number, y: number, z: number, s: number, rot = 0) {
  const m = at(x, y + s / 2, z, 0, rot, 0)
  const put = (w: number, h: number, d: number, px: number, py: number, pz: number, c: string, g: 'x' | 'y' = 'y') => boxAt(k, 'wood', c, w, h, d, m.clone().multiply(at(px, py, pz)), g)
  put(s * 0.95, s * 0.95, s * 0.95, 0, 0, 0, PLANK)
  const e = s / 2 - 0.035
  for (const f of [-1, 1]) {
    for (const g of [-1, 1]) {
      put(s, 0.07, 0.03, 0, f * e, g * (s / 2), '#8d6b48', 'x')
      put(0.03, 0.07, s, g * (s / 2), f * e, 0, '#8d6b48', 'x')
      put(0.07, s, 0.03, f * e, 0, g * (s / 2), '#8d6b48')
      put(0.03, s, 0.07, g * (s / 2), 0, f * e, '#8d6b48')
    }
  }
}

/** Bao vải buộc miệng */
export function sack(k: Kit, x: number, y: number, z: number, s = 1, color = '#c2a878') {
  lathe(k, 'cloth', color, x, y, z, ([[0, 0], [0.24, 0.01], [0.3, 0.14], [0.27, 0.36], [0.15, 0.52], [0.06, 0.57], [0.11, 0.66], [0, 0.63]] as [number, number][]).map(([r, h]) => [r * s, h * s]), 9)
}

/** Giỏ / khay hàng đựng quả tròn */
export function basket(k: Kit, x: number, y: number, z: number, r: number, goods: string[], rand: () => number) {
  lathe(k, 'wood', '#c79d63', x, y, z, [[r * 0.72, 0], [r, r * 0.7], [r * 0.93, r * 0.7], [r * 0.7, r * 0.2]], 12, 0.6)
  const n = 9
  for (let i = 0; i < n; i++) {
    const a = i * 2.4
    const d = r * 0.78 * Math.sqrt(i / n)
    bit(k, goods[Math.floor(rand() * goods.length)], x + Math.cos(a) * d, y + r * 0.72 + (1 - d / r) * r * 0.25, z + Math.sin(a) * d, r * 0.26)
  }
}

/** Đất trồng + bụi lá thấp trong chậu tròn */
export function planter(k: Kit, x: number, z: number, bloom: string) {
  lathe(k, 'plaster', '#b98a68', x, 0, z, [[0.2, 0], [0.3, 0.36], [0.34, 0.38], [0.34, 0.45], [0.28, 0.45], [0.26, 0.38], [0, 0.38]], 12)
  cyl(k, 'paint', SOIL, x, 0.38, z, 0.26, 0.02, 10)
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05
    bit(k, i % 2 ? '#3f6a2e' : '#537d38', x + Math.cos(a) * 0.15, 0.55 + (i % 3) * 0.05, z + Math.sin(a) * 0.15, 0.15, 0.95)
    bit(k, bloom, x + Math.cos(a + 0.5) * 0.2, 0.68 + (i % 2) * 0.07, z + Math.sin(a + 0.5) * 0.2, 0.045)
  }
}
