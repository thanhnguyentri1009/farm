export type CropId = 'wheat' | 'carrot' | 'cabbage'

export type CropInfo = {
  name: string
  icon: string
  seedPrice: number // giá một gói hạt
  sellPrice: number // tiền nhận khi thu hoạch
  growSec: number // thời gian lớn (giây, tính theo giờ thật)
}

export const CROPS: Record<CropId, CropInfo> = {
  wheat: { name: 'Wheat', icon: '🌾', seedPrice: 5, sellPrice: 14, growSec: 30 },
  carrot: { name: 'Carrot', icon: '🥕', seedPrice: 8, sellPrice: 22, growSec: 45 },
  cabbage: { name: 'Cabbage', icon: '🥬', seedPrice: 12, sellPrice: 34, growSec: 60 },
}
export const CROP_IDS = Object.keys(CROPS) as CropId[]

/** Giá một ô đất trồng */
export const SOIL_PRICE = 20
export const START_COINS = 100

/** Tiến độ lớn của cây: 0 vừa gieo → 1 chín */
export function cropProgress(plot: { crop: CropId | null; plantedAt: number }, now = Date.now()) {
  if (!plot.crop) return 0
  return Math.min(1, Math.max(0, (now - plot.plantedAt) / 1000 / CROPS[plot.crop].growSec))
}
