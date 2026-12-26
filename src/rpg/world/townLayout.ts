import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { GeoKit, at } from '../../shared/engine/geoKit'
import { C, type GuildMat, type Kit, box, boxAt, cyl, placedKit } from '../../shared/guild/kit'
import type { Box } from '../../shared/guild/layout'
import type { Collider } from '../../shared/engine/colliders'
import { mulberry32 } from '../../shared/engine/random'
import { COURT_TREES, FOUNTAIN, GATE_Z, LOTS, MARKET_RECT, NPCS, PLAZA, PLAZA_RECT, STREET, STREET_RECT, TOWN_WALL_T, WALL_TREES, WALLS_RECT, type Rect } from '../data/town'
import { stall } from './townStalls'
import { coachStation, dungeonGate, innHouse, storageHouse } from './townBuildings'
import { GATE_CELL, cellPlane } from './townAtlas'
import { DRESSED, PLANK, TIMBER, dressed, ironBracket, lantern, lathe } from './build/parts'
import { TOWER, WALL_Z, curtain, gate } from './outerWall'
import { JETS, POOL } from './fountainShape'

/*
 * Dựng toàn bộ phần tĩnh của Deerbrook vào một GeoKit (mỗi vật liệu một mesh), kèm danh sách vật chặn đường.
 * Chạy một lần lúc mount.
 */

export type Round = { x: number; z: number; r: number; y1: number }
export type TownBuild = { geos: Partial<Record<GuildMat, THREE.BufferGeometry>>; boxes: Box[]; rounds: Round[]; /** quầng sáng dưới đèn đường */ pools: THREE.BufferGeometry }

/** Nửa bề rộng cổng kể cả hai tháp tròn (chung hình với mặt ngoài thành) */
const GATE_HALF = TOWER.x + TOWER.r - 0.3

/** Lát đá quảng trường + đường chợ (mặt phẳng mỏng, không đổ bóng); viền đá đẽo chia mảng cho khỏi thành một thảm gạch */
function paving(k: Kit) {
  const slab = (r: Rect, color: string, top = 0.02) => box(k, 'ground', color, r.x0, r.x1, -0.05, top, r.z0, r.z1, 'x')
  slab(PLAZA_RECT, '#b3a998')
  slab(MARKET_RECT, '#aca18f')
  // đường chính nổi cao hơn 1 cm cho khỏi nhấp nháy mặt trùng, có rãnh thoát nước và bó vỉa hai bên
  slab(STREET_RECT, '#938979', 0.03)
  for (const s of [-1, 1]) {
    const x = STREET.cx + s * STREET.half
    box(k, 'ground', '#5d564c', x - 0.16, x + 0.16, -0.05, 0.035, STREET.z0, STREET.z1)
    for (let z = STREET.z0; z < STREET.z1 - 0.1; z += 1.1) box(k, 'plaster', Math.round(z / 1.1) % 2 ? '#a0978a' : '#aea595', x + s * 0.16, x + s * 0.44, -0.05, 0.055, z + 0.012, Math.min(STREET.z1, z + 1.088))
  }
  box(k, 'ground', '#a0968a', STREET.cx - 13, STREET.cx + 13, -0.05, 0.02, GATE_Z, GATE_Z + 4, 'x')
  // quảng trường: hai vành đá phiến quanh đài nước, tám nan toả ra, viền ngoài
  const ring = (r0: number, r1: number, n: number, tones: string[]) => {
    for (let i = 0; i < n; i++) {
      const g = new THREE.RingGeometry(r0, r1, 3, 1, (i / n) * Math.PI * 2 + 0.006, (Math.PI * 2) / n - 0.012).rotateX(-Math.PI / 2)
      const p = g.getAttribute('position')
      const uv = g.getAttribute('uv')
      for (let v = 0; v < p.count; v++) uv.setXY(v, p.getX(v) / 3, p.getZ(v) / 3)
      k.add('plaster', g, tones[i % tones.length], at(FOUNTAIN.x, 0.032, FOUNTAIN.z))
    }
  }
  ring(FOUNTAIN.r + 0.35, FOUNTAIN.r + 1.15, 30, ['#a39a8b', '#b1a898', '#998f80'])
  ring(7.6, 8.05, 52, ['#8f8677', '#a0978a'])
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    boxAt(k, 'plaster', '#9b9183', 0.42, 0.02, 3.45, at(FOUNTAIN.x + Math.sin(a) * 5.88, 0.022, FOUNTAIN.z + Math.cos(a) * 5.88, 0, a, 0))
  }
  const { x0, x1, z0, z1 } = PLAZA_RECT
  for (const [a, b, c, d] of [[x0, x1, z1 - 0.4, z1], [x0, x0 + 0.4, z0, z1], [x1 - 0.4, x1, z0, z1], [x0, x1, z0, z0 + 0.4]]) box(k, 'plaster', '#a59c8c', a, b, -0.05, 0.04, c, d)
}

/** Đài nước ba tầng: bể tám cạnh có gờ, trụ thắt eo, hai chậu hoa sen, đỉnh đồng. Mặt nước + tia nước ở FountainWater */
function fountain(k: Kit, rounds: Round[]) {
  const { x, z, r } = FOUNTAIN
  // bậc chân, thành bể lõm có gờ tròn, đáy bể sẫm
  lathe(k, 'plaster', '#a39a8b', x, 0, z, [[r + 0.3, 0], [r + 0.3, 0.14], [r + 0.05, 0.14]], 32)
  lathe(k, 'plaster', DRESSED, x, 0, z, [[r + 0.02, 0.14], [r + 0.02, 0.24], [r - 0.12, 0.3], [r - 0.12, 0.52], [r + 0.02, 0.58], [r + 0.08, 0.64], [r + 0.08, 0.72], [r + 0.02, 0.77], [r - 0.3, 0.77], [r - 0.36, 0.72], [r - 0.36, 0.2]], 48)
  cyl(k, 'plaster', '#4c5a56', x, 0.14, z, r - 0.34, 0.08, 32)
  // tám trụ ốp quanh thành bể
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2
    boxAt(k, 'plaster', '#b7ad9d', 0.42, 0.66, 0.24, at(x + Math.sin(a) * (r - 0.02), 0.44, z + Math.cos(a) * (r - 0.02), 0, a, 0))
    boxAt(k, 'plaster', '#c0b7a7', 0.5, 0.1, 0.5, at(x + Math.sin(a) * (r - 0.1), 0.8, z + Math.cos(a) * (r - 0.1), 0, a, 0))
  }
  const [low, top] = JETS
  // thân + chậu dưới + chậu trên
  lathe(k, 'plaster', '#b2a898', x, 0, z, [[0.8, 0.2], [0.8, 0.5], [0.62, 0.6], [0.4, 0.85], [0.33, 1.2], [0.42, 1.45], [0.62, 1.55]], 24)
  lathe(k, 'plaster', DRESSED, x, 0, z, [[0.3, 1.5], [0.7, 1.58], [1.1, 1.78], [low.r - 0.02, 2.0], [low.r + 0.05, 2.05], [low.r + 0.05, 2.12], [low.r - 0.05, 2.14], [low.r - 0.12, 2.06], [0.9, 1.9], [0.2, 1.85]], 36)
  lathe(k, 'plaster', '#b2a898', x, 0, z, [[0.34, 1.85], [0.34, 2.15], [0.2, 2.3], [0.17, 2.6], [0.24, 2.82], [0.34, 2.88]], 18)
  lathe(k, 'plaster', DRESSED, x, 0, z, [[0.15, 2.85], [0.42, 2.92], [top.r - 0.02, 3.1], [top.r + 0.03, 3.14], [top.r + 0.03, 3.19], [top.r - 0.07, 3.19], [0.4, 3.05], [0.1, 3.02]], 26)
  // cánh sen dưới chậu
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2
    k.add('plaster', PETAL, '#b9b0a0', at(x + Math.sin(a) * 1.02, 1.78, z + Math.cos(a) * 1.02, 0.95, a, 0, 0.2, 0.42, 0.07))
  }
  lathe(k, 'brass', '#a8763a', x, 0, z, [[0.09, 3.0], [0.07, 3.3], [0.15, 3.4], [0.19, 3.52], [0.13, 3.64], [0.05, 3.72], [0.03, 3.9], [0, 3.93]], 14)
  rounds.push({ x, z, r: r + 0.2, y1: POOL.y + 2.8 })
}
const PETAL = new THREE.SphereGeometry(1, 8, 6)

/** Ghế chân sắt đúc: ba nan ngồi, hai nan tựa (tựa lưng về phía -local z) */
function bench(k: Kit, boxes: Box[], x: number, z: number, alongX: boolean, flip = false) {
  const b = placedKit(k, x, 0, z, (alongX ? 0 : Math.PI / 2) + (flip ? Math.PI : 0))
  for (const dz of [-0.12, 0.03, 0.18]) box(b, 'wood', PLANK, -0.9, 0.9, 0.43, 0.475, dz - 0.062, dz + 0.062, 'x')
  for (const y of [0.62, 0.79]) boxAt(b, 'wood', PLANK, 1.8, 0.12, 0.04, at(0, y, -0.25 - (y - 0.62) * 0.2, -0.2, 0, 0), 'x')
  for (const s of [-0.72, 0.72]) {
    box(b, 'brass', C.iron, s - 0.03, s + 0.03, 0.39, 0.43, -0.22, 0.25)
    boxAt(b, 'brass', C.iron, 0.05, 0.92, 0.05, at(s, 0.44, -0.25, -0.12, 0, 0))
    boxAt(b, 'brass', C.iron, 0.05, 0.42, 0.05, at(s, 0.2, 0.23, 0.12, 0, 0))
    b.add('brass', new THREE.TorusGeometry(0.11, 0.018, 5, 10, Math.PI), C.iron, at(s, 0.55, 0.12, 0, Math.PI / 2, 0))
  }
  const [w, d] = alongX ? [1.8, 0.56] : [0.56, 1.8]
  boxes.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0: -1, y1: 0.6 })
}

/** Cột đèn: đế đá, thân gỗ vát, tay sắt uốn treo đèn lồng hai bên */
function streetLamp(k: Kit, rounds: Round[], x: number, z: number) {
  lathe(k, 'plaster', '#9a9182', x, 0, z, [[0.27, 0], [0.27, 0.14], [0.2, 0.2], [0.18, 0.42], [0.12, 0.48], [0, 0.48]], 8)
  k.add('wood', LAMP_POST, TIMBER, at(x, 1.9, z))
  k.add('brass', new THREE.ConeGeometry(0.11, 0.2, 6), C.iron, at(x, 3.45, z))
  for (const r of [0, Math.PI]) {
    const a = placedKit(k, x, 0, z, r)
    ironBracket(a, 0, 3.12, 0.06, 0.5)
    lantern(a, 0, 2.74, 0.5, 1.15)
  }
  rounds.push({ x, z, r: LAMP_R, y1: 4 })
}
const LAMP_R = 0.25
const LAMP_POST = new THREE.CylinderGeometry(0.065, 0.095, 2.95, 6)

/** Bồn hoa: viền đá + đất; bụi cây và hoa vẽ ở TownFlowers.tsx */
export const FLOWER_BED = { w: 3.2, d: 3.2, soilY: 0.45 }
export const FLOWER_BEDS: [number, number][] = [-1, 1].flatMap((sx) => [-1, 1].map((sz): [number, number] => [PLAZA.cx + sx * 8.8, PLAZA.cz + sz * 8.8]))

function flowerBed(k: Kit, boxes: Box[], x: number, z: number, w: number, d: number) {
  box(k, 'stone', C.stone, x - w / 2 + 0.04, x + w / 2 - 0.04, 0, 0.34, z - d / 2 + 0.04, z + d / 2 - 0.04, w > d ? 'x' : 'z')
  for (const s of [-1, 1]) {
    dressed(k, x - w / 2, x + w / 2, 0.32, 0.42, z + s * (d / 2 - 0.13) - 0.13, z + s * (d / 2 - 0.13) + 0.13)
    dressed(k, x + s * (w / 2 - 0.13) - 0.13, x + s * (w / 2 - 0.13) + 0.13, 0.32, 0.42, z - d / 2 + 0.26, z + d / 2 - 0.26, '#b3aa9a')
  }
  box(k, 'paint', '#4f3a26', x - w / 2 + 0.24, x + w / 2 - 0.24, 0.3, FLOWER_BED.soilY, z - d / 2 + 0.24, z + d / 2 - 0.24)
  boxes.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0: -1, y1: 0.6 })
}

/** Cây vẽ bằng ez-tree ở TownTrees.tsx; ở đây chỉ khối chặn thân cây */
function treeTrunk(rounds: Round[], x: number, z: number) {
  rounds.push({ x, z, r: 0.35, y1: 3 })
}

/**
 * Tường thành bao quanh, dùng chung hình tường + cổng với mặt ngoài thành nên ra vào cổng thấy đúng một toà thành.
 * Mặt có chân loe quay vào trong; tường lùi ra ngoài 0.4 m để chân loe không chọc vào lưng nhà phố.
 */
function townWalls(k: Kit, boxes: Box[]) {
  const { x0, x1, z0, z1 } = WALLS_RECT
  const t = TOWN_WALL_T / 2
  const cx = (x0 + x1) / 2
  const cz = (z0 + z1) / 2
  const hx = (x1 - x0) / 2 + 1
  const hz = (z1 - z0) / 2 + 1
  const back = WALL_Z + 0.4
  // khung cục bộ của `curtain`: mặt tường quay về -z
  curtain(placedKit(k, cx, 0, z1 - WALL_Z + 0.4, 0), -hx, hx)
  curtain(placedKit(k, x0 + WALL_Z - 0.4, 0, cz, -Math.PI / 2), -hz, hz)
  curtain(placedKit(k, x1 - WALL_Z + 0.4, 0, cz, Math.PI / 2), -hz, hz)
  const south = placedKit(k, STREET.cx, 0, z0 + back - 0.4, Math.PI)
  curtain(south, GATE_HALF - 0.6, STREET.cx - x0 + 1)
  curtain(south, x0 - STREET.cx - 1, -GATE_HALF + 0.6)
  gate(south, { roof: new THREE.Color('#5f8396'), awning: '#8e2f2b' })
  k.add('sign', cellPlane(3.6, 0.9, GATE_CELL), null, at(STREET.cx, 5.55, z0 + 0.86))
  const seg = (ax0: number, ax1: number, az0: number, az1: number) => boxes.push({ x0: ax0, x1: ax1, z0: az0, z1: az1, y0: -1, y1: 6 })
  seg(x0 - t, x1 + t, z1 - t, z1 + t)
  seg(x0 - t, x0 + t, z0, z1)
  seg(x1 - t, x1 + t, z0, z1)
  // tường nam kể cả cánh cổng đóng (đi tới cổng là tự chuyển ra thế giới lớn)
  seg(x0 - t, x1 + t, z0 - t, z0 + t)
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
  for (const s of [-1, 1]) rounds.push({ x: STREET.cx + s * TOWER.x, z: GATE_Z, r: TOWER.r + 0.2, y1: 9 })
  for (const lot of LOTS) boxes.push(stall(k, lot, rand))
  boxes.push(...storageHouse(k), ...innHouse(k), ...coachStation(k), ...dungeonGate(k))

  // quảng trường: ghế quanh đài nước, bồn hoa bốn góc, đèn
  const { cx, cz } = PLAZA
  for (const [dx, dz, ax] of [[0, 6.5, true], [0, -6.5, true], [6.5, 0, false], [-6.5, 0, false]] as const) bench(k, boxes, cx + dx, cz + dz, ax, dx < 0 || dz < 0)
  for (const [x, z] of FLOWER_BEDS) flowerBed(k, boxes, x, z, FLOWER_BED.w, FLOWER_BED.d)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) streetLamp(k, rounds, cx + sx * 6.2, cz + sz * 6.2)
  // đèn dọc đường chính + đèn trước khe giữa các sạp; cây bóng mát giữa sân chợ
  for (const z of [4, -7, -18, -29]) for (const s of [-1, 1]) streetLamp(k, rounds, STREET.cx + s * 3.8, z)
  for (const z of [4, -7, -18]) streetLamp(k, rounds, MARKET_RECT.x0 + 0.8, z)
  for (const z of [4, -7, -18, -29]) streetLamp(k, rounds, MARKET_RECT.x1 - 0.8, z)
  for (const [x, z] of COURT_TREES) treeTrunk(rounds, x, z)
  for (const z of [-1.5, -12.5]) for (const s of [-1, 1]) bench(k, boxes, STREET.cx + s * 10, z + 2.6, true)

  for (const [x, z] of WALL_TREES) treeTrunk(rounds, x, z)

  // chủ tiệm, lính gác: hình KayKit vẽ ở TownNpcs; ở đây chỉ khối chặn
  for (const n of NPCS) {
    if (!n.service || n.service === 'coach') rounds.push({ x: n.x, z: n.z, r: 0.35, y1: 1.8 })
  }

  // cột đèn là vật tròn bán kính 0.25 duy nhất trong danh sách
  const pool = new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2)
  const pools = mergeGeometries(rounds.filter((r) => r.r === LAMP_R).map((r) => pool.clone().translate(r.x, 0.07, r.z)))!

  return { geos: kit.build(), boxes, rounds, pools }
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
