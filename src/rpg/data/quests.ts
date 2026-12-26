import { between, pick, rng, seedOf } from '../core/rng'
import type { CityId } from '../systems/state'
import { CITIES } from './cities'
import { itemDef } from './items'
import { MONSTERS, zoneMonsters } from './monsters'

/*
 * Nhiệm vụ guild (đặc tả mục 10): hạng F → S, nhiệm vụ viết sẵn theo thành phố, 4 nhiệm vụ lặp lại mỗi ngày.
 */

export const RANKS = ['F', 'E', 'D', 'C', 'B', 'A', 'S'] as const
export const RANK_INFO = [
  { points: 0, level: 1, trial: '', trialText: '', xp: 40, gold: 50, gp: 10 },
  { points: 50, level: 3, trial: 'grotto-1', trialText: 'Clear floor 3 of the Deepwood Dungeon', xp: 150, gold: 120, gp: 20 },
  { points: 150, level: 6, trial: 'boss-slime-king', trialText: 'Defeat the Slime King', xp: 400, gold: 250, gp: 35 },
  { points: 350, level: 12, trial: 'boss-goblin-chief', trialText: 'Defeat the Goblin Chieftain', xp: 800, gold: 500, gp: 55 },
  { points: 700, level: 17, trial: 'boss-golem', trialText: 'Defeat the Ancient Stone Golem', xp: 1500, gold: 900, gp: 80 },
  { points: 1250, level: 22, trial: 'boss-swamp-witch', trialText: 'Defeat the Swamp Witch', xp: 2500, gold: 1600, gp: 120 },
  { points: 2100, level: 27, trial: 'elites-abyss-3', trialText: 'Defeat 3 elite monsters in the Dragonfire Abyss', xp: 5000, gold: 5000, gp: 200 },
]
export const RANK_COLORS = ['#8a8a8a', '#3f9b4f', '#3b73c9', '#8a4fc9', '#c9752b', '#c93b3b', '#d4af37']

export type QuestKind = 'gather' | 'deliver' | 'talk' | 'kill' | 'explore' | 'dungeon' | 'boss'
export type QuestDef = {
  id: string
  rank: number
  city: CityId
  kind: QuestKind
  title: string
  goal: string
  where: string
  level: number
  /** gather / deliver: vật phẩm + số lượng (giao khi trả); kill: id quái (nhiều loại được) + số lượng; talk: các NPC; explore: điểm; dungeon: tầng */
  item?: string
  qty: number
  monsters?: string[]
  npcs?: string[]
  spot?: string
  dungeon?: CityId
  floor?: number
  /** vật phẩm nhận khi nhận nhiệm vụ (đồ cần giao) */
  give?: string
  rewardItems?: { id: string; qty: number }[]
  combat: boolean
  daily?: boolean
}

const q = (d: Omit<QuestDef, 'combat'> & { combat?: boolean }): QuestDef => ({ combat: d.kind === 'kill' || d.kind === 'boss' || d.kind === 'dungeon', ...d })

export const QUESTS: QuestDef[] = [
  // ── F: Deerbrook ──
  q({ id: 'f-market', rank: 0, city: 'deerbrook', kind: 'talk', title: 'Know the Market', goal: 'Talk to the smith, the apothecary, the general store and the trading post', where: 'Deerbrook market', level: 1, qty: 4, npcs: ['smith', 'potion', 'general', 'buyer'], rewardItems: [{ id: 'pot-hp-s', qty: 2 }] }),
  q({ id: 'f-copper', rank: 0, city: 'deerbrook', kind: 'gather', title: 'Copper for the Forge', goal: 'Bring 8 Copper Ore', where: 'Deerbrook outskirts (south gate)', level: 1, item: 'ore-copper', qty: 8 }),
  q({ id: 'f-parcel', rank: 0, city: 'deerbrook', kind: 'deliver', title: 'Medicine for the Watch', goal: 'Deliver the potion parcel to Sergeant Hale at the gate', where: 'Deerbrook town gate', level: 1, item: 'quest-potion-parcel', qty: 1, give: 'quest-potion-parcel', npcs: ['gate-guard'] }),
  q({ id: 'f-herbs', rank: 0, city: 'deerbrook', kind: 'gather', title: 'Moonleaf Harvest', goal: 'Bring 6 Moonleaf', where: 'Deerbrook outskirts meadows', level: 1, item: 'herb-moonleaf', qty: 6 }),
  q({ id: 'f-ingots', rank: 0, city: 'deerbrook', kind: 'gather', title: 'Bars for the Barracks', goal: 'Bring 3 Copper Ingots (smelt ore at the Blacksmith)', where: 'Deerbrook Blacksmith', level: 2, item: 'ingot-copper', qty: 3, rewardItems: [{ id: 'pot-mp-s', qty: 2 }] }),
  // ── E: Deerbrook ──
  q({ id: 'e-slimes', rank: 1, city: 'deerbrook', kind: 'kill', title: 'Slime Season', goal: 'Defeat 8 Green Slimes', where: 'Deerbrook outskirts', level: 2, monsters: ['slime'], qty: 8 }),
  q({ id: 'e-horns', rank: 1, city: 'deerbrook', kind: 'gather', title: 'Horn Collector', goal: 'Bring 5 Rabbit Horns', where: 'Deerbrook outskirts', level: 3, item: 'mat-rabbit-horn', qty: 5 }),
  q({ id: 'e-escort', rank: 1, city: 'deerbrook', kind: 'talk', title: 'A Quiet Escort', goal: 'Walk old Tobin’s letter to the coach station and hand it to Rolf', where: 'Deerbrook coach station', level: 2, qty: 1, npcs: ['coach'] }),
  q({ id: 'e-lostpack', rank: 1, city: 'deerbrook', kind: 'explore', title: 'The Lost Pack', goal: 'Find the merchant’s lost pack in the outskirts', where: 'Deerbrook outskirts, near the old windmill', level: 2, spot: 'lost-pack', item: 'quest-lost-pack', qty: 1 }),
  q({ id: 'e-grotto2', rank: 1, city: 'deerbrook', kind: 'dungeon', title: 'Deeper into the Deepwood', goal: 'Clear floor 2 of the Deepwood Dungeon', where: 'Deepwood Dungeon', level: 4, dungeon: 'deerbrook', floor: 2, qty: 1 }),
  // ── D: Timberhold ──
  q({ id: 'd-goblins', rank: 2, city: 'timberhold', kind: 'kill', title: 'Goblin Trouble', goal: 'Defeat 10 goblins', where: 'Timberhold outskirts', level: 6, monsters: ['goblin-scout', 'goblin-warrior'], qty: 10 }),
  q({ id: 'd-silk', rank: 2, city: 'timberhold', kind: 'gather', title: 'Stingers for the Fletcher', goal: 'Bring 6 Hornet Stingers', where: 'Timberhold outskirts', level: 7, item: 'mat-spider-silk', qty: 6 }),
  q({ id: 'd-scout', rank: 2, city: 'timberhold', kind: 'explore', title: 'The Missing Scout', goal: 'Find the missing guild scout in the forest', where: 'Timberhold outskirts', level: 7, spot: 'scout', item: 'quest-scout-badge', qty: 1 }),
  q({ id: 'd-warren3', rank: 2, city: 'timberhold', kind: 'dungeon', title: 'Into the Shadowpine', goal: 'Clear floor 3 of the Shadowpine Depths', where: 'Shadowpine Depths', level: 9, dungeon: 'timberhold', floor: 3, qty: 1 }),
  // ── C: Ironpeak ──
  q({ id: 'c-silver', rank: 3, city: 'ironpeak', kind: 'gather', title: 'Silver Vein', goal: 'Bring 12 Silver Ore', where: 'Ironpeak outskirts', level: 12, item: 'ore-silver', qty: 12 }),
  q({ id: 'c-miners', rank: 3, city: 'ironpeak', kind: 'kill', title: 'Restless Miners', goal: 'Defeat 8 Bone Miners', where: 'Ironpeak outskirts', level: 13, monsters: ['bone-miner'], qty: 8 }),
  q({ id: 'c-diary', rank: 3, city: 'ironpeak', kind: 'explore', title: 'The Foreman’s Diary', goal: 'Find the old diary in the quarry', where: 'Ironpeak outskirts', level: 12, spot: 'diary', item: 'quest-old-diary', qty: 1 }),
  q({ id: 'c-mine4', rank: 3, city: 'ironpeak', kind: 'dungeon', title: 'The Forgotten Depths', goal: 'Clear floor 4 of the Forgotten Mine', where: 'Forgotten Mine', level: 15, dungeon: 'ironpeak', floor: 4, qty: 1 }),
  // ── B: Mistmarsh ──
  q({ id: 'b-stelae', rank: 4, city: 'mistmarsh', kind: 'explore', title: 'Cleanse the Stelae', goal: 'Purify the 3 cursed stelae', where: 'Mistmarsh outskirts', level: 17, spot: 'stele', qty: 3 }),
  q({ id: 'b-knights', rank: 4, city: 'mistmarsh', kind: 'kill', title: 'Hollow Vigil', goal: 'Defeat 6 Hollow Knights', where: 'Mistmarsh outskirts', level: 19, monsters: ['hollow-knight'], qty: 6 }),
  q({ id: 'b-cathedral5', rank: 4, city: 'mistmarsh', kind: 'dungeon', title: 'The Drowned Nave', goal: 'Clear floor 5 of the Sunken Cathedral', where: 'Sunken Cathedral', level: 20, dungeon: 'mistmarsh', floor: 5, qty: 1 }),
  // ── A, S: Emberkeep ──
  q({ id: 'a-demons', rank: 5, city: 'emberkeep', kind: 'kill', title: 'Horns in the Ash', goal: 'Defeat 8 Horned Demons', where: 'Emberkeep outskirts', level: 24, monsters: ['horned-demon'], qty: 8 }),
  q({ id: 'a-abyss7', rank: 5, city: 'emberkeep', kind: 'dungeon', title: 'Edge of the Abyss', goal: 'Clear floor 7 of the Dragonfire Abyss', where: 'Dragonfire Abyss', level: 26, dungeon: 'emberkeep', floor: 7, qty: 1 }),
  q({ id: 's-dragon', rank: 6, city: 'emberkeep', kind: 'boss', title: 'The Abyssal Dragon', goal: 'Defeat the Abyss Dragon', where: 'Dragonfire Abyss, floor 8', level: 30, monsters: ['abyss-dragon'], qty: 1 }),
]

// ─── Nhiệm vụ lặp lại mỗi ngày ───

/** id nhiệm vụ ngày tự mô tả: daily:<ngày>:<thành phố>:<thứ tự> → sinh lại đúng định nghĩa từ id */
export function dailyQuest(id: string): QuestDef | null {
  const [tag, dayS, city, iS] = id.split(':')
  if (tag !== 'daily') return null
  const c = CITIES.find((x) => x.id === city)
  if (!c) return null
  const r = rng(seedOf(Number(dayS), city, Number(iS), 'daily'))
  const kill = Number(iS) % 2 === 1
  if (kill) {
    const m = pick(r, zoneMonsters(c.index))
    const qty = between(r, 5, 10)
    return { id, rank: c.rank, city: c.id, kind: 'kill', title: `Bounty: ${MONSTERS[m].name}`, goal: `Defeat ${qty} ${MONSTERS[m].name}`, where: `${c.name} outskirts`, level: MONSTERS[m].level, monsters: [m], qty, combat: true, daily: true }
  }
  const item = pick(r, [...c.ores.map((o) => `ore-${o}`), 'herb-moonleaf', ...(c.index >= 2 ? ['herb-sunroot'] : [])])
  const qty = between(r, 5, 10)
  return { id, rank: c.rank, city: c.id, kind: 'gather', title: `Supply run: ${itemDef(item).name}`, goal: `Bring ${qty} ${itemDef(item).name}`, where: `${c.name} outskirts`, level: c.levels[0], item, qty, combat: false, daily: true }
}

export const dailyIds = (day: number, city: CityId) => [0, 1, 2, 3].map((i) => `daily:${day}:${city}:${i}`)
export const questDef = (id: string): QuestDef | null => QUESTS.find((x) => x.id === id) ?? dailyQuest(id)
export const MAX_ACTIVE = 3
/** Thưởng theo hạng của nhiệm vụ */
export const questReward = (d: QuestDef) => {
  const r = RANK_INFO[d.rank]
  return d.daily ? { xp: Math.round(r.xp * 0.6), gold: Math.round(r.gold * 0.6), gp: Math.round(r.gp * 0.5) } : { xp: r.xp, gold: r.gold, gp: r.gp }
}
