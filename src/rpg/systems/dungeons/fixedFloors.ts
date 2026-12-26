import { rng } from '../../core/rng'
import { floorOf, type DungeonId } from '../../data/dungeons'
import { bakeField, type Field } from './floorShape'
import type { Objective } from '../../data/dungeons/types'
import type { FloorLayout, Relief, Room, RoomKind } from './layout'
import { makeLink, placeContent } from './placement'

/*
 * Tầng có trình diễn riêng dùng bố cục cố định (dungeons.md 5.3): đấu trường trùm, dốc lăn, tầng trụ.
 * Chỉ quái và đồ trang trí đổi theo hạt giống.
 */

type Row = { kind: RoomKind; x: number; z: number; r?: number; hd?: number; shape?: Room['shape']; from?: number }
type Plan = { rooms: Row[]; relief?: Relief; tweak?: (l: FloorLayout) => void }

/** Dốc: chân dốc z = 80, đỉnh z = 122, cao 7 m */
const SLOPE = { z0: 80, z1: 122, h: 7 }

const PLANS: Partial<Record<DungeonId, Record<number, Plan>>> = {
  slime_cave: {
    5: {
      rooms: [
        { kind: 'entry', x: 0, z: 0, r: 8.5 },
        { kind: 'rest', x: 0, z: 25, r: 8 },
        { kind: 'combat', x: 0, z: 52, r: 11, shape: 7 },
        { kind: 'final', x: 0, z: 89, r: 17, shape: 'arena' },
      ],
      tweak: (l) => {
        // 4 nấm nổ quanh đấu trường, mọc lại sau 20 giây
        for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) l.shrooms.push({ x: sx * 8.2, z: 89 + sz * 6.5, room: 3, regrow: 20 })
      },
    },
    6: {
      rooms: [
        { kind: 'entry', x: 0, z: 0, r: 8.5 },
        { kind: 'combat', x: 0, z: 28, r: 11, shape: 3 },
        { kind: 'combat', x: 0, z: 57, r: 11, shape: 7 },
        { kind: 'hazard', x: 0, z: 101, r: 8, hd: 25, shape: 'ramp' },
        { kind: 'elite', x: 0, z: 146, r: 11, shape: 0 },
        { kind: 'final', x: 0, z: 175, r: 10, shape: 0 },
        { kind: 'combat', x: 30, z: 28, r: 10.5, shape: 4, from: 1 },
        { kind: 'rest', x: -29, z: 57, r: 8, from: 2 },
        { kind: 'mining', x: 29, z: 146, r: 9, from: 4 },
      ],
      relief: { kind: 'slope', ...SLOPE },
      tweak: (l) => {
        l.boulders = { z0: SLOPE.z1 + 1, z1: SLOPE.z0 - 3, lanes: [-5.4, -1.8, 1.8, 5.4] }
        // dốc không có vũng nhầy: chỉ né đá lăn
        l.pools = l.pools.filter((p) => p.room !== 3)
        l.shrooms = l.shrooms.filter((p) => p.room !== 3)
      },
    },
    9: {
      rooms: [
        { kind: 'entry', x: 0, z: 0, r: 8.5 },
        { kind: 'combat', x: 0, z: 29, r: 11.5, shape: 5 },
        { kind: 'combat', x: 30, z: 29, r: 11.5, shape: 4 },
        { kind: 'elite', x: 30, z: 59, r: 11.5, shape: 0 },
        { kind: 'combat', x: 0, z: 59, r: 11.5, shape: 7 },
        { kind: 'final', x: 0, z: 95, r: 16, shape: 'arena' },
        { kind: 'rest', x: -29, z: 59, r: 8, from: 4 },
        { kind: 'combat', x: 60, z: 29, r: 11, shape: 6, from: 2 },
      ],
      // ba bục cao còn khô khi nhầy dâng
      relief: { kind: 'ledges', list: [{ x: -8, z: 91, r: 2.4, h: 1.5 }, { x: 8, z: 91, r: 2.4, h: 1.5 }, { x: 0, z: 102, r: 2.4, h: 1.5 }] },
    },
    10: {
      rooms: [
        { kind: 'entry', x: 0, z: 0, r: 8.5 },
        { kind: 'rest', x: 0, z: 25, r: 8 },
        { kind: 'combat', x: 0, z: 53, r: 11.5, shape: 5 },
        { kind: 'final', x: 0, z: 94, r: 18, hd: 20, shape: 'throne' },
      ],
      tweak: (l) => {
        // hai rãnh nhầy dọc hai bên
        for (const s of [-1, 1]) for (let i = 0; i < 6; i++) l.pools.push({ x: s * (12.4 + Math.sin(i * 1.3) * 0.5), z: 82 + i * 4.4, r: 2.5, room: 3 })
      },
    },
  },
  rotwood_hollow: {
    5: {
      rooms: [
        { kind: 'entry', x: 0, z: 0, r: 8.5 },
        { kind: 'rest', x: 0, z: 25, r: 8 },
        { kind: 'combat', x: 0, z: 52, r: 11, shape: 5 },
        { kind: 'final', x: 0, z: 90, r: 18, shape: 'arena' },
      ],
      tweak: (l) => {
        // ba cột rễ: dụ lợn rừng húc vào để vỡ vỏ
        for (let i = 0; i < 3; i++) l.posts.push({ x: Math.sin(i * 2.094 + 1.05) * 9, z: 90 + Math.cos(i * 2.094 + 1.05) * 9, r: 1.15 })
      },
    },
    8: {
      rooms: [
        { kind: 'entry', x: 0, z: 0, r: 8.5 },
        { kind: 'combat', x: 0, z: 30, r: 10.5, shape: 0 },
        { kind: 'combat', x: 0, z: 62, r: 10.5, shape: 7 },
        { kind: 'elite', x: 0, z: 94, r: 10.5, shape: 0 },
        { kind: 'combat', x: 0, z: 126, r: 10.5, shape: 5 },
        { kind: 'final', x: 0, z: 157, r: 9.5, shape: 0 },
        { kind: 'combat', x: 30, z: 30, r: 10.5, shape: 4, from: 1 },
        { kind: 'rest', x: -29, z: 62, r: 8, from: 2 },
        { kind: 'mining', x: 29, z: 126, r: 9, from: 4 },
      ],
      // bốn bậc trong thân cây, mỗi hành lang dốc lên 3 m
      relief: { kind: 'tiers', list: [41.5, 73.5, 105.5, 137.5].map((z0) => ({ z0, z1: z0 + 9, h: 3 })) },
      tweak: (l) => void (l.lash = [1, 2, 3, 4]),
    },
    9: {
      rooms: [
        { kind: 'entry', x: 0, z: 0, r: 8.5 },
        { kind: 'combat', x: 0, z: 29, r: 11.5, shape: 4 },
        { kind: 'combat', x: -30, z: 29, r: 11.5, shape: 5 },
        { kind: 'elite', x: -30, z: 59, r: 11.5, shape: 0 },
        { kind: 'combat', x: 0, z: 59, r: 11.5, shape: 7 },
        { kind: 'final', x: 0, z: 95, r: 16, shape: 'arena' },
        { kind: 'rest', x: 29, z: 59, r: 8, from: 4 },
        { kind: 'combat', x: -60, z: 29, r: 11, shape: 6, from: 2 },
      ],
    },
    10: {
      rooms: [
        { kind: 'entry', x: 0, z: 0, r: 8.5 },
        { kind: 'rest', x: 0, z: 25, r: 8 },
        { kind: 'combat', x: 0, z: 53, r: 11.5, shape: 0 },
        { kind: 'final', x: 0, z: 94, r: 19, shape: 'arena' },
      ],
    },
  },
}

export function fixedFloor(dungeon: DungeonId, floor: number, seed: number, goal: Objective, focus?: string | null): { layout: FloorLayout; field: Field } | null {
  const plan = PLANS[dungeon]?.[floor]
  if (!plan) return null
  const r = rng(seed)
  const def = floorOf(dungeon, floor)
  const main = plan.rooms.filter((q) => q.from === undefined).length
  const rooms: Room[] = plan.rooms.map((q, i) => ({ i, kind: q.kind, x: q.x, z: q.z, shape: q.shape ?? 0, hw: q.r ?? 10, hd: q.hd ?? q.r ?? 10, main: i < main, waves: [] }))
  const layout: FloorLayout = {
    dungeon, floor, level: def.level, seed, rooms, pillars: [], pois: [], pools: [], shrooms: [], clouds: [], lash: [], posts: [], relief: plan.relief ?? { kind: 'flat' },
    links: rooms.slice(1).map((b) => makeLink(r, rooms[plan.rooms[b.i].from ?? b.i - 1], b)),
    entry: { x: 0, z: 0, facing: 0 }, final: main - 1, goal,
  }
  // bốn cột đá che chắn trong Ngai Nhầy
  if (dungeon === 'slime_cave' && floor === 10) for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) layout.pillars.push({ x: sx * 7, z: 94 + sz * 7.5, r: 1.5 })
  const field = bakeField(layout)
  placeContent(r, layout, field, goal, focus)
  plan.tweak?.(layout)
  return { layout, field }
}
