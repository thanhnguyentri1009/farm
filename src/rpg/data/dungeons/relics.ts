import type { DungeonId } from './types'

/** Bảo vật (dungeons.md 7.4): mỗi hầm một món từ rương tầng 10. `effect` được các hệ thống đọc theo id */
export type RelicEffect =
  | { type: 'ward'; every: number; cut: number }
  | { type: 'regen'; calm: number; pct: number }
  | { type: 'execute'; below: number; bonus: number }
  | { type: 'silkRoll'; radius: number; slow: number; seconds: number; cd: number }
  | { type: 'core'; def: number; below: number; shield: number; cd: number }
  | { type: 'forge'; chance: number }
  | { type: 'tide'; mp: number }
  | { type: 'lantern'; hp: number }
  | { type: 'ash'; mult: number; seconds: number }
  | { type: 'dragon'; dmg: number; hp: number }
export type RelicDef = { id: string; dungeon: DungeonId; name: string; icon: string; desc: string; effect: RelicEffect }

const R = (id: string, dungeon: DungeonId, name: string, icon: string, desc: string, effect: RelicEffect): RelicDef => ({ id, dungeon, name, icon, desc, effect })
export const RELICS: RelicDef[] = [
  R('relic-slime-drop', 'slime_cave', 'Everlasting Slime Drop', '💧', 'Every 20 seconds, the next hit you take deals 30% less damage.', { type: 'ward', every: 20, cut: 0.3 }),
  R('relic-elder-seed', 'rotwood_hollow', 'Elder Tree Seed', '🌰', 'After 5 seconds out of combat, restores 1% HP per second.', { type: 'regen', calm: 5, pct: 0.01 }),
  R('relic-chief-fang', 'goblin_den', 'Chieftain’s Fang', '🦷', '+8% damage to targets below 30% HP.', { type: 'execute', below: 0.3, bonus: 0.08 }),
  R('relic-queen-silk', 'silk_maze', 'Queen’s Silk', '🕸️', 'Dodging slows monsters within 3 m by 30% for 2 seconds (8 s cooldown).', { type: 'silkRoll', radius: 3, slow: 0.3, seconds: 2, cd: 8 }),
  R('relic-golem-core', 'lost_mine', 'Golem Heart', '💠', '+8% DEF. Below 30% HP, gain a shield worth 15% HP (60 s cooldown).', { type: 'core', def: 0.08, below: 0.3, shield: 0.15, cd: 60 }),
  R('relic-cold-hammer', 'sleeping_forge', 'Cold Hammer', '🔨', 'Upgrade success chance +5 percentage points.', { type: 'forge', chance: 5 }),
  R('relic-black-tide', 'sunken_cathedral', 'Black Tide Pearl', '⚫', 'Defeating a monster restores 4% of max MP.', { type: 'tide', mp: 0.04 }),
  R('relic-soul-lantern', 'mist_graveyard', 'Soul Lantern', '🏮', 'Once per dungeon run, a fatal hit leaves you at 25% HP.', { type: 'lantern', hp: 0.25 }),
  R('relic-holy-ash', 'ash_temple', 'Holy Ash', '🔥', 'Critical hits burn for 0.3× ATK per second for 3 seconds.', { type: 'ash', mult: 0.3, seconds: 3 }),
  R('relic-dragon-scale', 'dragonfire_abyss', 'Black Dragon Scale', '🐉', '+10% damage and +10% max HP.', { type: 'dragon', dmg: 0.1, hp: 0.1 }),
]
