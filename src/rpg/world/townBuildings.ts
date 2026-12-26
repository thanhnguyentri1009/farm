import * as THREE from 'three'
import { at, tubeBetween } from '../../shared/engine/geoKit'
import { C, type Kit, box, boxAt, cyl, placedKit } from '../../shared/guild/kit'
import type { Box } from '../../shared/guild/layout'
import { COACH_STATION, DUNGEON_GATE, INN_HOUSE, STORAGE_HOUSE } from '../data/town'
import { boulderGeometry } from './dungeons/caveModels'
import { GROTTO_CELL, SERVICE_ORDER, boardCell, cellPlane, iconCell } from './townAtlas'
import { DRESSED, PLANK, TIMBER, barrel, beam, casement, chimneyStack, crate, dressed, gableWall, ironBracket, lantern, planter, plankDoor, sack, tiledRoof } from './build/parts'

/*
 * Nhà kín của Deerbrook (kho, quán trọ), trạm xe ngựa, cổng hầm ngục. Toạ độ cục bộ: gốc giữa nhà trên mặt đất, +z là mặt tiền.
 * Mỗi hàm trả về hộp chặn đường theo toạ độ thế giới (đã xoay).
 */

type Placement = { x: number; z: number; rotY: number }

/** Hộp cục bộ (quanh gốc của nhà) → hộp thế giới, chỉ cho góc quay bội số 90° */
export function worldBox(p: Placement, x0: number, x1: number, z0: number, z1: number, y1 = 6): Box {
  const c = Math.round(Math.cos(p.rotY))
  const s = Math.round(Math.sin(p.rotY))
  const xs = [x0, x1].flatMap((x) => [z0, z1].map((z) => p.x + x * c + z * s))
  const zs = [x0, x1].flatMap((x) => [z0, z1].map((z) => p.z - x * s + z * c))
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), y0: -1, y1 }
}

type House = { w: number; d: number; stone: number; h: number; rise: number; roof: string; plaster: string; dormers: number[] }
/** Nhà mái xuôi ra trước: tầng đá có đá góc, phần trên vữa khung gỗ, hai hồi có khung, cửa sổ mái */
function house(k: Kit, o: House) {
  const hw = o.w / 2
  const hd = o.d / 2
  box(k, 'stone', C.stone, -hw, hw, 0, o.stone, -hd, hd, 'x')
  dressed(k, -hw - 0.08, hw + 0.08, 0, 0.32, -hd - 0.08, hd + 0.08, '#8d8475')
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      for (let y = 0.32, i = 0; y < o.stone - 0.1; y += 0.4, i++) {
        const a = i % 2 ? 0.62 : 0.36
        const b = i % 2 ? 0.36 : 0.62
        const x = sx * (hw + 0.04)
        const z = sz * (hd + 0.04)
        const c = i % 2 ? '#b3aa9a' : DRESSED
        dressed(k, Math.min(x, x - sx * a), Math.max(x, x - sx * a), y + 0.01, y + 0.39, Math.min(z, z - sz * 0.1), Math.max(z, z - sz * 0.1), c)
        dressed(k, Math.min(x, x - sx * 0.1), Math.max(x, x - sx * 0.1), y + 0.01, y + 0.39, Math.min(z, z - sz * b), Math.max(z, z - sz * b), c)
      }
  box(k, 'plaster', o.plaster, -hw + 0.03, hw - 0.03, o.stone, o.h, -hd + 0.03, hd - 0.03, 'x')
  const r = placedKit(k, 0, 0, 0, Math.PI / 2)
  tiledRoof(r, { half: hd, z0: -hw, z1: hw, y: o.h, rise: o.rise, color: o.roof })
  for (const z of [-hw + 0.03, hw - 0.13]) gableWall(r, hd - 0.03, o.h, o.rise, z, o.plaster)
  // khung gỗ hai hồi
  for (const s of [-1, 1]) {
    const g = placedKit(k, s * (hw - 0.03), 0, 0, (s * Math.PI) / 2)
    for (const x of [-hd + 0.1, -hd / 3, hd / 3, hd - 0.1]) beam(g, x, o.stone, x, o.h, 0, 0.18, 0.08)
    beam(g, -hd, o.stone + 0.1, hd, o.stone + 0.1, 0, 0.22, 0.1)
    beam(g, -hd, o.h, hd, o.h, 0, 0.22, 0.1)
    beam(g, -hd + 0.2, o.stone + 0.2, -hd / 3 - 0.1, o.h - 0.1, 0, 0.14, 0.06)
    beam(g, hd - 0.2, o.stone + 0.2, hd / 3 + 0.1, o.h - 0.1, 0, 0.14, 0.06)
    beam(g, 0, o.h + 0.1, 0, o.h + o.rise - 0.15, 0, 0.17, 0.08)
    beam(g, -hd * 0.52, o.h + o.rise * 0.46, hd * 0.52, o.h + o.rise * 0.46, 0, 0.16, 0.08)
    casement(g, 0, o.h - 1.05, 0, 0.8, 0.95)
  }
  for (const x of o.dormers) {
    const zf = hd - 0.7
    const y = o.h + 0.25
    box(k, 'plaster', o.plaster, x - 0.68, x + 0.68, y, y + 1.45, zf - 1.8, zf)
    for (const s of [-1, 1]) beam(k, x + s * 0.61, y + 0.2, x + s * 0.61, y + 1.45, zf, 0.14, 0.08)
    casement(k, x, y + 0.85, zf, 0.76, 0.85)
    const d = placedKit(k, x, 0, 0, 0)
    gableWall(d, 0.68, y + 1.45, 0.68, zf - 0.1, o.plaster)
    tiledRoof(d, { half: 0.68, z0: zf - 2.1, z1: zf, y: y + 1.45, rise: 0.68, color: o.roof, over: 0.26, gables: ['front'] })
  }
  return { hw, hd }
}

/** Khung gỗ một đoạn tường mặt tiền: cột chia ô, xà trên dưới, giằng chéo ở hai ô ngoài */
function frame(k: Kit, posts: number[], y0: number, y1: number, z: number) {
  const a = posts[0]
  const b = posts[posts.length - 1]
  beam(k, a - 0.1, y0 + 0.1, b + 0.1, y0 + 0.1, z, 0.22, 0.12)
  beam(k, a - 0.1, y1 - 0.1, b + 0.1, y1 - 0.1, z, 0.2, 0.12)
  for (const x of posts) beam(k, x, y0 + 0.2, x, y1 - 0.2, z, 0.18, 0.1)
  const n = posts.length
  beam(k, a + 0.1, y0 + 0.2, posts[1] - 0.1, y1 - 0.2, z, 0.14, 0.07)
  beam(k, b - 0.1, y0 + 0.2, posts[n - 2] + 0.1, y1 - 0.2, z, 0.14, 0.07)
}

/** Biển tên trên cửa (ô boardCell của dịch vụ) */
function signBoard(k: Kit, service: (typeof SERVICE_ORDER)[number], x: number, y: number, z: number, w = 3.6) {
  const i = SERVICE_ORDER.indexOf(service)
  box(k, 'wood', TIMBER, x - w / 2 - 0.1, x + w / 2 + 0.1, y - w / 8 - 0.1, y + w / 8 + 0.1, z, z + 0.1, 'x')
  k.add('sign', cellPlane(w, w / 4, boardCell(i)), null, at(x, y, z + 0.12))
}

/** Biển tròn treo trên tay đỡ, quay vuông góc mặt tiền */
function hangingIcon(k: Kit, service: (typeof SERVICE_ORDER)[number], x: number, y: number, z: number) {
  ironBracket(k, x, y + 0.52, z, 1.35)
  k.add('sign', cellPlane(0.9, 0.9, iconCell(SERVICE_ORDER.indexOf(service))), null, at(x, y, z + 0.85, 0, Math.PI / 2, 0))
}

/** Kho đồ: tầng đá dày, cửa đôi lớn, cửa sổ nhỏ, cần cẩu kéo hàng lên gác, thùng hàng bên hông */
export function storageHouse(root: Kit): Box[] {
  const p = STORAGE_HOUSE
  const k = placedKit(root, p.x, 0, p.z, p.rotY)
  const { hd, hw } = house(k, { w: p.w, d: p.d, stone: 3.0, h: 5.2, rise: 3.0, roof: '#8d959c', plaster: '#d9cdb2', dormers: [] })
  plankDoor(k, 0, hd, 2.1, 2.45)
  box(k, 'brass', C.iron, -0.02, 0.02, 0.2, 2.4, hd + 0.05, hd + 0.08)
  for (const x of [-3.05, 3.05]) {
    casement(k, x, 1.75, hd, 0.7, 0.85)
    for (const dx of [-0.17, 0, 0.17]) cyl(k, 'brass', C.iron, x + dx, 1.33, hd + 0.17, 0.014, 0.85, 5)
  }
  frame(k, [-hw + 0.12, -2.3, -0.75, 0.75, 2.3, hw - 0.12], 3.0, 5.2, hd - 0.03)
  // cửa gác + cần cẩu
  box(k, 'wood', '#8a6040', -0.62, 0.62, 3.42, 4.95, hd - 0.03, hd + 0.05)
  box(k, 'brass', C.iron, -0.62, 0.62, 3.6, 3.68, hd + 0.05, hd + 0.07, 'x')
  box(k, 'brass', C.iron, -0.62, 0.62, 4.5, 4.58, hd + 0.05, hd + 0.07, 'x')
  box(k, 'wood', TIMBER, 1.0, 1.18, 5.0, 5.18, hd - 0.3, hd + 1.5, 'z')
  k.add('wood', new THREE.CylinderGeometry(0.13, 0.13, 0.08, 12).rotateZ(Math.PI / 2), PLANK, at(1.09, 4.88, hd + 1.35))
  k.add('cloth', tubeBetween({ x: 1.09, y: 4.85, z: hd + 1.48 }, { x: 1.09, y: 3.1, z: hd + 1.48 }, 0.018, 5), '#c9b58a')
  sack(k, 1.09, 2.5, hd + 1.48, 0.95)
  // hai cửa sổ lệch hai bên biển tên
  signBoard(k, 'storage', 0, 2.98, hd + 0.16, 2.9)
  hangingIcon(k, 'storage', hw - 0.2, 2.35, hd + 0.05)
  for (const x of [-1.55, 1.55]) lantern(k, x, 2.2, hd + 0.22, 1.2)
  crate(k, -4.0, 0, hd + 0.9, 0.8)
  crate(k, -3.1, 0, hd + 0.8, 0.7, 0.3)
  crate(k, -3.9, 0.8, hd + 0.9, 0.6, 0.2)
  barrel(k, 3.9, 0, hd + 0.5)
  chimneyStack(k, -2.8, -1.2, 5.6, 8.9)
  return [worldBox(p, -hw, hw, -hd, hd), worldBox(p, -4.5, -2.7, hd, hd + 1.4, 2), worldBox(p, 3.55, 4.25, hd, hd + 0.85, 1.5)]
}

const INN_POSTS = [-4.6, -1.6, 1.6, 4.6]
/** Quán trọ: tầng trệt đá, tầng trên khung gỗ có bồn hoa cửa sổ, hiên ngói có cột chống, bàn thùng rượu */
export function innHouse(root: Kit): Box[] {
  const p = INN_HOUSE
  const k = placedKit(root, p.x, 0, p.z, p.rotY)
  const { hd, hw } = house(k, { w: p.w, d: p.d, stone: 3.25, h: 6.3, rise: 3.9, roof: '#a86a52', plaster: '#ece0c2', dormers: [-3.1, 0, 3.1] })
  // tầng trệt
  plankDoor(k, 0, hd, 1.5, 2.3, '#7a4a30')
  for (const x of [-3.9, -2.1, 2.1, 3.9]) casement(k, x, 1.75, hd, 0.95, 1.15)
  // tầng trên
  frame(k, [-hw + 0.12, -4.3, -2.75, -2.05, -0.75, 0.75, 2.05, 2.75, 4.3, hw - 0.12], 3.25, 6.3, hd - 0.03)
  for (const x of [-3.52, 3.52]) casement(k, x, 5.05, hd - 0.03, 0.85, 1.1, { shutter: '#6d4634', flowers: true })
  for (const x of [-1.4, 1.4]) casement(k, x, 5.05, hd - 0.03, 0.85, 1.1, { flowers: true })
  casement(k, 0, 5.2, hd - 0.03, 0.9, 0.95)
  // hiên: sàn đá, cột gỗ trên đế đá, xà, kèo, mái ngói từng hàng
  dressed(k, -hw + 0.2, hw - 0.2, 0, 0.12, hd, hd + 2.2, '#9a9182')
  const zp = hd + 1.9
  for (const x of INN_POSTS) {
    dressed(k, x - 0.19, x + 0.19, 0, 0.5, zp - 0.19, zp + 0.19)
    box(k, 'wood', TIMBER, x - 0.11, x + 0.11, 0.5, 2.8, zp - 0.11, zp + 0.11)
    for (const s of [-1, 1]) if (Math.abs(x + s * 0.7) < 4.8) beam(k, x + s * 0.08, 2.2, x + s * 0.65, 2.75, zp - 0.06, 0.12, 0.1)
  }
  box(k, 'wood', TIMBER, -hw + 0.35, hw - 0.35, 2.75, 2.97, zp - 0.13, zp + 0.13, 'x')
  const slope = 0.32
  for (let x = -hw + 0.5; x <= hw - 0.4; x += 0.85) boxAt(k, 'wood', TIMBER, 0.1, 0.13, 2.55, at(x, 3.2, hd + 1.15, slope, 0, 0), 'z')
  for (let i = 0; i < 6; i++) {
    const u = 0.12 + i * 0.44
    boxAt(k, 'roof', '#a86a52', p.w - 0.3, 0.07, 0.52, at(0, 3.72 - u * Math.sin(slope), hd + u * Math.cos(slope), slope - 0.07, 0, 0))
  }
  signBoard(k, 'inn', 0, 4.12, hd + 0.1, 3.4)
  hangingIcon(k, 'inn', hw - 0.3, 2.2, zp + 0.1)
  // ghế băng có tay vịn, thùng rượu, chậu hoa
  for (const x of [-3.0, 3.0]) {
    box(k, 'wood', PLANK, x - 0.9, x + 0.9, 0.46, 0.52, hd + 0.3, hd + 0.72, 'x')
    box(k, 'wood', PLANK, x - 0.9, x + 0.9, 0.72, 0.98, hd + 0.24, hd + 0.29, 'x')
    for (const dx of [-0.82, 0.82]) box(k, 'wood', TIMBER, x + dx - 0.045, x + dx + 0.045, 0.12, 1.02, hd + 0.24, hd + 0.33)
    for (const dx of [-0.82, 0.82]) box(k, 'wood', TIMBER, x + dx - 0.045, x + dx + 0.045, 0.12, 0.46, hd + 0.6, hd + 0.69)
  }
  for (const x of [-1.6, 1.6]) {
    ironBracket(k, x, 2.62, zp + 0.1, 0.42)
    lantern(k, x, 2.25, zp + 0.42, 1.2)
  }
  for (const s of [-1, 1]) planter(k, s * 1.35, hd + 0.35, s < 0 ? '#d9434e' : '#e8a33a')
  barrel(k, -4.75, 0.12, hd + 0.45)
  chimneyStack(k, 3.7, -1.6, 6.6, 11.0, 1.1)
  chimneyStack(k, -3.9, -1.6, 6.6, 10.6, 0.85)
  return [worldBox(p, -hw, hw, -hd, hd), ...INN_POSTS.map((x) => worldBox(p, x - 0.18, x + 0.18, zp - 0.18, zp + 0.18, 3.3))]
}

/** Bánh xe gỗ: vành, nan hoa, moay ơ (trục dọc z) */
function wheel(k: Kit, x: number, y: number, z: number, r: number) {
  k.add('wood', new THREE.TorusGeometry(r - 0.05, 0.05, 6, 20), TIMBER, at(x, y, z))
  k.add('brass', new THREE.TorusGeometry(r, 0.02, 4, 20), C.iron, at(x, y, z))
  for (let i = 0; i < 5; i++) boxAt(k, 'wood', PLANK, 0.055, r * 2 - 0.12, 0.05, at(x, y, z, 0, 0, (i * Math.PI) / 5))
  k.add('wood', new THREE.CylinderGeometry(0.1, 0.1, 0.2, 9).rotateX(Math.PI / 2), TIMBER, at(x, y, z))
}

/** Ngựa đứng quay +x: các khối tròn thuôn nối nhau, bờm, đuôi, dây cương */
function horse(k: Kit, x: number, z: number) {
  const coat = '#6b4327'
  const dark = '#2a1a12'
  const orb = (px: number, py: number, rx: number, ry: number, rz: number, tilt = 0, c = coat) => k.add('paint', HORSE_ORB, c, at(x + px, py, z, 0, 0, tilt, rx, ry, rz))
  orb(-0.55, 1.22, 0.42, 0.37, 0.31)
  orb(-0.05, 1.2, 0.68, 0.33, 0.3)
  orb(0.5, 1.22, 0.36, 0.38, 0.28)
  orb(0.82, 1.55, 0.5, 0.21, 0.15, 0.95)
  orb(1.1, 1.92, 0.2, 0.15, 0.115)
  orb(1.28, 1.82, 0.25, 0.1, 0.085, -0.6)
  orb(1.42, 1.72, 0.08, 0.075, 0.07, 0, dark)
  for (const s of [-1, 1]) {
    k.add('paint', new THREE.ConeGeometry(0.035, 0.14, 5), coat, at(x + 1.0, 2.1, z + s * 0.07, s * 0.2, 0, 0.15))
    for (const [px, bend] of [[-0.68, -0.09], [0.52, 0.03]] as const) {
      const lz = z + s * 0.17
      k.add('paint', leg(0.105, 0.055, { x: x + px, y: 1.15, z: lz }, { x: x + px + bend, y: 0.6, z: lz }), coat)
      k.add('paint', leg(0.055, 0.04, { x: x + px + bend, y: 0.62, z: lz }, { x: x + px + bend * 0.4, y: 0.12, z: lz }), dark)
      cyl(k, 'paint', dark, x + px + bend * 0.4 + 0.02, 0, lz, 0.075, 0.13, 7, 0.055)
    }
  }
  // bờm, đuôi, yên cương
  for (let i = 0; i < 8; i++) {
    const u = i / 7
    k.add('paint', HORSE_ORB, dark, at(x + 0.5 + u * 0.52, 1.6 + u * 0.46, z, 0, 0, 0.9, 0.1, 0.1, 0.035))
  }
  k.add('paint', leg(0.05, 0.075, { x: x - 0.93, y: 1.4, z }, { x: x - 1.08, y: 0.72, z }), dark)
  k.add('cloth', new THREE.CylinderGeometry(0.35, 0.35, 0.5, 14, 1, true, -Math.PI * 0.95, Math.PI * 1.9).rotateZ(Math.PI / 2), '#7a2f2a', at(x + 0.02, 1.2, z))
  k.add('cloth', new THREE.TorusGeometry(0.29, 0.045, 5, 14), '#3a2618', at(x + 0.66, 1.36, z, 0, Math.PI / 2, 0, 1, 1.2, 1))
}
const HORSE_ORB = new THREE.SphereGeometry(1, 11, 8)
/** Ống thuôn từ a (bán kính ra) tới b (rb) */
function leg(ra: number, rb: number, a: THREE.Vector3Like, b: THREE.Vector3Like) {
  const g = tubeBetween(a, b, 1, 8)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const top = i < p.count / 2
    const c = top ? b : a
    const r = top ? rb : ra
    p.setXYZ(i, c.x + (p.getX(i) - c.x) * r, c.y + (p.getY(i) - c.y) * r, c.z + (p.getZ(i) - c.z) * r)
  }
  return g
}

/** Trạm xe ngựa: lán kèo gỗ mái ngói, cỗ xe thùng cong có bánh nan hoa, ngựa, bảng giờ chạy */
export function coachStation(root: Kit): Box[] {
  const p = COACH_STATION
  const k = placedKit(root, p.x, 0, p.z, p.rotY)
  dressed(k, -4.5, 4.5, 0, 0.1, -3, 3, '#958c7d')
  for (const x of [-4.2, 0, 4.2])
    for (const z of [-2.7, 2.7]) {
      dressed(k, x - 0.2, x + 0.2, 0, 0.4, z - 0.2, z + 0.2)
      box(k, 'wood', TIMBER, x - 0.12, x + 0.12, 0.4, 3.3, z - 0.12, z + 0.12)
      for (const s of [-1, 1]) if (Math.abs(x + s) < 4.6) beam(k, x + s * 0.1, 2.6, x + s * 0.8, 3.25, z - 0.05, 0.12, 0.1)
    }
  for (const z of [-2.7, 2.7]) box(k, 'wood', TIMBER, -4.5, 4.5, 3.25, 3.47, z - 0.13, z + 0.13, 'x')
  for (const x of [-4.2, 0, 4.2]) box(k, 'wood', TIMBER, x - 0.11, x + 0.11, 3.3, 3.5, -2.7, 2.7, 'z')
  tiledRoof(placedKit(k, 0, 0, 0, Math.PI / 2), { half: 2.8, z0: -4.4, z1: 4.4, y: 3.45, rise: 1.9, color: '#7f93a3' })
  for (const s of [-1, 1]) {
    const g = placedKit(k, s * 4.4, 0, 0, (s * Math.PI) / 2)
    beam(g, 0, 3.5, 0, 5.2, 0, 0.16, 0.1)
    beam(g, -1.4, 4.35, 1.4, 4.35, 0, 0.14, 0.1)
  }
  box(k, 'stone', C.stone, -4.4, 4.4, 0, 1.0, -3.0, -2.7, 'x')
  box(k, 'plaster', C.plaster, -4.4, 4.4, 1.0, 3.3, -2.95, -2.75, 'x')
  // cỗ xe: thùng thắt đáy, gờ sơn vàng, mui cong, ghế xà ích, bánh sau to hơn bánh trước
  const body = new THREE.Shape([[-1.0, 0], [0.95, 0], [1.25, 0.5], [1.22, 1.35], [-1.22, 1.35], [-1.25, 0.5]].map(([a, b]) => new THREE.Vector2(a, b)))
  const cab = new THREE.ExtrudeGeometry(body, { depth: 1.3, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 })
  k.add('paint', cab, '#2f5877', at(-0.45, 0.85, -1.45))
  box(k, 'brass', C.brass, -1.72, 0.82, 1.4, 1.44, -0.11, -0.08, 'x')
  k.add('paint', new THREE.CylinderGeometry(0.95, 0.95, 2.7, 18, 1, false, -0.95, 1.9).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), '#1d2f3f', at(-0.45, 1.62, -0.8))
  casement(k, -1.15, 1.8, -0.1, 0.5, 0.45)
  casement(k, 0.25, 1.8, -0.1, 0.5, 0.45)
  box(k, 'paint', '#3a6a8c', -0.78, -0.12, 0.98, 2.12, -0.1, -0.06)
  box(k, 'brass', C.brass, -0.2, -0.16, 1.45, 1.6, -0.06, -0.03)
  box(k, 'wood', TIMBER, 0.85, 1.4, 1.35, 1.43, -1.35, -0.25, 'z')
  boxAt(k, 'wood', TIMBER, 0.06, 0.5, 1.1, at(1.5, 1.05, -0.8, 0, 0, -0.35), 'z')
  box(k, 'wood', TIMBER, -1.7, 1.5, 0.68, 0.8, -1.1, -0.5, 'x')
  for (const z of [-1.62, 0.02]) {
    wheel(k, -1.25, 0.62, z, 0.62)
    wheel(k, 0.95, 0.46, z, 0.46)
  }
  for (const s of [-1, 1]) k.add('wood', tubeBetween({ x: 1.4, y: 0.72, z: -0.8 + s * 0.42 }, { x: 3.7, y: 1.05, z: -0.8 + s * 0.4 }, 0.035, 6), PLANK)
  for (const s of [-1, 1]) lantern(k, 0.95, 1.95, -0.8 + s * 0.85, 0.9)
  crate(k, -1.0, 2.5, -0.8, 0.45, 0.2)
  sack(k, -0.2, 2.52, -0.8, 0.7)
  horse(k, 2.95, -0.8)
  // máng cỏ, bảng giờ chạy + biển
  box(k, 'wood', PLANK, 2.6, 4.0, 0.5, 0.85, -2.65, -2.2, 'x')
  for (const x of [2.7, 3.9]) box(k, 'wood', TIMBER, x - 0.05, x + 0.05, 0, 0.6, -2.6, -2.25)
  for (let i = 0; i < 9; i++) boxAt(k, 'cloth', '#c9a94e', 0.5, 0.05, 0.16, at(2.85 + i * 0.12, 0.88 + (i % 3) * 0.04, -2.42 + (i % 2) * 0.06, 0.3 * (i % 2), i * 1.3, 0.2))
  box(k, 'wood', TIMBER, -4.0, -2.4, 1.0, 2.2, -2.74, -2.7)
  for (let i = 0; i < 4; i++) box(k, 'paint', C.paper, -3.85, -2.55 - (i % 2) * 0.3, 1.9 - i * 0.22, 1.98 - i * 0.22, -2.7, -2.69)
  barrel(k, -3.9, 0.1, -2.2)
  barrel(k, -3.1, 0.1, -2.3, 0.85)
  signBoard(k, 'coach', 0, 3.05, 2.85, 3.2)
  return [worldBox(p, -2.0, 4.6, -1.9, 0.4, 2.5), worldBox(p, -4.5, 4.5, -3.05, -2.65, 3), worldBox(p, -4.3, -2.7, -2.7, -1.8, 1.5), ...[-4.2, 0, 4.2].map((x) => worldBox(p, x - 0.2, x + 0.2, 2.5, 2.9, 3.4))]
}

const ROCK = [3, 8, 14, 21].map((s) => boulderGeometry(s, 2))
/** Cổng hầm ngục: vòm đá đẽo khảm vào vách đá tảng, lòng tối, chậu lửa, biển tên */
export function dungeonGate(root: Kit): Box[] {
  const p = DUNGEON_GATE
  const k = placedKit(root, p.x, 0, p.z, p.rotY)
  // vách đá: tảng lớn xếp lùi dần, vật liệu đá tự nhiên
  const rocks = [[-3.1, 0.7, 0.2, 3.2], [3.1, 0.6, 0.1, 3.1], [-4.0, 0.4, -1.8, 3.6], [4.1, 0.5, -1.9, 3.4], [-2.6, 2.6, -0.4, 2.8], [2.7, 2.7, -0.4, 2.8], [0, 4.3, -0.9, 3.6], [-1.7, 3.9, -1.6, 3.6], [1.9, 3.8, -1.7, 3.4], [0, 2.2, -4.0, 6.2]]
  rocks.forEach(([x, y, z, s], i) => k.add('rock', ROCK[i % 4], i % 3 ? '#b3ab9e' : '#c2bbae', at(x, y, z, i, i * 2.1, 0, s, s, s)))
  for (const s of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const e = i % 2 ? 0.42 : 0.34
      dressed(k, s * 1.62 - e, s * 1.62 + e, i * 0.4 + 0.012, i * 0.4 + 0.388, 1.15 - e * 0.2, 1.9 + e * 0.1, i % 2 ? '#aba292' : DRESSED)
    }
  for (let i = 0; i < 11; i++) {
    const a = ((i + 0.5) / 11) * Math.PI
    boxAt(k, 'plaster', i % 2 ? '#aba292' : DRESSED, i === 5 ? 0.8 : 0.62, 0.47, 0.78, at(Math.cos(a) * 1.62, 2.4 + Math.sin(a) * 1.35, 1.52, 0, 0, a))
  }
  const mouth = new THREE.Shape([new THREE.Vector2(-1.4, 0), new THREE.Vector2(1.4, 0)])
  mouth.lineTo(1.4, 2.4)
  mouth.absellipse(0, 2.4, 1.4, 1.15, 0, Math.PI, false, 0)
  k.add('fire', new THREE.ShapeGeometry(mouth), '#050506', at(0, 0, 1.0))
  dressed(k, -1.9, 1.9, 0, 0.1, 0.9, 2.5, '#8d8475')
  for (const s of [-1, 1]) {
    cyl(k, 'plaster', DRESSED, s * 2.35, 0, 2.15, 0.24, 0.95, 8, 0.17)
    cyl(k, 'brass', C.iron, s * 2.35, 0.95, 2.15, 0.12, 0.22, 10, 0.3)
    for (const [dx, h, c] of [[0, 0.55, C.fire], [0.1, 0.38, '#ff8a3a'], [-0.1, 0.4, '#ffd27a']] as const) k.add('fire', new THREE.ConeGeometry(0.12, h, 6), c, at(s * 2.35 + dx, 1.12 + h / 2, 2.15))
  }
  box(k, 'wood', TIMBER, -1.75, 1.75, 4.02, 4.86, 1.84, 1.94, 'x')
  for (const s of [-1, 1]) box(k, 'brass', C.iron, s * 1.4 - 0.02, s * 1.4 + 0.02, 4.86, 5.3, 1.6, 1.64)
  k.add('sign', cellPlane(3.3, 0.82, GROTTO_CELL), null, at(0, 4.44, 1.96))
  return [worldBox(p, -4.5, 4.5, -5.5, 1.0, 4), worldBox(p, -2.65, -1.2, 1.0, 2.4, 3.6), worldBox(p, 1.2, 2.65, 1.0, 2.4, 3.6)]
}
