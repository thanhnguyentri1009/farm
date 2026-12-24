/*
 * Lên cấp và chỉ số gốc (đặc tả mục 11). Chỉ là công thức thuần để dễ chỉnh và test.
 */

export const MAX_LEVEL = 30
export const START_GOLD = 300
export const MAX_STAMINA = 100

/** XP cần để từ cấp L lên L + 1 */
export const xpToNext = (level: number) => Math.round(40 * level ** 1.5)

export type BaseStats = { hp: number; mp: number; atk: number; matk: number; def: number }

/** Chỉ số gốc ở cấp L (chưa tính điểm phân bổ và trang bị) */
export function baseStats(level: number): BaseStats {
  const l = level - 1
  return { hp: 100 + 10 * l, mp: 50 + 3 * l, atk: 10 + l, matk: 10 + l, def: 5 + l }
}
