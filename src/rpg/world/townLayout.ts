import * as THREE from 'three'
import { GeoKit, at } from '../../shared/engine/geoKit'
import { C, type GuildMat, type Kit, ball, box, cyl } from '../../shared/guild/kit'
import type { Box } from '../../shared/guild/layout'
import type { Collider } from '../../shared/engine/colliders'
import { mulberry32 } from '../../shared/engine/random'
import { FOUNTAIN, GATE_Z, LOTS, MARKET_RECT, NPCS, PLAZA, PLAZA_RECT, STREET, STREET_RECT, TOWN_WALL_T, WALLS_RECT, type Rect } from '../data/town'
import { stall } from './townStalls'
import { coachStation, dungeonGate, innHouse, storageHouse } from './townBuildings'
import { GATE_CELL, cellPlane } from './townAtlas'

/*
 * Dựng toàn bộ phần tĩnh của Deerbrook vào một GeoKit (mỗi vật liệu một mesh), kèm danh sách vật chặn đường.
 * Chạy một lần lúc mount.
 */

export type Round = { x: number; z: number; r: number; y1: number }
export type TownBuild = { geos: Partial<Record<GuildMat, THREE.BufferGeometry>>; boxes: Box[]; rounds: Round[] }

const WALL_H = 4.2
const GATE_HALF = 3.2

/** Lát đá quảng trường + đường chợ (mặt phẳng mỏng, không đổ bóng) */
function paving(k: Kit) {
  const slab = (r: Rect, color: string, top = 0.02) => box(k, 'ground', color, r.x0, r.x1, -0.05, top, r.z0, r.z1, 'x')
  slab(PLAZA_RECT, '#a49a8a')
  // sân chợ giữa hai dãy sạp; đường chính 7 m nổi cao hơn 1 cm cho khỏi nhấp nháy mặt trùng
  slab(MARKET_RECT, '#a39887')
  slab(STREET_RECT, '#8f8576', 0.03)
  // viền đá sẫm hai bên đường chợ
  for (const s of [-1, 1]) box(k, 'ground', '#6e665b', STREET.cx + s * STREET.half - 0.2, STREET.cx + s * STREET.half + 0.2, -0.05, 0.05, STREET.z0, STREET.z1)
  // lối nối đường chợ ra cổng hầm ngục / trạm xe
  box(k, 'ground', '#958b7c', STREET.cx - 13, STREET.cx + 13, -0.05, 0.02, GATE_Z, GATE_Z + 4, 'x')
}

function fountain(k: Kit, rounds: Round[]) {
  const { x, z, r } = FOUNTAIN
  cyl(k, 'stone', C.quoin, x, 0, z, r, 0.7, 24)
  cyl(k, 'paint', '#3f7fa0', x, 0.55, z, r - 0.3, 0.1, 24)
  cyl(k, 'stone', C.stone, x, 0, z, 0.45, 1.9, 10)
  cyl(k, 'stone', C.quoin, x, 1.9, z, 1.2, 0.2, 16, 0.9)
  cyl(k, 'paint', '#5a9fc0', x, 2.05, z, 1.0, 0.06, 16)
  cyl(k, 'stone', C.stone, x, 2.1, z, 0.22, 1.0, 8)
  cyl(k, 'stone', C.quoin, x, 3.1, z, 0.55, 0.14, 12, 0.4)
  ball(k, 'brass', C.brass, x, 3.45, z, 0.18)
  // các tia nước: que mảnh màu sáng
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    k.add('glass', new THREE.CylinderGeometry(0.03, 0.05, 1.2, 4), null, at(x + Math.cos(a) * 0.75, 2.6, z + Math.sin(a) * 0.75, Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6))
  }
  rounds.push({ x, z, r: r + 0.1, y1: 3.5 })
}

function bench(k: Kit, boxes: Box[], x: number, z: number, alongX: boolean) {
  const [w, d] = alongX ? [1.8, 0.5] : [0.5, 1.8]
  box(k, 'wood', C.midWood, x - w / 2, x + w / 2, 0.42, 0.5, z - d / 2, z + d / 2, alongX ? 'x' : 'z')
  for (const s of [-1, 1]) {
    const lx = alongX ? x + s * 0.75 : x
    const lz = alongX ? z : z + s * 0.75
    box(k, 'stone', C.stone, lx - (alongX ? 0.08 : 0.22), lx + (alongX ? 0.08 : 0.22), 0, 0.42, lz - (alongX ? 0.22 : 0.08), lz + (alongX ? 0.22 : 0.08))
  }
  boxes.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0: -1, y1: 0.6 })
}

function streetLamp(k: Kit, rounds: Round[], x: number, z: number) {
  cyl(k, 'stone', C.plinth, x, 0, z, 0.22, 0.4, 8)
  cyl(k, 'brass', C.iron, x, 0.4, z, 0.06, 2.9, 6)
  box(k, 'brass', C.iron, x - 0.2, x + 0.2, 3.3, 3.36, z - 0.2, z + 0.2)
  box(k, 'fire', C.fire, x - 0.14, x + 0.14, 3.36, 3.7, z - 0.14, z + 0.14)
  k.add('brass', new THREE.ConeGeometry(0.28, 0.3, 4), C.iron, at(x, 3.85, z, 0, Math.PI / 4, 0))
  rounds.push({ x, z, r: 0.25, y1: 4 })
}

function flowerBed(k: Kit, boxes: Box[], rand: () => number, x: number, z: number, w: number, d: number) {
  box(k, 'stone', C.quoin, x - w / 2, x + w / 2, 0, 0.4, z - d / 2, z + d / 2, w > d ? 'x' : 'z')
  box(k, 'paint', '#4f3a26', x - w / 2 + 0.12, x + w / 2 - 0.12, 0.4, 0.45, z - d / 2 + 0.12, z + d / 2 - 0.12)
  const n = Math.round(w * d * 3)
  for (let i = 0; i < n; i++) {
    const fx = x + (rand() - 0.5) * (w - 0.4)
    const fz = z + (rand() - 0.5) * (d - 0.4)
    ball(k, 'paint', '#4e7a35', fx, 0.55, fz, 0.16, 0.8)
    ball(k, 'paint', ['#d94f5c', '#f2c14e', '#f6f1e9', '#9b5fc0'][Math.floor(rand() * 4)], fx, 0.7, fz, 0.08)
  }
  boxes.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0: -1, y1: 0.6 })
}

function tree(k: Kit, rounds: Round[], rand: () => number, x: number, z: number) {
  const h = 2.2 + rand() * 1.2
  cyl(k, 'wood', '#5a3d27', x, 0, z, 0.2, h, 7, 0.14)
  const green = ['#4f7a3a', '#5d8a40', '#456f34'][Math.floor(rand() * 3)]
  ball(k, 'paint', green, x, h + 0.6, z, 1.5 + rand() * 0.4, 0.85)
  ball(k, 'paint', green, x + 0.6, h + 0.2, z + 0.3, 1.0, 0.8)
  ball(k, 'paint', green, x - 0.5, h + 1.1, z - 0.4, 0.9, 0.85)
  rounds.push({ x, z, r: 0.35, y1: h })
}

/** Tường thành bao quanh, có răng cưa; cổng ở đầu nam đường chợ với hai tháp và biển tên thị trấn */
function townWalls(k: Kit, boxes: Box[]) {
  const { x0, x1, z0, z1 } = WALLS_RECT
  const t = TOWN_WALL_T / 2
  const seg = (ax0: number, ax1: number, az0: number, az1: number) => {
    box(k, 'stone', C.stone, ax0, ax1, 0, WALL_H, az0, az1, ax1 - ax0 > az1 - az0 ? 'x' : 'z')
    boxes.push({ x0: ax0, x1: ax1, z0: az0, z1: az1, y0: -1, y1: WALL_H + 1 })
    // răng cưa
    const alongX = ax1 - ax0 > az1 - az0
    const len = alongX ? ax1 - ax0 : az1 - az0
    for (let u = 0.4; u < len - 0.4; u += 1.6) {
      if (alongX) box(k, 'stone', C.quoin, ax0 + u, ax0 + u + 0.8, WALL_H, WALL_H + 0.6, az0, az1)
      else box(k, 'stone', C.quoin, ax0, ax1, WALL_H, WALL_H + 0.6, az0 + u, az0 + u + 0.8)
    }
  }
  seg(x0 - t, x1 + t, z1 - t, z1 + t)
  seg(x0 - t, x0 + t, z0, z1)
  seg(x1 - t, x1 + t, z0, z1)
  seg(x0 - t, STREET.cx - GATE_HALF - 1.5, z0 - t, z0 + t)
  seg(STREET.cx + GATE_HALF + 1.5, x1 + t, z0 - t, z0 + t)
  // tháp cổng
  for (const s of [-1, 1]) {
    const cx = STREET.cx + s * (GATE_HALF + 0.8)
    box(k, 'stone', C.quoin, cx - 1.1, cx + 1.1, 0, 7.0, z0 - 1.1, z0 + 1.1)
    k.add('roof', new THREE.ConeGeometry(1.75, 2.6, 4), C.tile, at(cx, 8.3, z0, 0, Math.PI / 4, 0))
    boxes.push({ x0: cx - 1.1, x1: cx + 1.1, z0: z0 - 1.1, z1: z0 + 1.1, y0: -1, y1: 7 })
  }
  // vòm cổng + cánh cổng gỗ đang đóng (mở ở giai đoạn sau)
  box(k, 'stone', C.stone, STREET.cx - GATE_HALF, STREET.cx + GATE_HALF, 4.6, 6.0, z0 - 0.7, z0 + 0.7, 'x')
  box(k, 'wood', C.darkWood, STREET.cx - GATE_HALF + 0.1, STREET.cx + GATE_HALF - 0.1, 0, 4.6, z0 - 0.15, z0 + 0.15, 'y')
  for (const y of [1.0, 3.4]) box(k, 'brass', C.iron, STREET.cx - GATE_HALF, STREET.cx + GATE_HALF, y, y + 0.14, z0 + 0.15, z0 + 0.2, 'x')
  boxes.push({ x0: STREET.cx - GATE_HALF, x1: STREET.cx + GATE_HALF, z0: z0 - 0.3, z1: z0 + 0.3, y0: -1, y1: 6 })
  k.add('sign', cellPlane(4.4, 1.1, GATE_CELL), null, at(STREET.cx, 5.3, z0 + 0.72))
}

export function buildTown(): TownBuild {
  const kit = new GeoKit<GuildMat>()
  const k: Kit = kit
  const boxes: Box[] = []
  const rounds: Round[] = []
  const rand = mulberry32(5150)

  paving(k)
  fountain(k, rounds)
  townWalls(k, boxes)
  for (const lot of LOTS) boxes.push(stall(k, lot, rand))
  boxes.push(...storageHouse(k), ...innHouse(k), ...coachStation(k), ...dungeonGate(k))

  // quảng trường: ghế quanh đài nước, bồn hoa bốn góc, đèn
  const { cx, cz } = PLAZA
  for (const [dx, dz, ax] of [[0, 6.5, true], [0, -6.5, true], [6.5, 0, false], [-6.5, 0, false]] as const) bench(k, boxes, cx + dx, cz + dz, ax)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) flowerBed(k, boxes, rand, cx + sx * 8.8, cz + sz * 8.8, 3.2, 3.2)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) streetLamp(k, rounds, cx + sx * 6.2, cz + sz * 6.2)
  // đèn dọc đường chính + đèn trước khe giữa các sạp; cây bóng mát giữa sân chợ
  for (const z of [4, -7, -18, -29]) for (const s of [-1, 1]) streetLamp(k, rounds, STREET.cx + s * 3.8, z)
  for (const z of [4, -7, -18]) streetLamp(k, rounds, MARKET_RECT.x0 + 0.8, z)
  for (const z of [4, -7, -18, -29]) streetLamp(k, rounds, MARKET_RECT.x1 - 0.8, z)
  for (const z of [9.5, -1.5, -12.5]) for (const s of [-1, 1]) tree(k, rounds, rand, STREET.cx + s * 10, z)
  for (const z of [-1.5, -12.5]) for (const s of [-1, 1]) bench(k, boxes, STREET.cx + s * 10, z + 2.6, true)

  // cây: dọc tường thành và các khoảng trống sau sạp
  const spots: [number, number][] = [
    [15, 60], [15, 50], [15, 40], [15, -22], [15, -30],
    [58, 60], [58, 50], [58, 40], [58, -31],
    [20, 14], [53, 15], [49, 64], [18, 64],
  ]
  for (const [x, z] of spots) tree(k, rounds, rand, x, z)

  // chủ tiệm, lính gác: hình KayKit vẽ ở TownNpcs; ở đây chỉ khối chặn
  for (const n of NPCS) {
    if (!n.service || n.service === 'coach') rounds.push({ x: n.x, z: n.z, r: 0.35, y1: 1.8 })
  }

  return { geos: kit.build(), boxes, rounds }
}

/** Vật chặn của thị trấn → collider; cột mỏng (đèn, thân cây, người) không khai báo độ cao để không chặn camera */
export function townColliders(t: TownBuild): Collider[] {
  return [
    ...t.boxes.map((b): Collider => ({
      kind: 'box', x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, rotY: 0, hw: (b.x1 - b.x0) / 2, hd: (b.z1 - b.z0) / 2, y0: b.y0, y1: b.y1,
    })),
    ...t.rounds.map((r): Collider => (r.r < 0.5 ? { kind: 'circle', x: r.x, z: r.z, r: r.r } : { kind: 'circle', x: r.x, z: r.z, r: r.r, y0: -1, y1: r.y1 })),
  ]
}
