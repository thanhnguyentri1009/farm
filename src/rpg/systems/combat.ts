import type { DungeonId } from '../data/dungeons/types'
import { between, rng, seedOf, type Rng } from '../core/rng'
import { MONSTERS, ELITE } from '../data/monsters'
import { itemDef, RARITY, TIERS, WEAPONS, WEAPON_KINDS, equipId, type Tier, type WeaponKind, type ArmorKind } from '../data/items'
import { gainXp, clampVitals } from './character'
import { addAll, countOf } from './inventory'
import { recordKill, recordTrial } from './quests'
import { rollAffixes, rollRarity } from './crafting'
import { freshItem } from './economy'
import { playerStats } from './stats'
import { WEAPON_HAND, type GameState, type Item } from './state'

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

/** Loại vũ khí đang cầm; null = tay không (nhân vật mới phải tự mua vũ khí ở tiệm rèn) */
export const weaponKind = (s: Pick<GameState, 'equip'>): WeaponKind | null => (s.equip.weapon ? itemDef(s.equip.weapon.id).weapon ?? null : null)

/**
 * Tay phải đang cầm gì khi bấm đánh:
 * - 'weapon': ô vũ khí, hoặc ô chứa đúng vũ khí đang trang bị → đánh
 * - 'empty': ô tiện ích trống (hoặc đã dùng hết món) → hai tay trống; bấm đánh thì rút vũ khí ra
 * - 'pick': cuốc → gõ mỏ quặng
 * - 'other': bình thuốc, đồ ăn… → không đánh được (vũ khí chưa trang bị còn cầm từ save cũ thì tự trang bị khi đánh)
 */
export type HandMode = 'weapon' | 'empty' | 'pick' | 'other'
export function handMode(s: Pick<GameState, 'hand' | 'held' | 'bag' | 'equip'>): HandMode {
  if (s.held === WEAPON_HAND) return 'weapon'
  const id = s.hand[s.held]
  if (!id || countOf(s.bag, id) <= 0) return 'empty'
  if (id === s.equip.weapon?.id) return 'weapon'
  const d = itemDef(id)
  if (d.pick !== undefined) return 'pick'
  return 'other'
}

/** Chỉ số tấn công dùng cho đòn: vũ khí phép (gậy, sách, thánh trượng) dùng MATK */
export function attackPower(s: GameState) {
  const st = playerStats(s)
  const k = weaponKind(s)
  return k && WEAPONS[k].stat === 'matk' ? st.matk : st.atk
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

const ARMORS: ArmorKind[] = ['body', 'head', 'feet']
/** Tỉ lệ vũ khí rơi đúng loại của class người chơi (phần còn lại chia đều cho các loại khác) */
export const OWN_WEAPON_DROP = 0.6

/** Một nửa là vũ khí, một nửa là giáp; vũ khí ưu tiên loại của class (`own`) */
export function rollKind(r: Rng, own?: WeaponKind): WeaponKind | ArmorKind {
  if (r() < 0.5) return ARMORS[Math.floor(r() * ARMORS.length)]
  if (!own) return WEAPON_KINDS[Math.floor(r() * WEAPON_KINDS.length)]
  if (r() < OWN_WEAPON_DROP) return own
  const rest = WEAPON_KINDS.filter((k) => k !== own)
  return rest[Math.floor(r() * rest.length)]
}

export function rollEquipment(r: Rng, zone: number, table: 'drop' | 'boss', ringChance = 0, own?: WeaponKind): Omit<Item, 'uid'> {
  const tier = dropTier(zone, r)
  const id = ringChance && r() < ringChance ? `ring-${tier}` : equipId(tier, rollKind(r, own))
  const rarity = rollRarity(r, table)
  return { id, qty: 1, rarity, plus: 0, affixes: rollAffixes(r, RARITY[rarity].affixes + (id.startsWith('ring') ? 1 : 0), TIERS.indexOf(tier)) }
}

/** Quái không mang tiền: chỉ rơi đồ (bộ phận của quái để bán / chế tạo, đôi khi trang bị, thuốc) */
export type Drop = { kind: 'item'; item: Omit<Item, 'uid'> }

/**
 * Đồ rơi khi hạ quái. Luôn có bộ phận của chính con quái đó (tinh anh: 2), 30% thêm 1;
 * tiền kiếm được bằng cách đem bán ở Trading Post. `inDungeon`: nhẫn chỉ rơi trong hầm ngục
 */
export function rollLoot(monster: string, elite: boolean, seed: number, inDungeon: boolean, own?: WeaponKind): Drop[] {
  const m = MONSTERS[monster]
  const r = rng(seed)
  const out: Drop[] = []
  if (m.boss) {
    out.push({ kind: 'item', item: { id: m.mat, qty: 1 } })
    // trùm: chiến lợi phẩm + vài bộ phận quái thường của vùng (bù cho phần vàng trước đây)
    const minions = Object.values(MONSTERS).filter((x) => x.zone === m.zone && !x.boss)
    const extra = minions[Math.floor(r() * minions.length)]
    if (extra) out.push({ kind: 'item', item: { id: extra.mat, qty: between(r, 2, 3) } })
    out.push({ kind: 'item', item: rollEquipment(r, m.zone, 'boss', inDungeon ? 0.25 : 0, own) })
    return out
  }
  out.push({ kind: 'item', item: { id: m.mat, qty: (elite ? 2 : 1) + (r() < 0.3 ? 1 : 0) } })
  if (r() < (elite ? 0.4 : 0.12)) out.push({ kind: 'item', item: rollEquipment(r, m.zone, 'drop', inDungeon ? 0.15 : 0, own) })
  if (r() < 0.08) out.push({ kind: 'item', item: { id: m.zone >= 4 ? 'pot-hp-m' : 'pot-hp-s', qty: 1 } })
  return out
}

/** Trùm của từng bài thi hạng */
const BOSS_TRIAL: Record<string, string> = { 'slime-king': 'boss-slime-king', 'goblin-chief': 'boss-goblin-chief', golem: 'boss-golem', 'swamp-witch': 'boss-swamp-witch', 'abyss-dragon': 'boss-abyss-dragon' }

/** Ghi nhận hạ quái: XP, nhiệm vụ, bài thi thăng hạng. Trả về số cấp lên */
export function onKill(s: GameState, monster: string, elite: boolean, inAbyss = false): number {
  const st = monsterStats(monster, elite)
  recordKill(s, monster)
  if (MONSTERS[monster].boss) recordTrial(s, BOSS_TRIAL[monster] ?? '')
  if (elite && inAbyss) {
    s.kills['elite-abyss'] = (s.kills['elite-abyss'] ?? 0) + 1
    if (s.kills['elite-abyss'] >= 3) recordTrial(s, 'elites-abyss-3')
  }
  return gainXp(s, st.xp)
}

/** Hạ quái trong hầm ngục mới: nhiệm vụ săn quái, bài thi hạng, sổ quái (XP tính riêng theo cấp tầng) */
export function recordDungeonKill(s: GameState, monster: string, codex: string, elite: boolean, dungeon: DungeonId) {
  recordKill(s, monster)
  if (BOSS_TRIAL[monster]) recordTrial(s, BOSS_TRIAL[monster])
  if (elite && dungeon === 'dragonfire_abyss') {
    s.kills['elite-abyss'] = (s.kills['elite-abyss'] ?? 0) + 1
    if (s.kills['elite-abyss'] >= 3) recordTrial(s, 'elites-abyss-3')
  }
  const c = (s.dungeon.codex[codex] ??= { seen: true, kills: 0 })
  c.seen = true
  c.kills++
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
