import { rng, seedOf, weighted } from '../core/rng'
import { ORES, RARITIES, RARITY, SMELT_ORE, itemDef, needsCoal, type OreId, type Rarity, type StatKey } from '../data/items'
import { RESPEC_PER_LEVEL, UPGRADE_CHANCE, UPGRADE_FEE_RATE, recipeOf } from '../data/recipes'
import { freshItem } from './economy'
import { addAll, countOf, removeQty } from './inventory'
import { MAX_PLUS, itemValue, relicEffect } from './stats'
import { clone, fail, type Affix, type GameState, type Item, type Result } from './state'
import type { EquipSlot } from '../data/items'

/*
 * Luyện kim, chế tạo, cường hoá, pha chế, khảm ngọc, tẩy điểm. Ngẫu nhiên dùng seed theo uid + đồng hồ:
 * tải lại game không "quay lại" được kết quả.
 */

/** Trỏ tới một món: trong túi (ô) hoặc đang mặc (ô trang bị) */
export type ItemRef = { bag: number } | { equip: EquipSlot }
export const itemAt = (s: GameState, ref: ItemRef): Item | null => ('bag' in ref ? s.bag[ref.bag] : s.equip[ref.equip])
const setAt = (s: GameState, ref: ItemRef, it: Item) => {
  if ('bag' in ref) s.bag[ref.bag] = it
  else s.equip[ref.equip] = it
}

/** Thấy trước kết quả luyện: số thỏi nhận được và nguyên liệu còn lại */
export function smeltPreview(s: GameState, ore: OreId, ingots: number) {
  const have = countOf(s.bag, `ore-${ore}`)
  const coal = countOf(s.bag, 'ore-coal')
  const max = Math.min(Math.floor(have / SMELT_ORE), needsCoal(ore) ? coal : Infinity)
  return { max, oreLeft: have - ingots * SMELT_ORE, coalLeft: needsCoal(ore) ? coal - ingots : coal }
}

export function smelt(state: GameState, ore: OreId, ingots: number): Result {
  if (ore === 'coal') return fail('Coal cannot be smelted')
  if (!Number.isInteger(ingots) || ingots < 1) return fail('Choose how many ingots')
  const p = smeltPreview(state, ore, ingots)
  if (ingots > p.max) return fail(p.max === 0 ? `Need ${SMELT_ORE} ${ORES[ore].name} ore${needsCoal(ore) ? ' and 1 coal' : ''}` : `You can smelt at most ${p.max}`)
  const s = clone(state)
  removeQty(s.bag, `ore-${ore}`, ingots * SMELT_ORE)
  if (needsCoal(ore)) removeQty(s.bag, 'ore-coal', ingots)
  if (!addAll(s.bag, [{ id: `ingot-${ore}`, qty: ingots }])) return fail('Your bag is full')
  return { ok: true, state: s, msg: `Smelted ${ingots} × ${ORES[ore].name} Ingot` }
}

const AFFIX_STATS: StatKey[] = ['atk', 'matk', 'def', 'hp', 'mp', 'crit', 'aspd']
/** Dòng phụ ngẫu nhiên, lớn dần theo bậc */
export function rollAffixes(r: () => number, n: number, tierIndex: number): Affix[] {
  const out: Affix[] = []
  for (let i = 0; i < n; i++) {
    const stat = AFFIX_STATS[Math.floor(r() * AFFIX_STATS.length)]
    const scale = 1 + tierIndex
    const value = stat === 'crit' || stat === 'aspd' ? Math.round((1 + r() * 2) * 10) / 10 : stat === 'hp' || stat === 'mp' ? Math.round((8 + r() * 12) * scale) : Math.round((1 + r() * 2) * scale)
    out.push({ stat, value })
  }
  return out
}

export function rollRarity(r: () => number, table: 'craft' | 'drop' | 'boss'): Rarity {
  if (table === 'boss') return weighted(r, ['good', 'rare', 'epic', 'legendary'] as Rarity[], [50, 33, 14, 3])
  return weighted(r, RARITIES, RARITIES.map((x) => RARITY[x][table]))
}

/** Thiếu gì để chế công thức này (rỗng = đủ) */
export function missingFor(s: GameState, recipeId: string): string {
  const r = recipeOf(recipeId)
  if (!r) return 'Unknown recipe'
  for (const inp of r.inputs) {
    const have = countOf(s.bag, inp.id)
    if (have < inp.qty) return `Need ${inp.qty - have} more ${itemDef(inp.id).name}`
  }
  if (r.fee > s.gold) return `Need ${r.fee - s.gold} more gold`
  return ''
}

export function craft(state: GameState, recipeId: string): Result<Item> {
  const r = recipeOf(recipeId)
  if (!r) return fail('Unknown recipe')
  const miss = missingFor(state, recipeId)
  if (miss) return fail(miss)
  const s = clone(state)
  for (const inp of r.inputs) removeQty(s.bag, inp.id, inp.qty)
  s.gold -= r.fee
  const d = itemDef(r.output)
  let made: Item
  if (d.kind === 'equipment') {
    const rand = rng(seedOf(s.nextUid, s.clock, 'craft'))
    const rarity = rollRarity(rand, 'craft')
    made = freshItem(s, r.output, 1, { rarity, affixes: rollAffixes(rand, RARITY[rarity].affixes, ['wood', 'copper', 'iron', 'silver', 'starsteel'].indexOf(d.tier!)) })
  } else made = freshItem(s, r.output, r.qty)
  if (!addAll(s.bag, [made])) return fail('Your bag is full')
  return { ok: true, state: s, msg: `Crafted ${d.name}${made.rarity && made.rarity !== 'common' ? ` (${RARITY[made.rarity].name})` : ''}`, data: made }
}

export function upgradeCost(it: Item) {
  const d = itemDef(it.id)
  const next = (it.plus ?? 0) + 1
  return { gold: Math.round(itemValue(it) * UPGRADE_FEE_RATE * next), ingot: `ingot-${d.tier}`, chance: UPGRADE_CHANCE[next - 1] ?? 0, next }
}

/** Lý do không cường hoá được (rỗng = được) */
export function cannotUpgrade(s: GameState, it: Item | null): string {
  if (!it) return 'Place a piece of gear here'
  const d = itemDef(it.id)
  if (d.kind !== 'equipment' || d.slot === 'ring' || d.slot === 'relic') return 'Only weapons and armor can be upgraded'
  if (d.tier === 'wood') return 'Wooden and cloth gear cannot be upgraded'
  if ((it.plus ?? 0) >= MAX_PLUS) return 'Already at +10'
  const c = upgradeCost(it)
  if (c.gold > s.gold) return `Need ${c.gold - s.gold} more gold`
  if (countOf(s.bag, c.ingot) < 1) return `Need 1 ${itemDef(c.ingot).name}`
  return ''
}

/** Đá May Mắn: +10 điểm phần trăm cho một lần đập, tối đa một viên mỗi lần */
export const LUCKY_STONE = { id: 'lucky-stone', chance: 10 }
/** Tỉ lệ thật của lần đập này: gốc + bảo vật Búa Nguội + Đá May Mắn, không vượt 100 */
export function upgradeChance(s: GameState, it: Item, lucky: boolean) {
  const e = relicEffect(s)
  return Math.min(100, upgradeCost(it).chance + (e?.type === 'forge' ? e.chance : 0) + (lucky ? LUCKY_STONE.chance : 0))
}

export function upgrade(state: GameState, ref: ItemRef, lucky = false): Result<{ success: boolean }> {
  const it = itemAt(state, ref)
  const why = cannotUpgrade(state, it)
  if (why) return fail(why)
  if (lucky && countOf(state.bag, LUCKY_STONE.id) < 1) return fail('You have no Lucky Stone')
  const s = clone(state)
  const cur = itemAt(s, ref)!
  const c = upgradeCost(cur)
  s.gold -= c.gold
  removeQty(s.bag, c.ingot, 1)
  if (lucky) removeQty(s.bag, LUCKY_STONE.id, 1)
  const chance = upgradeChance(state, cur, lucky)
  const roll = rng(seedOf(s.nextUid++, s.clock, cur.uid ?? 0, 'upgrade'))() * 100
  const success = roll < chance
  if (success) setAt(s, ref, { ...cur, plus: c.next })
  return {
    ok: true,
    state: s,
    msg: success ? `Success! ${itemDef(cur.id).name} is now +${c.next}` : 'The upgrade failed. The gear keeps its level.',
    data: { success },
  }
}

/** Khảm ngọc: một ổ mỗi món; thay ngọc sẽ phá ngọc cũ (UI hỏi xác nhận) */
export function socket(state: GameState, ref: ItemRef, gemIndex: number): Result {
  const it = itemAt(state, ref)
  const gem = state.bag[gemIndex]
  if (!it || itemDef(it.id).kind !== 'equipment') return fail('Choose a piece of gear')
  if (itemDef(it.id).slot === 'relic') return fail('Relics have no gem socket')
  if (!gem || itemDef(gem.id).kind !== 'gem') return fail('Choose a gem')
  const s = clone(state)
  removeQty(s.bag, gem.id, 1)
  const cur = itemAt(s, ref)!
  setAt(s, ref, { ...cur, gem: gem.id })
  return { ok: true, state: s, msg: `${itemDef(gem.id).name} set into ${itemDef(it.id).name}${it.gem ? ` (old ${itemDef(it.gem).name} destroyed)` : ''}` }
}

export const respecCost = (s: GameState) => (s.respecFree ? 0 : RESPEC_PER_LEVEL * s.level)

export function respec(state: GameState): Result {
  const spent = state.alloc.str + state.alloc.vit + state.alloc.agi + state.alloc.int
  if (spent === 0) return fail('You have no points to reset')
  const cost = respecCost(state)
  if (cost > state.gold) return fail(`Need ${cost - state.gold} more gold`)
  const s = clone(state)
  s.gold -= cost
  s.points += spent
  s.alloc = { str: 0, vit: 0, agi: 0, int: 0 }
  s.respecFree = false
  return { ok: true, state: s, msg: `Returned ${spent} stat points` }
}
