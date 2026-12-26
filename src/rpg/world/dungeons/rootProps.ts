import * as THREE from 'three'
import { blob, limb } from './rootKit'
import { boxUv, merge, paint } from './caveModels'

/* Hình đồ vật Hầm Rễ Mục (màu theo đỉnh, dựng một lần): rễ leo vách, rễ quật, đuốc, van nhựa, ổ bào tử, vòng gỗ, mầm sáng. */

const flat = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g)
const wood = (g: THREE.BufferGeometry, size = 1.1) => {
  const f = flat(g)
  for (const k of Object.keys(f.attributes)) if (!['position', 'normal'].includes(k)) f.deleteAttribute(k)
  return boxUv(f, size)
}

/** Chùm rễ leo vách cao ~6.4 m, lưng dựa về −z, ngọn ngả vào trong phòng (+z) */
export const WALL_ROOT = merge([
  wood(limb([[0, -0.3, 0.75], [0.1, 0.5, 0.1], [-0.15, 2.2, -0.15], [0.25, 4.2, 0], [0, 6.2, 1.3]], 0.46, 0.17, 16, 8)),
  wood(limb([[0.5, -0.3, 0.6], [0.35, 0.8, 0.05], [0.5, 2.6, -0.1], [0.05, 4.3, 0.12], [-0.4, 6, 1]], 0.27, 0.1, 14, 7)),
  wood(limb([[-0.6, -0.3, 0.9], [-0.3, 0.45, 0.2], [-0.5, 1.7, -0.05], [-0.2, 3, 0.1]], 0.24, 0.07, 10, 6)),
])
/** Rễ con rủ từ trần: dài 1 theo +y (đặt ngược) */
export const ROOTLET = wood(limb([[0, 0, 0], [0.12, 0.3, 0.05], [-0.08, 0.65, 0.1], [0.05, 1, 0]], 0.42, 0.06, 7, 5), 0.6)
/** Chấn song rễ của cửa (cao 1) */
export const ROOT_BAR = wood(limb([[0, 0, 0], [0.13, 0.3, 0.06], [-0.1, 0.65, -0.05], [0.04, 1, 0.05]], 0.27, 0.13, 9, 7), 0.9)
/** Rễ quật: móng cong nhọn cao ~2, cả chùm bốn cái */
export const LASH_ROOT = merge([
  wood(limb([[0, -0.4, 0], [0.12, 0.6, 0.1], [0, 1.4, 0.3], [-0.05, 1.95, 0.75]], 0.3, 0.03, 12, 7)),
  ...[0.9, 2.9, 4.6].map((a) => wood(limb([[Math.sin(a) * 0.45, -0.3, Math.cos(a) * 0.45], [Math.sin(a) * 0.6, 0.45, Math.cos(a) * 0.6], [Math.sin(a) * 0.35, 1.05, Math.cos(a) * 0.35]], 0.17, 0.02, 8, 6))),
])
/** Cột rễ xoắn chắc nịch, cao 5.6 */
export const POST = merge(
  Array.from({ length: 6 }, (_, i) => {
    const a = i * 1.047
    const at = (k: number, r: number, y: number): [number, number, number] => [Math.sin(a + k) * r, y, Math.cos(a + k) * r]
    return wood(limb([at(0, 1.3, -0.3), at(0.2, 0.72, 0.7), at(0.9, 0.5, 2.4), at(1.7, 0.58, 4), at(2.2, 1.1, 5.7)], 0.42, 0.26, 14, 7))
  }),
)

const cyl = (r0: number, r1: number, h: number, seg = 12) => new THREE.CylinderGeometry(r0, r1, h, seg)
const strip = (g: THREE.BufferGeometry) => {
  for (const k of ['uv', 'uv1']) g.deleteAttribute(k)
  return g
}
const tint = (g: THREE.BufferGeometry, c: string, f?: (x: number, y: number, z: number) => number) => strip(paint(g, c, f))

/** Đuốc cắm vách: giá sắt, cán gỗ, đầu quấn vải; ngả về +z */
export const TORCH = merge([
  tint(cyl(0.045, 0.035, 0.75, 8).rotateX(0.45).translate(0, 1.7, 0.02), '#6b4a2a'),
  tint(cyl(0.085, 0.06, 0.2, 10).rotateX(0.45).translate(0, 2.05, 0.19), '#3a2c20'),
  tint(new THREE.TorusGeometry(0.08, 0.02, 6, 14).rotateX(Math.PI / 2 + 0.45).translate(0, 1.6, -0.03), '#5a5a60'),
  tint(new THREE.BoxGeometry(0.07, 0.34, 0.05).translate(0, 1.55, -0.2), '#4c4c52'),
  tint(new THREE.BoxGeometry(0.05, 0.05, 0.2).translate(0, 1.58, -0.12), '#4c4c52'),
])
/** Ngọn lửa hai lớp, gốc ở y = 0, cao ~0.55 */
export const FIRE = (() => {
  // giọt lửa: bầu ở dưới, thót dần và hơi xoắn lên ngọn; ngọn tối dần nên tan vào nền (cộng màu)
  const layer = (r: number, h: number, c: string, lean: number) => {
    const pts = [[0.35, 0], [0.85, 0.12], [1, 0.26], [0.82, 0.46], [0.46, 0.68], [0.18, 0.87], [0.01, 1]].map(([x, y]) => new THREE.Vector2(x * r, y * h))
    const g = new THREE.LatheGeometry(pts, 10)
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + Math.sin((p.getY(i) / h) * 3) * lean)
    return tint(g, c, (_x, y) => 0.85 * (1 - y / h) ** 0.8 + 0.05)
  }
  return merge([layer(0.13, 0.46, '#ff6a1a', 0.03), layer(0.08, 0.3, '#ffc04a', -0.02), layer(0.045, 0.18, '#fff0b0', 0.01)])
})()

/** Van nhựa: gốc rễ phình, ống gỗ nhỏ nhựa vàng */
export const VALVE_BASE = merge([
  tint(blob(0.55, 0.5, 0.42, 0.18, 2).translate(0, 0.35, 0), '#5a4128', (_x, y) => 0.6 + y * 0.6),
  tint(cyl(0.11, 0.13, 0.5).rotateX(Math.PI / 2).translate(0, 0.72, 0.36), '#7a5a36'),
  tint(limb([[0.3, 0.3, 0.1], [0.62, 0.7, 0], [0.55, 1.5, -0.3]], 0.16, 0.1, 10, 7), '#4d3722'),
  tint(limb([[-0.3, 0.3, 0.1], [-0.6, 0.5, 0.1], [-0.8, -0.05, 0.3]], 0.15, 0.06, 8, 7), '#4d3722'),
])
/** Tay van: vành gỗ ba nan, quay quanh trục z tại gốc */
export const VALVE_WHEEL = merge([
  tint(new THREE.TorusGeometry(0.34, 0.045, 8, 24), '#a57a44'),
  tint(new THREE.SphereGeometry(0.08, 10, 8), '#d8b14a'),
  ...[0, 1.047, 2.094].map((a) => tint(cyl(0.028, 0.028, 0.66, 7).rotateZ(a), '#8a6236')),
])
/** Giọt / dòng nhựa vàng chảy khi van mở */
export const SAP = merge([tint(cyl(0.06, 0.09, 0.62, 9).translate(0, 0.36, 0.66), '#ffc24a'), tint(new THREE.CircleGeometry(0.62, 20).rotateX(-Math.PI / 2).translate(0, 0.05, 0.85), '#f2a92e')])

/** Ổ bào tử: bướu nấm phồng nhiều lỗ thở */
export const NEST = merge([
  tint(blob(0.75, 0.6, 0.7, 0.22, 3).translate(0, 0.4, 0), '#8a7a32', (x, y, z) => 0.5 + y * 0.6 + Math.sin(x * 9 + z * 7) * 0.12),
  ...[[0.35, 0.8, 0.3, 0.3], [-0.42, 0.7, 0.12, 0.26], [0.05, 0.95, -0.25, 0.32], [-0.1, 0.62, 0.55, 0.22], [0.6, 0.45, -0.15, 0.24]].flatMap(([x, y, z, r], i) => [
    tint(blob(r, r * 0.9, r, 0.12, 2, i).translate(x, y, z), '#c2a83e', (_a, b) => 0.55 + (b - y + r) * 0.9),
    tint(cyl(r * 0.28, r * 0.36, 0.08, 9).translate(x, y + r * 0.88, z), '#4a3d18'),
  ]),
])
/** Hạt sáng: hạt dẻ to bọc vầng nhựa */
export const SEED = merge([
  tint(blob(0.2, 0.25, 0.2, 0.03, 2), '#ffd76a', (_x, y) => 0.7 + y * 1.6),
  tint(new THREE.SphereGeometry(0.215, 14, 6, 0, Math.PI * 2, 0, 1.2).scale(1, 1, 1).translate(0, 0.06, 0), '#8a5a2c'),
  tint(cyl(0.02, 0.03, 0.12, 6).translate(0, 0.32, 0), '#5c3b1c'),
])

/** Một vòng gỗ của câu đố: mặt cắt vuông, vân đồng tâm; lá khảm riêng để tô sáng */
const ring = (r0: number, r1: number, h: number, c: string) => {
  const pts = [[r0, 0], [r0, h], [r0 + 0.04, h + 0.02], [r1 - 0.04, h + 0.02], [r1, h], [r1, 0]].map(([x, y]) => new THREE.Vector2(x, y))
  const g = tint(new THREE.LatheGeometry(pts.reverse(), 60), c, (x, _y, z) => 0.78 + Math.sin(Math.hypot(x, z) * 42) * 0.13 + Math.sin(Math.atan2(x, z) * 23) * 0.05)
  // sáu khấc quanh vành để thấy nấc xoay
  const notch = Array.from({ length: 6 }, (_, i) => tint(new THREE.BoxGeometry(0.05, 0.03, (r1 - r0) * 0.7).translate(0, h + 0.02, (r0 + r1) / 2).rotateY((i * Math.PI) / 3 + Math.PI / 6), '#2e2014'))
  return merge([g, ...notch])
}
const leaf = (r0: number, r1: number, h: number) => {
  const l = r1 - r0
  const sh = new THREE.Shape()
  sh.moveTo(0, -l * 0.42)
  sh.quadraticCurveTo(l * 0.42, 0, 0, l * 0.46)
  sh.quadraticCurveTo(-l * 0.42, 0, 0, -l * 0.42)
  return strip(new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: false, curveSegments: 8 }).rotateX(-Math.PI / 2).translate(0, h + 0.02, (r0 + r1) / 2))
}
const SIZES = [[2.45, 3.3, 0.1], [1.55, 2.4, 0.16], [0.65, 1.5, 0.22]] as const
export const RINGS = SIZES.map(([a, b, h], i) => ring(a, b, h, ['#8a6238', '#a57a48', '#79522d'][i]))
export const LEAVES = SIZES.map(([a, b, h]) => leaf(a, b, h))
/** Tâm mâm và vạch mốc (hướng +z) ngoài vành */
export const RING_HUB = merge([
  tint(cyl(0.6, 0.62, 0.26, 28).translate(0, 0.13, 0), '#5a4026'),
  tint(new THREE.ConeGeometry(0.22, 0.5, 3).rotateX(-Math.PI / 2).scale(1, 0.3, 1).translate(0, 0.08, 3.72), '#ffd76a'),
])
/** Trụ xoay cao ~1.1 với núm trên đỉnh (núm tô màu theo instance) */
export const TURN_POST = merge([
  tint(cyl(0.14, 0.24, 0.95, 10).translate(0, 0.47, 0), '#7a5a3a'),
  tint(new THREE.TorusGeometry(0.17, 0.035, 7, 16).rotateX(Math.PI / 2).translate(0, 0.86, 0), '#b8945a'),
  tint(new THREE.BoxGeometry(0.62, 0.09, 0.1).translate(0, 1.0, 0), '#a57a48'),
])
export const KNOB = strip(new THREE.IcosahedronGeometry(0.15, 2).translate(0, 1.18, 0))

/** Mầm sáng: hai lá mầm to, thân cong, búp vàng; bồn đất */
export const SPROUT = merge([
  tint(blob(0.75, 0.22, 0.75, 0.15, 2).translate(0, 0.02, 0), '#4a3522'),
  tint(limb([[0, 0.1, 0], [0.08, 0.5, 0.05], [-0.03, 0.95, 0], [0.02, 1.3, 0]], 0.1, 0.05, 10, 8), '#9ccf5a'),
  ...[1, -1].map((s) => tint(new THREE.SphereGeometry(0.42, 14, 8).scale(1, 0.12, 0.55).translate(s * 0.42, 0, 0).rotateZ(s * 0.45).translate(0, 0.98, 0), '#a9dc62', (x) => 0.75 + Math.abs(x) * 0.5)),
  tint(blob(0.15, 0.2, 0.15, 0.05, 2).translate(0.02, 1.42, 0), '#ffe98a'),
])
