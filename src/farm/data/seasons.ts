import { CROPS, type CropId } from './crops'

/*
 * Mùa trong năm: đổi theo giờ thật, mỗi mùa kéo dài một ngày (đổi lúc nửa đêm giờ máy).
 * Cây đúng mùa: hạt giống ở sạp nông sản rẻ hơn, thu hoạch được giá cao hơn.
 * Chỉ là dữ liệu và hàm thuần (không import store).
 */

export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter'
export type SeasonInfo = { name: string; icon: string; crops: CropId[] }

export const SEASONS: Record<SeasonId, SeasonInfo> = {
  spring: { name: 'Spring', icon: '🌸', crops: ['carrot', 'cabbage', 'strawberry', 'peach'] },
  summer: { name: 'Summer', icon: '☀️', crops: ['tomato', 'corn', 'blueberry', 'mango'] },
  autumn: { name: 'Autumn', icon: '🍂', crops: ['wheat', 'pumpkin', 'apple', 'corn'] },
  winter: { name: 'Winter', icon: '❄️', crops: ['cabbage', 'carrot', 'orange', 'wheat'] },
}
export const SEASON_IDS = Object.keys(SEASONS) as SeasonId[]

const SEASON_MS = 24 * 60 * 60 * 1000
/** Thu hoạch cây đúng mùa: nhân giá bán */
export const IN_SEASON_BONUS = 1.5
/** Hạt giống đúng mùa ở sạp nông sản: nhân giá mua */
export const SEASON_SEED_DISCOUNT = 0.7

/** Mùa hiện tại và lúc nó kết thúc (ms) */
export function seasonAt(now = Date.now()): { id: SeasonId; next: SeasonId; endsAt: number } {
  // tính theo giờ máy để mùa đổi lúc nửa đêm
  const offset = new Date(now).getTimezoneOffset() * 60_000
  const day = Math.floor((now - offset) / SEASON_MS)
  return {
    id: SEASON_IDS[day % 4],
    next: SEASON_IDS[(day + 1) % 4],
    endsAt: (day + 1) * SEASON_MS + offset,
  }
}

export const inSeason = (crop: CropId, now = Date.now()) => SEASONS[seasonAt(now).id].crops.includes(crop)

/** Tiền nhận mỗi lần thu hoạch (đúng mùa thì được thêm) */
export const harvestPrice = (crop: CropId, now = Date.now()) =>
  Math.round(CROPS[crop].sellPrice * (inSeason(crop, now) ? IN_SEASON_BONUS : 1))

/** Giá hạt giống đúng mùa ở sạp nông sản */
export const seasonalSeedPrice = (crop: CropId) => Math.max(1, Math.round(CROPS[crop].seedPrice * SEASON_SEED_DISCOUNT))

/** "5h 12m" / "12m" còn lại tới mùa sau */
export function timeLeft(ms: number) {
  const m = Math.max(0, Math.ceil(ms / 60_000))
  const h = Math.floor(m / 60)
  return h ? `${h}h ${m % 60}m` : `${m}m`
}
