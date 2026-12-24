export type CropId =
  | 'wheat'
  | 'carrot'
  | 'cabbage'
  | 'tomato'
  | 'corn'
  | 'pumpkin'
  | 'strawberry'
  | 'blueberry'
  | 'apple'
  | 'orange'
  | 'peach'
  | 'mango'

/** crop: thu hoạch một lần là hết · bush / tree: cây lâu năm, lớn xong thì ra quả lặp lại mãi */
export type CropKind = 'crop' | 'bush' | 'tree'

export type CropInfo = {
  name: string
  icon: string
  kind: CropKind
  level: number // cấp cần đạt để mua giống
  seedPrice: number // giá một gói hạt / một cây giống
  sellPrice: number // tiền nhận mỗi lần thu hoạch
  growSec: number // thời gian lớn (giây, tính theo giờ thật)
  regrowSec?: number // cây lâu năm: thời gian ra lứa quả mới sau mỗi lần hái
  xp: number // kinh nghiệm nhận mỗi lần thu hoạch
}

export const CROPS: Record<CropId, CropInfo> = {
  wheat: { name: 'Wheat', icon: '🌾', kind: 'crop', level: 1, seedPrice: 5, sellPrice: 14, growSec: 30, xp: 3 },
  carrot: { name: 'Carrot', icon: '🥕', kind: 'crop', level: 1, seedPrice: 8, sellPrice: 22, growSec: 45, xp: 5 },
  cabbage: { name: 'Cabbage', icon: '🥬', kind: 'crop', level: 2, seedPrice: 12, sellPrice: 34, growSec: 60, xp: 8 },
  tomato: { name: 'Tomato', icon: '🍅', kind: 'crop', level: 2, seedPrice: 15, sellPrice: 40, growSec: 75, xp: 9 },
  corn: { name: 'Corn', icon: '🌽', kind: 'crop', level: 3, seedPrice: 18, sellPrice: 48, growSec: 90, xp: 11 },
  pumpkin: { name: 'Pumpkin', icon: '🎃', kind: 'crop', level: 4, seedPrice: 25, sellPrice: 70, growSec: 120, xp: 15 },
  strawberry: { name: 'Strawberry', icon: '🍓', kind: 'bush', level: 3, seedPrice: 40, sellPrice: 18, growSec: 90, regrowSec: 45, xp: 4 },
  blueberry: { name: 'Blueberry', icon: '🫐', kind: 'bush', level: 5, seedPrice: 60, sellPrice: 24, growSec: 120, regrowSec: 60, xp: 5 },
  apple: { name: 'Apple', icon: '🍎', kind: 'tree', level: 5, seedPrice: 120, sellPrice: 40, growSec: 240, regrowSec: 90, xp: 8 },
  orange: { name: 'Orange', icon: '🍊', kind: 'tree', level: 6, seedPrice: 150, sellPrice: 50, growSec: 300, regrowSec: 110, xp: 10 },
  peach: { name: 'Peach', icon: '🍑', kind: 'tree', level: 7, seedPrice: 180, sellPrice: 60, growSec: 330, regrowSec: 120, xp: 12 },
  mango: { name: 'Mango', icon: '🥭', kind: 'tree', level: 8, seedPrice: 220, sellPrice: 75, growSec: 360, regrowSec: 140, xp: 14 },
}
export const CROP_IDS = Object.keys(CROPS) as CropId[]

export const isPerennial = (id: CropId) => CROPS[id].kind !== 'crop'

/** Tên gọi của cây trên ruộng: "Apple tree", "Strawberry bush", "Wheat" */
export const plantName = (id: CropId) => {
  const c = CROPS[id]
  return c.kind === 'tree' ? `${c.name} tree` : c.kind === 'bush' ? `${c.name} bush` : c.name
}

/** Giá một ô đất trồng */
export const SOIL_PRICE = 20
export const START_COINS = 100

type PlotLike = { crop: CropId | null; plantedAt: number; harvestedAt?: number }

/**
 * Tình trạng cây trên ô:
 * - grow: cây lớn 0 → 1
 * - fruit: lứa quả 0 (vừa hái / ra hoa) → 1 (chín); cây thường = grow; null = cây lâu năm chưa lớn xong
 * - ready: hái được chưa
 */
export function cropStatus(plot: PlotLike, now = Date.now()): { grow: number; fruit: number | null; ready: boolean } {
  if (!plot.crop) return { grow: 0, fruit: null, ready: false }
  const info = CROPS[plot.crop]
  const grow = Math.min(1, Math.max(0, (now - plot.plantedAt) / 1000 / info.growSec))
  if (info.kind === 'crop') return { grow, fruit: grow, ready: grow >= 1 }
  if (grow < 1) return { grow, fruit: null, ready: false }
  const start = Math.max(plot.plantedAt + info.growSec * 1000, plot.harvestedAt ?? 0)
  const fruit = Math.min(1, Math.max(0, (now - start) / 1000 / info.regrowSec!))
  return { grow, fruit, ready: fruit >= 1 }
}
