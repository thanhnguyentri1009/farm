import { between, rng, seedOf, type Rng } from '../core/rng'
import { MONSTERS, ELITE } from '../data/monsters'
import { itemDef, RARITY, TIERS, equipId, type Tier, type WeaponKind, type ArmorKind } from '../data/items'
import { gainXp, clampVitals } from './character'
import { addAll } from './inventory'
import { recordKill, recordTrial } from './quests'
import { rollAffixes, rollRarity } from './crafting'
import { freshItem } from './economy'
import { playerStats } from './stats'
import type { GameState, Item } from './state'

/*
 * Công thức chiến đấu và phần thưởng (đặc tả mục 12, 14). Thuần, không Three.js.
 */

export const CRIT_MULT = 1.5

/** Sát thương = max(1, round(ATK × hệ số × 100 / (100 + DEF) × 0.9..1.1)); chí mạng × 1.5 */
export function damage(atk: number, mult: number, def: number, r: Rng, critChance = 0) {
  const crit = r() * 100 < critChance
  const base = (atk * mult * 100) / (100 + Math.max(0, def)) * (0.9 + r() * 0.2)
  return { amount: Math.max(1, Math.round(base * (crit ? CRIT_MULT : 1))), crit }
}

export const weaponKind = (s: Pick<GameState, 'equip'>): WeaponKind => itemDef(s.equip.weapon?.id ?? 'eq-wood-sword').weapon ?? 'sword'

/** Chỉ số tấn công dùng cho đòn: gậy dùng MATK */
export function attackPower(s: GameState) {
  const st = playerStats(s)
  return weaponKind(s) === 'staff' ? st.matk : st.atk
}

export type MonsterStats = { hp: number; atk: number; def: number; xp: number; level: number }
export function monsterStats(id: string, elite = false): MonsterStats {
  const m = MONSTERS[id]
  return { hp: Math.round(m.hp * (elite ? ELITE.hp : 1)), atk: Math.round(m.atk * (elite ? ELITE.atk : 1)), def: m.def, xp: Math.round(m.xp * (elite ? ELITE.xp : 1)), level: m.level }
}

/** Bậc trang bị rơi theo khu: 1 đồng, 2 sắt, 3 sắt hoặc bạc, 4 bạc, 5 thép sao */
export function dropTier(zone: number, r: Rng): Tier {
  if (zone <= 1) return 'copper'
  if (zone === 2) return 'iron'
  if (zone === 3) return r() < 0.5 ? 'iron' : 'silver'
  if (zone === 4) return 'silver'
  return 'starsteel'
}

export function rollEquipment(r: Rng, zone: number, table: 'drop' | 'boss', ringChance = 0): Omit<Item, 'uid'> {
  const tier = dropTier(zone, r)
  const kinds: (WeaponKind | ArmorKind)[] = ['sword', 'bow', 'staff', 'body', 'head', 'feet']
  const id = ringChance && r() < ringChance ? `ring-${tier}` : equipId(tier, kinds[Math.floor(r() * kinds.length)])
  const rarity = rollRarity(r, table)
  return { id, qty: 1, rarity, plus: 0, affixes: rollAffixes(r, RARITY[rarity].affixes + (id.startsWith('ring') ? 1 : 0), TIERS.indexOf(tier)) }
}

export type Drop = { kind: 'gold'; amount: number } | { kind: 'item'; item: Omit<Item, 'uid'> }

/** Đồ rơi khi hạ quái (đặc tả mục 14). `inDungeon`: nhẫn chỉ rơi trong hầm ngục */
export function rollLoot(monster: string, elite: boolean, seed: number, inDungeon: boolean): Drop[] {
  const m = MONSTERS[monster]
  const r = rng(seed)
  const out: Drop[] = []
  if (m.boss) {
    out.push({ kind: 'gold', amount: 20 * m.level })
    out.push({ kind: 'item', item: { id: m.mat, qty: 1 } })
    out.push({ kind: 'item', item: rollEquipment(r, m.zone, 'boss', inDungeon ? 0.25 : 0) })
    return out
  }
  out.push({ kind: 'gold', amount: between(r, m.level, m.level * 2) })
  if (elite || r() < 0.45) out.push({ kind: 'item', item: { id: m.mat, qty: 1 } })
  if (r() < (elite ? 0.4 : 0.12)) out.push({ kind: 'item', item: rollEquipment(r, m.zone, 'drop', inDungeon ? 0.15 : 0) })
  if (r() < 0.08) out.push({ kind: 'item', item: { id: m.zone >= 4 ? 'pot-hp-m' : 'pot-hp-s', qty: 1 } })
  return out
}

/** Ghi nhận hạ quái: XP, nhiệm vụ, bài thi thăng hạng. Trả về số cấp lên */
export function onKill(s: GameState, monster: string, elite: boolean, inAbyss = false): number {
  const st = monsterStats(monster, elite)
  recordKill(s, monster)
  if (MONSTERS[monster].boss) recordTrial(s, { 'slime-king': 'boss-slime-king', 'goblin-chief': 'boss-goblin-chief', golem: 'boss-golem', 'swamp-witch': 'boss-swamp-witch', 'abyss-dragon': 'boss-abyss-dragon' }[monster] ?? '')
  if (elite && inAbyss) {
    s.kills['elite-abyss'] = (s.kills['elite-abyss'] ?? 0) + 1
    if (s.kills['elite-abyss'] >= 3) recordTrial(s, 'elites-abyss-3')
  }
  return gainXp(s, st.xp)
}

/** Nhặt đồ vào túi (trang bị có uid mới); false nếu túi đầy */
export function pickUp(s: GameState, it: Omit<Item, 'uid'>): boolean {
  const item = itemDef(it.id).stack > 1 ? (it as Item) : freshItem(s, it.id, 1, it)
  return addAll(s.bag, [item])
}

/** Gục ngã (đặc tả mục 12): mất 10% vàng đang mang; trong hầm ngục mất thêm 30% nguyên liệu nhặt ở lượt đó */
export function onDeath(s: GameState, runMaterials: Record<string, number> | null) {
  const goldLost = Math.floor(s.gold * 0.1)
  s.gold -= goldLost
  const lost: Record<string, number> = {}
  if (runMaterials) {
    for (const [id, n] of Object.entries(runMaterials)) {
      const k = Math.floor(n * 0.3)
      if (k <= 0) continue
      let left = k
      for (let i = 0; i < s.bag.length && left > 0; i++) {
        const it = s.bag[i]
        if (!it || it.id !== id || it.locked) continue
        const take = Math.min(it.qty, left)
        it.qty -= take
        left -= take
        if (it.qty === 0) s.bag[i] = null
      }
      lost[id] = k - left
    }
  }
  const st = playerStats(s)
  s.hp = Math.round(st.maxHp * 0.5)
  s.mp = Math.round(st.maxMp * 0.5)
  clampVitals(s)
  return { goldLost, lost }
}

export const lootSeed = (s: GameState, uid: number) => seedOf(s.nextUid, s.clock, uid, 'loot')
