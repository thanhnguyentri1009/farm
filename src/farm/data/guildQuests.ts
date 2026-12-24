/*
 * Nhiệm vụ của Hội Mạo Hiểm Giả: bảng dữ liệu thuần (không import store).
 * Luồng trạng thái: available → accepted → completed → rewarded. Mỗi lần chỉ nhận một nhiệm vụ.
 */

export type Rank = 'F' | 'E' | 'D' | 'C' | 'B' | 'A' | 'S'
export type QuestStatus = 'available' | 'accepted' | 'completed' | 'rewarded'

export const RANKS: Rank[] = ['F', 'E', 'D', 'C', 'B', 'A', 'S']

export type QuestId =
  | 'moonleaf'
  | 'runaway-cat'
  | 'cellar-slimes'
  | 'milk-cart'
  | 'ridge-wolves'
  | 'bandit-ledger'
  | 'crystal-survey'
  | 'bone-warlord'
  | 'pass-wyvern'
  | 'sunken-crown'

export type Quest = {
  id: QuestId
  title: string
  description: string
  rank: Rank
  location: string
  rewardGold: number
}

export const QUESTS: Quest[] = [
  { id: 'moonleaf', rank: 'F', title: 'Moonleaf Gathering', location: 'Riverside', rewardGold: 60,
    description: 'The apothecary needs a basket of moonleaf. It grows in the shade along the river bank.' },
  { id: 'runaway-cat', rank: 'F', title: 'The Runaway Cat', location: 'Sunny Town', rewardGold: 50,
    description: "The baker's ginger cat slipped out again. Last seen chasing pigeons near the post office." },
  { id: 'cellar-slimes', rank: 'E', title: 'Cellar Slimes', location: 'Old Granary', rewardGold: 120,
    description: 'Green slimes have moved into the granary cellar and are eating the grain sacks. Clear them out.' },
  { id: 'milk-cart', rank: 'E', title: 'Escort the Milk Cart', location: 'Farm Road', rewardGold: 150,
    description: 'Walk the morning milk cart from the farms to the town gate and keep the crows off it.' },
  { id: 'ridge-wolves', rank: 'D', title: 'Wolves on the Ridge', location: 'East Ridge', rewardGold: 300,
    description: 'A grey wolf pack is circling the sheep pens at night. Drive them back into the hills.' },
  { id: 'bandit-ledger', rank: 'D', title: 'The Bandit Ledger', location: 'Abandoned Mill', rewardGold: 350,
    description: 'Thieves hide their stolen goods at the old mill. Recover their ledger so the guards can act.' },
  { id: 'crystal-survey', rank: 'C', title: 'Crystal Cave Survey', location: 'Cave Entrance', rewardGold: 600,
    description: 'Map the first chambers past the cave mouth and mark every glowing crystal vein you find.' },
  { id: 'bone-warlord', rank: 'B', title: 'The Bone Warlord', location: 'Dungeon, Floor 10', rewardGold: 1200,
    description: 'A skeleton captain commands the lower halls of the dungeon. Break its shield and its army falls apart.' },
  { id: 'pass-wyvern', rank: 'A', title: 'Wyvern over the Pass', location: 'Northern Pass', rewardGold: 2500,
    description: 'A storm wyvern nests above the only mountain road. Traders will not cross until it is gone.' },
  { id: 'sunken-crown', rank: 'S', title: 'The Sunken Crown', location: 'Abyssal Lake', rewardGold: 6000,
    description: 'Legends say a drowned king guards his crown beneath the black lake. Bring it back to the guild.' },
]

export const questOf = (id: QuestId) => QUESTS.find((q) => q.id === id)!
/** Thưởng XP kèm theo vàng */
export const questXp = (q: Quest) => Math.round(q.rewardGold / 10)

/** Màu huy hiệu hạng (HUD) */
export const RANK_COLOR: Record<Rank, string> = {
  F: '#8d8d8d',
  E: '#5e9a52',
  D: '#3f7fb5',
  C: '#7a55b0',
  B: '#c07a2c',
  A: '#c0392b',
  S: '#d4a017',
}
