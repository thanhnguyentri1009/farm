/** Vật nuôi: loại, giá, sản phẩm. Chỉ là dữ liệu (không import store để tránh vòng lặp). */

export type AnimalKind = 'chicken' | 'sheep' | 'cow'
export type GoodId = 'egg' | 'wool' | 'milk'

export type GoodInfo = { name: string; icon: string; sellPrice: number }
export const GOODS: Record<GoodId, GoodInfo> = {
  egg: { name: 'Egg', icon: '🥚', sellPrice: 12 },
  wool: { name: 'Wool', icon: '🧶', sellPrice: 30 },
  milk: { name: 'Milk', icon: '🥛', sellPrice: 45 },
}
export const GOOD_IDS = Object.keys(GOODS) as GoodId[]

export type AnimalInfo = {
  name: string
  icon: string
  price: number
  good: GoodId
  produceSec: number // bao lâu cho một sản phẩm (giây, giờ thật)
  radius: number // bề ngang khi va chạm
  speed: number // tốc độ đi (m/s)
  stride: number // chiều dài một bước (m), để chân bước khớp tốc độ
}
export const ANIMALS: Record<AnimalKind, AnimalInfo> = {
  chicken: { name: 'Chicken', icon: '🐔', price: 40, good: 'egg', produceSec: 40, radius: 0.2, speed: 0.9, stride: 0.22 },
  sheep: { name: 'Sheep', icon: '🐑', price: 110, good: 'wool', produceSec: 75, radius: 0.4, speed: 0.7, stride: 0.45 },
  cow: { name: 'Cow', icon: '🐄', price: 180, good: 'milk', produceSec: 100, radius: 0.7, speed: 0.6, stride: 0.8 },
}
export const ANIMAL_IDS = Object.keys(ANIMALS) as AnimalKind[]

/** Tối đa bao nhiêu con trong vườn */
export const MAX_ANIMALS = 24
/** Bán lại vật nuôi được nửa giá */
export const sellBackPrice = (kind: AnimalKind) => Math.round(ANIMALS[kind].price * 0.5)

/** Một con vật đang nuôi; readyAt = lúc có sản phẩm tiếp theo; pen = chuồng nó ở */
export type Animal = { id: number; kind: AnimalKind; readyAt: number; pen?: string }

/** Tên số nhiều: chickens, sheep, cows */
export const plural = (kind: AnimalKind) => (kind === 'sheep' ? 'sheep' : `${ANIMALS[kind].name.toLowerCase()}s`)
