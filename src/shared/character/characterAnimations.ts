/*
 * Trạng thái nhân vật → clip tự viết (rig/clips.ts). Clip có biến thể theo kiểu cầm đồ: `${clip}_${style}`
 * (vd attack_sword, idle_staff); không có biến thể thì dùng clip gốc.
 */

export type CharState = 'idle' | 'walk' | 'jog' | 'run' | 'roll' | 'attack' | 'hit' | 'death' | 'interact' | 'mine' | 'cheer'

export type ClipSpec = { clip: string; loop: boolean; fade: number; speed?: number }

export const CHARACTER_ANIMATIONS: Record<CharState, ClipSpec> = {
  idle: { clip: 'idle', loop: true, fade: 0.25 },
  walk: { clip: 'walk', loop: true, fade: 0.2 },
  jog: { clip: 'jog', loop: true, fade: 0.22 },
  run: { clip: 'run', loop: true, fade: 0.22 },
  roll: { clip: 'roll', loop: false, fade: 0.08 },
  attack: { clip: 'attack', loop: false, fade: 0.08 },
  hit: { clip: 'hit', loop: false, fade: 0.06 },
  death: { clip: 'death', loop: false, fade: 0.15 },
  interact: { clip: 'interact', loop: false, fade: 0.2 },
  mine: { clip: 'mine', loop: true, fade: 0.2 },
  cheer: { clip: 'cheer', loop: false, fade: 0.2 },
}

/** Tốc độ di chuyển (m/s) mà clip đi / chạy được làm cho: tốc độ phát = tốc độ thật / số này (0.7–1.4) */
export const CLIP_SPEED = { walk: 2.2, run: 5 }

/** Dáng di chuyển theo tốc độ (m/s). Người thật quá khoảng 2.2 m/s là tự chuyển từ đi sang chạy bộ */
export type Gait = 'walk' | 'jog' | 'run'
export const GAIT_FROM = { jog: 2.2, run: 4.8 }

/** Ưu tiên: số lớn thắng */
export const PRIORITY: Record<CharState, number> = { death: 7, hit: 6, roll: 5, attack: 4, interact: 3, mine: 3, cheer: 3, run: 1, jog: 1, walk: 1, idle: 0 }
