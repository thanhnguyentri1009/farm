/*
 * Quặng đào được trong hầm ngục. Mua / bán ở ore shop ngoài cửa hầm.
 * Tầng càng sâu càng có ore quý.
 */

export type OreId = 'stone' | 'copper_ore' | 'iron_ore' | 'gold_ore'

export type OreInfo = {
  name: string
  icon: string
  sellPrice: number   // giá bán ở ore shop
  buyPrice: number    // giá mua lại (cao hơn — để làm vũ khí khó)
  color: number       // màu khối đá trong dungeon
  minFloor: number    // tầng tối thiểu mới xuất hiện
  xp: number          // XP khi mine
}

export const ORES: Record<OreId, OreInfo> = {
  stone:      { name: 'Stone',      icon: '🪨', sellPrice: 4,   buyPrice: 10,  color: 0x7a7570, minFloor: 1,  xp: 1 },
  copper_ore: { name: 'Copper ore', icon: '🟤', sellPrice: 18,  buyPrice: 42,  color: 0xc46a30, minFloor: 1,  xp: 3 },
  iron_ore:   { name: 'Iron ore',   icon: '⚙️', sellPrice: 45,  buyPrice: 100, color: 0x6a6a7a, minFloor: 5,  xp: 6 },
  gold_ore:   { name: 'Gold ore',   icon: '🟡', sellPrice: 120, buyPrice: 280, color: 0xf0c040, minFloor: 10, xp: 10 },
}

export const ORE_IDS = Object.keys(ORES) as OreId[]
