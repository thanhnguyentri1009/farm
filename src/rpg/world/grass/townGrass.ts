import type * as THREE from 'three'
import { guildDistance, guildLocal } from '../../../shared/guild/layout'
import { GROUND_Y, WALLS_RECT } from '../../data/town'
import type { GrassSample } from './GrassField'

/*
 * Chỗ nào trong thành được mọc cỏ: in bóng mọi khối sát đất (nền lát, nhà, sạp, tường…) của hình khối đã dựng xuống một
 * lưới ô 0.25 m. Đổi bố cục thị trấn thì cỏ tự tránh theo, không phải khai báo lại.
 */

const CELL = 0.25
const PAD = 14
const X0 = WALLS_RECT.x0 - PAD, Z0 = WALLS_RECT.z0 - PAD
const W = Math.ceil((WALLS_RECT.x1 + PAD - X0) / CELL), H = Math.ceil((WALLS_RECT.z1 + PAD - Z0) / CELL)
/** Hình cao hơn mức này (mái, cành cây) không chặn cỏ bên dưới */
const LOW = 0.5

export function townGrass(geos: Iterable<THREE.BufferGeometry>): GrassSample {
  const used = new Uint8Array(W * H)
  for (const g of geos) {
    const p = g.getAttribute('position')
    const n = g.index ? g.index.count : p.count
    for (let t = 0; t < n; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => (g.index ? g.index.getX(t + k) : t + k))
      if (Math.min(p.getY(a), p.getY(b), p.getY(c)) > LOW) continue
      const ax = p.getX(a), az = p.getZ(a), bx = p.getX(b), bz = p.getZ(b), cx = p.getX(c), cz = p.getZ(c)
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - X0) / CELL)), i1 = Math.min(W - 1, Math.floor((Math.max(ax, bx, cx) - X0) / CELL))
      const j0 = Math.max(0, Math.floor((Math.min(az, bz, cz) - Z0) / CELL)), j1 = Math.min(H - 1, Math.floor((Math.max(az, bz, cz) - Z0) / CELL))
      const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az)
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const x = X0 + (i + 0.5) * CELL, z = Z0 + (j + 0.5) * CELL
          if (Math.abs(area) > 1e-6) {
            const u = ((bx - x) * (cz - z) - (cx - x) * (bz - z)) / area
            const v = ((cx - x) * (az - z) - (ax - x) * (cz - z)) / area
            if (u < -0.01 || v < -0.01 || u + v > 1.01) continue
          }
          used[j * W + i] = 1
        }
    }
  }
  const l = { x: 0, z: 0 }
  return (x, z, out) => {
    out[0] = GROUND_Y
    out[2] = 0
    const i = Math.floor((x - X0) / CELL), j = Math.floor((z - Z0) / CELL)
    let free = i < 1 || j < 1 || i >= W - 1 || j >= H - 1 || !used[j * W + i]
    if (free && guildDistance(x, z) < 12) {
      // hội mạo hiểm dựng riêng (trong nhóm xoay): thân nhà và lối lát trước thềm, xem guild/courtyard.ts
      guildLocal(x, z, l)
      free = guildDistance(x, z) > 0.4 && !(l.z > 0 && Math.abs(l.x) < (l.z < 12.5 ? 4.1 : 1.7))
    }
    out[1] = free ? 1 : 0
  }
}
