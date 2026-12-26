import { describe, expect, it } from 'vitest'
import { loadGame } from '../core/save'
import { CLASSES, type ClassId } from '../data/classes'
import { DUNGEONS, dungeonOf, floorOf, relicOf, validateDungeons } from '../data/dungeons'
import { AFFIX_IDS, affixesClash, rollEliteAffixes } from '../data/dungeons/affixes'
import { MID_BOSS, roleStats, statsAt, xpFactor } from '../data/dungeons/rules'
import { ITEMS, itemDef } from '../data/items'
import { rng } from '../core/rng'
import { onDeath } from '../systems/combat'
import { cannotSell, sellPrice } from '../systems/economy'
import { cannotUpgrade, upgrade, upgradeChance } from '../systems/crafting'
import { equip } from '../systems/character'
import { countOf } from '../systems/inventory'
import { playerStats } from '../systems/stats'
import { SAVE_VERSION, newGame, type GameState } from '../systems/state'
import { buildClaim, chestView, claimChest, grantXp, takeGifts, type ChestStore, type ClaimRequest } from '../systems/dungeons/chestService'
import { PITY_MAX, rollDungeonLoot } from '../systems/dungeons/loot'
import { bossWait, completeFloor, conquered, dungeonLock, floorLock, floorStatus, levelRisk, suggestedFloor, touchProgress } from '../systems/dungeons/progress'

const store = (g: GameState) => {
  const box = { game: g, saved: JSON.stringify(g), writes: 0, fail: false }
  const io: ChestStore = {
    read: () => box.game,
    write: (n) => {
      if (box.fail) throw new Error('disk full')
      box.saved = JSON.stringify(n)
      box.game = n
      box.writes++
    },
  }
  return { box, io }
}
const req = (dungeon: ClaimRequest['dungeon'], floor: number, o: Partial<ClaimRequest> = {}): ClaimRequest => ({ dungeon, floor, choices: floor === 5 ? { gear: [0], gem: [1] } : {}, completedThisRun: [floor], ...o })
const total = (g: GameState) => [...g.bag, ...g.storage, ...g.dungeon.giftBox].reduce((n, x) => n + (x?.qty ?? 0), 0)

describe('dungeon data', () => {
  it('ten dungeons of ten floors pass validation', () => {
    expect(DUNGEONS.length).toBe(10)
    expect(validateDungeons(new Set(Object.keys(ITEMS)))).toEqual([])
  })
  it('chest gold adds up to the totals in the spec', () => {
    expect(DUNGEONS.map((d) => d.floors.reduce((n, f) => n + f.chest.gold, 0))).toEqual([1220, 1840, 3100, 4195, 5580, 7015, 9050, 10795, 13860, 16005])
  })
  it('monster stats follow the level formula and role multipliers', () => {
    expect(statsAt(1)).toEqual({ hp: 40, atk: 7, def: 1, xp: 10 })
    expect(statsAt(16)).toEqual({ hp: 498, atk: 57, def: 21, xp: 114 })
    expect(statsAt(30)).toEqual({ hp: 1393, atk: 127, def: 50, xp: 279 })
    expect(roleStats('tank', 5)).toEqual({ hp: 179, atk: 17, def: 9, xp: 42 })
    expect(roleStats('assassin', 2)).toEqual({ hp: 38, atk: 13, def: 1, xp: 17 })
    // trùm giữa tính từ công thức khớp số ghi trong bảng
    for (const d of DUNGEONS) {
      const m = d.midBoss
      const s = statsAt(m.level, MID_BOSS)
      for (const k of ['hp', 'atk', 'def', 'xp'] as const) expect(Math.abs(s[k] - m[k]), `${m.id} ${k}`).toBeLessThanOrEqual(1)
    }
  })
  it('XP shrinks only from 6 levels above the monster', () => {
    expect(xpFactor(10, 5)).toBe(1)
    expect(xpFactor(11, 5)).toBeCloseTo(0.85)
    expect(xpFactor(30, 5)).toBe(0.1)
  })
  it('elite traits never roll a banned pair', () => {
    const r = rng(3)
    for (let i = 0; i < 500; i++) {
      const [a, b] = rollEliteAffixes(r, 2)
      expect(affixesClash(a, b)).toBe(false)
      expect(AFFIX_IDS).toContain(a)
    }
  })
})

describe('chests', () => {
  it('all 100 chests can be claimed exactly once', async () => {
    const { box, io } = store(newGame('mage', 'Chest'))
    let gold = box.game.gold
    for (const d of DUNGEONS)
      for (const f of d.floors) {
        expect((await claimChest(io, req(d.id, f.floor, { completedThisRun: [] }))).ok).toBe(false)
        const r = await claimChest(io, req(d.id, f.floor))
        expect(r.ok, `${d.id} ${f.floor}`).toBe(true)
        gold += r.ok ? r.data.gold : 0
        const before = JSON.stringify(box.game)
        expect((await claimChest(io, req(d.id, f.floor))).ok).toBe(false)
        expect(JSON.stringify(box.game)).toBe(before)
      }
    expect(box.game.gold).toBe(gold)
    expect(DUNGEONS.every((d) => conquered(box.game, d.id))).toBe(true)
    // đủ 10 bảo vật, vũ khí đúng class
    const all = [...box.game.bag, ...box.game.storage, ...box.game.dungeon.giftBox]
    for (const d of DUNGEONS) expect(all.some((x) => x?.id === d.relicId)).toBe(true)
    for (const x of all) if (x?.rarity === 'epic') expect(itemDef(x.id).weapon).toBe('staff')
  })
  it('pressing claim 20 times at once gives the reward once', async () => {
    const { box, io } = store(newGame())
    let release = () => {}
    const gate = new Promise<void>((r) => (release = r))
    const slow: ChestStore = { read: io.read, write: async (n) => { await gate; await io.write(n) } }
    const all = Array.from({ length: 20 }, () => claimChest(slow, req('slime_cave', 1)))
    release()
    const got = (await Promise.all(all)).filter((r) => r.ok)
    expect(got.length).toBe(1)
    expect(countOf(box.game.bag, 'pot-hp-s')).toBe(3 + 3)
    expect(box.writes).toBe(1)
  })
  it('a failed save keeps the old state and the chest stays claimable', async () => {
    const { box, io } = store(newGame())
    const before = JSON.stringify(box.game)
    box.fail = true
    const r = await claimChest(io, req('slime_cave', 1))
    expect(r).toMatchObject({ ok: false, retry: true })
    expect(JSON.stringify(box.game)).toBe(before)
    expect(box.saved).toBe(before)
    box.fail = false
    expect((await claimChest(io, req('slime_cave', 1))).ok).toBe(true)
  })
  it('reloading before or after the save never loses or doubles the reward', async () => {
    const { box, io } = store(newGame())
    const fresh = loadGame(JSON.parse(box.saved))
    expect(fresh.ok && buildClaim(fresh.state, req('slime_cave', 6)).ok).toBe(true)
    await claimChest(io, req('slime_cave', 6))
    const again = loadGame(JSON.parse(box.saved))
    if (!again.ok) throw new Error(again.error)
    expect(countOf(again.state.bag, 'ingot-copper')).toBe(4)
    expect(buildClaim(again.state, req('slime_cave', 6)).ok).toBe(false)
  })
  it('a full bag overflows to storage, then to the guild gift box, losing nothing', async () => {
    const g = newGame()
    const junk = (i: number) => ({ id: 'eq-wood-bow', qty: 1, uid: 500 + i, rarity: 'common' as const, plus: 0, affixes: [] })
    g.bag = g.bag.map((_, i) => junk(i))
    g.storage = g.storage.map((x, i) => (i < 2 ? x : junk(100 + i)))
    const n = total(g)
    const { box, io } = store(g)
    const r = await claimChest(io, req('slime_cave', 4))
    if (!r.ok) throw new Error(r.reason)
    expect(r.data.placed.map((p) => p.where)).toEqual(['storage', 'storage', 'gift'])
    expect(total(box.game)).toBe(n + 1 + 2 + 2)
    const s = structuredClone(box.game)
    expect(takeGifts(s)).toBe(0)
    s.bag[0] = null
    expect(takeGifts(s)).toBe(1)
    expect(s.dungeon.giftBox).toEqual([])
  })
  it('choices must be made, and are rejected when invalid', async () => {
    const { box, io } = store(newGame())
    for (const c of [{}, { gear: [0] }, { gear: [0, 1], gem: [0] }, { gear: [9], gem: [0] }, { gear: [0], gem: [-1] }]) expect((await claimChest(io, req('slime_cave', 5, { choices: c }))).ok).toBe(false)
    expect(box.writes).toBe(0)
    expect((await claimChest(io, req('slime_cave', 5, { choices: { gear: [2], gem: [4] } }))).ok).toBe(true)
    expect(countOf(box.game.bag, 'eq-copper-head')).toBe(1)
    expect(countOf(box.game.bag, 'gem-amethyst-s')).toBe(1)
  })
  it('rewards are fixed per character, and characters own separate chests', async () => {
    for (const id of Object.keys(CLASSES) as ClassId[]) {
      const g = newGame(id, 'A')
      expect(chestView(g, 'slime_cave', 10)).toEqual(chestView({ ...g, clock: g.clock + 9999, gold: 1 }, 'slime_cave', 10))
      expect(cannotSell({ id: 'relic-slime-drop', qty: 1 })).not.toBe('')
    }
    const a = store(newGame('warrior', 'A'))
    const b = store(newGame('warrior', 'B'))
    await claimChest(a.io, req('slime_cave', 9))
    expect((await claimChest(b.io, req('slime_cave', 9))).ok).toBe(true)
  })
  it('dying never touches chest items, and only takes run materials', async () => {
    const { box, io } = store(newGame())
    await claimChest(io, req('slime_cave', 2))
    const g = structuredClone(box.game)
    const bag = JSON.stringify(g.bag)
    onDeath(g, {})
    expect(JSON.stringify(g.bag)).toBe(bag)
  })
  it('surplus XP at the level cap becomes gold 10 to 1', () => {
    const g = newGame()
    g.level = 30
    const gold = g.gold
    expect(grantXp(g, 433)).toEqual({ levels: 0, gold: 43 })
    expect(g.gold).toBe(gold + 43)
    const h = newGame()
    expect(grantXp(h, 100).gold).toBe(0)
    expect(h.level).toBe(2)
  })
})

describe('unlocks', () => {
  it('floors open one by one, B opens after floor 5 of A, the last abyss floor needs rank S', () => {
    const g = newGame()
    expect(floorLock(g, 'slime_cave', 1)).toBe('')
    expect(floorLock(g, 'slime_cave', 2)).toMatch(/floor 1/)
    for (let f = 1; f <= 5; f++) completeFloor(g, 'slime_cave', f, 100)
    expect(floorLock(g, 'slime_cave', 6)).toBe('')
    expect(suggestedFloor(g, 'slime_cave')).toBe(6)
    expect(g.guild.trials).toContain('grotto-1')
    const h = newGame()
    h.guild.rank = 5
    const B = dungeonOf('rotwood_hollow')
    const X = dungeonOf('dragonfire_abyss')
    const T = dungeonOf('ash_temple')
    const was = [B.open, X.open, T.open]
    B.open = X.open = T.open = true
    expect(dungeonLock(h, 'rotwood_hollow')).toMatch(/floor 5/)
    expect(dungeonLock(g, 'rotwood_hollow')).toBe('')
    completeFloor(h, 'ash_temple', 5, 1)
    completeFloor(h, 'dragonfire_abyss', 9, 1)
    expect(floorLock(h, 'dragonfire_abyss', 10)).toMatch(/rank S/)
    h.guild.rank = 6
    expect(floorLock(h, 'dragonfire_abyss', 10)).toBe('')
    ;[B.open, X.open, T.open] = was
  })
  it('the final boss returns after one game day, but at once while its chest is unclaimed', () => {
    const g = newGame()
    for (let f = 1; f <= 10; f++) completeFloor(g, 'slime_cave', f, 60)
    expect(bossWait(g, 'slime_cave')).toBe(0)
    touchProgress(g, 'slime_cave').claimed.push(10)
    expect(floorStatus(g, 'slime_cave', 10)).toBe('boss-wait')
    const wait = bossWait(g, 'slime_cave')
    g.clock += wait
    expect(bossWait(g, 'slime_cave')).toBe(0)
    expect(floorStatus(g, 'slime_cave', 10)).toBe('claimed')
  })
  it('warns from 3 levels below and asks from 5', () => {
    expect([levelRisk(5, 7), levelRisk(4, 7), levelRisk(2, 7)]).toEqual([0, 1, 2])
  })
})

describe('farming drops', () => {
  it('20 plain drops guarantee the next one is at least Rare, then the counter resets', () => {
    const g = newGame()
    let sure = 0
    for (let i = 0; i < 4000; i++) {
      const before = g.dungeon.pity
      const it = rollDungeonLoot(g, i, { mat: 'mat-slime-gel', level: 5, kind: 'normal', difficulty: 'normal' }).items.find((x) => x.rarity)
      if (!it) continue
      const high = ['rare', 'epic', 'legendary'].includes(it.rarity!)
      if (before >= PITY_MAX) {
        sure++
        expect(high).toBe(true)
      }
      expect(g.dungeon.pity).toBe(high ? 0 : before + 1)
    }
    expect(sure).toBeGreaterThan(3)
  })
  it('hard mode raises gold but not item rates, and tiers follow the monster level', () => {
    const roll = (difficulty: 'normal' | 'hard', level: number) => {
      const g = newGame()
      let gold = 0
      let items = 0
      const tiers = new Set<string>()
      for (let i = 0; i < 3000; i++) {
        const l = rollDungeonLoot(g, i, { mat: 'mat-slime-gel', level, kind: 'elite', difficulty })
        gold += l.gold
        items += l.items.length
        for (const x of l.items) if (itemDef(x.id).tier) tiers.add(itemDef(x.id).tier!)
      }
      return { gold, items, tiers: [...tiers] }
    }
    const n = roll('normal', 10)
    const h = roll('hard', 10)
    expect(h.gold / n.gold).toBeCloseTo(1.35, 1)
    expect(h.items).toBe(n.items)
    expect(n.tiers).toEqual(['iron'])
    expect(roll('normal', 5).tiers).toEqual(['copper'])
    expect(roll('normal', 25).tiers).toEqual(['starsteel'])
  })
})

describe('relics, lucky stones and old saves', () => {
  it('a relic goes in its own slot and cannot be sold, upgraded or socketed', () => {
    const g = newGame()
    g.bag[5] = { id: 'relic-dragon-scale', qty: 1, uid: 77, rarity: 'legendary', plus: 0, affixes: [] }
    const hp = playerStats(g).maxHp
    const r = equip(g, 5)
    if (!r.ok) throw new Error(r.reason)
    expect(r.state.equip.relic?.id).toBe('relic-dragon-scale')
    expect(playerStats(r.state).maxHp).toBe(Math.round(hp * 1.1))
    expect(cannotUpgrade(r.state, r.state.equip.relic)).not.toBe('')
    expect(sellPrice(g, g.bag[5]!)).toBe(0)
    expect(relicOf('relic-slime-drop')?.effect.type).toBe('ward')
  })
  it('a lucky stone adds 10 points, is used up, and never passes 100%', () => {
    const g = newGame()
    const it = { id: 'eq-copper-sword', qty: 1, uid: 9, rarity: 'common' as const, plus: 5, affixes: [] }
    g.equip.weapon = it
    g.gold = 9999
    g.bag[6] = { id: 'ingot-copper', qty: 5 }
    expect(upgrade(g, { equip: 'weapon' }, true).ok).toBe(false)
    g.bag[7] = { id: 'lucky-stone', qty: 2 }
    expect(upgradeChance(g, it, true) - upgradeChance(g, it, false)).toBe(10)
    expect(upgradeChance(g, { ...it, plus: 3 }, true)).toBe(100)
    const r = upgrade(g, { equip: 'weapon' }, true)
    if (!r.ok) throw new Error(r.reason)
    expect(countOf(r.state.bag, 'lucky-stone')).toBe(1)
  })
  it('version 2 saves keep everything and carry over cleared grotto floors', () => {
    const g = newGame('archer', 'Old') as unknown as Record<string, unknown>
    const { dungeon: _d, title: _t, camps: _c, ...rest } = g
    const eq = { ...(rest.equip as Record<string, unknown>) }
    delete eq.relic
    const old = { ...rest, version: 2, equip: eq, dungeons: { deerbrook: { cleared: 2, waypoints: [], bossDay: 0 }, timberhold: { cleared: 4, waypoints: [3], bossDay: 2 } } }
    const r = loadGame(JSON.parse(JSON.stringify(old)))
    if (!r.ok) throw new Error(r.error)
    expect(r.state.version).toBe(SAVE_VERSION)
    expect(r.state.dungeon.progress.slime_cave).toMatchObject({ completed: [1, 2], claimed: [] })
    expect(r.state.dungeons.timberhold.waypoints).toEqual([3])
    expect(r.state.bag).toEqual(g.bag)
    expect(r.state.equip.relic).toBeNull()
    expect(floorStatus(r.state, 'slime_cave', 2)).toBe('chest')
    // tải lại lần nữa không đổi gì
    const again = loadGame(JSON.parse(JSON.stringify(r.state)))
    expect(again.ok && again.state).toEqual(r.state)
  })
  it('the last floor names its boss level', () => expect(floorOf('slime_cave', 10).level).toBe(6))
})
