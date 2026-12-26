import type { Tier } from '../items'
import { FLOORS, MID_BOSS_FLOOR, type ChestReward, type DungeonDef, type FloorDef, type GemSize, type MatDef, type Objective, type Reward, type RosterMonster } from './types'

/*
 * Dựng 10 tầng + 10 rương của một hầm từ bảng gọn (mọi hầm dùng chung mẫu rương ở mục 8, chỉ khác bậc và số vàng / XP).
 */

/** [cấp, tên, mục tiêu, điểm riêng] */
export type FloorRow = [level: number, name: string, objective: Objective, special: string]

export type ChestPlan = {
  gold: number[]
  xp: number[]
  /** cỡ bình thuốc ở tầng 1, 4, 6 */
  potions: [GemSize, GemSize, GemSize]
  /** bậc thỏi ở tầng 2, 4, 6 */
  ingots: [Tier, Tier, Tier]
  /** bậc trang bị: giày T3, chọn T5, áo T7, vũ khí T10 */
  gear: [Tier, Tier, Tier, Tier]
  /** cỡ ngọc tự chọn T5, ngẫu nhiên T8 */
  gems: [GemSize, GemSize]
  ringLevel: number
}

export const tierForLevel = (level: number): Tier => (level < 8 ? 'copper' : level < 15 ? 'iron' : level < 22 ? 'silver' : 'starsteel')
export const GEM_COLORS = ['garnet', 'jade', 'citrine', 'aquamarine', 'amethyst'] as const
export const gemId = (color: (typeof GEM_COLORS)[number], size: GemSize) => `gem-${color}-${size}`

const it = (id: string, qty: number): Reward => ({ kind: 'item', id, qty })
const gear = (tier: Tier, slot: string, rarity: 'good' | 'rare'): Reward => ({ kind: 'item', id: `eq-${tier}-${slot}`, qty: 1, rarity })

function chest(p: ChestPlan, floor: number, relicId: string, titleId: string): ChestReward {
  const base = { gold: p.gold[floor - 1], xp: p.xp[floor - 1], choices: [] as ChestReward['choices'] }
  switch (floor) {
    case 1: return { ...base, items: [it(`pot-hp-${p.potions[0]}`, 3), it(`pot-mp-${p.potions[0]}`, 1)] }
    case 2: return { ...base, items: [it(`ingot-${p.ingots[0]}`, 3), { kind: 'mats', qty: 2 }] }
    case 3: return { ...base, items: [gear(p.gear[0], 'feet', 'good')] }
    case 4: return { ...base, items: [it('scroll-return', 1), it(`ingot-${p.ingots[1]}`, 2), it(`pot-hp-${p.potions[1]}`, 2)] }
    case 5:
      return {
        ...base,
        items: [],
        choices: [
          { id: 'gear', label: 'Choose 1 piece of gear', pick: 1, options: [{ kind: 'weapon', tier: p.gear[1], rarity: 'rare' }, gear(p.gear[1], 'body', 'rare'), gear(p.gear[1], 'head', 'rare')] },
          { id: 'gem', label: 'Choose 1 gem', pick: 1, options: GEM_COLORS.map((c) => it(gemId(c, p.gems[0]), 1)) },
        ],
      }
    case 6: return { ...base, items: [it(`ingot-${p.ingots[2]}`, 4), it(`pot-hp-${p.potions[2]}`, 2), it(`pot-mp-${p.potions[2]}`, 2)] }
    case 7: return { ...base, items: [gear(p.gear[2], 'body', 'rare')] }
    case 8: return { ...base, items: [it('lucky-stone', 1), { kind: 'gem', size: p.gems[1] }] }
    case 9: return { ...base, items: [{ kind: 'item', id: `ring-${tierForLevel(p.ringLevel)}`, qty: 1, rarity: 'rare' }, { kind: 'mats', qty: 3 }] }
    default: return { ...base, items: [{ kind: 'weapon', tier: p.gear[3], rarity: 'epic' }, it(relicId, 1)], relicId, titleId }
  }
}

type Input = Omit<DungeonDef, 'floors' | 'levels'> & { rows: FloorRow[]; chests: ChestPlan }
export function defineDungeon({ rows, chests, ...d }: Input): DungeonDef {
  const floors = rows.map(([level, name, objective, special], i): FloorDef => {
    const floor = i + 1
    return {
      floor, level, name, objective, special,
      layout: floor === MID_BOSS_FLOOR || floor === FLOORS ? 'fixed' : 'generated',
      monsters: d.roster.filter((m) => m.from <= floor).map((m) => m.id),
      chest: chest(chests, floor, d.relicId, d.titleId),
      // Hắc Long: cần hạng S (chỉ số 6 trong RANKS)
      requiredRank: d.id === 'dragonfire_abyss' && floor === FLOORS ? 6 : undefined,
    }
  })
  return { ...d, levels: [rows[0][0], rows[rows.length - 1][0]], floors }
}

export const mat = (id: string, name: string, icon: string, value: number): MatDef => ({ id: `mat-${id}`, name, icon, value })
export const mon = (id: string, name: string, role: RosterMonster['role'], from: number, weak: RosterMonster['weak'], m: MatDef, desc: string): RosterMonster => ({ id, name, role, from, weak, mat: m, desc })
export const goal = (type: Objective['type'], text: string, o: Partial<Objective> = {}): Objective => ({ type, text, ...o })
