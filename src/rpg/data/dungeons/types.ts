import type { Rarity, Tier } from '../items'
import type { CityId } from '../../systems/state'

/*
 * Kiểu dữ liệu của 10 hầm ngục (dungeons.md mục 8, 11). Dữ liệu thuần: không import store, không three.
 */

export const DUNGEON_IDS = ['slime_cave', 'rotwood_hollow', 'goblin_den', 'silk_maze', 'lost_mine', 'sleeping_forge', 'sunken_cathedral', 'mist_graveyard', 'ash_temple', 'dragonfire_abyss'] as const
export type DungeonId = (typeof DUNGEON_IDS)[number]
export type Difficulty = 'normal' | 'hard'
export const FLOORS = 10
export const MID_BOSS_FLOOR = 5

export type Role = 'swarm' | 'melee' | 'ranged' | 'tank' | 'support' | 'assassin' | 'brute'
/** Loại sát thương để so điểm yếu: kiếm chém, cung / dao xuyên, chùy đập, thánh trượng ánh sáng; phép theo hệ */
export type DamageType = 'slash' | 'pierce' | 'crush' | 'light' | 'ice' | 'fire' | 'lightning' | 'poison' | 'arcane'

export type MatDef = { id: string; name: string; icon: string; value: number }
export type RosterMonster = { id: string; name: string; role: Role; from: number; weak: DamageType; mat: MatDef; desc: string }
export type DungeonBoss = { id: string; name: string; title: string; level: number; hp: number; atk: number; def: number; xp: number; mat?: MatDef }

export type ObjectiveType = 'clear' | 'collect' | 'activate' | 'destroy' | 'survive' | 'defend' | 'escort' | 'puzzle' | 'reach' | 'elite' | 'boss'
export type Objective = { type: ObjectiveType; /** câu hiện ở HUD */ text: string; /** vật cần tìm / phá… (id mô-đun mục tiêu) */ target?: string; count?: number; seconds?: number }

export type GemSize = 's' | 'm' | 'l'
/** Phần thưởng khai báo; vũ khí theo class và nguyên liệu / ngọc ngẫu nhiên được phân giải theo nhân vật (chestService) */
export type Reward =
  | { kind: 'item'; id: string; qty: number; rarity?: Rarity }
  | { kind: 'weapon'; tier: Tier; rarity: Rarity }
  | { kind: 'mats'; qty: number }
  | { kind: 'gem'; size: GemSize }
export type ChestChoice = { id: 'gear' | 'gem'; label: string; pick: number; options: Reward[] }
export type ChestReward = { gold: number; xp: number; items: Reward[]; choices: ChestChoice[]; relicId?: string; titleId?: string }

export type FloorDef = {
  floor: number
  level: number
  name: string
  objective: Objective
  layout: 'generated' | 'fixed'
  special: string
  /** loài chắc chắn có mặt (điểm riêng của tầng cần tới); còn lại bốc ngẫu nhiên từ kho chung */
  always: string[]
  chest: ChestReward
  requiredRank?: number
}

export type DungeonDef = {
  id: DungeonId
  city: CityId
  slot: 'A' | 'B'
  name: string
  forest: string
  levels: [number, number]
  theme: { main: string; light: string; blurb: string }
  /** bộ hình và bẫy khi dựng tầng: hang nhầy, lòng cây rễ hoặc hang goblin */
  look?: 'grotto' | 'roots' | 'den'
  /** đã dựng xong, vào chơi được */
  open: boolean
  hazards: { id: string; name: string; desc: string }[]
  /** quái góp vào kho chung: hầm đã mở thì loài của nó gặp được ở mọi hầm */
  roster: RosterMonster[]
  midBoss: DungeonBoss
  finalBoss: DungeonBoss
  relicId: string
  titleId: string
  title: string
  floors: FloorDef[]
}
