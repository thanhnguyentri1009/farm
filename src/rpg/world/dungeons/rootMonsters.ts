import * as THREE from 'three'
import { blob, build, limb, part } from './rootKit'
import { boulderGeometry, paint } from './caveModels'

/*
 * Hình quái Hầm Rễ Mục, mặt quay về +z, chân ở y = 0, cao ~1 m trước khi nhân cỡ. Dựng một lần ở cấp module.
 * HOT = màu vượt 1 để phát sáng.
 */

const HOT = () => 3.2
const pair = (f: (s: 1 | -1) => THREE.BufferGeometry | THREE.BufferGeometry[]) => [f(-1), f(1)].flat()
const eye = (x: number, y: number, z: number, r: number, c = '#120c08') => part(new THREE.SphereGeometry(r, 9, 7).translate(x, y, z), c)
const glint = (x: number, y: number, z: number, r: number) => part(new THREE.SphereGeometry(r, 5, 4).translate(x, y, z), '#ffffff')
const V = (x: number, y: number) => new THREE.Vector2(x, y)

/** Nấm chạy: mũ nấm xù xì, hai chân cụt chạy lon ton */
export const SHROOM_RUNNER = build([
  part(new THREE.LatheGeometry([V(0.02, 0.16), V(0.2, 0.18), V(0.25, 0.3), V(0.21, 0.5), V(0.16, 0.66)], 14), '#e2cda4', undefined, (_x, y) => 0.7 + y * 0.45),
  part(new THREE.LatheGeometry([V(0.12, 0.6), V(0.4, 0.58), V(0.5, 0.63), V(0.46, 0.78), V(0.3, 0.94), V(0.1, 1.02), V(0.01, 1.03)], 20), '#b5652c', undefined, (x, y, z) => 0.62 + (y - 0.55) * 0.8 + Math.sin(Math.atan2(x, z) * 9) * 0.05),
  // phiến dưới mũ
  ...Array.from({ length: 14 }, (_, i) => part(new THREE.BoxGeometry(0.012, 0.05, 0.3).translate(0, 0.585, 0.29).rotateY((i / 14) * 6.283), '#8a6238')),
  ...[[0.2, 0.3], [1.5, 0.36], [2.6, 0.24], [3.9, 0.35], [5.1, 0.3]].map(([a, d], i) => part(new THREE.SphereGeometry(0.05 + (i % 3) * 0.014, 7, 5).scale(1, 0.45, 1).translate(Math.sin(a) * d, 0.985 - d * d * 1.05, Math.cos(a) * d), '#f3e2b8')),
  ...pair((s) => [
    eye(s * 0.09, 0.44, 0.205, 0.036), glint(s * 0.09 + 0.012, 0.455, 0.238, 0.01),
    part(limb([[s * 0.1, 0.24, 0], [s * 0.12, 0.12, 0.02], [s * 0.12, 0.03, 0.06]], 0.075, 0.06, 5, 7), '#cdb68a', { y: 0.24, walk: s * 0.9 }),
    part(limb([[s * 0.2, 0.42, 0.02], [s * 0.31, 0.34, 0.08], [s * 0.33, 0.27, 0.16]], 0.04, 0.025, 5, 6), '#d8c398', { y: 0.42, walk: s * -0.6, hit: -1.4 }),
  ]),
])

/** Bọ gỗ: hai cánh cứng gân như vỏ cây, tấm khiên trước đầu, sáu chân, càng cắn */
export const BARK_BEETLE = (() => {
  const shell = blob(0.36, 0.3, 0.44, 0.05, 3)
  const p = shell.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    // gân dọc và khe giữa hai cánh
    const k = 1 + Math.sin(x * 46) * 0.018 - (Math.abs(x) < 0.02 ? 0.05 : 0)
    p.setXYZ(i, x * k, Math.max(-0.1, p.getY(i)) * k, p.getZ(i) * k)
  }
  shell.computeVertexNormals()
  return build([
    part(shell.translate(0, 0.38, -0.12), '#6d4a2a', undefined, (x, y) => 0.55 + y * 0.8 + Math.sin(x * 46) * 0.16),
    part(blob(0.29, 0.1, 0.38, 0.04, 2).translate(0, 0.26, -0.08), '#2b1e13'),
    part(blob(0.17, 0.13, 0.15, 0.05, 2).translate(0, 0.32, 0.34), '#33241a'),
    // khiên trán: hạ xuống khi thủ, hất lên khi cắn
    part(new THREE.SphereGeometry(0.34, 18, 8, 0, Math.PI * 2, 0, 1.05).scale(1.05, 0.5, 0.95).rotateX(1.15).translate(0, 0.36, 0.33), '#8a6238', { y: 0.55, z: 0.22, hit: -0.9 }, (x, y) => 0.7 + Math.sin(x * 38) * 0.14 + y * 0.35),
    ...pair((s) => [
      eye(s * 0.11, 0.36, 0.45, 0.03, '#ffb347'),
      part(limb([[s * 0.06, 0.27, 0.45], [s * 0.13, 0.25, 0.56], [s * 0.04, 0.24, 0.66]], 0.035, 0.008, 6, 6), '#1c130c', { y: 0.27, z: 0.45, hit: 0.5 }),
      part(limb([[s * 0.05, 0.43, 0.44], [s * 0.14, 0.56, 0.56], [s * 0.24, 0.55, 0.66]], 0.013, 0.006, 6, 5), '#3a2a1c', { y: 0.43, z: 0.44, sway: 0.12 }),
      ...[0.18, -0.08, -0.34].map((z, i) => part(limb([[s * 0.24, 0.28, z], [s * 0.45, 0.36, z + (0.5 - i * 0.5) * 0.12], [s * 0.56, 0.02, z + (0.5 - i * 0.5) * 0.26]], 0.036, 0.014, 7, 6), '#241810', { y: 0.3, z, walk: (i % 2 ? -1 : 1) * s * 0.4 })),
    ]),
  ])
})()

/** Sóc nanh: lưng cong, đuôi xù cuộn, răng nanh dài */
export const FANG_SQUIRREL = build([
  part(blob(0.17, 0.2, 0.26, 0.06, 2).rotateX(-0.4).translate(0, 0.36, -0.03), '#a5562c', undefined, (_x, y) => 0.65 + y * 0.6),
  part(blob(0.12, 0.15, 0.1, 0.04, 2).translate(0, 0.35, 0.12), '#e6cda2'),
  part(blob(0.13, 0.125, 0.15, 0.04, 2).translate(0, 0.62, 0.16), '#ad5c30'),
  part(blob(0.07, 0.055, 0.08, 0.04, 1).translate(0, 0.575, 0.28), '#e2c79c'),
  eye(0, 0.6, 0.355, 0.02),
  // đuôi ba khúc phồng, đung đưa theo bước
  part(limb([[0, 0.3, -0.24], [0, 0.42, -0.46], [0, 0.72, -0.52], [0, 0.98, -0.4], [0, 1.0, -0.22]], 0.07, 0.17, 14, 10, 0.3), '#8e4522', { y: 0.32, z: -0.24, walk: 0.18, sway: 0.1 }, (_x, y) => 0.65 + y * 0.45),
  part(blob(0.15, 0.13, 0.13, 0.25, 2).translate(0, 0.98, -0.2), '#c98350', { y: 0.32, z: -0.24, walk: 0.18, sway: 0.1 }),
  ...pair((s) => [
    part(new THREE.ConeGeometry(0.05, 0.15, 6).rotateZ(-s * 0.25).translate(s * 0.085, 0.78, 0.12), '#8a4524'),
    eye(s * 0.085, 0.65, 0.26, 0.03, '#1a0d06'), glint(s * 0.09, 0.665, 0.285, 0.009),
    part(new THREE.ConeGeometry(0.016, 0.12, 5).rotateX(Math.PI).translate(s * 0.032, 0.49, 0.325), '#fff4dc'),
    part(limb([[s * 0.11, 0.44, 0.1], [s * 0.15, 0.3, 0.2], [s * 0.12, 0.2, 0.28]], 0.045, 0.028, 6, 6), '#9a4e28', { y: 0.44, z: 0.1, walk: s * 0.8, hit: -1.5 }),
    part(limb([[s * 0.13, 0.26, -0.08], [s * 0.18, 0.13, 0.02], [s * 0.15, 0.03, -0.05], [s * 0.15, 0.02, 0.1]], 0.085, 0.035, 8, 7), '#96492a', { y: 0.26, z: -0.08, walk: -s * 0.8 }),
  ]),
])

/** Dây leo săn mồi: gốc rễ bám đất, thân uốn chữ S, đầu bẫy kẹp đầy gai */
export const HUNTER_VINE = (() => {
  const jaw = (up: number) => {
    const list = [part(new THREE.SphereGeometry(0.26, 16, 7, 0, Math.PI * 2, 0, 1.35).scale(0.85, 0.42, 1.15).translate(0, 0, 0.2).rotateX(up > 0 ? -0.35 : Math.PI + 0.3).translate(0, 1.08, 0.18), '#5e8c36', { y: 1.08, z: 0.1, hit: up * -0.6, sway: 0.05 }, (x, y) => 0.75 + Math.abs(x) * 0.6 + (y - 1) * 0.4)]
    for (let i = 0; i < 9; i++) {
      const a = (i / 8 - 0.5) * 2.7
      list.push(part(new THREE.ConeGeometry(0.018, 0.13, 5).rotateX(up > 0 ? Math.PI : 0).translate(Math.sin(a) * 0.21, up > 0 ? -0.05 : 0.05, 0.2 + Math.cos(a) * 0.28).rotateX(up > 0 ? -0.35 : 0.3).translate(0, 1.08, 0.18), '#f0e6b8', { y: 1.08, z: 0.1, hit: up * -0.6, sway: 0.05 }))
    }
    return list
  }
  return build([
    part(blob(0.24, 0.2, 0.24, 0.18, 2).translate(0, 0.12, 0), '#4a3a22'),
    ...Array.from({ length: 6 }, (_, i) => {
      const a = i * 1.047 + 0.3
      return part(limb([[Math.sin(a) * 0.12, 0.16, Math.cos(a) * 0.12], [Math.sin(a) * 0.36, 0.13, Math.cos(a) * 0.36], [Math.sin(a + 0.25) * 0.62, -0.03, Math.cos(a + 0.25) * 0.62]], 0.07, 0.02, 7, 6), '#54422a')
    }),
    part(limb([[0, 0.2, 0], [0, 0.48, -0.2], [0, 0.8, -0.16], [0, 1.08, 0.12]], 0.12, 0.075, 14, 9), '#527a30', { y: 0.2, hit: 0.16, sway: 0.05 }, (_x, y) => 0.6 + y * 0.4),
    ...Array.from({ length: 5 }, (_, i) => part(new THREE.SphereGeometry(0.17, 8, 4).scale(0.5, 0.08, 1).translate(0, 0, 0.19).rotateX(-0.5).rotateY(i * 2.4).translate(0, 0.42 + i * 0.11, -0.16), i % 2 ? '#6f9c3c' : '#5c8832', { y: 0.2, hit: 0.16, sway: 0.05 })),
    ...jaw(1), ...jaw(-1),
    part(blob(0.13, 0.05, 0.2, 0.05, 1).translate(0, 1.08, 0.38), '#c2414a', { y: 1.08, z: 0.1, sway: 0.05 }),
  ])
})()
/** Roi dây dài 1 theo +z (kéo dãn khi quất) */
export const WHIP = paint(limb([[0, 0, 0], [0.05, 0.05, 0.3], [-0.05, 0.02, 0.65], [0, 0, 1]], 0.09, 0.03, 18, 6), '#5f8f36')

/** Tinh linh thối: áo lá mục rách, sừng cành khô, mắt nhựa sáng; lơ lửng */
export const ROT_SPIRIT = build([
  part(new THREE.LatheGeometry([V(0.34, 0.08), V(0.27, 0.3), V(0.2, 0.55), V(0.21, 0.72), V(0.13, 0.86), V(0.01, 0.9)], 16, 0, Math.PI * 2), '#5d5a30', { y: 0.85, sway: 0.08 }, (x, y, z) => 0.5 + y * 0.45 + Math.sin(Math.atan2(x, z) * 8) * 0.14),
  // vạt áo tua tủa
  ...Array.from({ length: 13 }, (_, i) => {
    const a = (i / 13) * 6.283
    return part(new THREE.ConeGeometry(0.085, 0.34 + (i % 3) * 0.08, 4).rotateX(Math.PI).scale(1, 1, 0.3).translate(0, 0, 0.3).rotateY(a).translate(0, 0.06, 0), i % 3 ? '#6b6a34' : '#4a4424', { y: 0.7, sway: 0.16 })
  }),
  part(blob(0.18, 0.2, 0.18, 0.08, 2).translate(0, 0.98, 0.03), '#2a2618'),
  part(new THREE.SphereGeometry(0.235, 14, 9, 0, Math.PI * 2, 0, 1.75).rotateX(-0.55).translate(0, 0.99, -0.02), '#64622f', undefined, (x) => 0.7 + Math.sin(x * 40) * 0.1),
  ...pair((s) => [
    part(new THREE.SphereGeometry(0.034, 8, 6).translate(s * 0.07, 0.99, 0.195), '#e6e05a', undefined, HOT),
    part(limb([[s * 0.1, 1.14, 0], [s * 0.22, 1.34, -0.04], [s * 0.2, 1.52, 0.02]], 0.03, 0.01, 7, 5), '#4a3a26'),
    part(limb([[s * 0.19, 1.3, -0.03], [s * 0.34, 1.4, 0.02]], 0.018, 0.006, 4, 5), '#4a3a26'),
    part(limb([[s * 0.19, 0.76, 0.02], [s * 0.36, 0.62, 0.14], [s * 0.3, 0.58, 0.36]], 0.05, 0.02, 7, 6), '#57522c', { y: 0.76, hit: -0.9, sway: 0.1 }),
  ]),
  part(blob(0.06, 0.06, 0.06, 0.1, 1).translate(0, 0.62, 0.22), '#c9d24a', { y: 0.85, sway: 0.08 }, HOT),
])

/** Nụ hồi máu: cánh khép quanh lõi nhựa vàng */
export const HEAL_BUD = build([
  part(blob(0.22, 0.26, 0.22, 0.06, 2).translate(0, 0.62, 0), '#ffd34a', undefined, HOT),
  ...Array.from({ length: 6 }, (_, i) => part(new THREE.SphereGeometry(0.3, 9, 8, 0, 1.25, 0.25, 2.2).scale(1, 1.35, 1).rotateY(i * 1.047).translate(0, 0.6, 0), i % 2 ? '#a5653a' : '#c07a3e', undefined, (_x, y) => 0.55 + y * 0.6)),
  ...Array.from({ length: 5 }, (_, i) => {
    const a = i * 1.257
    return part(limb([[0, 0.34, 0], [Math.sin(a) * 0.3, 0.2, Math.cos(a) * 0.3], [Math.sin(a) * 0.62, -0.04, Math.cos(a) * 0.62]], 0.08, 0.025, 6, 6), '#4d3a26')
  }),
])

/** Lợn Rừng Vỏ Cây: vai gù, mõm dài, nanh cong, bờm rễ */
export const BARK_BOAR = build([
  part(blob(0.3, 0.32, 0.52, 0.07, 3).translate(0, 0.52, -0.08), '#4a3424', undefined, (_x, y) => 0.55 + y * 0.6),
  part(blob(0.27, 0.32, 0.27, 0.08, 2).translate(0, 0.62, 0.22), '#523a28'),
  part(blob(0.19, 0.2, 0.25, 0.05, 2).rotateX(0.35).translate(0, 0.52, 0.55), '#573f2c', { y: 0.6, z: 0.35, hit: 0.5, sway: 0.04 }),
  part(new THREE.CylinderGeometry(0.09, 0.12, 0.24, 12).rotateX(Math.PI / 2 + 0.3).translate(0, 0.43, 0.78), '#6e4e3a', { y: 0.6, z: 0.35, hit: 0.5, sway: 0.04 }),
  part(new THREE.CylinderGeometry(0.093, 0.093, 0.03, 12).rotateX(Math.PI / 2 + 0.3).translate(0, 0.395, 0.9), '#a8745c', { y: 0.6, z: 0.35, hit: 0.5, sway: 0.04 }),
  // bờm: rễ con dựng dọc sống lưng
  ...Array.from({ length: 9 }, (_, i) => part(limb([[0, 0.8 - i * 0.012, 0.36 - i * 0.1], [((i % 3) - 1) * 0.05, 0.98 - i * 0.025, 0.27 - i * 0.1]], 0.03, 0.006, 4, 5), '#2c1d12')),
  part(limb([[0, 0.6, -0.56], [0.05, 0.52, -0.68], [0, 0.38, -0.7]], 0.025, 0.012, 6, 5), '#3a281a', { y: 0.6, z: -0.56, sway: 0.4 }),
  ...pair((s) => [
    part(new THREE.SphereGeometry(0.024, 8, 6).translate(s * 0.13, 0.6, 0.66), '#ff9a3a', { y: 0.6, z: 0.35, hit: 0.5, sway: 0.04 }, () => 2.4),
    part(new THREE.ConeGeometry(0.06, 0.16, 5).scale(1, 1, 0.5).rotateZ(-s * 0.6).translate(s * 0.17, 0.74, 0.46), '#3e2b1d', { y: 0.6, z: 0.35, hit: 0.5, sway: 0.04 }),
    part(limb([[s * 0.09, 0.4, 0.74], [s * 0.2, 0.4, 0.84], [s * 0.21, 0.56, 0.88]], 0.036, 0.006, 8, 7, 0.04), '#efe3c4', { y: 0.6, z: 0.35, hit: 0.5, sway: 0.04 }),
    ...[0.26, -0.38].map((z, i) => part(limb([[s * 0.2, 0.42, z], [s * 0.21, 0.22, z + (i ? -0.04 : 0.02)], [s * 0.2, 0.02, z]], i ? 0.12 : 0.105, 0.05, 7, 7), '#3b291b', { y: 0.42, z, walk: (i ? -1 : 1) * s * 0.75 })),
  ]),
])
/** Vỏ cây úp lên lưng lợn; rụng khi húc trúng cột rễ */
export const BOAR_BARK = build(
  Array.from({ length: 16 }, (_, i) => {
    const row = i % 4
    const a = (row - 1.5) * 0.62
    const z = 0.34 - Math.floor(i / 4) * 0.25
    const g = boulderGeometry(i + 3, 1).scale(0.3, 0.12, 0.34).rotateZ(-a).translate(Math.sin(a) * 0.36, 0.55 + Math.cos(a) * 0.33, z)
    return part(g, i % 3 ? '#7a5836' : '#8f6b42', undefined, (x, y) => 0.6 + y * 0.35 + Math.sin(x * 40) * 0.1)
  }),
)

/** Mộc Tinh Thối Rữa: thân cây rỗng có mặt, tay cành, chân rễ, tán lá khô, nấm ký sinh */
export const TREANT = (() => {
  const trunk = new THREE.CylinderGeometry(0.2, 0.3, 1.1, 22, 14)
  const p = trunk.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    const a = Math.atan2(x, z)
    const k = 1 + Math.sin(a * 9 + y * 5) * 0.07 + Math.sin(a * 3 + y * 3) * 0.06
    p.setXYZ(i, x * k + Math.sin(y * 3) * 0.04, y, z * k)
  }
  trunk.computeVertexNormals()
  const bark = (x: number, y: number, z: number) => 0.62 + y * 0.2 + Math.sin(Math.atan2(x, z) * 9 + y * 5) * 0.22
  const leaves = (x: number, y: number, z: number, r: number, i: number) => part(blob(r, r * 0.7, r, 0.4, 2, i * 3).translate(x, y, z), i % 2 ? '#7d6a2a' : '#69602a', { y: 1.4, sway: 0.025 }, (_a, b) => 0.4 + (b - y + r) * 0.9)
  return build([
    part(trunk.translate(0, 0.9, 0), '#5b4127', undefined, bark),
    // hốc mặt: mắt, miệng, lõi nhựa mục
    ...pair((s) => [
      part(blob(0.07, 0.05, 0.04, 0.1, 2).rotateZ(s * 0.35).translate(s * 0.1, 1.2, 0.215), '#140c06'),
      part(new THREE.SphereGeometry(0.028, 9, 7).translate(s * 0.1, 1.2, 0.245), '#ffc93a', undefined, HOT),
      part(limb([[s * 0.03, 1.27, 0.24], [s * 0.1, 1.3, 0.25], [s * 0.18, 1.24, 0.2]], 0.026, 0.014, 6, 6), '#46301c'),
    ]),
    part(blob(0.12, 0.075, 0.05, 0.25, 2).translate(0, 1.02, 0.225), '#120a05'),
    ...[-0.07, -0.02, 0.04, 0.085].map((x, i) => part(new THREE.ConeGeometry(0.014, 0.07, 4).rotateX(i % 2 ? 0 : Math.PI).translate(x, i % 2 ? 0.985 : 1.055, 0.26), '#c9ab74')),
    part(blob(0.09, 0.13, 0.05, 0.15, 2).translate(0, 0.74, 0.255), '#d9a53a', undefined, () => 2.2),
    // tay cành: bản lề ở vai
    ...pair((s) => [
      part(limb([[s * 0.17, 1.22, 0], [s * 0.48, 1.32, 0.04], [s * 0.68, 1.0, 0.16], [s * 0.72, 0.6, 0.32]], 0.11, 0.055, 16, 9), '#573d25', { y: 1.22, walk: s * 0.25, hit: -1.7, sway: 0.03 }, (x, y) => 0.75 + Math.sin(x * 30 + y * 12) * 0.15),
      ...[-0.5, 0, 0.5].map((k) => part(limb([[s * 0.72, 0.62, 0.31], [s * (0.72 + k * 0.12), 0.45, 0.42], [s * (0.7 + k * 0.2), 0.3, 0.44]], 0.035, 0.008, 7, 5), '#4a331e', { y: 1.22, walk: s * 0.25, hit: -1.7, sway: 0.03 })),
      part(limb([[s * 0.5, 1.3, 0.03], [s * 0.66, 1.55, -0.05], [s * 0.6, 1.75, -0.02]], 0.045, 0.01, 7, 6), '#4a331e', { y: 1.22, walk: s * 0.25, hit: -1.7, sway: 0.03 }),
      // chân rễ xoè
      ...[0.5, 1.45, 2.5].map((a, i) => part(limb([[Math.sin(a) * s * 0.18, 0.5, Math.cos(a) * 0.18], [Math.sin(a) * s * 0.4, 0.26, Math.cos(a) * 0.36], [Math.sin(a) * s * 0.66, -0.02, Math.cos(a) * 0.6]], 0.12, 0.035, 10, 8), '#4b341f', { y: 0.45, walk: (i % 2 ? -1 : 1) * s * 0.3 })),
      // nấm thềm ký sinh
      ...[0.62, 0.95].map((y, i) => part(new THREE.SphereGeometry(0.1 - i * 0.02, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 0.9).translate(s * (0.24 - i * 0.03), y, -0.06), '#c88a4a')),
    ]),
    // cành ngọn và tán lá xơ xác
    ...Array.from({ length: 6 }, (_, i) => {
      const a = i * 1.047 + 0.4
      return part(limb([[Math.sin(a) * 0.1, 1.4, Math.cos(a) * 0.1], [Math.sin(a) * 0.3, 1.68, Math.cos(a) * 0.28], [Math.sin(a + 0.4) * 0.42, 2.0 - (i % 2) * 0.16, Math.cos(a + 0.4) * 0.38]], 0.06, 0.012, 8, 6), '#4a331e', { y: 1.4, sway: 0.025 })
    }),
    ...[[0.32, 1.86, 0.1, 0.2], [-0.3, 1.9, 0.02, 0.22], [0.05, 2.02, -0.2, 0.24], [-0.12, 1.78, 0.28, 0.15], [0.62, 1.66, -0.04, 0.13], [-0.62, 1.68, -0.04, 0.12]].map(([x, y, z, r], i) => leaves(x, y, z, r, i)),
  ])
})()
