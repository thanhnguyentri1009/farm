import type { Rng } from '../../core/rng'

/** Đặc tính tinh anh (dungeons.md 6.2): mỗi tinh anh 1 đặc tính, tầng 8–9 có 2 */
export const AFFIXES = {
  stone: { name: 'Stoneskin', icon: '🪨', desc: 'DEF +40%, 20% slower. Strike from behind or use poison.' },
  frenzy: { name: 'Frenzied', icon: '💢', desc: 'Below 40% HP it moves 25% faster. Save a skill for the end.' },
  leech: { name: 'Leeching', icon: '🩸', desc: 'Heals for 30% of the damage it deals. Dodge or block.' },
  split: { name: 'Splitting', icon: '👥', desc: 'At 50% HP it makes 2 copies with 15% HP. Use area attacks.' },
  frost: { name: 'Frostbound', icon: '❄️', desc: 'Its hits slow you by 25% for 2 seconds.' },
  blaze: { name: 'Blazing', icon: '🔥', desc: 'Leaves a burning trail for 3 seconds. Lead it around.' },
  ward: { name: 'Soul Shield', icon: '🔷', desc: 'A shield worth 20% HP that returns after 15 seconds.' },
  thunder: { name: 'Thundering', icon: '⚡', desc: 'Every 8 seconds it fires 3 straight bolts. Leave the marked lines.' },
} as const
export type AffixId = keyof typeof AFFIXES
export const AFFIX_IDS = Object.keys(AFFIXES) as AffixId[]

const BANNED: [AffixId, AffixId][] = [['stone', 'ward'], ['leech', 'split']]
export const affixesClash = (a: AffixId, b: AffixId) => a === b || BANNED.some(([x, y]) => (x === a && y === b) || (x === b && y === a))

export function rollEliteAffixes(r: Rng, n: number): AffixId[] {
  const out: AffixId[] = []
  while (out.length < n) {
    const free = AFFIX_IDS.filter((a) => !out.some((b) => affixesClash(a, b)))
    out.push(free[Math.floor(r() * free.length)])
  }
  return out
}
export const eliteAffixCount = (floor: number) => (floor >= 8 ? 2 : 1)
