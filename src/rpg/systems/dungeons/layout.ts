import type { DungeonId, Objective } from '../../data/dungeons/types'

/** Bố cục một tầng: dữ liệu thuần, sinh lại y hệt từ cùng hạt giống */
export type RoomKind = 'entry' | 'combat' | 'hazard' | 'objective' | 'mining' | 'elite' | 'rest' | 'final'
export type Pt = { x: number; z: number }
export type Spawn = Pt & { id: string; elite?: boolean }
export type Room = Pt & {
  i: number
  kind: RoomKind
  /** số = mẫu trong ROOM_SHAPES, chữ = phòng cố định */
  shape: number | 'arena' | 'throne' | 'ramp'
  hw: number
  hd: number
  /** trên đường chính từ lối vào tới phòng cuối */
  main: boolean
  /** các đợt quái; trống = phòng yên */
  waves: Spawn[][]
}
export type Gate = Pt & { rotY: number; room: number }
export type Link = {
  a: number
  b: number
  path: Pt[]
  /** cửa phía phòng a, cửa phía phòng b */
  gates: [Gate, Gate]
  /** goal = mở khi xong mục tiêu, cluster = cụm nấm chặn đường (phá để đi) */
  lock?: 'goal' | 'cluster'
}
export type PoiKind = 'exit' | 'spring' | 'chest' | 'portal' | 'key' | 'lever' | 'lamp' | 'cocoon' | 'cluster' | 'ore' | 'seed' | 'valve' | 'torch' | 'spore-nest' | 'rings' | 'ring' | 'hint' | 'crate' | 'cage' | 'forge' | 'hex'
export type Poi = Pt & { id: string; kind: PoiKind; room: number }
export type Pool = Pt & { r: number; room: number; acid?: boolean }
export type Shroom = Pt & { room: number; regrow?: number }
/** Bục cao / dốc: độ cao mặt đất theo toạ độ */
export type Relief = { kind: 'flat' } | { kind: 'slope'; z0: number; z1: number; h: number } | { kind: 'ledges'; list: (Pt & { r: number; h: number })[] }
  /** nhiều bậc nối nhau theo z, mỗi bậc cao thêm h */
  | { kind: 'tiers'; list: { z0: number; z1: number; h: number }[] }
export type FloorLayout = {
  dungeon: DungeonId
  floor: number
  level: number
  seed: number
  /** các loài quái bốc được cho tầng này */
  lineup: string[]
  rooms: Room[]
  links: Link[]
  pillars: (Pt & { r: number })[]
  pois: Poi[]
  pools: Pool[]
  shrooms: Shroom[]
  /** mây bào tử, phòng có rễ quật, cột rễ phá được (hầm rễ) */
  clouds: (Pt & { r: number; room: number })[]
  lash: number[]
  posts: (Pt & { r: number })[]
  /** tổ goblin: bẫy chông, rào gỗ chặn tên, nồi sôi và đĩa thịt trong bếp */
  spikes: (Pt & { room: number })[]
  walls: (Pt & { rotY: number })[]
  cauldron?: Pt
  plates?: Pt[]
  relief: Relief
  entry: Pt & { facing: number }
  final: number
  /** đá lăn: các làn từ trên dốc xuống */
  boulders?: { z0: number; z1: number; lanes: number[] }
  /** bố cục dự phòng cố định (thử đủ 20 hạt giống mà vẫn lỗi) */
  fallback?: boolean
  /** mục tiêu của tầng (farm bỏ qua câu đố thì thành dọn phòng cuối) */
  goal: Objective
}
/** Tùy chọn farm */
export type FloorOpts = { skip?: boolean; focus?: string | null }

const smooth = (t: number) => t * t * (3 - 2 * t)
/** Độ cao mặt đất (m) */
export function groundAt(r: Relief, x: number, z: number) {
  if (r.kind === 'flat') return 0
  if (r.kind === 'slope') return r.h * smooth(Math.min(1, Math.max(0, (z - r.z0) / (r.z1 - r.z0))))
  if (r.kind === 'tiers') return r.list.reduce((h, s) => h + s.h * smooth(Math.min(1, Math.max(0, (z - s.z0) / (s.z1 - s.z0)))), 0)
  let h = 0
  for (const l of r.list) {
    // bục đá: mặt phẳng, mép dốc 1.2 m để đi lên được
    const d = Math.hypot(x - l.x, z - l.z)
    if (d < l.r + 1.2) h = Math.max(h, l.h * smooth(Math.min(1, (l.r + 1.2 - d) / 1.2)))
  }
  return h
}
/** Chỗ cao nhất của tầng */
export const reliefTop = (r: Relief) => (r.kind === 'slope' ? r.h : r.kind === 'tiers' ? r.list.reduce((h, s) => h + s.h, 0) : 0)
