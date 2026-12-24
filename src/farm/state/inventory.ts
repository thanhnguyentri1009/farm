import { CROPS, CROP_IDS, plantName, type CropId } from '../data/crops'
import { GOODS, GOOD_IDS, type GoodId } from '../data/animals'
import { BAIT, FISH, FISH_IDS, RODS, ROD_IDS, type FishId, type RodId } from '../data/fish'
import { BIKES, BIKE_IDS, type BikeId } from '../data/bikes'
import { ORES, ORE_IDS, type OreId } from '../data/ores'

/*
 * Túi đồ dạng ô: 6 ô trên tay (thanh đồ) + túi 24 ô, mở khoá thêm từng hàng 6 ô.
 * Mọi món đồ (đất, hạt giống, trứng / len / sữa, cá, mồi) đều nằm trong ô, mỗi ô chồng tối đa STACK.
 * Chỉ là dữ liệu và hàm thuần trên mảng ô (không import store để tránh vòng lặp).
 */

export type ItemKey = 'soil' | 'bait' | CropId | GoodId | FishId | RodId | BikeId | OreId
export type ItemKind = 'soil' | 'seed' | 'good' | 'fish' | 'bait' | 'rod' | 'bike' | 'ore'
export type Slot = { item: ItemKey; n: number }
export type Slots = (Slot | null)[]

export const STACK = 99
export const HOTBAR = 6 // ô 0..5: trên tay
export const BAG_ROW = 6
export const BAG_START = 24 // túi lúc đầu
export const BAG_MAX = 48
export const SLOT_COUNT = HOTBAR + BAG_MAX
/** Giá mở khoá hàng túi tiếp theo (theo số hàng đã mở thêm) */
const ROW_PRICES = [800, 2500, 6000, 15000]
export const unlockPrice = (bagSize: number) => ROW_PRICES[(bagSize - BAG_START) / BAG_ROW] ?? Infinity

export function itemKind(key: ItemKey): ItemKind {
  if (key === 'soil') return 'soil'
  if (key === 'bait') return 'bait'
  if (key in RODS) return 'rod'
  if (key in BIKES) return 'bike'
  if (key in CROPS) return 'seed'
  if (key in GOODS) return 'good'
  if (key in ORES) return 'ore'
  return 'fish'
}

/** Tên và biểu tượng hiển thị */
export function itemInfo(key: ItemKey): { name: string; icon: string } {
  switch (itemKind(key)) {
    case 'soil':
      return { name: 'Soil', icon: '🟫' }
    case 'bait':
      return { name: BAIT.name, icon: BAIT.icon }
    case 'seed': {
      const c = CROPS[key as CropId]
      return { name: c.kind === 'crop' ? `${c.name} seeds` : `${plantName(key as CropId)} sapling`, icon: c.icon }
    }
    case 'good':
      return GOODS[key as GoodId]
    case 'fish':
      return FISH[key as FishId]
    case 'rod':
      return { name: RODS[key as RodId].name, icon: RODS[key as RodId].icon }
    case 'bike':
      return { name: BIKES[key as BikeId].name, icon: BIKES[key as BikeId].icon }
    case 'ore':
      return { name: ORES[key as OreId].name, icon: ORES[key as OreId].icon }
  }
}

/** Món cầm trên tay dùng được trên ô ruộng (đất / hạt giống) */
export const isPlantable = (key: ItemKey | null | undefined): key is 'soil' | CropId => !!key && (key === 'soil' || key in CROPS)
/** Cần câu (ưu tiên đặt vào ô tay thay vì túi) */
export const isRodItem = (key: ItemKey | null | undefined): key is RodId => !!key && key in RODS
/** Xe đạp: cầm trên tay là đang đạp xe */
export const isBikeItem = (key: ItemKey | null | undefined): key is BikeId => !!key && key in BIKES

/** Tất cả mã đồ, theo thứ tự hay dùng */
export const ITEM_KEYS: ItemKey[] = ['soil', ...CROP_IDS, 'bait', ...GOOD_IDS, ...FISH_IDS, ...ROD_IDS, ...BIKE_IDS, ...ORE_IDS]

export const emptySlots = (): Slots => Array.from({ length: SLOT_COUNT }, () => null)

/** Ô đang dùng được: 6 ô tay + bagSize ô túi */
const openCount = (bagSize: number) => HOTBAR + bagSize

export function countOf(slots: Slots, key: ItemKey) {
  let n = 0
  for (const s of slots) if (s?.item === key) n += s.n
  return n
}

/**
 * Thêm `n` món vào túi: gộp vào chồng sẵn có trước, rồi tới ô trống.
 * Đất / hạt giống chưa có trên tay thì ưu tiên một ô trên tay; còn lại vào túi.
 * Trả về mảng ô mới và số món không còn chỗ.
 */
export function addItem(slots: Slots, key: ItemKey, n: number, bagSize: number): { slots: Slots; left: number } {
  const out = [...slots]
  const open = openCount(bagSize)
  const hand = Array.from({ length: HOTBAR }, (_, i) => i)
  const bag = Array.from({ length: open - HOTBAR }, (_, i) => HOTBAR + i)
  // đồ bán (trứng, cá…) vào túi trước; đất / hạt giống chưa có trên tay thì chiếm đúng một ô tay, phần dư vào túi
  const onHand = hand.some((i) => out[i]?.item === key)
  const firstFree = (isPlantable(key) || isRodItem(key) || isBikeItem(key)) && !onHand ? hand.find((i) => !out[i]) : undefined
  const order = firstFree !== undefined ? [firstFree, ...bag, ...hand.filter((i) => i !== firstFree)] : [...bag, ...hand]
  for (const i of order) {
    const s = out[i]
    if (n <= 0) break
    if (s?.item !== key || s.n >= STACK) continue
    const k = Math.min(n, STACK - s.n)
    out[i] = { item: key, n: s.n + k }
    n -= k
  }
  for (const i of order) {
    if (n <= 0) break
    if (out[i]) continue
    const k = Math.min(n, STACK)
    out[i] = { item: key, n: k }
    n -= k
  }
  return { slots: out, left: n }
}

/** Còn đủ chỗ cho `n` món không */
export const canAdd = (slots: Slots, key: ItemKey, n: number, bagSize: number) => addItem(slots, key, n, bagSize).left === 0

/** Bớt `n` món (ưu tiên ô `prefer`, rồi từ cuối túi lên); trả về null nếu không đủ */
export function removeItem(slots: Slots, key: ItemKey, n: number, prefer: number | null = null): Slots | null {
  if (countOf(slots, key) < n) return null
  const out = [...slots]
  const order = [...(prefer !== null ? [prefer] : []), ...Array.from({ length: out.length }, (_, i) => out.length - 1 - i)]
  for (const i of order) {
    const s = out[i]
    if (n <= 0) break
    if (s?.item !== key) continue
    const k = Math.min(n, s.n)
    out[i] = s.n - k > 0 ? { item: key, n: s.n - k } : null
    n -= k
  }
  return out
}

/** Kéo ô `from` sang ô `to`: cùng loại thì gộp (đầy thì phần thừa ở lại), khác loại thì đổi chỗ */
export function moveSlot(slots: Slots, from: number, to: number): Slots {
  if (from === to) return slots
  const out = [...slots]
  const a = out[from]
  const b = out[to]
  if (!a) return slots
  if (b && b.item === a.item) {
    const k = Math.min(a.n, STACK - b.n)
    out[to] = { item: a.item, n: b.n + k }
    out[from] = a.n - k > 0 ? { item: a.item, n: a.n - k } : null
  } else {
    out[to] = a
    out[from] = b
  }
  return out
}

/** Shift + click: chuyển cả chồng giữa tay và túi (gộp trước, rồi ô trống đầu tiên) */
export function quickMove(slots: Slots, from: number, bagSize: number): Slots {
  const s = slots[from]
  if (!s) return slots
  const open = openCount(bagSize)
  const targets = from < HOTBAR ? Array.from({ length: bagSize }, (_, i) => HOTBAR + i) : Array.from({ length: HOTBAR }, (_, i) => i)
  const out = [...slots]
  let n = s.n
  out[from] = null
  for (const pass of [0, 1]) {
    for (const i of targets) {
      if (n <= 0 || i >= open) break
      const t = out[i]
      if (pass === 0 && t?.item === s.item && t.n < STACK) {
        const k = Math.min(n, STACK - t.n)
        out[i] = { item: s.item, n: t.n + k }
        n -= k
      } else if (pass === 1 && !t) {
        out[i] = { item: s.item, n }
        n = 0
      }
    }
  }
  if (n > 0) out[from] = { item: s.item, n } // không đủ chỗ: phần còn lại ở yên chỗ cũ
  return out
}

/** Xếp gọn túi: gộp các chồng cùng loại, sắp theo loại đồ (không đụng ô trên tay) */
export function sortBag(slots: Slots, bagSize: number): Slots {
  const totals = new Map<ItemKey, number>()
  for (let i = HOTBAR; i < HOTBAR + bagSize; i++) {
    const s = slots[i]
    if (s) totals.set(s.item, (totals.get(s.item) ?? 0) + s.n)
  }
  const out = [...slots]
  for (let i = HOTBAR; i < HOTBAR + bagSize; i++) out[i] = null
  let i = HOTBAR
  for (const key of ITEM_KEYS) {
    let n = totals.get(key) ?? 0
    while (n > 0) {
      const k = Math.min(n, STACK)
      out[i++] = { item: key, n: k }
      n -= k
    }
  }
  return out
}
