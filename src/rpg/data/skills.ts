import type { DamageType } from './dungeons/types'
import type { WeaponKind } from './items'

/*
 * Kỹ năng theo vũ khí (đặc tả mục 12): mở ở cấp 3, 8, 15, 22; MP 10/18/25/40; hồi chiêu 5/9/20/30 giây.
 */

export type SkillEffect =
  | { type: 'aoe'; radius: number; mult: number; slow?: number } // quanh người chơi
  | { type: 'dash'; dist: number; mult: number; stun?: number } // stun: giây choáng quái trúng đòn
  | { type: 'buff'; buff: 'guard' | 'wind'; seconds: number }
  | { type: 'heal'; pct: number }
  | { type: 'volley'; count: number; mult: number; spread: number }
  | { type: 'shot'; mult: number; poison?: boolean; explode?: number; slow?: number }
  | { type: 'zone'; radius: number; mult: number; ahead: number } // vùng phía trước
  | { type: 'taunt'; radius: number; seconds: number; reduce: number } // quái quanh mình đánh mình; giảm sát thương nhận
  | { type: 'shield'; pct: number; seconds: number } // lá chắn theo % HP tối đa, trừ trước HP
  | { type: 'blink'; range: number; mult: number } // dịch ra sau lưng mục tiêu rồi đâm (bắt buộc có mục tiêu)
  | { type: 'knives'; count: number; mult: number; spread: number; speed: number; range: number; poison: number } // poison: × ATK mỗi giây
  | { type: 'stealth'; seconds: number; mult: number } // mult: hệ số đòn đầu tiên (luôn chí mạng)
  | { type: 'flurry'; hits: number; mult: number; radius: number; seconds: number } // chuỗi nhát quanh mình, miễn sát thương suốt `seconds`

export type Skill = { id: string; name: string; icon: string; level: number; mp: number; cd: number; desc: string; effect: SkillEffect }

const LV = [3, 8, 15, 22]
const MP = [10, 18, 25, 40]
const CD = [5, 9, 20, 30]
const mk = (i: number, id: string, name: string, icon: string, desc: string, effect: SkillEffect, o: { mp?: number; cd?: number } = {}): Skill => ({ id, name, icon, level: LV[i], mp: o.mp ?? MP[i], cd: o.cd ?? CD[i], desc, effect })

export const SKILLS: Record<WeaponKind, Skill[]> = {
  sword: [
    mk(0, 'whirl', 'Whirlwind', '🌀', 'Spin and hit everything around you for 160%.', { type: 'aoe', radius: 2.6, mult: 1.6 }),
    mk(1, 'lunge', 'Lunge', '⚡', 'Dash forward 5 m, striking enemies in your path for 200%.', { type: 'dash', dist: 5, mult: 2.0 }),
    mk(2, 'guard', 'Iron Guard', '🛡️', 'Take 30% less damage for 10 seconds.', { type: 'buff', buff: 'guard', seconds: 10 }),
    mk(3, 'moon', 'Moon Cleave', '🌙', 'A huge crescent slash for 350%.', { type: 'zone', radius: 3.5, mult: 3.5, ahead: 2.5 }),
  ],
  bow: [
    mk(0, 'multi', 'Multishot', '🏹', 'Fire 3 arrows in a fan, 70% each.', { type: 'volley', count: 3, mult: 0.7, spread: 0.3 }),
    mk(1, 'venom', 'Venom Arrow', '☠️', 'An arrow for 120% that poisons the target.', { type: 'shot', mult: 1.2, poison: true }),
    mk(2, 'wind', 'Wind Step', '💨', 'Move 40% faster for 8 seconds.', { type: 'buff', buff: 'wind', seconds: 8 }),
    mk(3, 'rain', 'Arrow Rain', '🌧️', 'Arrows rain on the area ahead for 320%.', { type: 'zone', radius: 3.2, mult: 3.2, ahead: 7 }),
  ],
  staff: [
    mk(0, 'fireball', 'Fireball', '🔥', 'A fireball that explodes for 180%.', { type: 'shot', mult: 1.8, explode: 2 }),
    mk(1, 'frost', 'Frost Field', '❄️', 'Freeze the ground around you for 130% and slow enemies.', { type: 'aoe', radius: 3.2, mult: 1.3, slow: 3 }),
    mk(2, 'mend', 'Mend', '💚', 'Restore 30% of your max HP.', { type: 'heal', pct: 0.3 }),
    mk(3, 'storm', 'Thunderstorm', '⛈️', 'Lightning strikes all around for 360%.', { type: 'aoe', radius: 5, mult: 3.6 }),
  ],
  // Hộ vệ (new-classes.md mục 7)
  mace: [
    mk(0, 'bash', 'Shield Bash', '🛡️', 'Charge 4 m behind your shield for 140% and stun for 1.5 seconds.', { type: 'dash', dist: 4, mult: 1.4, stun: 1.5 }, { cd: 7 }),
    mk(1, 'taunt', 'Taunt', '📢', 'Monsters within 8 m attack you for 5 seconds. Take 20% less damage meanwhile.', { type: 'taunt', radius: 8, seconds: 5, reduce: 0.2 }, { cd: 14 }),
    mk(2, 'bulwark', 'Bulwark', '🏰', 'Gain a shield worth 25% of your max HP for 8 seconds.', { type: 'shield', pct: 0.25, seconds: 8 }),
    mk(3, 'quake', 'Earthquake', '🌋', 'Smash the ground for 300% within 6 m and slow enemies by 50% for 4 seconds.', { type: 'aoe', radius: 6, mult: 3.0, slow: 4 }),
  ],
  // Sát thủ (new-classes.md mục 6)
  dagger: [
    mk(0, 'shadowstep', 'Shadow Step', '👤', 'Appear behind a target within 8 m and strike for 150%.', { type: 'blink', range: 8, mult: 1.5 }, { cd: 7 }),
    mk(1, 'knives', 'Venom Knives', '🔪', 'Throw 3 knives for 50% each that poison for 15% per second over 5 seconds.', { type: 'knives', count: 3, mult: 0.5, spread: 0.12, speed: 20, range: 12, poison: 0.15 }),
    mk(2, 'vanish', 'Vanish', '👻', 'Turn invisible for 4 seconds. Your first hit is a sure critical for 50% more damage.', { type: 'stealth', seconds: 4, mult: 1.5 }),
    mk(3, 'blossom', 'Death Blossom', '🌸', '8 rapid strikes around you for 45% each while untouchable for 0.8 seconds.', { type: 'flurry', hits: 8, mult: 0.45, radius: 2.5, seconds: 0.8 }),
  ],
  // các class còn lại: kỹ năng làm ở giai đoạn sau (new-classes.md mục 8, 9); tên hiện "Coming soon" ở classes.ts
  tome: [],
  holy: [],
}

/** Đòn cận chiến theo chuỗi (kiếm, song dao, chùy) / đòn bắn phép (gậy, sách, thánh trượng) */
export type MeleeBasic = { interval: number; range: number; arc: number; combo: number[]; comboWindow: number }
export type ShotBasic = { interval: number; speed: number; range: number; mult: number; fx: number }
export const MELEE: Partial<Record<WeaponKind, MeleeBasic>> = {
  sword: { interval: 0.42, range: 2.1, arc: 1.9, combo: [1, 1, 1.4], comboWindow: 0.9 },
  // song dao: 4 nhát × 0.65, 2 nhát / giây
  dagger: { interval: 0.5, range: 1.6, arc: 1.7, combo: [0.65, 0.65, 0.65, 0.65], comboWindow: 0.8 },
  // chùy: 3 đòn chậm × 0.95, 1.1 đòn / giây
  mace: { interval: 0.91, range: 2.0, arc: 1.9, combo: [0.95, 0.95, 0.95], comboWindow: 1.3 },
}
export const SHOTS: Partial<Record<WeaponKind, ShotBasic>> = {
  staff: { interval: 0.8, speed: 15, range: 16, mult: 1, fx: 2 },
  // sách: cầu linh hồn 0.7, 1 phát / giây, tầm 10 m
  tome: { interval: 1.0, speed: 14, range: 10, mult: 0.7, fx: 6 },
  // thánh trượng: tia sáng 0.9, 1.1 phát / giây, tầm 11 m
  holy: { interval: 0.91, speed: 22, range: 11, mult: 0.9, fx: 5 },
}

/** Đánh thường: kiếm chuỗi 3 đòn; cung bắn tên; gậy bắn cầu phép */
export const BASIC = {
  sword: MELEE.sword!,
  bow: { interval: 0.65, speed: 24, range: 20, mult: 1 },
  staff: SHOTS.staff!,
  /** tay không: đấm gần, yếu — đủ để tự vệ trên đường ra tiệm rèn */
  fist: { interval: 0.5, range: 1.5, arc: 1.4, mult: 0.6 },
}
export const DODGE = { cost: 25, iframes: 0.3, time: 0.4, speed: 10 }
/**
 * Đỡ đòn theo vũ khí (giữ chuột phải). arc: góc che phía trước (rad); cost: thể lực mỗi đòn đỡ;
 * slow: hệ số tốc độ đi khi giơ khiên; parry: giơ khiên ngay trước khi trúng đòn cận chiến thì chặn hết và phản đòn;
 * breakSeconds: hết thể lực thì vỡ thế, không đỡ được trong khoảng này.
 */
/** shieldPose: có khiên, giơ khiên lên khi đỡ */
export type BlockDef = { reduction: number; arc: number; cost: number; slow: number; parry?: { window: number; mult: number; stamina: number }; breakSeconds: number; shieldPose?: boolean }
export const BLOCKS: Partial<Record<WeaponKind, BlockDef>> = {
  sword: { reduction: 0.6, arc: Math.PI, cost: 0, slow: 0.5, breakSeconds: 0 },
  mace: { reduction: 0.8, arc: (140 * Math.PI) / 180, cost: 12, slow: 0.45, parry: { window: 0.25, mult: 1.2, stamina: 15 }, breakSeconds: 1.5, shieldPose: true },
}
/** Đâm Lén: thưởng sát thương khi đứng trong góc `arc` (rad) sau lưng mục tiêu */
export const BACKSTABS: Partial<Record<WeaponKind, { arc: number; bonus: number }>> = {
  dagger: { arc: (120 * Math.PI) / 180, bonus: 0.3 },
}
/** Lướt ngắn bằng chuột phải (thay cho đỡ / ngắm): không miễn sát thương; đi ở tốc độ DODGE.speed */
export const GLIDES: Partial<Record<WeaponKind, { dist: number; cost: number }>> = {
  dagger: { dist: 3, cost: 20 },
}
/** Sau khi ra đòn từ ẩn thân, cú trúng đầu tiên trong khoảng này (giây) được thưởng: đủ cho dao bay hết tầm */
export const AMBUSH_WINDOW = 0.7
/** Tốc độ đi khi đang tung chuỗi nhát chém */
export const FLURRY_SLOW = 0.5
export const GUARD_REDUCTION = 0.3
export const WIND_SPEED = 0.4
export const STAMINA_REGEN = 20
export const POISON = { seconds: 5, perSecond: 0.06 } // % ATK mỗi giây

/** Phím 4 ô kỹ năng (hàng dưới bàn phím, gần WASD); hàng số dành cho ô tiện ích */
export const SKILL_KEYS = ['Z', 'X', 'C', 'V'] as const

/** Loại sát thương theo vũ khí / kỹ năng, so với điểm yếu của quái hầm ngục (dungeons.md 6.4) */
export const WEAPON_DAMAGE: Record<WeaponKind, DamageType> = { sword: 'slash', bow: 'pierce', staff: 'arcane', dagger: 'pierce', mace: 'crush', tome: 'arcane', holy: 'light' }
export const SKILL_DAMAGE: Record<string, DamageType | undefined> = { fireball: 'fire', frost: 'ice', storm: 'lightning', venom: 'poison', knives: 'poison' }
