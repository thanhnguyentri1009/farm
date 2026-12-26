import type { CityId } from '../systems/state'
import type { OreId, Tier } from './items'

/*
 * Năm thành phố (đặc tả mục 5). `open` = đã dựng xong scene; thành phố chưa dựng vẫn hiện trên bản đồ, ghi "Not open yet".
 */

export type City = {
  id: CityId
  index: number // số thứ tự 1..5: giá nghỉ trọ, giá xe, khu quái
  name: string
  theme: string
  levels: [number, number]
  rank: number // hạng guild cần để vào (0 = F)
  dungeon: string
  floors: number
  ores: OreId[]
  tiers: Tier[] // bậc trang bị bán ở chợ
  open: boolean
  /** vị trí trên bản đồ trạm xe (0..100) */
  map: { x: number; y: number }
  palette: { roof: string; awning: string; ground: string; grass: string }
}

export const CITIES: City[] = [
  { id: 'deerbrook', index: 1, name: 'Deerbrook', theme: 'Meadows and windmills', levels: [1, 6], rank: 0, dungeon: 'Deepwood Dungeon', floors: 10, ores: ['copper'], tiers: ['wood', 'copper'], open: true, map: { x: 22, y: 70 }, palette: { roof: '#2F4858', awning: '#B5482A', ground: '#a49a8a', grass: '#c9d6a8' } },
  { id: 'timberhold', index: 2, name: 'Timberhold', theme: 'Ancient forest and log halls', levels: [5, 12], rank: 1, dungeon: 'Shadowpine Depths', floors: 10, ores: ['copper', 'coal', 'iron'], tiers: ['copper', 'iron'], open: true, map: { x: 38, y: 42 }, palette: { roof: '#4a5e2e', awning: '#7a5a2a', ground: '#8f7b62', grass: '#8fb07a' } },
  { id: 'ironpeak', index: 3, name: 'Ironpeak', theme: 'Stone mountains and forges', levels: [10, 17], rank: 2, dungeon: 'Forgotten Mine', floors: 5, ores: ['coal', 'iron', 'silver'], tiers: ['iron', 'silver'], open: true, map: { x: 60, y: 22 }, palette: { roof: '#5a5f66', awning: '#8a3a2a', ground: '#8a8680', grass: '#a7ad96' } },
  { id: 'mistmarsh', index: 4, name: 'Mistmarsh', theme: 'Swamps, stilt houses and fog', levels: [16, 22], rank: 3, dungeon: 'Sunken Cathedral', floors: 6, ores: ['silver'], tiers: ['silver'], open: true, map: { x: 70, y: 62 }, palette: { roof: '#3d5a52', awning: '#4a6a5a', ground: '#7d7a68', grass: '#7f9474' } },
  { id: 'emberkeep', index: 5, name: 'Emberkeep', theme: 'Volcano and black stone', levels: [22, 30], rank: 4, dungeon: 'Dragonfire Abyss', floors: 8, ores: ['starsteel'], tiers: ['silver', 'starsteel'], open: true, map: { x: 86, y: 34 }, palette: { roof: '#2a2424', awning: '#a8361e', ground: '#5e5450', grass: '#7a6f5a' } },
]
export const cityOf = (id: CityId) => CITIES.find((c) => c.id === id)!
export const COACH_FARE = 20
export const fare = (from: CityId, to: CityId) => (to === 'deerbrook' ? 0 : COACH_FARE * Math.abs(cityOf(from).index - cityOf(to).index))
export const INN_PRICE = 10
