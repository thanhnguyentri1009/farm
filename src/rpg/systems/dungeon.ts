import { addAll, countOf, removeQty } from './inventory'
import { freshItem } from './economy'
import { recordFloor } from './quests'
import { rollEquipment } from './combat'
import { playerStats } from './stats'
import { between, rng, seedOf } from '../core/rng'
import { clone, dayOf, fail, type CityId, type GameState, type Result } from './state'
import { CLASSES } from '../data/classes'

/*
 * Tiến trình hầm ngục: điểm dịch chuyển (tầng 3/5/7), rương kho báu, suối hồi phục, cuộn giấy về thành.
 */

export const WAYPOINT_FLOORS = [3, 5, 7]

const record = (s: GameState, city: CityId) => (s.dungeons[city] ??= { cleared: 0, waypoints: [], bossDay: 0 })

/** Vào tới tầng `floor`: tiến độ nhiệm vụ, điểm dịch chuyển, tầng sâu nhất */
export function reachFloor(s: GameState, city: CityId, floor: number) {
  const d = record(s, city)
  if (WAYPOINT_FLOORS.includes(floor) && !d.waypoints.includes(floor)) d.waypoints.push(floor)
  d.cleared = Math.max(d.cleared, floor - 1)
  recordFloor(s, city, floor)
}

export function bossCleared(s: GameState, city: CityId, floors: number) {
  const d = record(s, city)
  d.cleared = Math.max(d.cleared, floors)
  d.bossDay = dayOf(s.clock)
}

/** Tầng có thể bắt đầu: tầng 1 + các điểm dịch chuyển đã mở */
export const startFloors = (s: GameState, city: CityId) => [1, ...(s.dungeons[city]?.waypoints ?? []).slice().sort((a, b) => a - b)]

/** Mở rương: vàng + thuốc + đôi khi trang bị (theo hạt giống của rương, mỗi rương một lần mỗi lượt) */
export function openChest(state: GameState, key: string, zone: number, floor: number): Result {
  const s = clone(state)
  const r = rng(seedOf(key, s.clock))
  const gold = between(r, 15, 30) * zone * (1 + floor * 0.2)
  const items = [freshItem(s, zone >= 4 ? 'pot-hp-m' : 'pot-hp-s', between(r, 1, 2))]
  if (r() < 0.5) items.push(freshItem(s, 'pot-mp-s', 1))
  if (r() < 0.35) {
    const eq = rollEquipment(r, zone, 'drop', 0.2, CLASSES[s.classId].weaponType)
    items.push(freshItem(s, eq.id, 1, eq))
  }
  if (!addAll(s.bag, items)) return fail('Your bag is full. Make room before opening the chest.')
  s.gold += Math.round(gold)
  return { ok: true, state: s, msg: `Chest: +${Math.round(gold)} gold and ${items.length} item${items.length > 1 ? 's' : ''}` }
}

export function drinkFountain(state: GameState): Result {
  const s = clone(state)
  const st = playerStats(s)
  s.hp = Math.min(st.maxHp, s.hp + Math.round(st.maxHp * 0.5))
  s.mp = Math.min(st.maxMp, s.mp + Math.round(st.maxMp * 0.5))
  return { ok: true, state: s, msg: 'The spring restores 50% HP and MP.' }
}

export function readReturnScroll(state: GameState): Result {
  if (countOf(state.bag, 'scroll-return') < 1) return fail('You have no Scroll of Return.')
  const s = clone(state)
  removeQty(s.bag, 'scroll-return', 1)
  return { ok: true, state: s, msg: 'The scroll carries you home.' }
}
