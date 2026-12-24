import type { ModelId } from '../../shared/character/kaykitAssets'
import type { WeaponKind } from './items'
import { SKILLS } from './skills'

/*
 * Ba class (character-class-select.md mục B2). Giao diện, chỉ số, vũ khí và kỹ năng đều đọc từ đây.
 * critChance là số thập phân (0.05 = 5%). Chữ hiển thị bằng tiếng Anh theo quy ước dự án.
 */

export type ClassId = 'warrior' | 'archer' | 'mage'

export type ClassDefinition = {
  id: ClassId
  name: string
  description: string
  difficulty: 'Easy' | 'Medium' | 'Hard'
  modelId: ModelId
  weaponType: WeaponKind
  baseBonus: Partial<{ hp: number; mp: number; atk: number; matk: number; def: number; critChance: number }>
  skillIds: string[]
  startingWeaponId: string
  accentColor: string
  /** tên loại vũ khí trong câu báo lỗi "A Warrior cannot use a staff." */
  weaponNoun: string
}

const def = (d: Omit<ClassDefinition, 'skillIds'>): ClassDefinition => ({ ...d, skillIds: SKILLS[d.weaponType].map((s) => s.id) })

export const CLASSES: Record<ClassId, ClassDefinition> = {
  warrior: def({
    id: 'warrior',
    name: 'Warrior',
    description: 'Leads from the front and shrugs off heavy blows.',
    difficulty: 'Easy',
    modelId: 'Knight',
    weaponType: 'sword',
    baseBonus: { hp: 20, def: 3 },
    startingWeaponId: 'eq-wood-sword',
    accentColor: '#C2553A',
    weaponNoun: 'a sword',
  }),
  archer: def({
    id: 'archer',
    name: 'Archer',
    description: 'Strikes from range and lands critical hits often.',
    difficulty: 'Medium',
    modelId: 'Ranger',
    weaponType: 'bow',
    baseBonus: { atk: 3, critChance: 0.05 },
    startingWeaponId: 'eq-wood-bow',
    accentColor: '#5E9A4B',
    weaponNoun: 'a bow',
  }),
  mage: def({
    id: 'mage',
    name: 'Mage',
    description: 'Wields powerful spells and can heal themself.',
    difficulty: 'Hard',
    modelId: 'Mage',
    weaponType: 'staff',
    baseBonus: { matk: 3, mp: 30 },
    startingWeaponId: 'eq-wood-staff',
    accentColor: '#6C6FC9',
    weaponNoun: 'a staff',
  }),
}

/** Thứ tự hiển thị trên bục: Cung thủ – Kiếm sĩ – Pháp sư (Kiếm sĩ ở giữa, chọn sẵn) */
export const CLASS_ORDER: ClassId[] = ['archer', 'warrior', 'mage']
export const DEFAULT_CLASS: ClassId = 'warrior'

/** Lý do không trang bị được vũ khí khác loại ('' = được) */
export function weaponBlock(classId: ClassId, weapon: WeaponKind | undefined) {
  const c = CLASSES[classId]
  if (!weapon || weapon === c.weaponType) return ''
  const noun = Object.values(CLASSES).find((x) => x.weaponType === weapon)?.weaponNoun ?? 'this weapon'
  return `${c.name === 'Archer' ? 'An' : 'A'} ${c.name} cannot use ${noun}.`
}

export const NAME_MIN = 2
export const NAME_MAX = 16

/** Kiểm tra tên: chuẩn hoá NFC, cắt khoảng trắng hai đầu, 2–16 ký tự, chỉ chữ (kể cả tiếng Việt), số, khoảng trắng */
export function validateName(raw: string): { ok: true; name: string } | { ok: false; error: string } {
  const name = raw.normalize('NFC').trim().replace(/\s+/g, ' ')
  const len = [...name].length
  if (len < NAME_MIN) return { ok: false, error: `Name needs at least ${NAME_MIN} characters.` }
  if (len > NAME_MAX) return { ok: false, error: `Name can have at most ${NAME_MAX} characters.` }
  if (!/^[\p{L}\p{M}\p{N} ]+$/u.test(name)) return { ok: false, error: 'Use only letters, numbers and spaces.' }
  return { ok: true, name }
}
