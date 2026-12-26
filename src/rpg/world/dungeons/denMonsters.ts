import * as THREE from 'three'
import { boulderGeometry } from './caveModels'
import { blob, build, limb, part, type Hinge } from './rootKit'

/*
 * Hình goblin: một bộ thân chung (chân, mình, đầu, tai, mũi) rồi mặc đồ khác nhau. Mặt quay về +z, chân ở y = 0,
 * đứng cao ~1 m trước khi nhân cỡ. Tay phải (−x) cầm vũ khí, vung quanh vai theo `iAnim`.
 */

type P3 = [number, number, number]
type G = THREE.BufferGeometry
const V = (x: number, y: number) => new THREE.Vector2(x, y)
const HOT = () => 2.6
const R_ARM: Hinge = { y: 0.7, walk: 0.55, hit: -1.75, sway: 0.03 }
const L_ARM: Hinge = { y: 0.7, walk: -0.55, hit: -0.5, sway: 0.03 }
const HEAD: Hinge = { y: 0.74, hit: 0.12, sway: 0.03 }
const IRON = '#7d8086'
const RUST = '#8a5a3c'
const LEATHER = '#5a3d26'

type Body = { skin: string; cloth: string; pants?: string; /** bề ngang thân và bụng */ fat?: number; nose?: number; ears?: number }
const box = (w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z)
const cyl = (r0: number, r1: number, h: number, seg = 10) => new THREE.CylinderGeometry(r0, r1, h, seg)
const flat = (x: number) => (_x: number, y: number) => 0.6 + (y - x) * 0.7 + 0.25

function goblin({ skin, cloth, pants = '#4a3a2a', fat = 1, nose = 1, ears = 1 }: Body): G[] {
  const w = 0.155 * fat
  const out = [
    part(blob(w, 0.2, 0.125 * fat, 0.05, 3).translate(0, 0.57, 0), cloth, undefined, (_x, y) => 0.55 + y * 0.6),
    // cổ, ngực trần lộ da
    part(blob(w * 0.8, 0.09, 0.11, 0.04, 2).translate(0, 0.72, 0.01), skin),
    part(new THREE.TorusGeometry(w * 0.98, 0.025, 6, 18).rotateX(Math.PI / 2).scale(1, 1.2, 0.84).translate(0, 0.44, 0), LEATHER),
    part(box(0.055, 0.05, 0.03, 0, 0.44, 0.13 * fat), '#c9a24a'),
    // vạt áo xé
    ...[-0.1, 0, 0.1].map((x, i) => part(new THREE.ConeGeometry(0.06, 0.17, 4).rotateX(Math.PI).scale(1, 1, 0.4).translate(x * fat, 0.35 - (i % 2) * 0.02, 0.09 * fat), cloth, { y: 0.44, walk: 0.2 }, () => 0.7)),
    // đầu: sọ dẹt, hàm nhô, trán gồ
    part(blob(0.165, 0.145, 0.16, 0.04, 3).translate(0, 0.89, 0.02), skin, HEAD, flat(0.89)),
    part(blob(0.115, 0.06, 0.09, 0.05, 2).translate(0, 0.79, 0.1), skin, HEAD),
    part(limb([[-0.12, 0.935, 0.12], [0, 0.915, 0.175], [0.12, 0.935, 0.12]], 0.026, 0.026, 8, 6, 0.05), skin, HEAD, () => 0.72),
    // miệng rộng và răng lởm chởm
    part(limb([[-0.085, 0.805, 0.145], [0, 0.785, 0.19], [0.085, 0.805, 0.145]], 0.012, 0.012, 8, 5, 0), '#2a120c', HEAD),
    ...[-0.055, 0.035, 0.065].map((x, i) => part(new THREE.ConeGeometry(0.011, 0.045, 5).rotateX(i === 1 ? Math.PI : 0).translate(x, i === 1 ? 0.782 : 0.812, 0.178 - Math.abs(x) * 0.35), '#efe4c0', HEAD)),
    // mũi dài khoằm
    part(limb([[0, 0.9, 0.16], [0, 0.885, 0.16 + 0.12 * nose], [0, 0.82, 0.16 + 0.15 * nose]], 0.042 * Math.sqrt(nose), 0.016, 9, 8, 0.05), skin, HEAD, () => 1.12),
  ]
  for (const s of [-1, 1] as const) {
    out.push(
      part(new THREE.SphereGeometry(0.032, 10, 8).translate(s * 0.072, 0.892, 0.148), '#ffd23a', HEAD, HOT),
      part(new THREE.SphereGeometry(0.013, 6, 5).scale(0.6, 1.4, 0.7).translate(s * 0.07, 0.892, 0.177), '#1a0c04', HEAD),
      // tai lá dài chĩa ngang
      part(ear(s, ears), skin, HEAD, (x) => 0.75 + Math.abs(x) * 0.7),
      part(ear(s, ears * 0.72).translate(s * 0.02, 0.004, 0.012), '#c98a6a', HEAD),
      part(limb([[s * 0.075, 0.42, 0], [s * 0.115, 0.24, 0.045], [s * 0.1, 0.07, 0]], 0.072, 0.045, 8, 8, 0.05), pants, { y: 0.42, walk: s * 0.75 }),
      part(blob(0.055, 0.04, 0.1, 0.06, 2).translate(s * 0.105, 0.04, 0.045), skin, { y: 0.42, walk: s * 0.75 }, () => 0.8),
    )
  }
  return out
}
/** Tai lá: tam giác dày cong nhẹ, gốc sát thái dương */
function ear(s: number, k: number) {
  const g = new THREE.ConeGeometry(0.062, 0.33 * k, 7, 3).scale(1, 1, 0.32).translate(0, 0.165 * k, 0)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - (p.getY(i) / k) ** 2 * 0.5)
  g.computeVertexNormals()
  return g.rotateZ(-s * 1.22).translate(s * 0.125, 0.905, 0.02)
}
/** Cánh tay từ vai tới bàn tay; `at` = chỗ bàn tay */
const arm = (s: 1 | -1, skin: string, h: Hinge, at: P3 = [s * 0.27, 0.44, 0.17], k = 1): G[] => [
  part(limb([[s * 0.15 * k, 0.7, 0], [s * 0.255 * k, 0.56, 0.0], at], 0.052 * k, 0.034 * k, 9, 8, 0.05), skin, h),
  part(blob(0.042 * k, 0.042 * k, 0.05 * k, 0.05, 2).translate(...at), skin, h, () => 0.88),
]
/** Lưỡi dao dẹt nhọn dài theo +y từ gốc */
const blade = (len: number, w: number, curve = 0) => {
  const g = new THREE.BoxGeometry(w, len, 0.016, 1, 7, 1).translate(0, len / 2, 0)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / len
    p.setX(i, p.getX(i) * (t > 0.72 ? (1 - t) / 0.28 : 0.8 + t * 0.35) + curve * t * t)
    // sống dày, lưỡi mỏng
    if (p.getX(i) > 0) p.setZ(i, p.getZ(i) * 0.3)
  }
  g.computeVertexNormals()
  return g
}
const steel = (g: G, h: Hinge) => part(g, '#aeb4bc', h, (x, y) => 0.8 + Math.sin(y * 55 + x * 20) * 0.08)
const wrap = (r: number, h: number, at: P3, hinge: Hinge, c = LEATHER) => part(cyl(r, r, h, 8).rotateX(1.35).translate(...at), c, hinge)

/** Trinh sát: mũ trùm lá, hai dao găm, túi bên hông */
export const DEN_SCOUT = build([
  ...goblin({ skin: '#83a848', cloth: '#4a5230', ears: 1.1 }),
  part(new THREE.SphereGeometry(0.187, 16, 9, 0, Math.PI * 2, 0, 1.45).rotateX(-0.42).translate(0, 0.895, 0.005), '#39442a', HEAD, (x, y) => 0.7 + Math.sin(x * 40 + y * 30) * 0.08),
  part(new THREE.ConeGeometry(0.08, 0.2, 7).rotateX(-1.9).translate(0, 0.96, -0.19), '#39442a', HEAD),
  part(limb([[-0.15, 0.72, 0.06], [0, 0.67, 0.125], [0.15, 0.72, 0.06], [0.1, 0.7, -0.11], [-0.1, 0.7, -0.11], [-0.15, 0.72, 0.05]], 0.034, 0.034, 18, 7), '#39442a'),
  part(blob(0.06, 0.07, 0.045, 0.08, 1).translate(0.16, 0.42, 0.04), '#7a5a36'),
  ...arm(-1, '#83a848', R_ARM), ...arm(1, '#83a848', { ...L_ARM, hit: -1.35 }),
  ...([-1, 1] as const).flatMap((s) => {
    const h = s < 0 ? R_ARM : { ...L_ARM, hit: -1.35 }
    return [steel(blade(0.27, 0.05).rotateX(1.35).translate(s * 0.27, 0.45, 0.21), h), wrap(0.016, 0.1, [s * 0.27, 0.44, 0.16], h), part(box(0.085, 0.02, 0.025, s * 0.27, 0.452, 0.215), RUST, h)]
  }),
])

/** Ném đá: khăn rằn, dây ná kéo căng, giỏ đá sau lưng */
export const GOBLIN_SLINGER = build([
  ...goblin({ skin: '#96ad58', cloth: '#7a5a38', nose: 0.8, ears: 1.2 }),
  part(new THREE.TorusGeometry(0.158, 0.028, 7, 20).rotateX(1.45).translate(0, 0.945, 0.01), '#a8483a', HEAD),
  part(new THREE.ConeGeometry(0.035, 0.15, 5).rotateX(-2.4).translate(0.05, 0.92, -0.19), '#a8483a', HEAD),
  part(new THREE.LatheGeometry([V(0.02, 0), V(0.1, 0.01), V(0.125, 0.2), V(0.11, 0.22)], 10).translate(0, 0.5, -0.2), '#8a6a42', undefined, (x, y) => 0.75 + Math.sin(y * 90) * 0.15 + x),
  ...[[0, 0.72, -0.2], [0.055, 0.71, -0.17], [-0.05, 0.715, -0.23]].map(([x, y, z], i) => part(boulderGeometry(i + 2, 1).scale(0.085, 0.075, 0.085).translate(x, y, z), '#8f8c84')),
  ...arm(-1, '#96ad58', { ...R_ARM, hit: -2.2 }), ...arm(1, '#96ad58', L_ARM, [0.2, 0.46, 0.24]),
  part(limb([[-0.27, 0.44, 0.17], [-0.29, 0.28, 0.2], [-0.27, 0.16, 0.18]], 0.009, 0.009, 6, 5, 0), '#c9b48a', { ...R_ARM, hit: -2.2 }),
  part(boulderGeometry(6, 1).scale(0.1, 0.09, 0.1).translate(-0.27, 0.12, 0.18), '#8f8c84', { ...R_ARM, hit: -2.2 }),
])

/** Chiến binh: giáp da đinh tán, mũ sắt móp, vai gai, đao cong */
export const DEN_WARRIOR = build([
  ...goblin({ skin: '#6d9638', cloth: '#6a4428', pants: '#3e3226', fat: 1.18 }),
  part(new THREE.SphereGeometry(0.178, 16, 7, 0, Math.PI * 2, 0, 1.25).translate(0, 0.915, 0.01), IRON, HEAD, (x, y, z) => 0.72 + Math.sin(x * 25 + z * 30) * 0.12 + (y - 0.95)),
  part(new THREE.TorusGeometry(0.17, 0.018, 6, 22).rotateX(Math.PI / 2).translate(0, 0.968, 0.01), RUST, HEAD),
  part(new THREE.ConeGeometry(0.03, 0.14, 7).translate(0, 1.15, 0.01), RUST, HEAD),
  ...[-0.09, 0, 0.09].flatMap((x) => [0.5, 0.6].map((y) => part(new THREE.SphereGeometry(0.014, 6, 5).translate(x, y, 0.145), '#c9a24a'))),
  ...([-1, 1] as const).flatMap((s) => [
    part(new THREE.SphereGeometry(0.088, 12, 6, 0, Math.PI * 2, 0, 1.5).rotateZ(-s * 0.7).translate(s * 0.19, 0.7, 0), s < 0 ? IRON : LEATHER),
    part(new THREE.ConeGeometry(0.022, 0.1, 6).rotateZ(-s * 0.8).translate(s * 0.27, 0.79, 0), '#d8ceb0'),
  ]),
  ...arm(-1, '#6d9638', R_ARM, [-0.29, 0.44, 0.17], 1.15), ...arm(1, '#6d9638', L_ARM, [0.29, 0.46, 0.12], 1.15),
  steel(blade(0.5, 0.085, -0.13).rotateY(Math.PI / 2).rotateX(1.15).translate(-0.29, 0.48, 0.24), R_ARM),
  wrap(0.02, 0.16, [-0.29, 0.45, 0.17], R_ARM), part(box(0.03, 0.03, 0.13, -0.29, 0.475, 0.245, 1.15), RUST, R_ARM),
])

const SHIELD_ARM: Hinge = { y: 0.6, walk: 0.06, hit: -0.4 }
/** Khiên sắt: tấm khiên ghép phế liệu che gần hết người, chuỳ đinh */
export const IRONSHIELD = build([
  ...goblin({ skin: '#64883c', cloth: '#54504a', pants: '#3a3530', fat: 1.3, ears: 0.85 }),
  part(cyl(0.165, 0.178, 0.15, 14).translate(0, 0.97, 0.01), IRON, HEAD, (x, _y, z) => 0.72 + Math.sin(x * 22 + z * 31) * 0.14),
  part(new THREE.SphereGeometry(0.165, 14, 5, 0, Math.PI * 2, 0, 1.55).scale(1, 0.4, 1).translate(0, 1.045, 0.01), IRON, HEAD),
  part(box(0.035, 0.16, 0.03, 0, 0.91, 0.18), RUST, HEAD),
  ...arm(-1, '#64883c', R_ARM, [-0.3, 0.42, 0.14], 1.2), ...arm(1, '#64883c', SHIELD_ARM, [0.12, 0.48, 0.27], 1.2),
  // khiên: ba tấm thép vênh, đai và gù giữa
  ...[-0.17, 0, 0.17].map((x, i) => part(box(0.18, 0.66 - Math.abs(x) * 0.5, 0.03, x + 0.04, 0.47 + (i - 1) * 0.015, 0.36 - Math.abs(x) * 0.16, 0, x * 1.1, (i - 1) * 0.03), ['#74777c', '#8a5a3c', '#6a6d72'][i], SHIELD_ARM, (a, b) => 0.74 + Math.sin(a * 40 + b * 26) * 0.1)),
  ...[0.3, 0.64].map((y) => part(box(0.5, 0.045, 0.045, 0.04, y, 0.365), '#4a3a2c', SHIELD_ARM)),
  part(new THREE.SphereGeometry(0.075, 12, 6, 0, Math.PI * 2, 0, 1.5).rotateX(Math.PI / 2).translate(0.04, 0.47, 0.37), '#a9a294', SHIELD_ARM),
  ...[[-0.15, 0.3], [0.23, 0.3], [-0.15, 0.64], [0.23, 0.64]].map(([x, y]) => part(new THREE.SphereGeometry(0.018, 6, 5).translate(x, y, 0.39), '#c9b27a', SHIELD_ARM)),
  part(cyl(0.018, 0.022, 0.34, 8).rotateX(1.2).translate(-0.3, 0.46, 0.24), LEATHER, R_ARM),
  part(new THREE.IcosahedronGeometry(0.075, 1).translate(-0.3, 0.52, 0.42), '#5c5f66', R_ARM),
  ...Array.from({ length: 6 }, (_, i) => part(new THREE.ConeGeometry(0.018, 0.06, 5).translate(0, 0.095, 0).rotateZ(i * 1.047).translate(-0.3, 0.52, 0.42), '#b8bcc4', R_ARM)),
])

/** Thầy bùa: mặt nạ sọ thú, lông chim, áo chùng, gậy treo xương có viên đá sáng */
export const GOBLIN_SHAMAN = build([
  ...goblin({ skin: '#84a06c', cloth: '#5c3a52', pants: '#4a3246' }),
  part(new THREE.LatheGeometry([V(0.24, 0.06), V(0.2, 0.25), V(0.15, 0.45), V(0.13, 0.62)], 14), '#64405a', { y: 0.6, sway: 0.03 }, (x, y, z) => 0.62 + Math.sin(Math.atan2(x, z) * 9) * 0.16 + y * 0.3),
  part(blob(0.135, 0.13, 0.07, 0.06, 2).translate(0, 0.94, 0.12), '#e6dcc0', HEAD),
  part(blob(0.06, 0.05, 0.1, 0.05, 1).translate(0, 0.87, 0.2), '#ded2b2', HEAD),
  ...([-1, 1] as const).flatMap((s) => [
    part(new THREE.SphereGeometry(0.036, 8, 6).scale(1, 1, 0.5).translate(s * 0.058, 0.95, 0.178), '#1c0f18', HEAD),
    part(new THREE.SphereGeometry(0.016, 7, 5).translate(s * 0.058, 0.95, 0.194), '#c86bff', HEAD, () => 3.2),
    part(limb([[s * 0.09, 1.02, 0.1], [s * 0.2, 1.12, 0.06], [s * 0.21, 1.26, 0.0]], 0.026, 0.006, 8, 6), '#cdbf98', HEAD),
  ]),
  // lông chim sau đầu
  ...[-0.5, -0.17, 0.17, 0.5].map((a, i) => part(new THREE.SphereGeometry(0.05, 6, 7).scale(0.55, 2.9, 0.16).translate(0, 0.16, 0).rotateZ(-a).translate(a * 0.15, 1.02, -0.07), i % 2 ? '#c4552e' : '#3f7a8a', HEAD)),
  ...[-0.06, -0.02, 0.03, 0.07].map((x) => part(new THREE.ConeGeometry(0.014, 0.05, 5).rotateX(Math.PI).translate(x, 0.655, 0.12 - Math.abs(x) * 0.3), '#efe4c0')),
  ...arm(-1, '#84a06c', { ...R_ARM, hit: -0.9 }, [-0.29, 0.52, 0.17]), ...arm(1, '#84a06c', { ...L_ARM, hit: -1.3 }),
  part(limb([[-0.29, 0.02, 0.2], [-0.27, 0.5, 0.18], [-0.31, 0.95, 0.17], [-0.26, 1.16, 0.18]], 0.022, 0.017, 12, 7), '#6a4a2c', { ...R_ARM, hit: -0.35, walk: 0.15 }),
  part(new THREE.TorusGeometry(0.075, 0.016, 6, 14, 4.8).rotateZ(-0.9).translate(-0.25, 1.24, 0.18), '#6a4a2c', { ...R_ARM, hit: -0.35, walk: 0.15 }),
  part(new THREE.OctahedronGeometry(0.052).scale(0.8, 1.3, 0.8).translate(-0.25, 1.24, 0.18), '#d58cff', { ...R_ARM, hit: -0.35, walk: 0.15 }, () => 2.6),
])

/** Đồ Tể Mũi Cong: bụng phệ, tạp dề vấy máu, khăn bếp, dao phay lớn và móc thịt */
export const BUTCHER_GEO = (() => {
  const skin = '#8aa650'
  const R: Hinge = { ...R_ARM, y: 0.74, hit: -2 }
  const L: Hinge = { ...L_ARM, y: 0.74, hit: -1.1 }
  return build([
    ...goblin({ skin, cloth: '#8f8062', pants: '#4e4034', fat: 1.95, nose: 1.9, ears: 0.95 }),
    part(blob(0.3, 0.24, 0.27, 0.04, 3).translate(0, 0.53, 0.05), skin, { y: 0.6, sway: 0.03 }, flat(0.53)),
    // tạp dề ôm bụng, vệt máu khô
    part(new THREE.SphereGeometry(0.315, 18, 12, Math.PI / 2 - 0.95, 1.9, 0.7, 1.75).scale(0.97, 0.82, 0.92).translate(0, 0.52, 0.055), '#d8ccb0', { y: 0.6, sway: 0.03 }, (x, y) => (Math.sin(x * 17 + 2) * Math.sin(y * 15) > 0.45 ? 0.42 : 0.9)),
    ...[[0.09, 0.5, 0.32, 0.05], [-0.11, 0.42, 0.3, 0.04], [0.02, 0.36, 0.3, 0.035]].map(([x, y, z, r]) => part(new THREE.SphereGeometry(r, 9, 6).scale(1, 1.3, 0.25).translate(x, y, z), '#7a1f16', { y: 0.6, sway: 0.03 })),
    part(new THREE.SphereGeometry(0.18, 14, 7, 0, Math.PI * 2, 0, 1.2).rotateX(-0.25).translate(0, 0.92, 0), '#c9bfa4', HEAD),
    part(new THREE.TorusGeometry(0.166, 0.025, 6, 20).rotateX(1.35).translate(0, 0.96, 0.01), '#a8483a', HEAD),
    part(blob(0.12, 0.06, 0.1, 0.05, 2).translate(0, 0.755, 0.1), skin, HEAD),
    ...arm(-1, skin, R, [-0.42, 0.46, 0.18], 1.75), ...arm(1, skin, L, [0.42, 0.46, 0.18], 1.75),
    // dao phay
    part(cyl(0.024, 0.028, 0.2, 9).rotateX(1.3).translate(-0.42, 0.48, 0.24), LEATHER, R),
    part(box(0.03, 0.2, 0.36, -0.42, 0.55, 0.5), '#b4b9c0', R, (_x, y, z) => (y < 0.48 ? 1.2 : 0.78 + Math.sin(z * 50) * 0.06)),
    part(box(0.032, 0.05, 0.3, -0.42, 0.47, 0.5), '#8a2a1e', R),
    // móc xích
    ...Array.from({ length: 4 }, (_, i) => part(new THREE.TorusGeometry(0.028, 0.008, 5, 9).rotateY(i % 2 ? 1.57 : 0).translate(0.42, 0.39 - i * 0.045, 0.2), IRON, L)),
    part(new THREE.TorusGeometry(0.075, 0.017, 7, 16, 4.1).rotateY(Math.PI / 2).rotateX(0.7).translate(0.42, 0.15, 0.2), '#a9aeb6', L),
    ...([-1, 1] as const).map((s) => part(new THREE.TorusGeometry(0.025, 0.007, 5, 10).translate(s * 0.37, 0.93, -0.03), '#d8b14a', HEAD)),
  ])
})()

const AXE_HINGE: Hinge = { ...R_ARM, y: 0.76, hit: -2.05 }
/** Rìu hai lưỡi, cán dọc +y dài ~1, gốc ở giữa cán */
export const AXE_PARTS = (h?: Hinge, place: (g: G) => G = (g) => g) => {
  const head = (s: number) => {
    const g = new THREE.CylinderGeometry(0.2, 0.2, 0.028, 14, 1, false, -0.85, 1.7).rotateX(Math.PI / 2)
    // lưỡi trăng khuyết xoè ra hai bên
    g.scale(1, 1, 1).rotateZ(s > 0 ? -Math.PI / 2 : Math.PI / 2).translate(s * 0.03, 0.4, 0)
    return g
  }
  return [
    part(place(cyl(0.02, 0.024, 0.95, 9)), '#5a3a22', h, (_x, y) => 0.8 + Math.sin(y * 60) * 0.12),
    ...[1, -1].map((s) => part(place(head(s)), '#9aa0a8', h, (x) => 0.7 + Math.min(0.5, Math.abs(x) * 0.9))),
    part(place(cyl(0.04, 0.04, 0.16, 10).translate(0, 0.4, 0)), RUST, h),
    part(place(new THREE.ConeGeometry(0.03, 0.12, 7).translate(0, 0.53, 0)), '#c9ccd2', h),
  ]
}
/** Thủ Lĩnh: lưng gù cơ bắp, áo choàng lông, mũ sừng, nanh, xương đeo; `axe` = đang cầm rìu */
const chief = (axe: boolean) => {
  const skin = '#5a8230'
  const L: Hinge = { ...L_ARM, y: 0.76, hit: -1.5 }
  const hold = (g: G) => g.rotateX(1.05).translate(-0.4, 0.56, 0.36)
  return build([
    ...goblin({ skin, cloth: '#5a3524', pants: '#3a2a20', fat: 1.65, nose: 1.25, ears: 1.05 }),
    part(blob(0.27, 0.18, 0.19, 0.05, 3).translate(0, 0.7, -0.01), skin, undefined, flat(0.7)),
    ...([-1, 1] as const).flatMap((s) => [
      part(blob(0.105, 0.06, 0.06, 0.05, 2).translate(s * 0.095, 0.69, 0.145), skin, undefined, () => 1.05),
      part(blob(0.12, 0.09, 0.12, 0.3, 2, s + 4).translate(s * 0.27, 0.8, -0.03), '#6e5236'),
      part(boulderGeometry(s + 5, 1).scale(0.13, 0.12, 0.13).translate(s * 0.3, 0.84, 0.01), '#ddd2b4'),
      // sừng mũ
      part(limb([[s * 0.13, 1.0, 0], [s * 0.27, 1.07, -0.01], [s * 0.32, 1.24, 0.03]], 0.045, 0.007, 11, 8, 0.06), '#d8cba4', HEAD),
      part(limb([[s * 0.07, 0.785, 0.16], [s * 0.095, 0.83, 0.2], [s * 0.085, 0.89, 0.205]], 0.02, 0.004, 7, 6, 0), '#f2e8c8', HEAD),
    ]),
    // áo choàng lông xù sau lưng
    part(new THREE.CylinderGeometry(0.27, 0.4, 0.7, 14, 6, true, Math.PI / 2 + 0.25, Math.PI - 0.5).translate(0, 0.46, 0), '#8a2f24', { y: 0.8, walk: 0.08, sway: 0.04 }, (x, y) => 0.6 + Math.sin(x * 34) * 0.14 + y * 0.25),
    ...Array.from({ length: 11 }, (_, i) => {
      const a = Math.PI + (i / 10 - 0.5) * 2.7
      return part(blob(0.07, 0.055, 0.06, 0.35, 1, i).translate(Math.sin(a) * 0.26, 0.82, Math.cos(a) * 0.2), i % 2 ? '#7a5c3c' : '#8f6e4a')
    }),
    part(new THREE.SphereGeometry(0.182, 16, 7, 0, Math.PI * 2, 0, 1.3).translate(0, 0.925, 0.005), '#8f7a3a', HEAD, (x, _y, z) => 0.75 + Math.sin(x * 21 + z * 26) * 0.13),
    part(new THREE.TorusGeometry(0.175, 0.022, 7, 24).rotateX(Math.PI / 2).translate(0, 0.972, 0.005), '#d8b14a', HEAD),
    part(new THREE.OctahedronGeometry(0.034).translate(0, 0.985, 0.182), '#ff5a3a', HEAD, () => 2.4),
    // vòng nanh trước ngực
    ...Array.from({ length: 7 }, (_, i) => part(new THREE.ConeGeometry(0.017, 0.07, 5).rotateX(Math.PI).translate((i - 3) * 0.052, 0.64 + Math.abs(i - 3) * 0.022, 0.2 - Math.abs(i - 3) * 0.012), '#efe4c0')),
    ...arm(-1, skin, AXE_HINGE, [-0.4, 0.5, 0.2], 1.7), ...arm(1, skin, L, [0.42, 0.48, 0.16], 1.7),
    ...([-1, 1] as const).map((s) => part(new THREE.TorusGeometry(0.066, 0.024, 7, 14).rotateX(1.1).translate(s * 0.405, 0.55, 0.13), LEATHER, s < 0 ? AXE_HINGE : L)),
    ...(axe ? AXE_PARTS(AXE_HINGE, hold) : []),
  ])
}
export const CHIEF_GEO = chief(true)
export const CHIEF_BARE = chief(false)

/** Mâm thịt: chiếc ghế đẩu, mâm gỗ, đùi nướng */
export const MEAT_PLATE = build([
  part(cyl(0.34, 0.32, 0.06, 18).translate(0, 0.42, 0), '#7a5836'),
  ...[0.5, 2.6, 4.7].map((a) => part(limb([[Math.sin(a) * 0.2, 0.42, Math.cos(a) * 0.2], [Math.sin(a) * 0.29, 0, Math.cos(a) * 0.29]], 0.035, 0.03, 4, 7), '#5c4026')),
  part(cyl(0.29, 0.24, 0.04, 20).translate(0, 0.47, 0), '#a59a86'),
  part(blob(0.17, 0.1, 0.12, 0.08, 3).translate(-0.02, 0.57, 0), '#a4522c', undefined, (x, y, z) => 0.8 + Math.sin(x * 32 + z * 20) * 0.18 + (y - 0.55)),
  part(limb([[0.12, 0.57, 0], [0.24, 0.6, 0.02], [0.29, 0.61, 0.02]], 0.03, 0.02, 6, 7), '#eee0c4'),
  part(blob(0.032, 0.03, 0.036, 0.1, 1).translate(0.3, 0.62, 0.02), '#f2e8d0'),
  part(blob(0.07, 0.05, 0.07, 0.1, 2).translate(-0.1, 0.53, 0.15), '#8a3a24'),
])

/** Lò rèn phế liệu: thân thùng sắt tán đinh, miệng lửa ở +z, ống khói xiêu */
export const FORGE_GEO = build([
  part(cyl(0.36, 0.44, 0.72, 16).translate(0, 0.38, 0), '#5a524c', undefined, (x, y, z) => 0.7 + Math.sin(x * 19 + y * 27 + z * 13) * 0.16),
  ...[0.1, 0.42, 0.72].map((y) => part(new THREE.TorusGeometry(0.44 - y * 0.1, 0.022, 6, 22).rotateX(Math.PI / 2).translate(0, y, 0), RUST)),
  part(new THREE.SphereGeometry(0.36, 16, 6, 0, Math.PI * 2, 0, 1.55).scale(1, 0.55, 1).translate(0, 0.73, 0), '#4e4742'),
  part(limb([[-0.12, 0.85, -0.1], [-0.16, 1.15, -0.12], [-0.05, 1.45, -0.16]], 0.1, 0.085, 9, 10, 0.05), '#6a5a4c'),
  part(new THREE.TorusGeometry(0.1, 0.02, 6, 14).rotateX(1.4).translate(-0.05, 1.45, -0.16), RUST),
  // miệng lò
  part(new THREE.TorusGeometry(0.19, 0.045, 7, 18).translate(0, 0.38, 0.4), '#77706a'),
  part(new THREE.CircleGeometry(0.18, 18).translate(0, 0.38, 0.425), '#ff7a1e', undefined, (_x, y) => 1.7 - (y - 0.2) * 2.4),
  ...[-0.08, 0, 0.08].map((x) => part(cyl(0.012, 0.012, 0.34, 6).translate(x, 0.38, 0.45), '#2c2826')),
  ...Array.from({ length: 10 }, (_, i) => part(new THREE.SphereGeometry(0.018, 6, 5).translate(Math.sin(i * 0.628 + 0.3) * 0.41, 0.56, Math.cos(i * 0.628 + 0.3) * 0.41), '#a8a094')),
  part(boulderGeometry(4, 1).scale(0.3, 0.16, 0.22).translate(0.42, 0.06, 0.2), '#3a3634'), part(box(0.34, 0.04, 0.16, -0.46, 0.08, 0.22, 0.2, 0.6), RUST),
])
