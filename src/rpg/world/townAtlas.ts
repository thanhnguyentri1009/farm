import * as THREE from 'three'
import type { ServiceId } from '../data/town'

/*
 * Toạ độ ô trong texture biển hiệu thị trấn (1024×1024). Hình vẽ ở townSigns.ts.
 * Mỗi dịch vụ có một biển ngang (tên + biểu tượng) và một biển tròn treo vuông góc (nhìn thấy từ đầu đường).
 */

export const TOWN_ATLAS = 1024
export type Cell = readonly [x: number, y: number, w: number, h: number]

export const SERVICE_ORDER: ServiceId[] = ['weapons', 'smith', 'armor', 'potion', 'general', 'magic', 'buyer', 'consign', 'storage', 'inn', 'coach']
/*
 * Bố cục 1024×1024: biển tên 448×112 (tỉ lệ 4:1 như mặt biển), 2 cột × 7 hàng = 13 ô (11 dịch vụ + cổng + hầm ngục);
 * biển tròn 128×128: 6 ô ở cột phải (x 896) rồi 8 ô ở hàng dưới (y 784) = 14 ô.
 */
const BOARD_W = 448
const BOARD_H = 112
export const boardCell = (i: number): Cell => [(i % 2) * BOARD_W, Math.floor(i / 2) * BOARD_H, BOARD_W, BOARD_H]
export const iconCell = (i: number): Cell => (i < 6 ? [896, i * 128, 128, 128] : [(i - 6) * 128, 7 * BOARD_H, 128, 128])
export const GATE_CELL: Cell = boardCell(SERVICE_ORDER.length)
export const GROTTO_CELL: Cell = boardCell(SERVICE_ORDER.length + 1)

/** Mặt phẳng w×h quay +z, UV trỏ vào ô `c` */
export function cellPlane(w: number, h: number, c: Cell) {
  const g = new THREE.PlaneGeometry(w, h)
  const uv = g.attributes.uv as THREE.BufferAttribute
  const [x, y, cw, ch] = c
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (x + uv.getX(i) * cw) / TOWN_ATLAS, 1 - (y + (1 - uv.getY(i)) * ch) / TOWN_ATLAS)
  }
  return g
}
