import * as THREE from 'three'
import { HUES } from './denGoals'
import { AXE_PARTS } from './denMonsters'
import { blob, build, limb, part } from './rootKit'
import { boulderGeometry, boxUv, merge, paint } from './caveModels'

/* Đồ vật của tổ goblin (dựng một lần): cọc chống vách, đuốc cắm đất, lều da, đống phế liệu, chông, rào, nồi, thùng thuốc, lồng. */

type G = THREE.BufferGeometry
type Shade = (x: number, y: number, z: number) => number
const strip = (g: G) => {
  for (const k of ['uv', 'uv1']) g.deleteAttribute(k)
  return g
}
const tint = (g: G, c: string, f?: Shade) => strip(paint(g, c, f))
const cyl = (r0: number, r1: number, h: number, seg = 10) => new THREE.CylinderGeometry(r0, r1, h, seg)
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
const wood = (g: G) => {
  const f = g.index ? g.toNonIndexed() : g
  for (const k of Object.keys(f.attributes)) if (!['position', 'normal'].includes(k)) f.deleteAttribute(k)
  return boxUv(f, 1.1)
}
const grain: Shade = (x, y, z) => 0.8 + Math.sin(y * 9 + x * 31 + z * 27) * 0.12

/** Vách chống: bốn cọc vót nhọn dựng sát đá, hai xà ngang; lưng ở −z, ngả vào phòng (+z) */
export const SHORING = merge([
  ...[-0.95, -0.32, 0.34, 0.98].map((x, i) => {
    const h = 4.6 + ((i * 7) % 4) * 0.4
    return wood(cyl(0.17, 0.2, h, 8).translate(0, h / 2 - 0.3, 0).rotateX(0.05).rotateZ((i - 1.5) * 0.03).translate(x, 0, 0.35))
  }),
  ...[-0.95, -0.32, 0.34, 0.98].map((x, i) => wood(new THREE.ConeGeometry(0.17, 0.55, 8).translate(0, 4.6 + ((i * 7) % 4) * 0.4 - 0.05, 0).rotateX(0.05).rotateZ((i - 1.5) * 0.03).translate(x, 0, 0.35))),
  ...[1.1, 3.2].map((y, i) => wood(cyl(0.1, 0.12, 2.7, 7).rotateZ(Math.PI / 2 + (i ? 0.05 : -0.06)).translate(0, y, 0.6))),
])
/** Cọc nhọn của cổng chặn (cao 1) */
export const STAKE_BAR = merge([wood(cyl(0.17, 0.2, 0.86, 7).translate(0, 0.43, 0)), wood(new THREE.ConeGeometry(0.17, 0.16, 7).translate(0, 0.94, 0))])

/** Đuốc cắm đất cao ~1.9; ngọn lửa vẽ riêng */
export const GROUND_TORCH = merge([
  tint(cyl(0.05, 0.065, 1.75, 7).translate(0, 0.85, 0), '#5a3f26', grain),
  tint(cyl(0.1, 0.06, 0.24, 9).translate(0, 1.75, 0), '#3a2c20'),
  ...[1.65, 1.8].map((y) => tint(new THREE.TorusGeometry(0.09, 0.016, 5, 12).rotateX(Math.PI / 2).translate(0, y, 0), '#7d8086')),
  ...[0.4, 2.5, 4.6].map((a) => tint(boulderGeometry(3, 1).scale(0.17, 0.13, 0.17).translate(Math.sin(a) * 0.17, 0.04, Math.cos(a) * 0.17), '#77736a')),
])

/** Lều da thấp dựa vách: khung cọc chéo, tấm da vá, giường rơm; cửa quay về +z */
export const HIDE_TENT = (() => {
  const sheet = (s: number) => {
    const g = new THREE.PlaneGeometry(1.5, 1.75, 6, 6)
    const p = g.getAttribute('position')
    // da chùng xuống giữa hai cọc
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / 1.5 + 0.5) * Math.PI) * -0.09 + Math.sin(p.getY(i) * 7 + p.getX(i) * 5) * 0.02)
    g.computeVertexNormals()
    return g.rotateY((s * Math.PI) / 2).rotateZ(s * 0.62).translate(s * 0.5, 0.72, 0)
  }
  return merge([
    ...[-1, 1].map((s) => tint(sheet(s), s > 0 ? '#9a7448' : '#8a6540', (x, y, z) => 0.72 + (Math.sin(y * 6 + z * 9) > 0.55 ? -0.2 : 0) + x * s * 0.05 + y * 0.12)),
    ...[-0.74, 0.74].flatMap((z) => [-1, 1].map((s) => tint(limb([[s * 1.05, 0, z], [s * 0.45, 0.85, z], [-s * 0.16, 1.7, z]], 0.045, 0.035, 5, 6), '#5a3f26'))),
    tint(cyl(0.04, 0.04, 1.75, 6).rotateX(Math.PI / 2).translate(0, 1.47, 0), '#5a3f26'),
    tint(blob(0.5, 0.1, 0.52, 0.2, 2).translate(0, 0.05, -0.12), '#8a7444', (x, _y, z) => 0.75 + Math.sin(x * 50 + z * 37) * 0.2),
  ])
})()

/** Đống phế liệu: bánh xe gãy, nồi thủng, ván, xương */
export const SCRAP = merge([
  tint(new THREE.TorusGeometry(0.42, 0.055, 7, 20, 5).rotateX(1.2).translate(-0.25, 0.32, 0), '#6e4e30', grain),
  ...[0, 1.05, 2.1].map((a) => tint(cyl(0.025, 0.03, 0.8, 6).rotateZ(a).rotateX(1.2).translate(-0.25, 0.32, 0), '#5c4026')),
  tint(new THREE.SphereGeometry(0.24, 12, 7, 0, Math.PI * 2, 1.2, 1.6).rotateZ(0.7).translate(0.42, 0.24, 0.12), '#4c4a4a'),
  ...[[0.1, 0.1, 0.35, 0.4], [0.3, 0.2, -0.25, -0.7], [-0.4, 0.12, 0.35, 1.2]].map(([x, y, z, r], i) => tint(box(0.9, 0.05, 0.17).rotateY(r).rotateX(0.18 * (i - 1)).translate(x, y, z), ['#8a6238', '#6b4a2c', '#7a5a38'][i], grain)),
  tint(box(0.36, 0.3, 0.03).rotateX(-0.5).rotateY(0.6).translate(0.05, 0.36, -0.2), '#8a5a3c'),
  tint(limb([[0.35, 0.06, 0.45], [0.5, 0.09, 0.5], [0.66, 0.05, 0.44]], 0.03, 0.03, 5, 6, 0), '#e2d8bc'),
  tint(blob(0.12, 0.1, 0.14, 0.1, 2).translate(-0.05, 0.12, 0.52), '#e6dcc0'),
  tint(cyl(0.015, 0.015, 1.1, 5).rotateZ(0.5).rotateY(0.8).translate(0.1, 0.5, 0.05), '#8f939a'),
])

/** Tấm bẫy: khung gỗ chìm trong đất có lỗ, và bộ chông sắt trồi lên */
export const TRAP_PLATE = merge([
  ...[-0.72, -0.36, 0, 0.36, 0.72].map((x, i) => tint(box(0.3, 0.05, 1.9 - Math.abs(x) * 0.7).translate(x, 0.02, 0), i % 2 ? '#5a4028' : '#6b4c30', grain)),
  ...[-0.62, 0.62].map((z) => tint(box(1.72, 0.03, 0.09).translate(0, 0.055, z), '#6d6f74')),
])
const SPOTS: [number, number][] = [[0, 0], [0.5, 0.2], [-0.5, -0.15], [0.2, -0.55], [-0.2, 0.55], [0.6, -0.4], [-0.62, 0.42], [0.35, 0.68], [-0.35, -0.68]]
export const TRAP_SPIKES = merge(SPOTS.flatMap(([x, z], i) => [tint(new THREE.ConeGeometry(0.055, 0.85 + (i % 3) * 0.1, 7).translate(x, 0.42, z), '#b4b8be', (_x, y) => 0.55 + y * 0.7), tint(cyl(0.055, 0.055, 0.1, 7).translate(x, 0.02, z), '#6a3a28')]))

/** Rào gỗ rộng ~3.2: cọc nhọn bắt chéo, ván ngang */
export const BARRICADE = merge([
  ...[-1.35, -0.68, 0, 0.68, 1.35].flatMap((x, i) => {
    const lean = i % 2 ? 0.22 : -0.22
    return [tint(cyl(0.085, 0.1, 1.45, 7).translate(0, 0.72, 0).rotateX(lean).translate(x, 0, -lean * 0.8), '#6e4c2e', grain), tint(new THREE.ConeGeometry(0.085, 0.24, 7).translate(0, 1.56, 0).rotateX(lean).translate(x, 0, -lean * 0.8), '#a5835a')]
  }),
  ...[0.45, 0.95].map((y, i) => tint(box(3.2, 0.2, 0.08).rotateZ(i ? 0.03 : -0.03).translate(0, y, 0.02), i ? '#7e5a36' : '#8a6640', grain)),
  tint(box(1, 0.55, 0.05).rotateZ(0.08).translate(-0.5, 0.7, 0.1), '#6f7278', grain),
])

/** Thùng thuốc nổ: đai sắt, dây ngòi, dấu sọ đỏ */
export const KEG = merge([
  tint(new THREE.LatheGeometry([[0, 0], [0.3, 0], [0.38, 0.25], [0.4, 0.45], [0.38, 0.65], [0.3, 0.9], [0, 0.9]].map(([x, y]) => new THREE.Vector2(x, y)), 16), '#8a4a2c', (x, y, z) => 0.78 + Math.sin(Math.atan2(x, z) * 12) * 0.14 + y * 0.1),
  ...[0.16, 0.72].map((y) => tint(new THREE.TorusGeometry(0.372, 0.025, 6, 22).rotateX(Math.PI / 2).translate(0, y, 0), '#55575c')),
  ...[0, 2.09, 4.19].map((a) => tint(new THREE.CircleGeometry(0.13, 14).rotateY(a).translate(Math.sin(a) * 0.412, 0.45, Math.cos(a) * 0.412), '#e8c23a')),
  tint(limb([[0, 0.88, 0], [0.05, 1.02, 0.03], [0.14, 1.08, 0]], 0.018, 0.013, 6, 5, 0), '#e2d3a8'),
])
export const AXE_GEO = build(AXE_PARTS())
export const BOMB_GEO = merge([tint(new THREE.SphereGeometry(0.16, 14, 10), '#3a3f4a'), tint(cyl(0.05, 0.06, 0.08, 8).translate(0, 0.17, 0), '#8f939a'), tint(new THREE.SphereGeometry(0.035, 7, 5).translate(0.03, 0.25, 0), '#ffd23a')])

/** Thùng tiếp tế đóng đai, nắp hé */
export const CRATE = merge([
  tint(box(1, 0.72, 0.76).translate(0, 0.38, 0), '#94703f', (x, y, z) => 0.72 + Math.sin(y * 26) * 0.14 + Math.sin(x * 40 + z * 33) * 0.06),
  ...[-0.42, 0.42].map((x) => tint(box(0.1, 0.78, 0.82).translate(x, 0.39, 0), '#5c4026')),
  tint(box(1.06, 0.06, 0.82).rotateZ(0.05).translate(0, 0.79, 0), '#a88250', grain),
  tint(box(0.34, 0.22, 0.02).translate(0, 0.42, 0.392), '#e8dcc0'),
  tint(new THREE.OctahedronGeometry(0.07).scale(1, 1, 0.2).translate(0, 0.42, 0.405), '#b5432c'),
])

/** Lồng giam: đế, mái và song gỗ; cánh cửa riêng, bản lề ở x = −0.6 */
export const CAGE = merge([
  tint(box(1.9, 0.14, 1.7).translate(0, 0.07, 0), '#5c4026', grain),
  tint(box(1.95, 0.14, 1.75).translate(0, 2.2, 0), '#5c4026', grain),
  ...[-0.88, 0.88].flatMap((x) => [-0.78, 0.78].map((z) => tint(cyl(0.075, 0.085, 2.1, 7).translate(x, 1.12, z), '#6e4c2e', grain))),
  ...[-0.52, -0.17, 0.17, 0.52].flatMap((k) => [tint(cyl(0.035, 0.04, 2.05, 6).translate(k * 1.05, 1.12, -0.78), '#7a5836'), ...[-0.88, 0.88].map((x) => tint(cyl(0.035, 0.04, 2.05, 6).translate(x, 1.12, k), '#7a5836'))]),
])
export const CAGE_DOOR = merge([
  ...[0.06, 0.34, 0.62, 0.9, 1.16].map((x) => tint(cyl(0.035, 0.04, 1.95, 6).translate(x, 1.1, 0), '#7a5836')),
  ...[0.4, 1.8].map((y) => tint(box(1.24, 0.09, 0.07).translate(0.62, y, 0), '#5c4026')),
  tint(box(0.16, 0.2, 0.09).translate(1.08, 1.12, 0.05), '#8f939a'),
])
/** Dân làng: áo vải, tóc nâu, hai tay vẫy (khớp quay theo iAnim như quái) */
export const VILLAGER = build([
  part(new THREE.LatheGeometry([[0.27, 0.3], [0.2, 0.7], [0.17, 1.0], [0.2, 1.25], [0.08, 1.38]].map(([x, y]) => new THREE.Vector2(x, y)), 14), '#7a90a8', undefined, (x, y, z) => 0.72 + Math.sin(Math.atan2(x, z) * 8) * 0.08 + y * 0.18),
  part(new THREE.TorusGeometry(0.2, 0.025, 6, 16).rotateX(Math.PI / 2).translate(0, 0.86, 0), '#5a3d26'),
  part(blob(0.13, 0.155, 0.135, 0.02, 3).translate(0, 1.53, 0.01), '#e2b48c'),
  part(new THREE.SphereGeometry(0.152, 14, 9, 0, Math.PI * 2, 0, 1.75).rotateX(-0.55).translate(0, 1.565, -0.012), '#6a4426'),
  ...([-1, 1] as const).flatMap((s) => [
    part(new THREE.SphereGeometry(0.016, 6, 5).translate(s * 0.048, 1.54, 0.138), '#22160e'),
    part(limb([[s * 0.17, 1.24, 0], [s * 0.27, 1.05, 0.05], [s * 0.25, 0.85, 0.14]], 0.06, 0.04, 8, 7, 0.03), '#6d839a', { y: 1.24, walk: s * 0.5, hit: -2.3 }),
    part(blob(0.045, 0.05, 0.045, 0.02, 1).translate(s * 0.25, 0.82, 0.155), '#e2b48c', { y: 1.24, walk: s * 0.5, hit: -2.3 }),
    part(limb([[s * 0.09, 0.45, 0], [s * 0.1, 0.2, 0.02], [s * 0.1, 0.05, 0.03]], 0.075, 0.06, 6, 7, 0.03), '#4e4034', { y: 0.5, walk: s * 0.7 }),
  ]),
])

/** Vạc sôi: vạc gang trên kiềng, củi dưới đáy; mặt nước vẽ riêng */
export const CAULDRON = merge([
  tint(new THREE.LatheGeometry([[0.05, 0.35], [0.7, 0.42], [1.08, 0.75], [1.15, 1.15], [1.02, 1.42], [1.14, 1.5], [1.1, 1.56], [0.96, 1.46], [0.98, 1.2]].map(([x, y]) => new THREE.Vector2(x, y)), 26), '#3c3a3c', (x, y, z) => 0.75 + Math.sin(x * 9 + z * 11 + y * 7) * 0.12),
  ...[0.3, 2.4, 4.5].map((a) => tint(limb([[Math.sin(a) * 0.8, 0.7, Math.cos(a) * 0.8], [Math.sin(a) * 1.05, 0.3, Math.cos(a) * 1.05], [Math.sin(a) * 1.0, -0.05, Math.cos(a) * 1.0]], 0.1, 0.075, 6, 7), '#2e2c2e')),
  ...[-1, 1].map((s) => tint(new THREE.TorusGeometry(0.17, 0.035, 6, 14).rotateY(Math.PI / 2).translate(s * 1.17, 1.2, 0), '#6d6f74')),
  ...Array.from({ length: 7 }, (_, i) => tint(cyl(0.07, 0.085, 1.2, 7).rotateZ(1.45).rotateY(i * 0.9).translate(0, 0.1, 0), i % 2 ? '#2c1d14' : '#4a3020')),
  // muôi gỗ gác miệng vạc
  tint(cyl(0.03, 0.035, 1.7, 7).rotateZ(-0.75).translate(0.5, 1.75, 0.2), '#8a6640'),
])

/** Bảng da vẽ thứ tự vòng bùa: khung cọc, tấm da; ba dấu màu vẽ riêng theo lượt */
export const HEX_BOARD = merge([
  ...[-0.95, 0.95].map((x) => tint(cyl(0.065, 0.08, 2.4, 7).translate(x, 1.2, 0), '#5a3f26', grain)),
  ...[0.75, 2.1].map((y) => tint(cyl(0.045, 0.045, 2.2, 6).rotateZ(Math.PI / 2).translate(0, y, 0), '#6b4a2c')),
  tint(new THREE.PlaneGeometry(1.75, 1.2, 8, 5).translate(0, 1.43, 0.03), '#d8bf92', (x, y) => 0.8 + Math.sin(x * 5 + y * 8) * 0.1),
  tint(new THREE.PlaneGeometry(1.75, 1.2).rotateY(Math.PI).translate(0, 1.43, -0.02), '#9a7a50'),
  ...[-0.29, 0.29].map((x) => tint(new THREE.ConeGeometry(0.05, 0.13, 3).rotateZ(-Math.PI / 2).scale(1, 1, 0.1).translate(x, 1.45, 0.045), '#4a3020')),
])
/** Ba dấu: tròn, vuông, tam giác (đi với màu trong HUES), nằm trong mặt phẳng xy */
export const SIGNS = [new THREE.CircleGeometry(0.17, 24), new THREE.PlaneGeometry(0.3, 0.3), new THREE.CircleGeometry(0.21, 3).rotateZ(Math.PI / 2)].map((g, i) => tint(g, HUES[i].color))

/** Ngai: lưng ghế ghép ván và sừng, trải da đỏ */
export const THRONE = merge([
  tint(box(1.7, 0.5, 1.2).translate(0, 0.45, 0), '#5c4026', grain),
  tint(box(1.5, 0.08, 1.05).translate(0, 0.73, 0.03), '#8a2f24'),
  ...[-0.6, -0.2, 0.2, 0.6].map((x, i) => tint(box(0.36, 2.2 - Math.abs(x) * 0.7, 0.14).rotateX(-0.1).translate(x, 1.7 - Math.abs(x) * 0.3, -0.5), i % 2 ? '#6e4c2e' : '#7e5a36', grain)),
  ...[-1, 1].flatMap((s) => [
    tint(box(0.22, 0.55, 1.1).translate(s * 0.85, 0.95, 0), '#4e3622', grain),
    tint(limb([[s * 0.7, 2.3, -0.55], [s * 1.25, 2.75, -0.5], [s * 1.2, 3.45, -0.3]], 0.15, 0.02, 12, 8), '#d8cba4'),
    tint(blob(0.15, 0.14, 0.17, 0.08, 2).translate(s * 0.85, 1.32, 0.45), '#e6dcc0'),
  ]),
  tint(boulderGeometry(7, 2).scale(0.42, 0.42, 0.36).translate(0, 2.75, -0.5), '#ddd2b4'),
])
