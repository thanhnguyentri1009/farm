import { between, rng, seedOf, type Rng } from '../core/rng'
import { zoneBoss, zoneMonsters } from '../data/monsters'
import type { OreId } from '../data/items'

/*
 * Sinh một tầng hầm ngục (đặc tả mục 11): 6–10 phòng trên lưới 5×5, nối bằng cây khung ngẫu nhiên (+ đôi khi 1 vòng).
 * Phòng: bắt đầu, chiến đấu (khoá cửa tới khi dọn sạch), kho báu, nghỉ, mỏ, cầu thang (hoặc trùm ở tầng cuối).
 * Thuần, không Three.js: test được trên hàng nghìn hạt giống.
 */

export const CELL = 22
export const GRID = 5
export const CORRIDOR = 3.2

export type RoomType = 'start' | 'combat' | 'treasure' | 'rest' | 'mining' | 'stairs' | 'boss'
export type Room = {
  i: number
  gx: number
  gz: number
  x: number
  z: number
  w: number
  d: number
  type: RoomType
  mobs: { id: string; elite: boolean; x: number; z: number }[]
  ores: { key: string; x: number; z: number; ore: OreId }[]
}
export type Floor = { rooms: Room[]; links: [number, number][]; start: number; goal: number; seed: number; floor: number; last: boolean }

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const

export const cellCenter = (gx: number, gz: number) => ({ x: (gx - (GRID - 1) / 2) * CELL, z: -gz * CELL })

function shuffle<T>(r: Rng, a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function generateFloor(opts: { zone: number; floor: number; floors: number; seed: number; ores: OreId[]; tag: string }): Floor {
  const r = rng(seedOf(opts.seed, opts.floor, opts.tag))
  const last = opts.floor >= opts.floors
  const target = between(r, 6, 10)
  // lớn dần từ ô xuất phát (giữa hàng đầu) bằng cách mọc ngẫu nhiên ra ô kề
  const start = { gx: Math.floor(GRID / 2), gz: 0 }
  const cells: { gx: number; gz: number; parent: number; depth: number }[] = [{ ...start, parent: -1, depth: 0 }]
  const has = (gx: number, gz: number) => cells.findIndex((c) => c.gx === gx && c.gz === gz)
  let guard = 0
  while (cells.length < target && guard++ < 500) {
    // ưu tiên mọc từ ô sâu nhất để tầng dài ra (cầu thang xa điểm vào)
    const from = r() < 0.6 ? cells.reduce((a, c, i) => (c.depth > cells[a].depth ? i : a), 0) : Math.floor(r() * cells.length)
    const c = cells[from]
    for (const [dx, dz] of shuffle(r, [...DIRS])) {
      const gx = c.gx + dx
      const gz = c.gz + dz
      if (gx < 0 || gz < 0 || gx >= GRID || gz >= GRID || has(gx, gz) >= 0) continue
      cells.push({ gx, gz, parent: from, depth: c.depth + 1 })
      break
    }
  }
  const links: [number, number][] = cells.slice(1).map((c, i) => [c.parent, i + 1])
  // một vòng phụ: nối hai ô kề nhau chưa nối (đỡ phải quay lại)
  if (r() < 0.5) {
    outer: for (let a = 0; a < cells.length; a++)
      for (let b = a + 1; b < cells.length; b++) {
        if (Math.abs(cells[a].gx - cells[b].gx) + Math.abs(cells[a].gz - cells[b].gz) !== 1) continue
        if (links.some(([p, q]) => (p === a && q === b) || (p === b && q === a))) continue
        links.push([a, b])
        break outer
      }
  }
  const goal = cells.reduce((a, c, i) => (c.depth > cells[a].depth ? i : a), 0)
  const kinds = zoneMonsters(opts.zone)
  const types: RoomType[] = cells.map((_, i) => (i === 0 ? 'start' : i === goal ? (last ? 'boss' : 'stairs') : 'combat'))
  // phòng phụ: 1 kho báu, 1 nghỉ (từ tầng 2), 1 mỏ, phần còn lại chiến đấu
  const free = shuffle(
    r,
    types.map((t, i) => (t === 'combat' ? i : -1)).filter((i) => i >= 0),
  )
  if (free.length > 2) types[free.pop()!] = 'treasure'
  if (free.length > 2) types[free.pop()!] = 'mining'
  if (free.length > 2 && opts.floor > 1) types[free.pop()!] = 'rest'

  const rooms: Room[] = cells.map((c, i) => {
    const big = types[i] === 'boss' || types[i] === 'combat'
    const w = big ? 15 + Math.floor(r() * 3) : 11 + Math.floor(r() * 3)
    const d = big ? 15 + Math.floor(r() * 3) : 11 + Math.floor(r() * 3)
    const { x, z } = cellCenter(c.gx, c.gz)
    const room: Room = { i, gx: c.gx, gz: c.gz, x, z, w, d, type: types[i], mobs: [], ores: [] }
    const spot = () => ({ x: x + (r() - 0.5) * (w - 4), z: z + (r() - 0.5) * (d - 4) })
    if (types[i] === 'combat' || types[i] === 'stairs') {
      const n = types[i] === 'stairs' ? 2 : between(r, 3, 4) + Math.min(2, Math.floor(opts.floor / 3))
      for (let k = 0; k < n; k++) {
        // quái mạnh hơn ở tầng sâu
        const tier = Math.min(kinds.length - 1, Math.floor(r() * Math.min(kinds.length, 1 + opts.floor)))
        room.mobs.push({ id: kinds[tier], elite: r() < 0.08 + opts.floor * 0.03, ...spot() })
      }
    }
    if (types[i] === 'boss') room.mobs.push({ id: zoneBoss(opts.zone), elite: false, x, z: z - 2 })
    if (types[i] === 'mining') for (let k = 0; k < 3; k++) room.ores.push({ key: `dg:${opts.tag}:${opts.floor}:${i}:${k}`, ore: opts.ores[k % opts.ores.length], ...spot() })
    return room
  })
  return { rooms, links, start: 0, goal, seed: opts.seed, floor: opts.floor, last }
}

/** BFS qua các phòng nối nhau (test: luôn tới được cầu thang / trùm) */
export function reachable(f: Floor, from = f.start) {
  const seen = new Set([from])
  const queue = [from]
  while (queue.length) {
    const a = queue.shift()!
    for (const [p, q] of f.links) {
      const b = p === a ? q : q === a ? p : -1
      if (b >= 0 && !seen.has(b)) {
        seen.add(b)
        queue.push(b)
      }
    }
  }
  return seen
}

/** Cửa giữa hai phòng nối nhau: điểm giữa trên cạnh chung, hướng (dọc theo x hay z) */
export function doorBetween(a: Room, b: Room) {
  const horizontal = a.gz === b.gz
  return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, horizontal }
}

/** Phòng chứa điểm (x, z), -1 nếu ở hành lang */
export function roomAt(f: Floor, x: number, z: number) {
  for (const rm of f.rooms) if (Math.abs(x - rm.x) <= rm.w / 2 && Math.abs(z - rm.z) <= rm.d / 2) return rm.i
  return -1
}
