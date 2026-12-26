import * as THREE from 'three'
import { board, type Axis } from '../engine/meshUtils'
import { GeoKit, at } from '../engine/geoKit'
import type { Box } from './layout'

/*
 * Helper dựng hình cho Hội Mạo Hiểm Giả: mỗi vật liệu một khối hình gộp, màu nằm trong màu đỉnh.
 * Hộp khai báo bằng hai mép (x0..x1, y0..y1, z0..z1) cho khớp với bản vẽ mặt bằng.
 */

export type GuildMat = 'stone' | 'plaster' | 'wood' | 'roof' | 'glass' | 'cloth' | 'brass' | 'sign' | 'paint' | 'fire' | 'ground' | 'rock'
/** Chỉ cần thêm khối: cho phép bọc kit (vd. đặt cả cụm theo vị trí + góc quay) */
export type Kit = Pick<GeoKit<GuildMat>, 'add'>

/** Kit con: mọi khối thêm vào được đặt theo vị trí (x, y, z) và góc quay rotY */
export function placedKit(k: Kit, x: number, y: number, z: number, rotY: number): Kit {
  const base = at(x, y, z, 0, rotY, 0)
  return { add: (key, geo, color, m) => k.add(key, geo, color, m ? base.clone().multiply(m) : base) }
}

/** Bảng màu gốc theo đặc tả */
export const C = {
  darkWood: '#4A2F1D',
  floorWood: '#8A5A34',
  stone: '#8C857A',
  plaster: '#E6D8B8',
  tile: '#2F4858',
  red: '#8E2F2B',
  brass: '#C2933F',
  fire: '#FFB35C',
  iron: '#2b2b2e',
  quoin: '#b0a796',
  plinth: '#6c665c',
  paper: '#efe4c8',
  midWood: '#6b4528',
  cream: '#efe2c4',
}

/** Mét cho một lần lặp texture theo vật liệu */
const TILE: Partial<Record<GuildMat, number>> = { stone: 2, ground: 2, plaster: 3, wood: 2, roof: 2 }

/** Thêm hộp theo hai mép; `grain` = hướng vân gỗ */
export function box(k: Kit, mat: GuildMat, color: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, grain: Axis = 'y') {
  const w = Math.abs(x1 - x0)
  const h = Math.abs(y1 - y0)
  const d = Math.abs(z1 - z0)
  if (w < 1e-4 || h < 1e-4 || d < 1e-4) return
  k.add(mat, board(w, h, d, grain, TILE[mat] ?? 1, mat === 'wood'), color, at((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
}
export const boxB = (k: Kit, mat: GuildMat, color: string, b: Box, grain: Axis = 'y') => box(k, mat, color, b.x0, b.x1, b.y0, b.y1, b.z0, b.z1, grain)

/** Hộp có tâm, kích thước và góc xoay */
export function boxAt(k: Kit, mat: GuildMat, color: string, w: number, h: number, d: number, m: THREE.Matrix4, grain: Axis = 'y') {
  k.add(mat, board(w, h, d, grain, TILE[mat] ?? 1, mat === 'wood'), color, m)
}

const CYL = new Map<string, THREE.CylinderGeometry>()
/** Trụ đứng (tâm đáy ở x, y, z) */
export function cyl(k: Kit, mat: GuildMat, color: string, x: number, y: number, z: number, r: number, h: number, seg = 10, r2 = r) {
  const key = `${r}|${r2}|${seg}`
  let g = CYL.get(key)
  if (!g) CYL.set(key, (g = new THREE.CylinderGeometry(r2, r, 1, seg)))
  k.add(mat, g, color, at(x, y + h / 2, z, 0, 0, 0, 1, h, 1))
}

const SPHERE = new THREE.IcosahedronGeometry(1, 1)
export function ball(k: Kit, mat: GuildMat, color: string, x: number, y: number, z: number, r: number, sy = 1) {
  k.add(mat, SPHERE, color, at(x, y, z, 0, 0, 0, r, r * sy, r))
}

/** Ngọn lửa nến: hình nón nhỏ phát sáng */
const FLAME = new THREE.ConeGeometry(0.025, 0.07, 5)
export function candle(k: Kit, x: number, y: number, z: number, h = 0.14) {
  cyl(k, 'paint', C.cream, x, y, z, 0.022, h, 6)
  k.add('fire', FLAME, C.fire, at(x, y + h + 0.04, z))
}

/** Lớp hộp chặn đường ở tầng nào đó (cục bộ) */
export const solid = (list: Box[], x0: number, x1: number, z0: number, z1: number, y0 = 0, y1 = 1) => list.push({ x0, x1, y0, y1, z0, z1 })
