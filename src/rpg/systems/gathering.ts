import { between, rng, seedOf } from '../core/rng'
import { itemDef, ORES, type OreId } from '../data/items'
import { addAll } from './inventory'
import { freshItem } from './economy'
import { gainXp } from './character'
import { recordExplore } from './quests'
import { clone, fail, type GameState, type Result } from './state'

/*
 * Đào quặng, hái thảo dược, nhặt vật phẩm khám phá (đặc tả mục 10). Mỏ hồi lại sau 5 phút thật = 300 phút game.
 */

export const NODE_RESPAWN = 300
export const MINE_SECONDS = 2.5
/** Vùng thưởng trên thanh đào: bấm E khi kim nằm trong vùng này thì được thêm quặng */
export const BONUS_ZONE = [0.62, 0.8] as const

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

export function cannotMine(s: GameState, key: string, ore: OreId): string {
  if (!nodeReady(s, key)) return 'This rock is depleted. It will regrow soon.'
  const p = bestPick(s)
  if (p < 0) return 'You need a pickaxe. Buy one at the General Store.'
  if (p < ORES[ore].pick) return `You need a better pickaxe for ${ORES[ore].name.toLowerCase()}.`
  return ''
}

/** Đào xong một mỏ: 2–4 quặng (+1 nếu trúng vùng thưởng), +XP nhỏ */
export function mine(state: GameState, key: string, ore: OreId, bonus: boolean): Result<{ qty: number }> {
  const why = cannotMine(state, key, ore)
  if (why) return fail(why)
  const s = clone(state)
  const r = rng(seedOf(key, s.clock))
  const qty = between(r, 2, 4) + (bonus ? 1 : 0)
  if (!addAll(s.bag, [freshItem(s, `ore-${ore}`, qty)])) return fail('Your bag is full.')
  s.nodes[key] = s.clock + NODE_RESPAWN
  gainXp(s, 3 + ORES[ore].pick * 3)
  return { ok: true, state: s, msg: `+${qty} ${itemDef(`ore-${ore}`).name}${bonus ? ' (perfect strike!)' : ''}`, data: { qty } }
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
