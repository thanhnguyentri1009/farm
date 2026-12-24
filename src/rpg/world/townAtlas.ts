import * as THREE from 'three'
import type { ServiceId } from '../data/town'

/*
 * Toạ độ ô trong texture biển hiệu thị trấn (1024×1024). Hình vẽ ở townSigns.ts.
 * Mỗi dịch vụ có một biển ngang (tên + biểu tượng) và một biển tròn treo vuông góc (nhìn thấy từ đầu đường).
 */

export const TOWN_ATLAS = 1024
export type Cell = readonly [x: number, y: number, w: number, h: number]

export const SERVICE_ORDER: ServiceId[] = ['smith', 'armor', 'potion', 'general', 'magic', 'buyer', 'consign', 'storage', 'inn', 'coach']
export const boardCell = (i: number): Cell => [(i % 2) * 512, Math.floor(i / 2) * 128, 512, 128]
export const iconCell = (i: number): Cell => [(i % 8) * 128, 640 + Math.floor(i / 8) * 128, 128, 128]
export const GATE_CELL: Cell = [0, 896, 512, 128]
export const GROTTO_CELL: Cell = [512, 896, 512, 128]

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
