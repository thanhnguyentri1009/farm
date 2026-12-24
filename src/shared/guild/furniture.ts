import * as THREE from 'three'
import { at } from '../engine/geoKit'
import type { Box } from './layout'
import { C, type Kit, ball, box, boxAt, candle, cyl, solid } from './kit'

/*
 * Đồ đạc dựng từ khối cơ bản, gộp vào khối hình chung của nội thất (một lệnh vẽ cho mỗi vật liệu,
 * nên ghế / sách / thùng lặp nhiều lần cũng không tốn thêm lệnh vẽ). `y` = mặt sàn tầng.
 */

/** Ghế tựa, quay mặt theo góc `rot` (0 = mặt ghế nhìn +z) */
export function chair(k: Kit, x: number, y: number, z: number, rot: number, color = C.midWood) {
  const m = (lx: number, ly: number, lz: number) => at(x + lx * Math.cos(rot) + lz * Math.sin(rot), y + ly, z - lx * Math.sin(rot) + lz * Math.cos(rot), 0, rot, 0)
  boxAt(k, 'wood', color, 0.42, 0.05, 0.42, m(0, 0.45, 0), 'x')
  for (const [lx, lz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) boxAt(k, 'wood', color, 0.04, 0.45, 0.04, m(lx, 0.225, lz))
  boxAt(k, 'wood', color, 0.42, 0.5, 0.04, m(0, 0.72, -0.19), 'x')
}

/** Bàn tròn một chân */
export function roundTable(k: Kit, x: number, y: number, z: number, r = 0.55) {
  cyl(k, 'wood', C.midWood, x, y + 0.72, z, r, 0.05, 14)
  cyl(k, 'wood', C.darkWood, x, y, z, 0.07, 0.72, 6)
  cyl(k, 'wood', C.darkWood, x, y, z, 0.3, 0.05, 8)
}

/** Bàn chữ nhật bốn chân */
export function table(k: Kit, x0: number, x1: number, z0: number, z1: number, y: number, h = 0.76, color = C.midWood) {
  box(k, 'wood', color, x0, x1, y + h - 0.06, y + h, z0, z1, x1 - x0 > z1 - z0 ? 'x' : 'z')
  for (const [x, z] of [[x0 + 0.08, z0 + 0.08], [x1 - 0.08, z0 + 0.08], [x0 + 0.08, z1 - 0.08], [x1 - 0.08, z1 - 0.08]]) {
    box(k, 'wood', C.darkWood, x - 0.04, x + 0.04, y, y + h - 0.06, z - 0.04, z + 0.04)
  }
}

/** Ghế dài không tựa */
export function bench(k: Kit, x0: number, x1: number, z0: number, z1: number, y: number) {
  box(k, 'wood', C.midWood, x0, x1, y + 0.42, y + 0.47, z0, z1, x1 - x0 > z1 - z0 ? 'x' : 'z')
  const along = x1 - x0 > z1 - z0
  for (const t of [0.1, 0.9]) {
    const cx = along ? x0 + (x1 - x0) * t : (x0 + x1) / 2
    const cz = along ? (z0 + z1) / 2 : z0 + (z1 - z0) * t
    box(k, 'wood', C.darkWood, cx - 0.04, cx + 0.04, y, y + 0.42, cz - 0.12, cz + 0.12)
  }
}

/** Ghế cao quầy bar */
export function stool(k: Kit, x: number, y: number, z: number) {
  cyl(k, 'wood', C.midWood, x, y + 0.74, z, 0.19, 0.06, 10)
  cyl(k, 'wood', C.darkWood, x, y, z, 0.035, 0.74, 6)
  cyl(k, 'brass', C.iron, x, y + 0.25, z, 0.14, 0.03, 10)
  cyl(k, 'wood', C.darkWood, x, y, z, 0.17, 0.04, 8)
}

/** Kệ cao có sách (sách màu ngẫu nhiên theo seed) */
export function bookshelf(k: Kit, rand: () => number, x0: number, x1: number, z0: number, z1: number, y: number, h = 2.2, shelves = 5) {
  const alongX = x1 - x0 > z1 - z0
  const back = alongX ? { x0, x1, z0: z0, z1: z0 + 0.04 } : { x0, x1: x0 + 0.04, z0, z1 }
  box(k, 'wood', C.darkWood, back.x0, back.x1, y, y + h, back.z0, back.z1)
  for (const e of [0, 1]) {
    if (alongX) box(k, 'wood', C.darkWood, e ? x1 - 0.05 : x0, e ? x1 : x0 + 0.05, y, y + h, z0, z1)
    else box(k, 'wood', C.darkWood, x0, x1, y, y + h, e ? z1 - 0.05 : z0, e ? z1 : z0 + 0.05)
  }
  const colors = ['#7a2a24', '#2d4a6b', '#3f5e34', '#6b4a2a', '#8a6d2c', '#4b2f55', '#a9865a']
  for (let i = 0; i <= shelves; i++) {
    const sy = y + (h * i) / shelves
    box(k, 'wood', C.darkWood, x0, x1, sy, sy + 0.04, z0, z1, alongX ? 'x' : 'z')
    if (i === shelves) break
    const len = alongX ? x1 - x0 : z1 - z0
    let p = 0.07
    while (p < len - 0.12) {
      const w = 0.04 + rand() * 0.05
      const bh = (h / shelves) * (0.55 + rand() * 0.3)
      if (rand() < 0.1) {
        p += 0.12 // khoảng trống
        continue
      }
      const col = colors[Math.floor(rand() * colors.length)]
      if (alongX) box(k, 'paint', col, x0 + p, x0 + p + w, sy + 0.04, sy + 0.04 + bh, z0 + 0.05, z1 - 0.04)
      else box(k, 'paint', col, x0 + 0.05, x1 - 0.04, sy + 0.04, sy + 0.04 + bh, z0 + p, z0 + p + w)
      p += w + 0.006
    }
  }
}

/** Giường: khung gỗ, nệm, chăn đỏ, gối; đầu giường ở phía -x (sát tường tây) */
export function bed(k: Kit, x0: number, z0: number, y: number) {
  const x1 = x0 + 2.0
  const z1 = z0 + 1.0
  box(k, 'wood', C.darkWood, x0, x1, y + 0.15, y + 0.35, z0, z1, 'x')
  box(k, 'wood', C.darkWood, x0, x0 + 0.08, y, y + 0.95, z0, z1, 'z')
  box(k, 'wood', C.darkWood, x1 - 0.08, x1, y, y + 0.6, z0, z1, 'z')
  box(k, 'paint', C.cream, x0 + 0.08, x1 - 0.08, y + 0.35, y + 0.52, z0 + 0.04, z1 - 0.04)
  box(k, 'cloth', C.red, x0 + 0.7, x1 - 0.06, y + 0.5, y + 0.56, z0 + 0.01, z1 - 0.01)
  box(k, 'paint', '#f4eedf', x0 + 0.15, x0 + 0.55, y + 0.52, y + 0.64, z0 + 0.15, z1 - 0.15)
}

/** Rương gỗ nẹp đồng */
export function chest(k: Kit, x: number, y: number, z: number, rot = 0) {
  const w = rot ? 0.5 : 0.85
  const d = rot ? 0.85 : 0.5
  box(k, 'wood', C.midWood, x - w / 2, x + w / 2, y, y + 0.45, z - d / 2, z + d / 2)
  box(k, 'wood', C.darkWood, x - w / 2 - 0.01, x + w / 2 + 0.01, y + 0.45, y + 0.55, z - d / 2 - 0.01, z + d / 2 + 0.01)
  for (const t of [-0.3, 0.3]) {
    if (rot) box(k, 'brass', C.brass, x - w / 2 - 0.015, x + w / 2 + 0.015, y, y + 0.56, z + t * d - 0.025, z + t * d + 0.025)
    else box(k, 'brass', C.brass, x + t * w - 0.025, x + t * w + 0.025, y, y + 0.56, z - d / 2 - 0.015, z + d / 2 + 0.015)
  }
}

/** Bàn nhỏ có nến */
export function nightstand(k: Kit, x: number, y: number, z: number) {
  table(k, x - 0.25, x + 0.25, z - 0.25, z + 0.25, y, 0.6, C.darkWood)
  cyl(k, 'brass', C.brass, x, y + 0.6, z, 0.06, 0.02, 8)
  candle(k, x, y + 0.62, z)
}

const BARREL = new THREE.CylinderGeometry(0.36, 0.36, 0.8, 12)
const HOOP = new THREE.CylinderGeometry(0.372, 0.372, 0.05, 12)
/** Thùng rượu nằm trên giá, trục thùng theo x (mặt thùng quay ±x) */
export function barrelLying(k: Kit, x: number, y: number, z: number) {
  k.add('wood', BARREL, C.midWood, at(x, y + 0.5, z, 0, 0, Math.PI / 2))
  for (const dx of [-0.28, 0.28]) k.add('brass', HOOP, C.iron, at(x + dx, y + 0.5, z, 0, 0, Math.PI / 2))
  box(k, 'wood', C.darkWood, x - 0.3, x + 0.3, y, y + 0.16, z - 0.3, z + 0.3)
}

/** Đèn tường: giá đồng + ngọn lửa; `nx, nz` = hướng ra khỏi tường */
export function sconce(k: Kit, x: number, y: number, z: number, nx: number, nz: number) {
  box(k, 'brass', C.brass, x - 0.04 + nx * 0.06, x + 0.04 + nx * 0.06, y - 0.12, y + 0.02, z - 0.04 + nz * 0.06, z + 0.04 + nz * 0.06)
  cyl(k, 'brass', C.brass, x + nx * 0.16, y, z + nz * 0.16, 0.06, 0.03, 8)
  candle(k, x + nx * 0.16, y + 0.03, z + nz * 0.16, 0.12)
}

/** Ghế sofa vải đỏ, lưng tựa phía -x (sát tường đông thì quay lại bằng `flip`) */
export function sofa(k: Kit, x0: number, x1: number, z0: number, z1: number, y: number, backAt: 'x0' | 'x1' | 'z0' | 'z1') {
  box(k, 'wood', C.darkWood, x0, x1, y, y + 0.18, z0, z1)
  box(k, 'cloth', C.red, x0 + 0.02, x1 - 0.02, y + 0.18, y + 0.45, z0 + 0.02, z1 - 0.02)
  const t = 0.22
  const back = {
    x0: [x0, x0 + t, z0, z1],
    x1: [x1 - t, x1, z0, z1],
    z0: [x0, x1, z0, z0 + t],
    z1: [x0, x1, z1 - t, z1],
  }[backAt]
  box(k, 'cloth', '#7a2724', back[0], back[1], y + 0.45, y + 0.95, back[2], back[3])
}

/** Đặt nhóm bàn tròn 4 ghế (ghế xoay chéo để gọn) và thêm hộp chặn */
export function tavernTable(k: Kit, blocks: Box[], x: number, z: number) {
  roundTable(k, x, 0, z, 0.5)
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2
    chair(k, x + Math.sin(a) * 0.85, 0, z + Math.cos(a) * 0.85, a + Math.PI)
  }
  cyl(k, 'brass', C.brass, x + 0.15, 0.77, z - 0.1, 0.05, 0.12, 8)
  candle(k, x - 0.1, 0.77, z + 0.1, 0.1)
  solid(blocks, x - 1.05, x + 1.05, z - 1.05, z + 1.05)
}

/** Cốc bia trên kệ */
export function mug(k: Kit, x: number, y: number, z: number) {
  cyl(k, 'wood', '#8a6038', x, y, z, 0.045, 0.11, 8)
  ball(k, 'paint', '#f1ead6', x, y + 0.115, z, 0.045, 0.35)
}
