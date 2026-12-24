/*
 * Trạng thái nhân vật → tên clip thật trong bộ KayKit (xem docs/kaykit-inventory.md).
 * Bộ miễn phí thiếu clip đánh / lăn / ăn mừng / đào: dùng clip gần nhất (ghi chú "thay thế").
 */

export type CharState = 'idle' | 'walk' | 'run' | 'roll' | 'attack' | 'hit' | 'death' | 'interact' | 'mine' | 'cheer'

export type ClipSpec = { clip: string; loop: boolean; fade: number; speed?: number }

export const CHARACTER_ANIMATIONS: Record<CharState, ClipSpec> = {
  idle: { clip: 'Idle_A', loop: true, fade: 0.2 },
  walk: { clip: 'Walking_A', loop: true, fade: 0.2 },
  run: { clip: 'Running_A', loop: true, fade: 0.2 },
  roll: { clip: 'Jump_Start', loop: false, fade: 0.1, speed: 1.4 }, // thay thế: chưa có clip lăn né
  attack: { clip: 'Throw', loop: false, fade: 0.1, speed: 2 }, // thay thế: chưa có clip chém / bắn / phép
  hit: { clip: 'Hit_A', loop: false, fade: 0.1 },
  death: { clip: 'Death_A', loop: false, fade: 0.2 },
  interact: { clip: 'Interact', loop: false, fade: 0.2 },
  mine: { clip: 'Use_Item', loop: true, fade: 0.2 }, // thay thế: chưa có clip đào
  cheer: { clip: 'Jump_Full_Short', loop: false, fade: 0.2 }, // thay thế: chưa có clip ăn mừng
}

/** Tốc độ di chuyển (m/s) mà clip đi / chạy được làm cho: tốc độ phát = tốc độ thật / số này (0.7–1.4) */
export const CLIP_SPEED = { walk: 2.2, run: 5 }

/** Ưu tiên: số lớn thắng */
export const PRIORITY: Record<CharState, number> = { death: 7, hit: 6, roll: 5, attack: 4, interact: 3, mine: 3, cheer: 3, run: 1, walk: 1, idle: 0 }
