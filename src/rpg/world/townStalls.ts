import * as THREE from 'three'
import { at } from '../../shared/engine/geoKit'
import { C, type Kit, ball, box, boxAt, cyl, placedKit } from '../../shared/guild/kit'
import { LOT, SERVICES, type Lot, type ServiceId, lotPlacement } from '../data/town'
import { SERVICE_ORDER, boardCell, cellPlane, iconCell } from './townAtlas'
import type { Box } from '../../shared/guild/layout'

/*
 * Sạp chợ quầy mở ra đường (không cần chuyển scene): tường sau + hai tường bên, mái đơn, mái hiên sọc màu riêng,
 * quầy gỗ, biển tên trên mái hiên, biển tròn treo vuông góc để nhìn thấy từ đầu đường, đạo cụ riêng của từng tiệm.
 * Toạ độ cục bộ: gốc giữa sạp trên mặt đất, +z hướng ra đường.
 */

const HW = LOT.w / 2
const HD = LOT.d / 2
const WALL_H = 4.2
const COUNTER_Z = 2.2
const ROOF_TILT = 0.2
const ROOF_GEO = new THREE.BoxGeometry(LOT.w + 0.8, 0.18, LOT.d + 1.0)

const shade = (c: string, k: number) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString()

/** Đạo cụ riêng, đặt trong sạp phía sau quầy */
function props(k: Kit, id: ServiceId, rand: () => number) {
  switch (id) {
    case 'weapons': {
      // giá treo vũ khí trên tường sau: kiếm (trái), cung (giữa), gậy phép (phải)
      box(k, 'wood', C.darkWood, -3.9, 3.9, 1.0, 1.08, -2.72, -2.5, 'x')
      box(k, 'wood', C.darkWood, -3.9, 3.9, 2.9, 2.98, -2.72, -2.5, 'x')
      for (let i = 0; i < 4; i++) {
        const x = -3.4 + i * 0.45
        boxAt(k, 'brass', '#b9c0c7', 0.07, 1.3, 0.02, at(x, 1.95, -2.62)) // lưỡi kiếm
        boxAt(k, 'brass', C.brass, 0.3, 0.06, 0.06, at(x, 1.3, -2.6)) // chắn tay
        boxAt(k, 'wood', '#4a2f1c', 0.05, 0.3, 0.05, at(x, 1.12, -2.6)) // chuôi
      }
      for (let i = 0; i < 3; i++) {
        const x = -0.5 + i * 0.5
        k.add('wood', new THREE.TorusGeometry(0.75, 0.035, 5, 16, Math.PI), '#7a4a26', at(x, 1.95, -2.6, 0, 0, -Math.PI / 2)) // thân cung
        boxAt(k, 'paint', '#e8e2d0', 0.012, 1.5, 0.012, at(x, 1.95, -2.6)) // dây cung
      }
      for (let i = 0; i < 3; i++) {
        const x = 1.9 + i * 0.6
        boxAt(k, 'wood', '#5a3a6a', 0.06, 1.9, 0.06, at(x, 1.15, -2.45, 0.12, 0, 0))
        ball(k, 'fire', ['#7fb2ff', '#b38cff', '#7dffb0'][i], x, 2.2, -2.32, 0.09)
      }
      // giá vũ khí đứng cạnh quầy + hình nộm tập chém
      box(k, 'wood', C.midWood, -3.6, -2.4, 0.15, 0.3, -0.9, -0.3)
      for (let i = 0; i < 4; i++) boxAt(k, 'brass', '#a9b0b8', 0.06, 1.1, 0.06, at(-3.45 + i * 0.3, 0.85, -0.6, 0.1, 0, 0))
      cyl(k, 'wood', C.darkWood, 2.9, 0.15, -0.7, 0.05, 1.4, 6)
      ball(k, 'paint', '#cdb48a', 2.9, 1.25, -0.7, 0.28, 1.4)
      ball(k, 'paint', '#cdb48a', 2.9, 1.75, -0.7, 0.16)
      break
    }
    case 'smith': {
      box(k, 'stone', C.plinth, -3.9, -2.3, 0.15, 1.1, -2.7, -1.4) // lò rèn
      box(k, 'fire', C.fire, -3.6, -2.6, 1.1, 1.18, -2.4, -1.7)
      box(k, 'stone', C.stone, -3.6, -2.6, 1.18, 5.8, -2.7, -2.0) // ống khói xuyên mái
      box(k, 'brass', C.iron, 1.2, 2.2, 0.75, 0.95, -0.4, 0.0) // đe
      box(k, 'brass', C.iron, 1.5, 1.9, 0.15, 0.75, -0.35, -0.05)
      cyl(k, 'wood', C.midWood, 3.2, 0.15, -0.3, 0.32, 0.7, 10) // thùng nước tôi thép
      for (let i = 0; i < 5; i++) boxAt(k, 'brass', '#9aa0a6', 0.05, 0.9, 0.12, at(-1.5 + i * 0.5, 2.6, -2.68, 0, 0, (i % 2 ? 1 : -1) * 0.15))
      break
    }
    case 'armor': {
      for (const x of [-2.6, 2.6]) {
        cyl(k, 'wood', C.darkWood, x, 0.15, -1.6, 0.04, 1.2, 6)
        box(k, 'brass', '#8f98a3', x - 0.3, x + 0.3, 1.2, 1.95, -1.75, -1.45)
        ball(k, 'brass', '#8f98a3', x, 2.15, -1.6, 0.2)
      }
      for (const x of [-1.2, 0, 1.2]) {
        k.add('brass', new THREE.CylinderGeometry(0.42, 0.42, 0.06, 12), x === 0 ? '#b0874a' : '#7d8794', at(x, 2.5, -2.66, Math.PI / 2, 0, 0))
      }
      break
    }
    case 'potion': {
      for (const y of [0.9, 1.6, 2.3]) {
        box(k, 'wood', C.darkWood, -3.8, 3.8, y, y + 0.05, -2.7, -2.3, 'x')
        for (let x = -3.6; x < 3.6; x += 0.28) {
          const col = ['#c0392b', '#2f6fb0', '#27ae60', '#8e44ad', '#e1b12c'][Math.floor(rand() * 5)]
          cyl(k, 'glass', '#ffffff', x, y + 0.05, -2.5, 0.07, 0.18, 6)
          ball(k, 'paint', col, x, y + 0.13, -2.5, 0.075)
        }
      }
      cyl(k, 'brass', C.iron, 2.8, 0.15, -0.6, 0.45, 0.6, 12, 0.5) // vạc
      ball(k, 'paint', '#4caf50', 2.8, 0.72, -0.6, 0.4, 0.15)
      break
    }
    case 'general': {
      for (const [x, z, s] of [[-3.2, -2.2, 0.8], [-2.3, -2.3, 0.6], [-3.2, -2.2, 0.55]] as const) {
        const y = s === 0.55 ? 0.95 : 0.15
        box(k, 'wood', '#8a6a44', x - s / 2, x + s / 2, y, y + s, z - s / 2, z + s / 2)
      }
      for (const x of [2.6, 3.3]) cyl(k, 'wood', C.midWood, x, 0.15, -2.2, 0.32, 0.85, 10)
      for (const x of [0.8, 1.5]) ball(k, 'paint', '#cdb48a', x, 0.45, -2.3, 0.33, 1.1)
      for (let x = -2.5; x <= 2.5; x += 1.25) {
        box(k, 'brass', C.iron, x - 0.1, x + 0.1, 3.0, 3.3, -0.2, 0.2)
        box(k, 'fire', C.fire, x - 0.07, x + 0.07, 3.03, 3.27, -0.13, 0.13)
      }
      break
    }
    case 'magic': {
      cyl(k, 'wood', C.darkWood, 0, 1.0, 1.9, 0.12, 0.08, 8)
      ball(k, 'glass', '#ffffff', 0, 1.3, 1.9, 0.22)
      ball(k, 'fire', '#b38cff', 0, 1.3, 1.9, 0.12)
      for (let i = 0; i < 4; i++) boxAt(k, 'wood', '#5a3a6a', 0.06, 1.6, 0.06, at(-3.4 + i * 0.3, 0.95, -2.5, 0.15, 0, 0))
      for (let i = 0; i < 4; i++) ball(k, 'paint', ['#3fa7d6', '#c0392b', '#8e44ad', '#27ae60'][i], -3.4 + i * 0.3, 1.8, -2.4, 0.07)
      for (let y = 0.6; y < 3.0; y += 0.6) box(k, 'wood', C.darkWood, 1.5, 3.8, y, y + 0.04, -2.7, -2.35, 'x')
      for (let x = 1.6; x < 3.7; x += 0.12) {
        const y = 0.6 + Math.floor(rand() * 4) * 0.6
        box(k, 'paint', ['#4b2f55', '#2d4a6b', '#7a2a24'][Math.floor(rand() * 3)], x, x + 0.08, y + 0.04, y + 0.4, -2.65, -2.4)
      }
      break
    }
    case 'buyer': {
      cyl(k, 'brass', C.brass, -2.5, 0.15, -1.0, 0.05, 1.6, 6)
      box(k, 'brass', C.brass, -3.2, -1.8, 1.72, 1.76, -1.04, -0.96, 'x')
      for (const dx of [-0.65, 0.65]) cyl(k, 'brass', C.brass, -2.5 + dx, 1.3, -1.0, 0.22, 0.04, 12)
      for (const [x, c] of [[1.0, '#b87333'], [2.0, '#4a4a4a'], [3.0, '#a5a9ad']] as const) {
        for (let i = 0; i < 7; i++) ball(k, 'paint', c, x + (rand() - 0.5) * 0.6, 0.25 + rand() * 0.2, -2.0 + (rand() - 0.5) * 0.6, 0.15)
      }
      box(k, 'paint', '#2b3a33', -1.0, 1.0, 1.4, 2.6, -2.69, -2.66) // bảng giá phấn
      for (let i = 0; i < 4; i++) box(k, 'paint', '#e8e8e0', -0.8, 0.4 + rand() * 0.4, 2.35 - i * 0.25, 2.38 - i * 0.25, -2.66, -2.65)
      break
    }
    case 'consign': {
      for (const x of [-2.8, 2.8]) {
        box(k, 'wood', C.darkWood, x - 0.6, x + 0.6, 0.15, 1.0, -2.0, -1.3)
        box(k, 'glass', '#ffffff', x - 0.58, x + 0.58, 1.0, 1.45, -1.98, -1.32)
        ball(k, 'paint', ['#8e44ad', '#e1b12c'][x > 0 ? 1 : 0], x, 1.15, -1.65, 0.1)
      }
      for (let i = 0; i < 5; i++) boxAt(k, 'brass', '#c0c4c8', 0.06, 1.1, 0.12, at(-1.2 + i * 0.6, 2.4, -2.66, 0, 0, 0.6))
      box(k, 'wood', C.darkWood, -1.6, 1.6, 1.7, 1.78, -2.7, -2.6, 'x')
      break
    }
    default:
      break
  }
}

/** Một sạp chợ; trả về hộp chặn đường (cục bộ của thế giới) */
export function stall(root: Kit, lot: Lot, rand: () => number): Box {
  const p = lotPlacement(lot)
  const k = placedKit(root, p.x, 0, p.z, p.rotY)
  const svc = SERVICES[lot.service]
  const idx = SERVICE_ORDER.indexOf(lot.service)
  // nền, tường sau, tường bên, cột trước, xà
  box(k, 'stone', C.plinth, -HW, HW, 0, 0.15, -HD, COUNTER_Z + 0.4, 'x')
  box(k, 'plaster', C.plaster, -HW, HW, 0, WALL_H, -HD, -HD + 0.3, 'x')
  for (const s of [-1, 1]) {
    box(k, 'plaster', C.plaster, s * HW - 0.3, s * HW, 0, WALL_H, -HD, COUNTER_Z + 0.4, 'z')
    box(k, 'wood', C.darkWood, s * HW - 0.32, s * HW + 0.02, 0, WALL_H + 0.1, COUNTER_Z + 0.25, COUNTER_Z + 0.45)
    boxAt(k, 'wood', C.darkWood, 0.12, 0.12, 2.0, at(s * (HW + 0.02), 2.3, -0.2, 0.9, 0, 0), 'z')
  }
  box(k, 'wood', C.darkWood, -HW, HW, WALL_H - 0.2, WALL_H, COUNTER_Z + 0.25, COUNTER_Z + 0.45, 'x')
  // mái đơn dốc ra phía đường; tường sau và mép tường bên nâng lên tới mái để không hở khe
  k.add('roof', ROOF_GEO, shade(svc.color, 0.55), at(0, WALL_H + 0.55, -0.1, ROOF_TILT, 0, 0))
  box(k, 'plaster', C.plaster, -HW, HW, WALL_H, WALL_H + 1.0, -HD, -HD + 0.3, 'x')
  for (const s of [-1, 1]) boxAt(k, 'plaster', C.plaster, 0.3, 1.2, LOT.d - 0.4, at(s * (HW - 0.15), WALL_H - 0.15, -0.2, ROOF_TILT, 0, 0), 'z')
  // mái hiên sọc: màu tiệm xen màu kem
  const strips = 9
  for (let i = 0; i < strips; i++) {
    const x0 = -HW + 0.2 + (i * (LOT.w - 0.4)) / strips
    const x1 = -HW + 0.2 + ((i + 1) * (LOT.w - 0.4)) / strips
    boxAt(k, 'cloth', i % 2 ? '#f0e3c4' : svc.color, x1 - x0, 0.03, 1.7, at((x0 + x1) / 2, 3.0, COUNTER_Z + 1.1, 0.45, 0, 0))
  }
  // quầy gỗ có dải màu tiệm
  box(k, 'wood', C.darkWood, -3.7, 3.7, 0.15, 1.0, COUNTER_Z - 0.3, COUNTER_Z + 0.3, 'x')
  box(k, 'wood', C.midWood, -3.8, 3.8, 1.0, 1.07, COUNTER_Z - 0.35, COUNTER_Z + 0.35, 'x')
  box(k, 'paint', svc.color, -3.7, 3.7, 0.55, 0.75, COUNTER_Z + 0.3, COUNTER_Z + 0.32, 'x')
  // biển tên trên mái hiên + biển tròn treo
  box(k, 'wood', C.darkWood, -2.3, 2.3, 3.55, 4.25, COUNTER_Z + 0.46, COUNTER_Z + 0.56, 'x')
  k.add('sign', cellPlane(4.4, 1.1, boardCell(idx)), null, at(0, 3.9, COUNTER_Z + 0.58))
  box(k, 'brass', C.iron, HW - 0.02, HW + 0.05, 3.95, 4.0, COUNTER_Z + 0.35, COUNTER_Z + 1.5)
  k.add('sign', cellPlane(0.95, 0.95, iconCell(idx)), null, at(HW + 0.02, 3.4, COUNTER_Z + 1.1, 0, Math.PI / 2, 0))
  props(k, lot.service, rand)
  // hộp chặn: cả sạp tới mặt trước quầy (cục bộ → thế giới)
  const c = Math.abs(Math.sin(p.rotY)) > 0.5
  const zFront = COUNTER_Z + 0.35
  const lz0 = -HD
  const lz1 = zFront
  // sạp xoay ±90°: trục z cục bộ thành trục x thế giới
  if (c) {
    const s = Math.sin(p.rotY)
    const xa = p.x + lz0 * s
    const xb = p.x + lz1 * s
    return { x0: Math.min(xa, xb), x1: Math.max(xa, xb), z0: p.z - HW, z1: p.z + HW, y0: 0, y1: 6 }
  }
  return { x0: p.x - HW, x1: p.x + HW, z0: p.z + lz0, z1: p.z + lz1, y0: 0, y1: 6 }
}
