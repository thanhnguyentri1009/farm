import type { Rng } from '../../core/rng'
import { floorOf, rosterOf, type DungeonId, type RosterMonster } from '../../data/dungeons'
import { ROLE } from '../../data/dungeons/rules'

/*
 * Chia quái cho phòng theo ngân sách (dungeons.md 5.1): tối đa 6 con mỗi đợt, 1 Hỗ trợ và 2 Đánh xa mỗi phòng.
 */

export const ROOM_BUDGET = [0, 4, 4, 5, 5, 5, 6, 6, 7, 7, 7]
export const MAX_ACTIVE = 6
/** Tinh anh theo tầng: [ít nhất, nhiều nhất] */
export const ELITES: Record<number, [number, number]> = { 3: [0, 1], 4: [0, 1], 6: [1, 1], 7: [1, 1], 8: [1, 2], 9: [1, 2] }

export type Pick = { id: string; elite?: boolean }

export function encounter(r: Rng, dungeon: DungeonId, floor: number, elite: boolean, focus?: string | null): Pick[][] {
  const pool = floorOf(dungeon, floor).monsters.flatMap((id) => rosterOf(id) ?? [])
  // tầng 1 dạy cơ bản: tối đa 3 quái mỗi phòng
  const cap = floor === 1 ? 3 : 12
  let budget = ROOM_BUDGET[floor]
  const picks: Pick[] = []
  let ranged = 0
  let support = 0
  if (elite) {
    // tinh anh tốn thêm 4 điểm và được vượt ngân sách
    const m = chooseElite(r, pool)
    picks.push({ id: m.id, elite: true })
    budget = Math.max(2, budget - ROLE[m.role].cost)
    if (m.role === 'ranged') ranged++
    if (m.role === 'support') support++
  }
  for (let guard = 0; guard < 40 && budget > 0 && picks.length < cap; guard++) {
    const fit = pool.filter((m) => ROLE[m.role].cost <= budget && (m.role !== 'ranged' || ranged < 2) && (m.role !== 'support' || support < 1))
    if (!fit.length) break
    // quái mới mở ở tầng này xuất hiện nhiều hơn để người chơi học cách đánh
    const list = fit.flatMap((m) => (m.from === floor ? [m, m] : [m]))
    // farm tập trung: khoảng 60% là loại đã chọn, vẫn trong giới hạn ngân sách và vai trò
    const wanted = focus && r() < 0.6 ? fit.find((m) => m.id === focus) : undefined
    const m = wanted ?? list[Math.floor(r() * list.length)]
    // bầy đàn đi theo nhóm 3–4 con
    const n = m.role === 'swarm' ? Math.min(budget, cap - picks.length, 3 + Math.floor(r() * 2)) : 1
    for (let i = 0; i < n; i++) picks.push({ id: m.id })
    budget -= n * ROLE[m.role].cost
    if (m.role === 'ranged') ranged++
    if (m.role === 'support') support++
  }
  const waves: Pick[][] = []
  for (let i = 0; i < picks.length; i += MAX_ACTIVE) waves.push(picks.slice(i, i + MAX_ACTIVE))
  return waves
}

function chooseElite(r: Rng, pool: RosterMonster[]) {
  const list = pool.filter((m) => m.role !== 'swarm' && m.role !== 'support')
  return list[Math.floor(r() * list.length)]
}

