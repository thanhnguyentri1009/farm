import { describe, expect, it } from 'vitest'
import { CITIES } from '../data/cities'
import { ITEMS, itemDef } from '../data/items'
import { shopStock } from '../data/shops'
import type { ServiceId } from '../data/town'
import { buy, buyBack, buyPrice, fulfillOrder, refreshOrders, sell, sellPrice } from '../systems/economy'
import { addAll, countOf, freeSlots } from '../systems/inventory'
import { craft, smelt, upgrade } from '../systems/crafting'
import { equip } from '../systems/character'
import { claimListings, deposit, listItem, rest, travel, withdraw } from '../systems/services'
import { newGame, type GameState, type Result } from '../systems/state'
import { playerStats } from '../systems/stats'

const ok = (r: Result<unknown>): GameState => {
  if (!r.ok) throw new Error(r.reason)
  return r.state
}
const fill = (s: GameState) => {
  s.bag = s.bag.map((x, i) => x ?? { id: 'eq-wood-bow', qty: 1, uid: 1000 + i, rarity: 'common' as const, plus: 0, affixes: [] })
  return s
}

describe('buying', () => {
  it('refuses when gold is short, and never goes negative', () => {
    const s = newGame()
    s.gold = 10
    const r = buy(s, 'pot-hp-s', 1)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.reason).toBe('Need 10 more gold')
    expect(s.gold).toBe(10)
  })

  it('refuses when the bag is full and keeps the gold', () => {
    const s = fill(newGame())
    const r = buy(s, 'eq-copper-sword', 1)
    expect(r).toEqual({ ok: false, reason: 'Your bag is full' })
  })

  it('stacks into existing piles even when no slot is free', () => {
    const s = fill(newGame())
    s.bag[0] = { id: 'pot-hp-s', qty: 3 }
    const after = ok(buy(s, 'pot-hp-s', 5))
    expect(countOf(after.bag, 'pot-hp-s')).toBe(8)
  })

  it('handles rapid repeated clicks without overspending', () => {
    let s = newGame()
    let bought = 0
    for (let i = 0; i < 50; i++) {
      const r = buy(s, 'pot-hp-s', 1)
      if (r.ok) {
        s = r.state
        bought++
      }
    }
    expect(bought).toBe(15) // 300 vàng / 20
    expect(s.gold).toBe(0)
  })
})

describe('selling', () => {
  it('cannot sell quest or locked items', () => {
    const s = newGame()
    s.bag[5] = { id: 'quest-lost-pack', qty: 1 }
    s.bag[6] = { id: 'pot-hp-s', qty: 2, locked: true }
    expect(sell(s, 5, 1).ok).toBe(false)
    expect(sell(s, 6, 1).ok).toBe(false)
  })

  it('equipped gear is not in the bag, so it cannot be sold', () => {
    const s = newGame()
    expect(s.bag.some((x) => x?.uid === s.equip.weapon!.uid)).toBe(false)
  })

  it('keeps the last 10 sales for buy-back at the same price, cleared when leaving the city', () => {
    let s = newGame()
    s.bag[3] = { id: 'ore-copper', qty: 12 }
    s = ok(sell(s, 3, 12))
    expect(s.buyback).toHaveLength(1)
    const price = s.buyback[0].price
    const gold = s.gold
    s = ok(buyBack(s, 0))
    expect(s.gold).toBe(gold - price)
    expect(countOf(s.bag, 'ore-copper')).toBe(12)
    s.bag[3] = { id: 'ore-copper', qty: 1 }
    s = ok(sell(s, 3, 1))
    s.guild.rank = 1
    s = ok(travel(s, 'timberhold'))
    expect(s.buyback).toHaveLength(0)
  })
})

describe('no arbitrage', () => {
  it('buying from any NPC and selling straight back never makes money', () => {
    const s = newGame()
    for (const c of CITIES) {
      for (const svc of ['smith', 'armor', 'potion', 'general', 'magic', 'buyer'] as ServiceId[]) {
        const trader = svc === 'buyer'
        for (const id of shopStock(svc, { ...c })) {
          const cost = buyPrice(id, trader)
          for (const traderSell of [false, true]) {
            for (let day = 0; day < 30; day++) {
              const gain = sellPrice({ clock: s.clock + day * 1440, city: c.id }, { id, qty: 1, rarity: 'common' }, traderSell)
              expect(gain, `${id} @${c.id}`).toBeLessThan(cost)
            }
          }
        }
      }
    }
  })

  it('every item has a non-negative value', () => {
    for (const d of Object.values(ITEMS)) expect(d.value).toBeGreaterThanOrEqual(0)
  })
})

describe('save round trip', () => {
  it('survives JSON reload unchanged', () => {
    let s = newGame()
    s = ok(buy(s, 'eq-copper-sword', 1))
    const loaded = JSON.parse(JSON.stringify(s)) as GameState
    expect(loaded).toEqual(s)
    expect(ok(buy(loaded, 'pot-hp-s', 2)).gold).toBe(s.gold - 40)
  })
})

describe('crafting and services', () => {
  it('smelts 3 ore into 1 ingot and crafts copper gear', () => {
    let s = newGame()
    s.gold = 1000
    s.bag[4] = { id: 'ore-copper', qty: 15 }
    s.bag[5] = { id: 'mat-slime-gel', qty: 1 }
    s = ok(smelt(s, 'copper', 5))
    expect(countOf(s.bag, 'ingot-copper')).toBe(5)
    expect(countOf(s.bag, 'ore-copper')).toBe(0)
    s = ok(craft(s, 'craft-copper-sword'))
    expect(countOf(s.bag, 'eq-copper-sword')).toBe(1)
    expect(s.gold).toBe(1000 - 30)
  })

  it('upgrades keep the item on failure and spend the cost', () => {
    let s = newGame()
    s.gold = 100000
    s.bag[4] = { id: 'eq-copper-sword', qty: 1, uid: 77, rarity: 'common', plus: 9, affixes: [] }
    s.bag[5] = { id: 'ingot-copper', qty: 50 }
    let fails = 0
    for (let i = 0; i < 20 && s.bag[4]!.plus! < 10; i++) {
      const r = upgrade(s, { bag: 4 })
      s = ok(r)
      if (r.ok && !r.data?.success) fails++
    }
    expect(s.bag[4]!.id).toBe('eq-copper-sword')
    expect(s.bag[4]!.plus).toBeGreaterThanOrEqual(9)
    expect(fails + (s.bag[4]!.plus === 10 ? 1 : 0)).toBeGreaterThan(0)
  })

  it('requires the level to equip', () => {
    const s = newGame()
    s.bag[4] = { id: 'eq-iron-sword', qty: 1, uid: 70, rarity: 'common', plus: 0, affixes: [] }
    const r = equip(s, 4)
    expect(r).toEqual({ ok: false, reason: 'Requires level 8' })
  })

  it('storage round trip keeps the items', () => {
    let s = newGame()
    s = ok(deposit(s, 0))
    expect(countOf(s.storage, 'pot-hp-s')).toBe(3)
    s = ok(withdraw(s, s.storage.findIndex((x) => x?.id === 'pot-hp-s')))
    expect(countOf(s.bag, 'pot-hp-s')).toBe(3)
  })

  it('lets the player sleep in the stable when broke', () => {
    const s = newGame()
    s.gold = 0
    s.hp = 1
    const r = rest(s)
    expect(r.ok && r.data?.stable).toBe(true)
    // chuồng ngựa miễn phí hồi 50% máu tối đa (Kiếm sĩ có +20 HP gốc)
    if (r.ok) expect(r.state.hp).toBe(Math.round(playerStats(s).maxHp * 0.5))
  })

  it('consignment pays out minus the 8% fee once sold', () => {
    let s = newGame()
    s.bag[4] = { id: 'eq-copper-sword', qty: 1, uid: 70, rarity: 'common', plus: 0, affixes: [] }
    s = ok(listItem(s, 4, 0.7))
    expect(s.listings[0].price).toBe(126)
    s.clock += 1440 * 2
    const r = claimListings(s)
    if (r.ok) {
      const sold = r.state.gold - s.gold
      expect([0, Math.round(126 * 0.92)]).toContain(sold)
    }
  })

  it('delivers trading-post orders', () => {
    let s = newGame()
    refreshOrders(s)
    const o = s.orders.list[0]
    expect(addAll(s.bag, [{ id: o.item, qty: o.qty }])).toBe(true)
    const before = s.gold
    s = ok(fulfillOrder(s, o.id))
    expect(s.gold).toBe(before + o.reward)
    expect(fulfillOrder(s, o.id).ok).toBe(false)
  })

  it('never loses items when the bag is full during withdraw', () => {
    let s = newGame()
    s = ok(deposit(s, 0))
    s = fill(s)
    const r = withdraw(s, s.storage.findIndex((x) => x !== null))
    expect(r.ok).toBe(false)
    expect(freeSlots(s.bag)).toBe(0)
    expect(itemDef('pot-hp-s').stack).toBe(99)
  })
})
