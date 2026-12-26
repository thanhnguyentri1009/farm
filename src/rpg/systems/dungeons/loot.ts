import { between, rng, type Rng } from '../../core/rng'
import { HARD, tierForMonster, xpFactor } from '../../data/dungeons/rules'
import type { Difficulty } from '../../data/dungeons'
import { RARITY, TIERS, equipId, type WeaponKind } from '../../data/items'
import { rollKind } from '../combat'
import { rollAffixes, rollRarity } from '../crafting'
import type { GameState, Item } from '../state'

/*
 * Đồ rơi của quái trong hầm (dungeons.md 7.2): vàng, nguyên liệu, trang bị, thuốc + may mắn tích lũy.
 */

export type MobKind = 'normal' | 'elite' | 'mid' | 'final'
export type LootInput = { mat: string; bossMat?: string; level: number; kind: MobKind; difficulty: Difficulty; own?: WeaponKind }
export type DungeonLoot = { gold: number; items: Omit<Item, 'uid'>[] }

const RATE = {
  normal: { gold: [1, 2], mat: 0.45, mats: 1, gear: 0.12, potion: 0.08, potions: 1 },
  elite: { gold: [5, 5], mat: 1, mats: 1, gear: 0.4, potion: 0.2, potions: 1 },
  mid: { gold: [10, 10], mat: 1, mats: 2, gear: 0.6, potion: 1, potions: 1 },
  final: { gold: [20, 20], mat: 1, mats: 1, gear: 1, potion: 1, potions: 2 },
} as const
export const RING_SHARE = 0.08
export const PITY_MAX = 20

function rollGear(r: Rng, level: number, boss: boolean, sure: boolean, own?: WeaponKind): Omit<Item, 'uid'> {
  const tier = tierForMonster(level)
  const id = r() < RING_SHARE ? `ring-${tier}` : equipId(tier, rollKind(r, own))
  let rarity = rollRarity(r, boss ? 'boss' : 'drop')
  // đủ điểm may mắn: chắc chắn từ Hiếm
  for (let i = 0; sure && (rarity === 'common' || rarity === 'good'); i++) rarity = i > 40 ? 'rare' : rollRarity(r, 'boss')
  return { id, qty: 1, rarity, plus: 0, affixes: rollAffixes(r, RARITY[rarity].affixes + (id.startsWith('ring') ? 1 : 0), TIERS.indexOf(tier)) }
}

/** Tính đồ rơi và cập nhật điểm may mắn của nhân vật (`s` đã clone) */
export function rollDungeonLoot(s: GameState, seed: number, q: LootInput): DungeonLoot {
  const r = rng(seed)
  const k = RATE[q.kind]
  const gold = Math.round((k.gold[0] + r() * (k.gold[1] - k.gold[0])) * q.level * (q.difficulty === 'hard' ? HARD.reward : 1))
  const items: DungeonLoot['items'] = []
  if (r() < k.mat) items.push({ id: q.kind === 'final' ? (q.bossMat ?? q.mat) : q.mat, qty: k.mats })
  if (r() < k.gear) {
    const it = rollGear(r, q.level, q.kind === 'final', s.dungeon.pity >= PITY_MAX, q.own)
    s.dungeon.pity = RARITIES_HIGH.has(it.rarity!) ? 0 : s.dungeon.pity + 1
    items.push(it)
  }
  if (r() < k.potion) items.push({ id: `pot-${between(r, 0, 2) ? 'hp' : 'mp'}-${q.level >= 18 ? 'l' : q.level >= 8 ? 'm' : 's'}`, qty: k.potions })
  return { gold, items }
}
const RARITIES_HIGH = new Set(['rare', 'epic', 'legendary'])

/** XP nhận từ một con quái: giảm khi cao hơn quái từ 6 cấp, độ khó Khó +35% */
export const killXp = (base: number, player: number, level: number, difficulty: Difficulty) => Math.max(1, Math.round(base * xpFactor(player, level) * (difficulty === 'hard' ? HARD.reward : 1)))
