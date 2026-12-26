import { between, rng, seedOf, shuffle, type Rng } from '../../core/rng'
import { floorOf, type DungeonId } from '../../data/dungeons'
import { ELITES, rollLineup } from './encounter'
import { fixedFloor } from './fixedFloors'
import { bakeField, ROOM_SHAPES, type Field } from './floorShape'
import type { Objective } from '../../data/dungeons/types'
import type { FloorLayout, FloorOpts, Link, Room, RoomKind } from './layout'
import { makeLink, placeContent } from './placement'
import { validateFloor } from './floorValidator'

/*
 * Sinh tầng ngẫu nhiên (dungeons.md 5): đường chính + nhánh trên lưới thưa, phòng 18–24 m, hành lang 4 m,
 * quái / mục tiêu / bẫy đặt theo trường khoảng cách. Mỗi bản sinh ra đều phải qua validateFloor.
 */

/** Bước lưới phòng: phòng lớn nhất 24 m + hành lang ngắn nhất ~6 m */
const PITCH = 30
const TRIES = 20
const ROOMS: Record<number, [number, number]> = { 1: [6, 7], 2: [6, 7], 3: [7, 8], 4: [7, 8], 6: [8, 9], 7: [8, 9], 8: [8, 10], 9: [8, 10] }
const FIGHTS: Record<number, [number, number]> = { 1: [3, 4], 2: [3, 4], 3: [4, 4], 4: [4, 4], 6: [4, 5], 7: [4, 5], 8: [5, 5], 9: [5, 5] }
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const

export type BuiltFloor = { layout: FloorLayout; field: Field }

export function generateFloor(dungeon: DungeonId, floor: number, runSeed: number, opts: FloorOpts = {}): BuiltFloor {
  const def = floorOf(dungeon, floor)
  // farm bỏ qua câu đố: thay mục tiêu bằng dọn phòng cuối (tầng trùm giữ nguyên)
  const goal: Objective = opts.skip && def.objective.type !== 'boss' ? { type: 'clear', text: 'Clear the last chamber' } : def.objective
  const fixed = fixedFloor(dungeon, floor, seedOf(runSeed, dungeon, floor), goal, opts.focus)
  if (fixed) return fixed
  for (let k = 0; k < TRIES; k++) {
    const seed = seedOf(runSeed, dungeon, floor, k)
    const built = tryFloor(dungeon, floor, def.level, seed, goal, opts.focus)
    if (built && !validateFloor(built.layout, built.field).length) return built
  }
  // không ra bản hợp lệ: dùng hạt giống cố định đã được kiểm trong test
  const safe = tryFloor(dungeon, floor, def.level, seedOf('safe', dungeon, floor, SAFE_SEED[floor] ?? 0), goal, opts.focus)!
  safe.layout.fallback = true
  return safe
}
/** Hạt giống bố cục dự phòng theo tầng: test `dungeonFloors` khẳng định từng bản này hợp lệ */
export const SAFE_SEED: Record<number, number> = {}

/** Sinh thử một bản (null = không xếp nổi) */
export function tryFloor(dungeon: DungeonId, floor: number, level: number, seed: number, goal = floorOf(dungeon, floor).objective, focus?: string | null): BuiltFloor | null {
  const r = rng(seed)
  const n = between(r, ...ROOMS[floor])
  const mainLen = Math.round(n * (0.6 + r() * 0.15))
  const cells = walk(r, mainLen)
  if (!cells) return null
  const used = new Set(cells.map((c) => `${c[0]},${c[1]}`))
  const parent: number[] = cells.map((_, i) => i - 1)
  // nhánh phụ: 1–3 nhánh, gắn vào phòng giữa đường chính (không gắn vào lối vào và phòng cuối)
  let left = n - mainLen
  for (let guard = 0; left > 0 && guard < 60; guard++) {
    const from = 1 + Math.floor(r() * (mainLen - 2))
    const free = DIRS.map(([dx, dz]) => [cells[from][0] + dx, cells[from][1] + dz] as [number, number]).filter((c) => !used.has(c.join(',')))
    if (!free.length) continue
    const c = free[Math.floor(r() * free.length)]
    used.add(c.join(','))
    cells.push(c)
    parent.push(from)
    left--
  }
  if (left > 0) return null

  const final = mainLen - 1
  const branches = cells.map((_, i) => i).slice(mainLen)
  const kinds: RoomKind[] = cells.map((_, i) => (i === 0 ? 'entry' : i === final ? 'final' : 'combat'))
  const puzzle = goal.target === 'rings' || goal.target === 'hex'
  assignKinds(r, goal.target === 'key' || puzzle, floor, kinds, branches, final)

  const rooms: Room[] = cells.map(([cx, cz], i) => {
    const s = 9 + r() * 3
    const small = kinds[i] === 'entry' || kinds[i] === 'rest' || kinds[i] === 'mining'
    const k = small ? 9 : s
    return { i, kind: kinds[i], x: cx * PITCH + (r() - 0.5) * 2, z: cz * PITCH + (r() - 0.5) * 2, shape: small || (kinds[i] === 'objective' && puzzle) ? 0 : Math.floor(r() * ROOM_SHAPES.length), hw: k, hd: k, main: i < mainLen, waves: [] }
  })
  const links: Link[] = []
  for (let i = 1; i < rooms.length; i++) links.push(makeLink(r, rooms[parent[i]], rooms[i]))

  const last = links.find((k) => k.b === final)!
  // không có vật mục tiêu (dọn phòng cuối, đến lối ra): cửa cuối không khoá
  if (goal.target) last.lock = 'goal'

  const layout: FloorLayout = {
    dungeon, floor, level, seed, lineup: rollLineup(seed, dungeon, floor, focus), rooms, links, pillars: [], pois: [], pools: [], shrooms: [], clouds: [], lash: [], posts: [], spikes: [], walls: [], relief: { kind: 'flat' },
    entry: { x: rooms[0].x, z: rooms[0].z, facing: Math.atan2(rooms[1].x - rooms[0].x, rooms[1].z - rooms[0].z) }, final, goal,
  }
  // cột đá trong vài phòng chiến đấu: chỗ nấp, phá dáng phòng trống
  for (const rm of rooms) {
    if (rm.kind !== 'combat' && rm.kind !== 'hazard' && rm.kind !== 'elite') continue
    if (r() < 0.55) {
      const a = r() * 6.28
      const d = rm.hw * 0.42
      layout.pillars.push({ x: rm.x + Math.cos(a) * d, z: rm.z + Math.sin(a) * d, r: 0.9 + r() * 0.5 })
    }
  }
  const field = bakeField(layout)
  placeContent(r, layout, field, goal, focus)
  return { layout, field }
}

/** Đường đi không tự cắt trên lưới, dài `len` phòng, hướng chung về +z */
function walk(r: Rng, len: number): [number, number][] | null {
  const out: [number, number][] = [[0, 0]]
  const seen = new Set(['0,0'])
  while (out.length < len) {
    const [x, z] = out[out.length - 1]
    const next = shuffle(r, [[0, 1], [0, 1], [1, 0], [-1, 0]] as [number, number][]).find(([dx, dz]) => !seen.has(`${x + dx},${z + dz}`))
    if (!next) return null
    const c: [number, number] = [x + next[0], z + next[1]]
    seen.add(c.join(','))
    out.push(c)
  }
  return out
}

function assignKinds(r: Rng, key: boolean, floor: number, kinds: RoomKind[], branches: number[], final: number) {
  const side = shuffle(r, branches)
  // tầng tìm chìa: chìa nằm ở nhánh, đến được trước cửa khoá
  if (key && side.length) kinds[side.pop()!] = 'objective'
  // tối đa một phòng khoáng, một phòng nghỉ, đều nằm ở nhánh
  if (side.length) kinds[side.pop()!] = 'mining'
  if (side.length) kinds[side.pop()!] = 'rest'
  const mids = kinds.map((_, i) => i).filter((i) => i > 0 && i !== final && kinds[i] === 'combat')
  const [lo, hi] = FIGHTS[floor]
  const want = between(r, lo, hi) - (floor === 1 ? 1 : 0) // tầng 1: phòng cuối cũng là một trận
  const extra = shuffle(r, mids).slice(Math.max(1, want))
  for (const i of extra) kinds[i] = 'hazard'
  const [e0, e1] = ELITES[floor] ?? [0, 0]
  const elites = shuffle(r, mids.filter((i) => kinds[i] === 'combat')).slice(0, between(r, e0, e1))
  for (const i of elites) kinds[i] = 'elite'
}
