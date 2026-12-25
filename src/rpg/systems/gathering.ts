import { between, rng, seedOf } from '../core/rng'
import { itemDef, ORES, type OreId } from '../data/items'
import { addAll, countOf } from './inventory'
import { freshItem } from './economy'
import { gainXp } from './character'
import { recordExplore } from './quests'
import { clone, fail, type GameState, type Result } from './state'

/*
 * Đào quặng, hái thảo dược, nhặt vật phẩm khám phá (đặc tả mục 10). Mỏ hồi lại sau 5 phút thật = 300 phút game.
 */

export const NODE_RESPAWN = 300
/** Số nhát cuốc để đào hết một mỏ theo bậc quặng (đồng → starsteel): quặng hiếm cần gõ nhiều lần hơn */
const ORE_HITS = [3, 4, 5, 7, 10]
const ORE_RANK: Record<OreId, number> = { copper: 0, coal: 1, iron: 2, silver: 3, starsteel: 4 }

/** Số nhát cần với cuốc bậc `pick`: mỗi bậc cuốc dư so với yêu cầu bớt 1 nhát (tối thiểu 2) */
export function mineHits(ore: OreId, pick: number) {
  return Math.max(2, ORE_HITS[ORE_RANK[ore]] - Math.max(0, pick - ORES[ore].pick))
}

/** Bậc của cuốc đang cầm trên tay (ô tiện ích đang chọn); -1 = không cầm cuốc */
export function heldPick(s: GameState) {
  const id = s.hand[s.held]
  if (!id || countOf(s.bag, id) <= 0) return -1
  return itemDef(id).pick ?? -1
}

export const nodeReady = (s: GameState, key: string) => (s.nodes[key] ?? 0) <= s.clock

/** Cấp cuốc tốt nhất trong túi (-1 = không có cuốc) */
export function bestPick(s: GameState) {
  let best = -1
  for (const it of s.bag) {
    const p = it ? itemDef(it.id).pick : undefined
    if (p !== undefined && p > best) best = p
  }
  return best
}

/** Lý do không đào được (rỗng = đào được). Phải cầm cuốc trên tay, cuốc đủ bậc với loại quặng */
export function cannotMine(s: GameState, key: string, ore: OreId): string {
  if (!nodeReady(s, key)) return 'This rock is depleted. It will regrow soon.'
  const p = heldPick(s)
  if (p < 0) return bestPick(s) < 0 ? 'You need a pickaxe. Buy one at the General Store.' : 'Hold your pickaxe to mine: put it in a hand slot (1–5) and select it.'
  if (p < ORES[ore].pick) return `You need a better pickaxe for ${ORES[ore].name.toLowerCase()}.`
  return ''
}

/** Nhát cuốc cuối: mỏ cho 2–4 quặng, +XP nhỏ */
export function mine(state: GameState, key: string, ore: OreId): Result<{ qty: number }> {
  const why = cannotMine(state, key, ore)
  if (why) return fail(why)
  const s = clone(state)
  const r = rng(seedOf(key, s.clock))
  const qty = between(r, 2, 4)
  if (!addAll(s.bag, [freshItem(s, `ore-${ore}`, qty)])) return fail('Your bag is full.')
  s.nodes[key] = s.clock + NODE_RESPAWN
  gainXp(s, 3 + ORES[ore].pick * 3)
  return { ok: true, state: s, msg: `+${qty} ${itemDef(`ore-${ore}`).name}`, data: { qty } }
}

export function gatherHerb(state: GameState, key: string, herb: string): Result {
  if (!nodeReady(state, key)) return fail('Nothing left to pick here yet.')
  const s = clone(state)
  const qty = between(rng(seedOf(key, s.clock)), 1, 2)
  if (!addAll(s.bag, [freshItem(s, herb, qty)])) return fail('Your bag is full.')
  s.nodes[key] = s.clock + NODE_RESPAWN
  gainXp(s, 2)
  return { ok: true, state: s, msg: `+${qty} ${itemDef(herb).name}` }
}

/** Điểm khám phá của nhiệm vụ: chỉ nhặt khi đang nhận nhiệm vụ đó */
export function explore(state: GameState, spot: string): Result {
  const s = clone(state)
  if (!recordExplore(s, spot)) return fail('There is nothing of interest here right now.')
  return { ok: true, state: s, msg: 'Found it! Check your quest log.' }
}
