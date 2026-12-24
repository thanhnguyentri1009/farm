import type { WeaponKind } from './items'

/*
 * Kỹ năng theo vũ khí (đặc tả mục 12): mở ở cấp 3, 8, 15, 22; MP 10/18/25/40; hồi chiêu 5/9/20/30 giây.
 */

export type SkillEffect =
  | { type: 'aoe'; radius: number; mult: number; slow?: number } // quanh người chơi
  | { type: 'dash'; dist: number; mult: number }
  | { type: 'buff'; buff: 'guard' | 'wind'; seconds: number }
  | { type: 'heal'; pct: number }
  | { type: 'volley'; count: number; mult: number; spread: number }
  | { type: 'shot'; mult: number; poison?: boolean; explode?: number; slow?: number }
  | { type: 'zone'; radius: number; mult: number; ahead: number } // vùng phía trước

export type Skill = { id: string; name: string; icon: string; level: number; mp: number; cd: number; desc: string; effect: SkillEffect }

const LV = [3, 8, 15, 22]
const MP = [10, 18, 25, 40]
const CD = [5, 9, 20, 30]
const mk = (i: number, id: string, name: string, icon: string, desc: string, effect: SkillEffect): Skill => ({ id, name, icon, level: LV[i], mp: MP[i], cd: CD[i], desc, effect })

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
}

/** Đánh thường: kiếm chuỗi 3 đòn; cung bắn tên; gậy bắn cầu phép */
export const BASIC = {
  sword: { interval: 0.42, range: 2.1, arc: 1.9, combo: [1, 1, 1.4], comboWindow: 0.9 },
  bow: { interval: 0.65, speed: 24, range: 20, mult: 1 },
  staff: { interval: 0.8, speed: 15, range: 16, mult: 1 },
}
export const DODGE = { cost: 25, iframes: 0.3, time: 0.4, speed: 10 }
export const BLOCK_REDUCTION = 0.6
export const GUARD_REDUCTION = 0.3
export const WIND_SPEED = 0.4
export const STAMINA_REGEN = 20
export const POISON = { seconds: 5, perSecond: 0.06 } // % ATK mỗi giây
