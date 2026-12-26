import { CLASSES } from '../data/classes'
import { RARITY, itemDef, type EquipSlot, type StatKey } from '../data/items'
import { relicOf } from '../data/dungeons'
import { baseStats } from '../data/progression'
import type { GameState, Item } from './state'

/*
 * Chỉ số của trang bị và của nhân vật (đặc tả mục 9, 11).
 */

export const PLUS_STEP = 0.06 // mỗi cấp cường hoá +6% chỉ số gốc
export const MAX_PLUS = 10
export const BASE_CRIT = 5
export const MAX_CRIT = 50
export const MAX_ASPD = 30
export const POINTS_PER_LEVEL = 3

export type Stats = Record<StatKey, number>
const zero = (): Stats => ({ atk: 0, matk: 0, def: 0, hp: 0, mp: 0, crit: 0, aspd: 0 })

/** Chỉ số gốc (theo độ hiếm + cường hoá) của một món trang bị, chưa tính dòng phụ / ngọc */
export function mainStats(it: Item): Stats {
  const d = itemDef(it.id)
  const out = zero()
  const mult = RARITY[it.rarity ?? 'common'].mult
  for (const [k, v] of Object.entries(d.stats ?? {}) as [StatKey, number][]) {
    out[k] = Math.round(v * mult * (1 + PLUS_STEP * (it.plus ?? 0)) * 10) / 10
  }
  return out
}

/** Toàn bộ chỉ số một món mang lại */
export function itemStats(it: Item): Stats {
  const out = mainStats(it)
  for (const a of it.affixes ?? []) out[a.stat] += a.value
  if (it.gem) for (const [k, v] of Object.entries(itemDef(it.gem).gem ?? {}) as [StatKey, number][]) out[k] += v
  return out
}

/** Giá trị một món (độ hiếm nhân giá trị gốc; cường hoá không làm tăng giá bán lại) */
export function itemValue(it: Item) {
  const d = itemDef(it.id)
  return Math.round(d.value * (d.kind === 'equipment' ? RARITY[it.rarity ?? 'common'].mult : 1))
}

export type PlayerStats = { maxHp: number; maxMp: number; atk: number; matk: number; def: number; crit: number; aspd: number }

/** Hiệu ứng bảo vật đang đeo (null = không đeo) */
export const relicEffect = (s: Pick<GameState, 'equip'>) => relicOf(s.equip.relic?.id)?.effect ?? null

/** Chỉ số nhân vật: gốc theo cấp + điểm phân bổ + trang bị + món ăn */
export function playerStats(s: Pick<GameState, 'level' | 'alloc' | 'equip' | 'meal' | 'classId'>, equip = s.equip): PlayerStats {
  const b = baseStats(s.level)
  const c = CLASSES[s.classId]?.baseBonus ?? {}
  const gear = zero()
  for (const it of Object.values(equip)) {
    if (!it) continue
    const st = itemStats(it)
    for (const k of Object.keys(gear) as StatKey[]) gear[k] += st[k]
  }
  const a = s.alloc
  const meal = s.meal ? MEAL_BONUS[s.meal.id] ?? {} : {}
  const relic = relicOf(equip.relic?.id)?.effect
  return {
    maxHp: Math.round((b.hp + (c.hp ?? 0) + a.vit * 6 + gear.hp + (meal.hp ?? 0)) * (relic?.type === 'dragon' ? 1 + relic.hp : 1)),
    maxMp: Math.round(b.mp + (c.mp ?? 0) + a.int * 3 + gear.mp + (meal.mp ?? 0)),
    atk: Math.round(b.atk + (c.atk ?? 0) + a.str + gear.atk + (meal.atk ?? 0)),
    matk: Math.round(b.matk + (c.matk ?? 0) + a.int + gear.matk + (meal.matk ?? 0)),
    def: Math.round((b.def + (c.def ?? 0) + a.vit * 0.5 + gear.def + (meal.def ?? 0)) * (relic?.type === 'core' ? 1 + relic.def : 1)),
    crit: Math.min(MAX_CRIT, BASE_CRIT + (c.critChance ?? 0) * 100 + a.agi * 0.4 + gear.crit),
    aspd: Math.min(MAX_ASPD, a.agi * 0.3 + gear.aspd),
  }
}

/** Món ăn ở quán trọ: hiệu ứng trong 10 phút thật (= 600 phút game) */
export const MEALS: { id: string; name: string; icon: string; price: number; desc: string }[] = [
  { id: 'meal-stew', name: 'Hearty Stew', icon: '🍲', price: 25, desc: '+40 max HP' },
  { id: 'meal-pie', name: 'Hunter’s Pie', icon: '🥧', price: 35, desc: '+4 ATK' },
  { id: 'meal-tea', name: 'Starflower Tea', icon: '🍵', price: 35, desc: '+4 MATK, +20 max MP' },
  { id: 'meal-roast', name: 'Stag Roast', icon: '🍖', price: 50, desc: '+4 DEF, +20 max HP' },
]
export const MEAL_MINUTES = 600
export const MEAL_BONUS: Record<string, Partial<Stats>> = {
  'meal-stew': { hp: 40 },
  'meal-pie': { atk: 4 },
  'meal-tea': { matk: 4, mp: 20 },
  'meal-roast': { def: 4, hp: 20 },
}

/** Ô trang bị của một món (null nếu không mặc được) */
export const slotOf = (id: string): EquipSlot | null => itemDef(id).slot ?? null

/** Chênh lệch một chỉ số khi thay `it` vào ô tương ứng (dùng hiện mũi tên lên / xuống) */
export function compareWithEquipped(s: Pick<GameState, 'level' | 'alloc' | 'equip' | 'meal' | 'classId'>, it: Item) {
  const slot = slotOf(it.id)
  if (!slot) return null
  const before = playerStats(s)
  const after = playerStats(s, { ...s.equip, [slot]: it })
  return { before, after }
}
