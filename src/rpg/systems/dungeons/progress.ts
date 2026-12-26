import { DUNGEONS, FLOORS, cityDungeon, dungeonOf, floorOf, type DungeonId } from '../../data/dungeons'
import { RANKS } from '../../data/quests'
import { cityOf } from '../../data/cities'
import { dayOf, type DungeonProgress, type GameState } from '../state'
import { recordFloor } from '../quests'

/*
 * Mở khoá và tiến độ hầm ngục (dungeons.md mục 2, 4, 6.5). Hàm sửa `s` tại chỗ: bên gọi clone trước.
 */

const EMPTY: DungeonProgress = { completed: [], claimed: [], best: {}, bossDay: 0, clears: 0, deaths: 0, seconds: 0 }
/** Đọc tiến độ (không tạo mới) */
export const progressOf = (s: Pick<GameState, 'dungeon'>, id: DungeonId): Readonly<DungeonProgress> => s.dungeon.progress[id] ?? EMPTY
/** Lấy bản ghi để sửa */
export const touchProgress = (s: GameState, id: DungeonId): DungeonProgress => (s.dungeon.progress[id] ??= structuredClone(EMPTY))

/** Lý do hầm còn khoá (rỗng = mở) */
export function dungeonLock(s: GameState, id: DungeonId): string {
  const d = dungeonOf(id)
  if (!d.open) return 'The way in is still blocked. It will open in a later update.'
  if (d.slot === 'A') return s.guild.rank < cityOf(d.city).rank ? `Requires guild rank ${RANKS[cityOf(d.city).rank]}.` : ''
  const a = cityDungeon(d.city, 'A')
  return progressOf(s, a.id).completed.includes(5) ? '' : `Clear floor 5 of the ${a.name} to open it.`
}

/** Còn bao nhiêu phút game tới khi trùm cuối trở lại (0 = có mặt). Rương tầng 10 chưa nhận thì trùm luôn có mặt */
export function bossWait(s: GameState, id: DungeonId): number {
  const p = progressOf(s, id)
  if (!p.claimed.includes(FLOORS) || dayOf(s.clock) >= p.bossDay) return 0
  // ngày game đổi lúc 6 giờ sáng (DAY_START)
  const start = 360 + (p.bossDay - 1) * 1440
  return Math.max(0, start - s.clock)
}

export type FloorStatus = 'locked' | 'open' | 'chest' | 'claimed' | 'boss-wait'
export function floorLock(s: GameState, id: DungeonId, floor: number): string {
  const lock = dungeonLock(s, id)
  if (lock) return lock
  if (floor > 1 && !progressOf(s, id).completed.includes(floor - 1)) return `Clear floor ${floor - 1} to open it`
  const rank = floorOf(id, floor).requiredRank
  if (rank !== undefined && s.guild.rank < rank) return `You need rank ${RANKS[rank]} to face the ${dungeonOf(id).finalBoss.name}.`
  if (floor === FLOORS && bossWait(s, id) > 0) return 'The boss has not returned yet'
  return ''
}
export function floorStatus(s: GameState, id: DungeonId, floor: number): FloorStatus {
  const p = progressOf(s, id)
  if (floor === FLOORS && p.claimed.includes(FLOORS) && bossWait(s, id) > 0) return 'boss-wait'
  if (floorLock(s, id, floor)) return 'locked'
  if (p.claimed.includes(floor)) return 'claimed'
  return p.completed.includes(floor) ? 'chest' : 'open'
}

/** Tầng chọn sẵn: cao nhất đã mở mà còn rương; hết rương thì tầng cao nhất vào được */
export function suggestedFloor(s: GameState, id: DungeonId) {
  let best = 1
  for (let f = 1; f <= FLOORS; f++) if (!floorLock(s, id, f)) best = f
  for (let f = FLOORS; f >= 1; f--) if (!floorLock(s, id, f) && !progressOf(s, id).claimed.includes(f)) return f
  return best
}

export const conquered = (s: GameState, id: DungeonId) => progressOf(s, id).claimed.length >= FLOORS
/** Chế độ farm mở khi đã nhận đủ 10 rương */
export const farmUnlocked = conquered
export const missingChests = (s: GameState, id: DungeonId) => progressOf(s, id).completed.filter((f) => !progressOf(s, id).claimed.includes(f)).sort((a, b) => a - b)
export const titlesOf = (s: GameState) => DUNGEONS.filter((d) => progressOf(s, d.id).claimed.includes(FLOORS)).map((d) => d.titleId)

/** 0 = ổn, 1 = thấp hơn từ 3 cấp (cảnh báo vàng), 2 = từ 5 cấp (đỏ, hỏi xác nhận) */
export const levelRisk = (player: number, floor: number): 0 | 1 | 2 => (floor - player >= 5 ? 2 : floor - player >= 3 ? 1 : 0)

/** Hoàn thành tầng: ghi ngay khi đạt mục tiêu cuối, trước khi mở rương */
export function completeFloor(s: GameState, id: DungeonId, floor: number, seconds: number) {
  const p = touchProgress(s, id)
  if (!p.completed.includes(floor)) p.completed.push(floor)
  p.best[floor] = Math.min(p.best[floor] ?? Infinity, Math.round(seconds))
  if (floor === FLOORS) {
    p.clears++
    p.bossDay = dayOf(s.clock) + 1
  }
  const d = dungeonOf(id)
  if (d.slot === 'A') recordFloor(s, d.city, floor)
}

/** Gặp quái: mở hình và tên trong sổ */
export function seeMonster(s: GameState, id: string) {
  const c = (s.dungeon.codex[id] ??= { seen: false, kills: 0 })
  c.seen = true
}
