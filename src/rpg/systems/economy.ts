import { seedOf, rng, between, pick } from '../core/rng'
import { cityOf } from '../data/cities'
import { itemDef } from '../data/items'
import { addAll, countOf, removeQty, takeAt, withUid } from './inventory'
import { itemValue } from './stats'
import { clone, dayOf, fail, type GameState, type Item, type Order, type Result } from './state'

/*
 * Mua bán với NPC (đặc tả mục 9 "Quy tắc giá"):
 * cửa hàng bán đúng giá trị, mua lại 30%; sạp thu mua trả 60% ±15% theo ngày cho nguyên liệu, bán ra 120%.
 * Mọi hàm clone trạng thái, kiểm tra hết rồi mới đổi, nên không bao giờ vàng âm hay mất đồ giữa chừng.
 */

export const SHOP_BUYBACK_RATE = 0.3
export const TRADER_BUY_RATE = 0.6
export const TRADER_SWING = 0.15
export const TRADER_SELL_RATE = 1.2
export const BUYBACK_LIMIT = 10
export const ORDER_RATE = 0.9

/** Món mới mua / chế: trang bị kèm độ hiếm, cấp cường hoá */
export function freshItem(s: GameState, id: string, qty = 1, extra: Partial<Item> = {}): Item {
  const d = itemDef(id)
  const base: Item = d.kind === 'equipment' ? { id, qty: 1, rarity: 'common', plus: 0, affixes: [], ...extra } : { id, qty, ...extra }
  return withUid(s, base)
}

/** Hệ số giá sạp thu mua hôm nay cho một nguyên liệu (0.85..1.15) */
export const traderFactor = (s: Pick<GameState, 'clock' | 'city'>, id: string) => 1 - TRADER_SWING + rng(seedOf(dayOf(s.clock), s.city, id))() * TRADER_SWING * 2

/** Người bán ở trại rừng tính thêm 10% */
const CAMP_RATE = 1.1
export type PriceKind = boolean | 'camp'
/** Giá NPC bán cho người chơi */
export function buyPrice(id: string, trader: PriceKind = false) {
  const v = itemDef(id).value
  if (trader === 'camp') return Math.ceil(v * CAMP_RATE)
  return trader ? Math.ceil(v * TRADER_SELL_RATE) : v
}

/** Giá NPC trả khi người chơi bán (0 = không bán được) */
export function sellPrice(s: Pick<GameState, 'clock' | 'city'>, it: Item, trader = false) {
  const d = itemDef(it.id)
  if (d.kind === 'quest' || d.bound || it.locked) return 0
  if (trader) return d.kind === 'material' ? Math.max(1, Math.round(d.value * TRADER_BUY_RATE * traderFactor(s, it.id))) : 0
  return Math.max(1, Math.floor(itemValue(it) * SHOP_BUYBACK_RATE))
}

/** Lý do món này không bán được (rỗng nếu bán được) */
export function cannotSell(it: Item, trader = false): string {
  const d = itemDef(it.id)
  if (d.kind === 'quest') return 'Quest items cannot be sold'
  if (d.bound) return 'Relics cannot be sold'
  if (it.locked) return 'This item is locked'
  if (trader && d.kind !== 'material') return 'The trading post only buys materials'
  return ''
}

/** Có cần hỏi xác nhận trước khi bán / mua không (đồ hiếm trở lên, đã cường hoá, hoặc vượt 50% vàng đang có) */
export function needsConfirm(s: GameState, it: Item | null, total: number, buying: boolean) {
  if (buying) return total > s.gold * 0.5
  if (!it) return false
  return ['rare', 'epic', 'legendary'].includes(it.rarity ?? 'common') || (it.plus ?? 0) > 0 || total > s.gold * 0.5
}

export function buy(state: GameState, id: string, qty: number, trader: PriceKind = false): Result<Item> {
  if (!Number.isInteger(qty) || qty < 1) return fail('Choose a quantity')
  const d = itemDef(id)
  const total = buyPrice(id, trader) * qty
  if (total > state.gold) return fail(`Need ${total - state.gold} more gold`)
  const s = clone(state)
  if (id === 'bag-expand') {
    if (s.bag.length >= 60) return fail('Your bag is already at its maximum size')
    s.gold -= total
    for (let i = 0; i < 10; i++) s.bag.push(null)
    return { ok: true, state: s, msg: 'Bag expanded by 10 slots' }
  }
  const items = d.stack > 1 ? [freshItem(s, id, qty)] : Array.from({ length: qty }, () => freshItem(s, id))
  if (!addAll(s.bag, items)) return fail('Your bag is full')
  s.gold -= total
  return { ok: true, state: s, msg: `Bought ${qty} × ${d.name} for ${total} gold`, data: items[0] }
}

export function sell(state: GameState, index: number, qty: number, trader = false): Result {
  const it = state.bag[index]
  if (!it) return fail('Pick an item to sell')
  const why = cannotSell(it, trader)
  if (why) return fail(why)
  if (!Number.isInteger(qty) || qty < 1 || qty > it.qty) return fail('Invalid quantity')
  const each = sellPrice(state, it, trader)
  const s = clone(state)
  const taken = takeAt(s.bag, index, qty)!
  s.gold += each * qty
  s.buyback.unshift({ item: taken, price: each * qty })
  s.buyback = s.buyback.slice(0, BUYBACK_LIMIT)
  return { ok: true, state: s, msg: `Sold ${qty} × ${itemDef(it.id).name} for ${each * qty} gold` }
}

/** Bán nhiều ô một lần (vd. "Chọn tất cả đồ tạp"); trọn vẹn: một ô lỗi thì không bán gì */
export function sellMany(state: GameState, indexes: number[], trader = false): Result {
  let s = state
  for (const i of indexes) {
    const it = s.bag[i]
    if (!it) continue
    const r = sell(s, i, it.qty, trader)
    if (!r.ok) return r
    s = r.state
  }
  const total = s.gold - state.gold
  return { ok: true, state: s, msg: `Sold ${indexes.length} stacks for ${total} gold` }
}

export function buyBack(state: GameState, i: number): Result {
  const entry = state.buyback[i]
  if (!entry) return fail('Nothing to buy back')
  if (entry.price > state.gold) return fail(`Need ${entry.price - state.gold} more gold`)
  const s = clone(state)
  if (!addAll(s.bag, [entry.item])) return fail('Your bag is full')
  s.gold -= entry.price
  s.buyback.splice(i, 1)
  return { ok: true, state: s, msg: `Bought back ${itemDef(entry.item.id).name}` }
}

/** Đồ tạp trong túi (nguyên liệu không cần cho nhiệm vụ, không khoá) */
export function junkIndexes(s: GameState, reserved: Record<string, number> = {}) {
  const out: number[] = []
  s.bag.forEach((it, i) => {
    if (!it || it.locked) return
    const d = itemDef(it.id)
    if (d.kind === 'material' && !reserved[it.id]) out.push(i)
  })
  return out
}

// ─── Đơn hàng sạp thu mua: 3 đơn mỗi ngày ───

export function dailyOrders(s: Pick<GameState, 'clock' | 'city'>): Order[] {
  const day = dayOf(s.clock)
  const r = rng(seedOf(day, s.city, 'orders'))
  const c = cityOf(s.city)
  const pool = [...c.ores.map((o) => `ore-${o}`), 'herb-moonleaf', 'herb-sunroot', ...(c.index <= 2 ? ['mat-slime-gel', 'mat-rabbit-horn'] : [])]
  return Array.from({ length: 3 }, (_, i) => {
    const item = pick(r, pool)
    const qty = between(r, 5, 12)
    return { id: `${day}-${i}`, item, qty, reward: Math.round(itemDef(item).value * qty * ORDER_RATE), done: false }
  })
}

/** Làm mới đơn hàng khi sang ngày */
export function refreshOrders(s: GameState) {
  const day = dayOf(s.clock)
  if (s.orders.day !== day) s.orders = { day, list: dailyOrders(s) }
}

export function fulfillOrder(state: GameState, id: string): Result {
  const s = clone(state)
  refreshOrders(s)
  const o = s.orders.list.find((x) => x.id === id)
  if (!o || o.done) return fail('This order is no longer open')
  if (countOf(s.bag, o.item) < o.qty) return fail(`Need ${o.qty - countOf(s.bag, o.item)} more ${itemDef(o.item).name}`)
  removeQty(s.bag, o.item, o.qty)
  o.done = true
  s.gold += o.reward
  return { ok: true, state: s, msg: `Order delivered: +${o.reward} gold` }
}
