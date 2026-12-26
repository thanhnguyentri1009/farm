import { between, pick, rng, seedOf } from '../core/rng'
import { INN_PRICE, cityOf, fare } from '../data/cities'
import { RARITY, itemDef, type Tier } from '../data/items'
import { shopStock } from '../data/shops'
import { rollAffixes, rollRarity } from './crafting'
import { freshItem } from './economy'
import { addAll, sortSlots, takeAt } from './inventory'
import { MEALS, MEAL_MINUTES, itemValue, playerStats } from './stats'
import { DAY_START, MINUTES_PER_DAY, STORAGE_UPGRADES, clone, dayOf, fail, timeOfDay, type CityId, type GameState, type MarketOffer, type Result } from './state'

/*
 * Kho đồ, quán trọ, trạm xe, nhà ký gửi (đặc tả mục 8.7 – 8.10).
 */

// ─── Kho đồ ───

export function deposit(state: GameState, bagIndex: number, qty?: number): Result {
  const it = state.bag[bagIndex]
  if (!it) return fail('Pick an item')
  const s = clone(state)
  const moved = takeAt(s.bag, bagIndex, qty ?? it.qty)
  if (!moved) return fail('Invalid quantity')
  if (!addAll(s.storage, [moved])) return fail('Storage is full')
  return { ok: true, state: s }
}

export function withdraw(state: GameState, storeIndex: number, qty?: number): Result {
  const it = state.storage[storeIndex]
  if (!it) return fail('Pick an item')
  const s = clone(state)
  const moved = takeAt(s.storage, storeIndex, qty ?? it.qty)
  if (!moved) return fail('Invalid quantity')
  if (!addAll(s.bag, [moved])) return fail('Your bag is full')
  return { ok: true, state: s }
}

/** "Cất nguyên liệu": chuyển mọi nguyên liệu không khoá sang kho (dừng khi kho đầy) */
export function depositMaterials(state: GameState): Result {
  let s = state
  let n = 0
  state.bag.forEach((it, i) => {
    if (!it || it.locked || itemDef(it.id).kind !== 'material') return
    const r = deposit(s, i)
    if (r.ok) {
      s = r.state
      n++
    }
  })
  return n ? { ok: true, state: s, msg: `Stored ${n} stacks of materials` } : fail('No materials to store')
}

export function sortStorage(state: GameState, which: 'bag' | 'storage'): Result {
  const s = clone(state)
  s[which] = sortSlots(s[which])
  return { ok: true, state: s }
}

export const storageUpgradePrice = (s: GameState) => STORAGE_UPGRADES[(s.storage.length - 80) / 20] ?? null

export function upgradeStorage(state: GameState): Result {
  const price = storageUpgradePrice(state)
  if (price === null) return fail('Storage is already at its maximum size')
  if (price > state.gold) return fail(`Need ${price - state.gold} more gold`)
  const s = clone(state)
  s.gold -= price
  for (let i = 0; i < 20; i++) s.storage.push(null)
  return { ok: true, state: s, msg: 'Storage expanded by 20 slots' }
}

export function moveGold(state: GameState, amount: number, toStorage: boolean): Result {
  if (!Number.isInteger(amount) || amount <= 0) return fail('Enter an amount')
  if (toStorage ? amount > state.gold : amount > state.storageGold) return fail('Not enough gold')
  const s = clone(state)
  s.gold += toStorage ? -amount : amount
  s.storageGold += toStorage ? amount : -amount
  return { ok: true, state: s, msg: toStorage ? `Stored ${amount} gold` : `Took out ${amount} gold` }
}

// ─── Quán trọ ───

export const innPrice = (s: GameState) => INN_PRICE * cityOf(s.city).index
/** Đồng hồ lúc thức dậy: 6 giờ sáng hôm sau (hoặc hôm nay nếu chưa tới 6 giờ) */
export function wakeClock(clock: number) {
  const t = timeOfDay(clock)
  return clock - t + DAY_START + (t >= DAY_START ? MINUTES_PER_DAY : 0)
}

export function rest(state: GameState): Result<{ stable: boolean }> {
  const price = innPrice(state)
  const stable = state.gold < price
  const s = clone(state)
  if (!stable) s.gold -= price
  s.clock = wakeClock(s.clock)
  const st = playerStats(s)
  s.hp = stable ? Math.max(s.hp, Math.round(st.maxHp * 0.5)) : st.maxHp
  s.mp = stable ? Math.max(s.mp, Math.round(st.maxMp * 0.5)) : st.maxMp
  s.meal = null
  return { ok: true, state: s, msg: stable ? 'You slept in the stable for free and recovered half your strength.' : 'You wake up fully rested at 6:00.', data: { stable } }
}

export function eat(state: GameState, mealId: string): Result {
  const m = MEALS.find((x) => x.id === mealId)
  if (!m) return fail('Unknown dish')
  if (m.price > state.gold) return fail(`Need ${m.price - state.gold} more gold`)
  const s = clone(state)
  s.gold -= m.price
  s.meal = { id: m.id, until: s.clock + MEAL_MINUTES }
  return { ok: true, state: s, msg: `${m.name}: ${m.desc} for 10 minutes` }
}

// ─── Trạm xe ───

export const RANKS = ['F', 'E', 'D', 'C', 'B', 'A', 'S']

/** Lý do không đi được (rỗng = đi được) */
export function cannotTravel(s: GameState, to: CityId): string {
  const c = cityOf(to)
  if (to === s.city) return 'You are already here'
  if (!c.open) return 'Not open yet'
  if (s.guild.rank < c.rank) return `Requires guild rank ${RANKS[c.rank]}`
  const price = fare(s.city, to)
  if (price > s.gold) return `Need ${price - s.gold} more gold`
  return ''
}

export function travel(state: GameState, to: CityId): Result {
  const why = cannotTravel(state, to)
  if (why) return fail(why)
  const s = clone(state)
  s.gold -= fare(state.city, to)
  s.city = to
  s.clock += 60 * Math.abs(cityOf(to).index - cityOf(state.city).index)
  s.buyback = [] // "Mua lại" chỉ giữ tới khi rời thành phố
  return { ok: true, state: s, msg: `Arrived in ${cityOf(to).name}` }
}

/** Đi bộ vào một thành trên thế giới lớn: cùng điều kiện hạng như xe, không mất tiền / thời gian */
export function enterCity(state: GameState, to: CityId): Result {
  const c = cityOf(to)
  if (!c.open) return fail('Not open yet')
  if (state.guild.rank < c.rank) return fail(`${c.name} requires guild rank ${RANKS[c.rank]}`)
  if (to === state.city) return { ok: true, state, msg: c.name }
  const s = clone(state)
  s.city = to
  s.buyback = [] // "Mua lại" chỉ giữ tới khi rời thành phố
  return { ok: true, state: s, msg: `Arrived in ${c.name}` }
}

// ─── Nhà ký gửi (chợ mô phỏng bằng NPC) ───

export const CONSIGN_FEE = 0.08
export const CONSIGN_MAX = 5
export const CONSIGN_MIN_RATE = 0.7
/** Khả năng bán sau một ngày: 95% ở giá 70% → 50% ở giá 100% */
export const sellChance = (rate: number) => 0.95 - ((Math.min(1, Math.max(CONSIGN_MIN_RATE, rate)) - CONSIGN_MIN_RATE) / (1 - CONSIGN_MIN_RATE)) * 0.45

/** 20 món của ngày ở nhà ký gửi (sinh theo seed ngày + thành phố) */
export function marketOffers(s: Pick<GameState, 'clock' | 'city' | 'nextUid'>): MarketOffer[] {
  const day = dayOf(s.clock)
  const r = rng(seedOf(day, s.city, 'consign'))
  const c = cityOf(s.city)
  const pool = [...shopStock('smith', c), ...shopStock('armor', c), ...shopStock('magic', c).filter((id) => itemDef(id).kind === 'equipment')]
  const tiers: Tier[] = ['wood', 'copper', 'iron', 'silver', 'starsteel']
  return Array.from({ length: 20 }, (_, i) => {
    const id = pick(r, pool)
    const rarity = rollRarity(r, 'drop')
    const plus = r() < 0.25 ? between(r, 1, 3) : 0
    const item = { id, qty: 1, uid: 100000 + day * 100 + i, rarity, plus, affixes: rollAffixes(r, RARITY[rarity].affixes, tiers.indexOf(itemDef(id).tier!)) }
    return { item, price: Math.round(itemValue(item) * (1.05 + r() * 0.35) * (1 + plus * 0.1)) }
  })
}

/** Sang ngày: làm mới hàng ký gửi và chốt các món người chơi đăng đã quá một ngày */
export function refreshConsignment(s: GameState) {
  const day = dayOf(s.clock)
  if (s.market.day !== day) s.market = { day, offers: marketOffers(s) }
  for (const l of s.listings) {
    if (l.status !== 'selling' || s.clock < l.listedAt + MINUTES_PER_DAY) continue
    const rate = l.price / itemValue(l.item)
    l.status = rng(seedOf(l.item.uid ?? 0, l.listedAt, 'sale'))() < sellChance(rate) ? 'sold' : 'expired'
  }
}

export function buyOffer(state: GameState, i: number): Result {
  const s = clone(state)
  refreshConsignment(s)
  const o = s.market.offers[i]
  if (!o || o.sold) return fail('This item has already been sold')
  if (o.price > s.gold) return fail(`Need ${o.price - s.gold} more gold`)
  const item = freshItem(s, o.item.id, 1, { rarity: o.item.rarity, plus: o.item.plus, affixes: o.item.affixes })
  if (!addAll(s.bag, [item])) return fail('Your bag is full')
  s.gold -= o.price
  o.sold = true
  return { ok: true, state: s, msg: `Bought ${itemDef(o.item.id).name} for ${o.price} gold` }
}

export function listItem(state: GameState, bagIndex: number, rate: number): Result {
  const it = state.bag[bagIndex]
  if (!it) return fail('Choose an item to list')
  const d = itemDef(it.id)
  if (d.kind === 'quest' || d.bound || it.locked) return fail('This item cannot be listed')
  if (state.listings.filter((l) => l.status === 'selling').length >= CONSIGN_MAX) return fail(`You can list at most ${CONSIGN_MAX} items`)
  const r = Math.min(1, Math.max(CONSIGN_MIN_RATE, rate))
  const s = clone(state)
  const item = takeAt(s.bag, bagIndex, it.qty)!
  s.listings.push({ item, price: Math.round(itemValue(item) * item.qty * r), listedAt: s.clock, status: 'selling' })
  return { ok: true, state: s, msg: `Listed ${d.name}` }
}

/** "Nhận tất cả": tiền của món đã bán (trừ phí 8%) và món hết hạn quay về túi */
export function claimListings(state: GameState): Result {
  const s = clone(state)
  refreshConsignment(s)
  let gold = 0
  let back = 0
  const keep = []
  for (const l of s.listings) {
    if (l.status === 'sold') gold += Math.round(l.price * (1 - CONSIGN_FEE))
    else if (l.status === 'expired' && addAll(s.bag, [l.item])) back++
    else {
      keep.push(l)
      continue
    }
  }
  if (gold === 0 && back === 0) return fail('Nothing to collect yet')
  s.listings = keep
  s.gold += gold
  return { ok: true, state: s, msg: `Collected ${gold} gold${back ? ` and ${back} unsold item${back > 1 ? 's' : ''}` : ''}` }
}

export function cancelListing(state: GameState, i: number): Result {
  const l = state.listings[i]
  if (!l || l.status !== 'selling') return fail('This listing cannot be cancelled')
  const s = clone(state)
  if (!addAll(s.bag, [l.item])) return fail('Your bag is full')
  s.listings.splice(i, 1)
  return { ok: true, state: s, msg: 'Listing cancelled' }
}

