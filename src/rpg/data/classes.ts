import type { LookId } from '../../shared/character/rig/looks'
import type { WeaponKind } from './items'
import { SKILLS } from './skills'

/*
 * Bảy class (character-class-select.md mục B2 + new-classes.md). Giao diện, chỉ số, vũ khí và kỹ năng đều đọc từ đây.
 * critChance là số thập phân (0.05 = 5%). Chữ hiển thị bằng tiếng Anh theo quy ước dự án.
 */

export type ClassId = 'warrior' | 'archer' | 'mage' | 'assassin' | 'guardian' | 'summoner' | 'healer'

export type ClassDefinition = {
  id: ClassId
  name: string
  description: string
  difficulty: 'Easy' | 'Medium' | 'Hard'
  modelId: LookId
  weaponType: WeaponKind
  baseBonus: Partial<{ hp: number; mp: number; atk: number; matk: number; def: number; critChance: number }>
  skillIds: string[]
  /** vũ khí đầu tiên nên mua ở tiệm rèn (nhân vật mới vào game tay không) */
  firstWeaponId: string
  /** tiệm bán vũ khí của class (mọi loại vũ khí đều ở Weapon Shop) */
  weaponShop: string
  accentColor: string
  /** avatar mặc định khi người chơi chưa đặt ảnh riêng */
  defaultAvatar: string
  /** tên loại vũ khí trong câu báo lỗi "A Warrior cannot use a staff." */
  weaponNoun: string
  /** vai trò hiện trên thẻ chọn class */
  role: string
  /** nội tại (class mới) */
  passive?: { name: string; desc: string }
  /** kỹ năng sẽ có ở giai đoạn sau: hiện "Coming soon" trên màn chọn class */
  upcoming?: { name: string; icon: string; level: number; desc: string }[]
}

const def = (d: Omit<ClassDefinition, 'skillIds'>): ClassDefinition => ({ ...d, skillIds: SKILLS[d.weaponType].map((s) => s.id) })

export const CLASSES: Record<ClassId, ClassDefinition> = {
  warrior: def({
    id: 'warrior',
    name: 'Warrior',
    description: 'Leads from the front and shrugs off heavy blows.',
    difficulty: 'Easy',
    modelId: 'warrior',
    weaponType: 'sword',
    baseBonus: { hp: 20, def: 3 },
    firstWeaponId: 'eq-wood-sword',
    weaponShop: 'Weapon Shop',
    accentColor: '#C2553A',
    defaultAvatar: '🛡️',
    weaponNoun: 'a sword',
    role: 'Frontline',
  }),
  archer: def({
    id: 'archer',
    name: 'Archer',
    description: 'Strikes from range and lands critical hits often.',
    difficulty: 'Medium',
    modelId: 'ranger',
    weaponType: 'bow',
    baseBonus: { atk: 3, critChance: 0.05 },
    firstWeaponId: 'eq-wood-bow',
    weaponShop: 'Weapon Shop',
    accentColor: '#5E9A4B',
    defaultAvatar: '🏹',
    weaponNoun: 'a bow',
    role: 'Ranged damage',
  }),
  mage: def({
    id: 'mage',
    name: 'Mage',
    description: 'Wields powerful spells and can heal themself.',
    difficulty: 'Hard',
    modelId: 'mage',
    weaponType: 'staff',
    baseBonus: { matk: 3, mp: 30 },
    firstWeaponId: 'eq-wood-staff',
    weaponShop: 'Weapon Shop',
    accentColor: '#6C6FC9',
    defaultAvatar: '🔮',
    weaponNoun: 'a staff',
    role: 'Magic damage',
  }),
  assassin: def({
    id: 'assassin',
    name: 'Assassin',
    description: 'Strikes from the shadows, hits from behind, then vanishes.',
    difficulty: 'Hard',
    modelId: 'assassin',
    weaponType: 'dagger',
    baseBonus: { atk: 2, critChance: 0.08, hp: -10 },
    firstWeaponId: 'eq-wood-dagger',
    weaponShop: 'Weapon Shop',
    accentColor: '#8A3F5C',
    defaultAvatar: '🗡️',
    weaponNoun: 'twin daggers',
    role: 'Burst, mobility',
    passive: { name: 'Backstab', desc: '+30% damage when striking from behind the target.' },
    upcoming: [
      { name: 'Shadow Step', icon: '👤', level: 3, desc: 'Appear behind a target within 8 m and strike for 150%.' },
      { name: 'Venom Knives', icon: '🔪', level: 8, desc: 'Throw 3 knives for 50% each that poison for 5 seconds.' },
      { name: 'Vanish', icon: '🌫️', level: 15, desc: 'Turn invisible for 4 seconds. Your next hit is a sure critical.' },
      { name: 'Death Blossom', icon: '🌸', level: 22, desc: '8 rapid strikes for 45% each while briefly untouchable.' },
    ],
  }),
  guardian: def({
    id: 'guardian',
    name: 'Guardian',
    description: 'A shield as solid as a wall. Block at the right moment to strike back.',
    difficulty: 'Easy',
    modelId: 'guardian',
    weaponType: 'mace',
    baseBonus: { hp: 40, def: 6, atk: -2 },
    firstWeaponId: 'eq-wood-mace',
    weaponShop: 'Weapon Shop',
    accentColor: '#4F7599',
    defaultAvatar: '🛡️',
    weaponNoun: 'a mace',
    role: 'Tank, counter',
    passive: { name: 'Riposte', desc: 'Block just before a hit to stop it completely and strike back.' },
    upcoming: [
      { name: 'Shield Bash', icon: '🛡️', level: 3, desc: 'Charge 4 m, hit for 140% and stun for 1.5 seconds.' },
      { name: 'Taunt', icon: '📢', level: 8, desc: 'Monsters within 8 m attack you; take 20% less damage.' },
      { name: 'Bulwark', icon: '🏰', level: 15, desc: 'Gain a shield worth 25% of your max HP for 8 seconds.' },
      { name: 'Earthquake', icon: '🌋', level: 22, desc: 'Smash the ground for 300% around you and slow enemies.' },
    ],
  }),
  summoner: def({
    id: 'summoner',
    name: 'Summoner',
    description: 'Never fights alone.',
    difficulty: 'Medium',
    modelId: 'summoner',
    weaponType: 'tome',
    baseBonus: { matk: 2, mp: 30 },
    firstWeaponId: 'eq-wood-tome',
    weaponShop: 'Weapon Shop',
    accentColor: '#7A55A8',
    defaultAvatar: '📕',
    weaponNoun: 'a spellbook',
    role: 'Commands minions',
    passive: { name: 'Pact', desc: 'An Apprentice Skeleton always fights at your side.' },
    upcoming: [
      { name: 'Call Warrior', icon: '💀', level: 3, desc: 'Summon a Skeleton Warrior (up to 2).' },
      { name: 'Call Archer', icon: '🏹', level: 8, desc: 'Summon a Skeleton Archer (up to 1).' },
      { name: 'Frenzy', icon: '😡', level: 15, desc: 'Minions deal 40% more damage, move faster and heal.' },
      { name: 'Bone King', icon: '👑', level: 22, desc: 'Summon the Bone King for 25 seconds.' },
    ],
  }),
  healer: def({
    id: 'healer',
    name: 'Priest',
    description: 'Light that heals you and burns the darkness.',
    difficulty: 'Medium',
    modelId: 'healer',
    weaponType: 'holy',
    baseBonus: { matk: 2, mp: 25, hp: 10 },
    firstWeaponId: 'eq-wood-holy',
    weaponShop: 'Weapon Shop',
    accentColor: '#D3AE4A',
    defaultAvatar: '✨',
    weaponNoun: 'a holy staff',
    role: 'Healing, light magic',
    passive: { name: 'Grace', desc: 'Overhealing becomes a shield (up to 15% HP). +25% damage to undead.' },
    upcoming: [
      { name: 'Holy Light', icon: '🌟', level: 3, desc: 'Deal 170% and heal for 30% of the damage.' },
      { name: 'Renewal', icon: '💛', level: 8, desc: 'Heal 5% HP per second for 5 seconds and cure poison.' },
      { name: 'Sanctuary', icon: '⭕', level: 15, desc: 'A 5 m holy ground that heals you and burns monsters.' },
      { name: 'Judgment', icon: '☀️', level: 22, desc: 'A pillar of light for 320% around you that heals 20% HP.' },
    ],
  }),
}

/** Thứ tự thẻ trên màn chọn class (mũi tên trái / phải đi vòng); Kiếm sĩ chọn sẵn */
export const CLASS_ORDER: ClassId[] = ['warrior', 'archer', 'mage', 'assassin', 'guardian', 'summoner', 'healer']
/** Ba nhân vật đứng trên bục ở màn hình chính */
export const TITLE_TRIO: ClassId[] = ['archer', 'warrior', 'mage']
export const DEFAULT_CLASS: ClassId = 'warrior'

/** Lý do không trang bị được vũ khí khác loại ('' = được) */
export function weaponBlock(classId: ClassId, weapon: WeaponKind | undefined) {
  const c = CLASSES[classId]
  if (!weapon || weapon === c.weaponType) return ''
  const noun = Object.values(CLASSES).find((x) => x.weaponType === weapon)?.weaponNoun ?? 'this weapon'
  return `${/^[AEIOU]/.test(c.name) ? 'An' : 'A'} ${c.name} cannot use ${noun}.`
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
