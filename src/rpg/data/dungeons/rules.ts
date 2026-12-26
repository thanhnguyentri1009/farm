import type { Role } from './types'

/** Công thức chỉ số quái theo cấp và hệ số vai trò (dungeons.md 6.1) */
export const ROLE: Record<Role, { hp: number; atk: number; def: number; xp: number; cost: number; name: string }> = {
  swarm: { hp: 0.55, atk: 0.7, def: 0.5, xp: 0.5, cost: 1, name: 'Swarm' },
  melee: { hp: 1, atk: 1, def: 1, xp: 1, cost: 2, name: 'Fighter' },
  ranged: { hp: 0.75, atk: 1.05, def: 0.7, xp: 1.05, cost: 2, name: 'Ranged' },
  tank: { hp: 1.6, atk: 0.9, def: 1.7, xp: 1.4, cost: 3, name: 'Guardian' },
  support: { hp: 0.8, atk: 0.75, def: 0.8, xp: 1.3, cost: 3, name: 'Support' },
  assassin: { hp: 0.7, atk: 1.25, def: 0.6, xp: 1.15, cost: 2, name: 'Assassin' },
  brute: { hp: 1.35, atk: 1.25, def: 1, xp: 1.35, cost: 3, name: 'Brute' },
}
export const MID_BOSS = { hp: 6, atk: 1.25, def: 1.2, xp: 6 }
/** Mốc HP đổi pha của trùm cuối (mặc định một mốc 50%) */
export const BOSS_PHASES: Record<string, number[]> = { 'rotten-treant': [0.6, 0.3], 'goblin-chief': [0.7, 0.4] }
export const phasesOf = (id: string) => BOSS_PHASES[id] ?? [0.5]
export const HARD = { hp: 1.5, atk: 1.25, reward: 1.35 }

export type LevelStats = { hp: number; atk: number; def: number; xp: number }
// cộng một phần rất nhỏ để số đúng .5 không bị làm tròn xuống vì sai số dấu phẩy động
const up = (v: number) => Math.round(v + 1e-9)
export function statsAt(level: number, k: { hp: number; atk: number; def: number; xp: number } = ROLE.melee): LevelStats {
  const L = level
  return {
    hp: up((28 + 11 * L + 1.15 * L * L) * k.hp),
    atk: up((5 + 2.4 * L + 0.055 * L * L) * k.atk),
    def: up((0.9 * L + 0.025 * L * L) * k.def),
    xp: up((6 + 4 * L + 0.17 * L * L) * k.xp),
  }
}
export const roleStats = (role: Role, level: number) => statsAt(level, ROLE[role])

/** XP giảm khi người chơi cao hơn quái từ 6 cấp */
export const xpFactor = (player: number, monster: number) => (player - monster >= 6 ? Math.max(0.1, 1 - 0.15 * (player - monster - 5)) : 1)

/** Bậc trang bị theo cấp quái / cấp nhẫn: dưới 8 đồng, 8–14 sắt, 15–21 bạc, từ 22 thép sao */
export { tierForLevel as tierForMonster } from './build'
