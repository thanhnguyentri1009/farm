import * as THREE from 'three'
import { at } from '../../shared/engine/geoKit'
import { C, type Kit, ball, box, boxAt, cyl, placedKit } from '../../shared/guild/kit'
import type { Box } from '../../shared/guild/layout'
import { COACH_STATION, DUNGEON_GATE, INN_HOUSE, STORAGE_HOUSE } from '../data/town'
import { GROTTO_CELL, SERVICE_ORDER, boardCell, cellPlane, iconCell } from './townAtlas'

/*
 * Nhà kín của Deerbrook (kho, quán trọ), trạm xe ngựa, cổng hầm ngục. Toạ độ cục bộ: gốc giữa nhà trên mặt đất, +z là mặt tiền.
 * Mỗi hàm trả về hộp chặn đường theo toạ độ thế giới (đã xoay).
 */

const PLINTH = 1.0
const TIM = 0.16

type Placement = { x: number; z: number; rotY: number }

/** Hộp cục bộ (quanh gốc của nhà) → hộp thế giới, chỉ cho góc quay bội số 90° */
export function worldBox(p: Placement, x0: number, x1: number, z0: number, z1: number, y1 = 6): Box {
  const c = Math.round(Math.cos(p.rotY))
  const s = Math.round(Math.sin(p.rotY))
  const xs = [x0, x1].flatMap((x) => [z0, z1].map((z) => p.x + x * c + z * s))
  const zs = [x0, x1].flatMap((x) => [z0, z1].map((z) => p.z - x * s + z * c))
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), y0: -1, y1 }
}

function glassPane(k: Kit, x: number, y: number, z: number, w: number, h: number) {
  k.add('glass', new THREE.PlaneGeometry(w, h), '#ffffff', at(x, y, z + 0.03))
  box(k, 'wood', C.darkWood, x - w / 2 - 0.08, x + w / 2 + 0.08, y - h / 2 - 0.1, y - h / 2, z, z + 0.12, 'x')
  box(k, 'wood', C.darkWood, x - w / 2 - 0.08, x + w / 2 + 0.08, y + h / 2, y + h / 2 + 0.08, z, z + 0.06, 'x')
  box(k, 'wood', C.darkWood, x - 0.03, x + 0.03, y - h / 2, y + h / 2, z, z + 0.06)
}

/** Nhà một khối: nền đá cao 1 m, tường trát khung gỗ, mái hai mái nóc chạy theo x, hồi tam giác hai bên */
function house(k: Kit, w: number, d: number, h: number, roof: string, pitch = 0.68) {
  const hw = w / 2
  const hd = d / 2
  box(k, 'stone', C.stone, -hw, hw, 0, PLINTH, -hd, hd, 'x')
  box(k, 'plaster', C.plaster, -hw + 0.05, hw - 0.05, PLINTH, h, -hd + 0.05, hd - 0.05, 'x')
  // khung gỗ mặt trước + sau: cột đều, xà ngang trên / dưới, giằng chéo ở hai đầu
  for (const s of [-1, 1]) {
    const z = s * (hd - 0.05)
    const z0 = s > 0 ? z : z - 0.06
    for (let x = -hw + 0.08; x <= hw; x += w / Math.round(w / 1.6)) box(k, 'wood', C.darkWood, x - TIM / 2, x + TIM / 2, PLINTH, h, z0, z0 + 0.06)
    for (const y of [PLINTH, h - TIM]) box(k, 'wood', C.darkWood, -hw, hw, y, y + TIM, z0, z0 + 0.06, 'x')
  }
  // mái
  const rise = hd * Math.tan(pitch)
  const over = 0.55
  const len = (hd + over) / Math.cos(pitch)
  for (const s of [-1, 1]) {
    const zm = (s * (hd + over)) / 2
    const ym = h + rise / 2 - (over * Math.tan(pitch)) / 2 + 0.1
    boxAt(k, 'roof', roof, w + 0.9, 0.2, len, at(0, ym, zm, s * pitch, 0, 0))
  }
  box(k, 'wood', C.darkWood, -hw - 0.45, hw + 0.45, h + rise + 0.05, h + rise + 0.22, -0.1, 0.1, 'x')
  // hồi tam giác
  const sh = new THREE.Shape()
  sh.moveTo(-hd + 0.05, h)
  sh.lineTo(hd - 0.05, h)
  sh.lineTo(0, h + rise)
  sh.closePath()
  const tri = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: false })
  const uv = tri.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 3, uv.getY(i) / 3)
  for (const x0 of [-hw + 0.05, hw - 0.15]) k.add('plaster', tri, C.plaster, at(x0 + 0.1, 0, 0, 0, -Math.PI / 2, 0))
  for (const s of [-1, 1]) {
    const x = s * (hw - 0.02)
    box(k, 'wood', C.darkWood, x - 0.06, x + 0.06, h - 0.02, h + 0.14, -hd, hd, 'z')
    box(k, 'wood', C.darkWood, x - 0.06, x + 0.06, h, h + rise - 0.15, -0.08, 0.08)
  }
  return { hw, hd, rise }
}

/** Cửa đi: khung đá, cánh gỗ đai sắt, bậc đá */
function door(k: Kit, x: number, z: number, w = 1.4, h = 2.5) {
  box(k, 'stone', C.quoin, x - w / 2 - 0.25, x + w / 2 + 0.25, 0, h + 0.3, z, z + 0.12, 'x')
  box(k, 'wood', C.darkWood, x - w / 2, x + w / 2, 0.1, h, z + 0.1, z + 0.18, 'y')
  for (const y of [0.6, h - 0.5]) box(k, 'brass', C.iron, x - w / 2, x + w / 2, y, y + 0.08, z + 0.18, z + 0.2, 'x')
  ball(k, 'brass', C.brass, x + w / 2 - 0.2, 1.15, z + 0.22, 0.05)
  box(k, 'stone', C.plinth, x - w / 2 - 0.4, x + w / 2 + 0.4, 0, 0.12, z, z + 0.7, 'x')
}

/** Biển tên trên cửa (ô boardCell của dịch vụ) */
function signBoard(k: Kit, service: (typeof SERVICE_ORDER)[number], x: number, y: number, z: number, w = 3.6) {
  const i = SERVICE_ORDER.indexOf(service)
  box(k, 'wood', C.darkWood, x - w / 2 - 0.1, x + w / 2 + 0.1, y - w / 8 - 0.1, y + w / 8 + 0.1, z, z + 0.1, 'x')
  k.add('sign', cellPlane(w, w / 4, boardCell(i)), null, at(x, y, z + 0.12))
}

/** Biển tròn treo trên tay đỡ, quay vuông góc mặt tiền */
function hangingIcon(k: Kit, service: (typeof SERVICE_ORDER)[number], x: number, y: number, z: number) {
  box(k, 'brass', C.iron, x - 0.03, x + 0.03, y + 0.55, y + 0.6, z, z + 1.3)
  k.add('sign', cellPlane(0.9, 0.9, iconCell(SERVICE_ORDER.indexOf(service))), null, at(x, y, z + 0.85, 0, Math.PI / 2, 0))
}

function lantern(k: Kit, x: number, y: number, z: number) {
  box(k, 'brass', C.iron, x - 0.13, x + 0.13, y - 0.2, y + 0.2, z - 0.13, z + 0.13)
  box(k, 'fire', C.fire, x - 0.09, x + 0.09, y - 0.16, y + 0.16, z - 0.14, z + 0.14)
}

function crate(k: Kit, x: number, z: number, s: number, y = 0, rot = 0) {
  boxAt(k, 'wood', '#8a6a44', s, s, s, at(x, y + s / 2, z, 0, rot, 0))
}

/** Kho đồ: nhà đá nặng, cửa đôi đai sắt, thùng gỗ chồng bên hông */
export function storageHouse(root: Kit): Box[] {
  const p = STORAGE_HOUSE
  const k = placedKit(root, p.x, 0, p.z, p.rotY)
  const { hd } = house(k, p.w, p.d, 4.4, '#4a4f55', 0.62)
  box(k, 'stone', C.stone, -p.w / 2, p.w / 2, PLINTH, 2.0, -hd, hd, 'x') // phần đá cao hơn: nhà kho chắc chắn
  door(k, 0, hd, 2.0, 2.6)
  for (const x of [-2.9, 2.9]) glassPane(k, x, 3.0, hd, 0.9, 1.0)
  signBoard(k, 'storage', 0, 3.6, hd + 0.05, 3.0)
  hangingIcon(k, 'storage', p.w / 2 - 0.2, 2.6, hd)
  crate(k, -4.0, hd + 0.9, 0.8)
  crate(k, -3.1, hd + 0.8, 0.7, 0, 0.3)
  crate(k, -3.9, hd + 0.9, 0.6, 0.8, 0.2)
  return [worldBox(p, -p.w / 2, p.w / 2, -hd, hd), worldBox(p, -4.5, -2.7, hd, hd + 1.4, 2)]
}

/** Quán trọ hai tầng: hiên có cột, ghế băng, đèn lồng, ống khói */
export function innHouse(root: Kit): Box[] {
  const p = INN_HOUSE
  const k = placedKit(root, p.x, 0, p.z, p.rotY)
  const { hd } = house(k, p.w, p.d, 6.0, '#7a3b2a', 0.7)
  box(k, 'wood', C.darkWood, -p.w / 2, p.w / 2, 3.3, 3.45, hd - 0.05, hd + 0.12, 'x') // dầm phân tầng
  door(k, 0, hd, 1.6, 2.5)
  for (const x of [-3.6, -1.9, 1.9, 3.6]) glassPane(k, x, 2.0, hd, 0.9, 1.1)
  for (const x of [-3.8, -1.3, 1.3, 3.8]) glassPane(k, x, 4.7, hd, 0.85, 1.0)
  // hiên
  for (const x of [-4.6, -1.6, 1.6, 4.6]) cyl(k, 'wood', C.darkWood, x, 0, hd + 1.9, 0.1, 3.1, 8)
  boxAt(k, 'roof', '#7a3b2a', p.w - 0.4, 0.14, 2.4, at(0, 3.25, hd + 1.1, 0.25, 0, 0))
  box(k, 'stone', C.plinth, -p.w / 2 + 0.2, p.w / 2 - 0.2, 0, 0.12, hd, hd + 2.2, 'x')
  signBoard(k, 'inn', 0, 3.85, hd + 0.05, 3.6)
  hangingIcon(k, 'inn', p.w / 2 - 0.25, 2.5, hd + 2.0)
  for (const x of [-3.2, 3.2]) {
    box(k, 'wood', C.midWood, x - 0.9, x + 0.9, 0.42, 0.5, hd + 0.35, hd + 0.75, 'x')
    for (const dx of [-0.75, 0.75]) box(k, 'wood', C.darkWood, x + dx - 0.05, x + dx + 0.05, 0.12, 0.42, hd + 0.4, hd + 0.7)
  }
  for (const x of [-1.6, 1.6]) lantern(k, x, 2.7, hd + 1.9)
  box(k, 'stone', C.stone, 3.0, 4.2, 6.0, 9.6, -1.6, -0.6) // ống khói
  return [worldBox(p, -p.w / 2, p.w / 2, -hd, hd), ...[-4.6, -1.6, 1.6, 4.6].map((x) => worldBox(p, x - 0.15, x + 0.15, hd + 1.75, hd + 2.05, 3.3))]
}

/** Trạm xe ngựa: lán mái nghiêng, cỗ xe, ngựa, bảng giờ chạy */
export function coachStation(root: Kit): Box[] {
  const p = COACH_STATION
  const k = placedKit(root, p.x, 0, p.z, p.rotY)
  box(k, 'stone', C.plinth, -4.5, 4.5, 0, 0.12, -3, 3, 'x')
  for (const x of [-4.2, 0, 4.2]) for (const z of [-2.7, 2.7]) cyl(k, 'wood', C.darkWood, x, 0, z, 0.12, 3.4, 8)
  boxAt(k, 'roof', '#35566f', 9.4, 0.18, 6.6, at(0, 3.6, 0, 0.12, 0, 0))
  box(k, 'plaster', C.plaster, -4.4, 4.4, 0, 2.4, -2.95, -2.75, 'x')
  // cỗ xe: thùng, mui, bốn bánh
  box(k, 'paint', '#35668f', -1.6, 1.6, 0.8, 2.1, -1.6, 0.0, 'x')
  box(k, 'paint', '#1f3d57', -1.7, 1.7, 2.1, 2.3, -1.7, 0.1, 'x')
  glassPane(k, 0, 1.6, 0.0, 0.8, 0.5)
  const wheel = new THREE.CylinderGeometry(0.55, 0.55, 0.12, 14)
  for (const x of [-1.2, 1.2]) for (const z of [-1.7, 0.1]) k.add('wood', wheel, C.darkWood, at(x, 0.55, z, Math.PI / 2, 0, 0))
  box(k, 'wood', C.darkWood, 1.6, 3.4, 0.7, 0.8, -1.0, -0.6, 'x') // càng xe
  // ngựa
  const hx = 3.0
  box(k, 'paint', '#6b4a2e', hx - 0.4, hx + 0.9, 1.0, 1.6, -1.1, -0.5, 'x')
  for (const dx of [-0.25, 0.7]) for (const dz of [-1.0, -0.6]) box(k, 'paint', '#4a3220', hx + dx - 0.07, hx + dx + 0.07, 0, 1.0, dz - 0.07, dz + 0.07)
  boxAt(k, 'paint', '#6b4a2e', 0.3, 0.8, 0.3, at(hx + 1.0, 1.85, -0.8, 0, 0, -0.5))
  boxAt(k, 'paint', '#6b4a2e', 0.55, 0.28, 0.28, at(hx + 1.35, 2.15, -0.8, 0, 0, 0.3))
  box(k, 'paint', '#2a1a10', hx + 0.8, hx + 1.1, 1.6, 2.3, -0.84, -0.76)
  // bảng giờ chạy + biển
  box(k, 'wood', C.darkWood, -4.0, -2.4, 1.0, 2.2, -2.74, -2.7)
  for (let i = 0; i < 4; i++) box(k, 'paint', C.paper, -3.85, -2.55 - (i % 2) * 0.3, 1.9 - i * 0.22, 1.98 - i * 0.22, -2.7, -2.69)
  signBoard(k, 'coach', 0, 3.3, 3.0, 3.2)
  return [worldBox(p, -2.0, 4.6, -1.9, 0.4, 2.5), worldBox(p, -4.5, 4.5, -3.05, -2.65, 3), ...[-4.2, 0, 4.2].map((x) => worldBox(p, x - 0.2, x + 0.2, 2.5, 2.9, 3.4))]
}

/** Cổng hầm ngục: gò đá, vòm đá, lòng tối, hai đuốc, biển "Slime Grotto" */
export function dungeonGate(root: Kit): Box[] {
  const p = DUNGEON_GATE
  const k = placedKit(root, p.x, 0, p.z, p.rotY)
  ball(k, 'stone', '#7b756b', 0, 0, -2.2, 4.2, 0.85)
  ball(k, 'stone', '#6f695f', -2.6, 0, -1.4, 2.4, 0.9)
  ball(k, 'stone', '#6f695f', 2.8, 0, -1.6, 2.2, 0.8)
  for (const s of [-1, 1]) box(k, 'stone', C.quoin, s * 1.6 - 0.35, s * 1.6 + 0.35, 0, 3.0, 1.2, 1.9)
  box(k, 'stone', C.quoin, -2.1, 2.1, 3.0, 3.6, 1.15, 1.95, 'x')
  box(k, 'paint', '#0a0a0c', -1.25, 1.25, 0, 3.0, 1.0, 1.25, 'x')
  for (const s of [-1, 1]) {
    box(k, 'brass', C.iron, s * 2.15 - 0.06, s * 2.15 + 0.06, 1.6, 2.2, 1.9, 2.0)
    k.add('fire', new THREE.ConeGeometry(0.13, 0.35, 6), C.fire, at(s * 2.15, 2.4, 1.95))
  }
  k.add('sign', cellPlane(3.6, 0.9, GROTTO_CELL), null, at(0, 4.1, 1.96))
  box(k, 'wood', C.darkWood, -1.9, 1.9, 3.6, 4.6, 1.84, 1.94, 'x')
  return [worldBox(p, -4.5, 4.5, -5.5, 1.0, 4), worldBox(p, -2.1, -1.2, 1.0, 2.0, 3.6), worldBox(p, 1.2, 2.1, 1.0, 2.0, 3.6)]
}
