/** Kinh nghiệm (XP) và cấp độ của người chơi */

/** XP cần để lên từ cấp `level` sang cấp kế tiếp */
export const xpToNext = (level: number) => 30 * level

/** XP nhận được cho từng việc */
export const XP = {
  plant: 1, // gieo một hạt
  collect: 2, // thu trứng / len / sữa
} as const

/** Cộng XP, trả về cấp và XP còn lại trong cấp (có thể lên nhiều cấp một lúc) */
export function addXp(level: number, xp: number, gain: number) {
  xp += gain
  while (xp >= xpToNext(level)) {
    xp -= xpToNext(level)
    level++
  }
  return { level, xp }
}
