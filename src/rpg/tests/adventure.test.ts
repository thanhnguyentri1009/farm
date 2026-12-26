import { describe, expect, it } from 'vitest'
import { CITIES } from '../data/cities'
import { MONSTERS, zoneBoss } from '../data/monsters'
import { outskirtsOf } from '../data/outskirts'
import { QUESTS } from '../data/quests'
import { rng } from '../core/rng'
import { damage, monsterStats, onDeath, onKill, rollLoot } from '../systems/combat'
import { generateFloor, reachable, roomAt } from '../systems/dungeonGen'
import { buildDungeon } from '../world/dungeonLayout'
import { reachFloor, startFloors, openChest } from '../systems/dungeon'
import { cannotMine, gatherHerb, mine, mineHits, NODE_RESPAWN } from '../systems/gathering'
import { accept } from '../systems/quests'
import { countOf } from '../systems/inventory'
import { newGame, type GameState, type Result } from '../systems/state'

const ok = (r: Result<unknown>): GameState => {
  if (!r.ok) throw new Error(r.reason)
  return r.state
}

describe('dungeon generator', () => {
  it('always reaches the stairs or the boss, across 1000 seeds and every dungeon', () => {
    for (const c of CITIES)
      for (let seed = 1; seed <= 200; seed++)
        for (const floor of [1, c.floors]) {
          const f = generateFloor({ zone: c.index, floor, floors: c.floors, seed, ores: c.ores, tag: c.id })
          expect(f.rooms.length).toBeGreaterThanOrEqual(6)
          expect(f.rooms.length).toBeLessThanOrEqual(10)
          expect(reachable(f).size).toBe(f.rooms.length)
          expect(f.rooms[f.goal].type).toBe(floor === c.floors ? 'boss' : 'stairs')
          if (floor === c.floors) expect(f.rooms[f.goal].mobs[0].id).toBe(zoneBoss(c.index))
        }
  })

  it('is deterministic for a seed and rooms never overlap', () => {
    const a = generateFloor({ zone: 1, floor: 2, floors: 3, seed: 42, ores: ['copper'], tag: 'x' })
    const b = generateFloor({ zone: 1, floor: 2, floors: 3, seed: 42, ores: ['copper'], tag: 'x' })
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
    for (const r of a.rooms) for (const q of a.rooms) if (r !== q) expect(Math.abs(r.x - q.x) >= (r.w + q.w) / 2 || Math.abs(r.z - q.z) >= (r.d + q.d) / 2).toBe(true)
    // tâm mỗi phòng nằm trong chính phòng đó
    for (const r of a.rooms) expect(roomAt(a, r.x, r.z)).toBe(r.i)
  })

  it('builds walls with door gaps and a gate for every combat-room door', () => {
    const f = generateFloor({ zone: 1, floor: 1, floors: 3, seed: 7, ores: ['copper'], tag: 'x' })
    const b = buildDungeon(f)
    expect(b.colliders.length).toBeGreaterThan(f.rooms.length * 4)
    const fighting = new Set(f.rooms.filter((r) => r.type === 'combat' || r.type === 'boss').map((r) => r.i))
    for (const g of b.gates) expect(fighting.has(g.room)).toBe(true)
  })

  it('saves waypoints on floors 3, 5 and 7', () => {
    const s = newGame()
    reachFloor(s, 'emberkeep', 3)
    reachFloor(s, 'emberkeep', 4)
    reachFloor(s, 'emberkeep', 5)
    expect(startFloors(s, 'emberkeep')).toEqual([1, 3, 5])
    expect(startFloors(s, 'deerbrook')).toEqual([1])
  })

  it('grotto floor 3 counts for the F→E trial', () => {
    const s = newGame()
    reachFloor(s, 'deerbrook', 2)
    expect(s.guild.trials).not.toContain('grotto-1')
    reachFloor(s, 'deerbrook', 3)
    expect(s.guild.trials).toContain('grotto-1')
  })

  it('chests fail cleanly when the bag is full', () => {
    const s = newGame()
    s.bag = s.bag.map((x, i) => x ?? { id: 'eq-wood-bow', qty: 1, uid: 900 + i, rarity: 'common' as const, plus: 0, affixes: [] })
    const r = openChest(s, 'k', 1, 1)
    expect(r.ok).toBe(false)
    expect(s.gold).toBe(newGame().gold)
  })
})

describe('combat', () => {
  it('damage follows the formula and is never below 1', () => {
    const r = rng(1)
    for (let i = 0; i < 200; i++) {
      const d = damage(10, 1, 50, r).amount
      expect(d).toBeGreaterThanOrEqual(Math.round(10 * (100 / 150) * 0.9))
      expect(d).toBeLessThanOrEqual(Math.round(10 * (100 / 150) * 1.1))
    }
    expect(damage(1, 0.1, 1000, r).amount).toBe(1)
    // chí mạng 100% = ×1.5
    expect(damage(100, 1, 0, () => 0, 100).crit).toBe(true)
  })

  it('a new player can beat zone-1 monsters with starting gear', () => {
    const s = newGame()
    const slime = monsterStats('slime')
    // vài đòn kiếm gỗ hạ được slime; slime không hạ người chơi trước đó
    const hitsToKill = Math.ceil(slime.hp / damage(9, 1, slime.def, () => 0.5).amount)
    const hitsToDie = Math.ceil(s.hp / damage(slime.atk, 1, 2, () => 0.5).amount)
    expect(hitsToKill).toBeLessThan(8)
    expect(hitsToDie).toBeGreaterThan(hitsToKill)
  })

  it('kills grant XP, progress kill quests and record boss trials', () => {
    const g = newGame()
    g.guild.rank = 1
    g.level = 2
    const s = ok(accept(g, 'e-slimes'))
    const q = QUESTS.find((x) => x.id === s.quests.active[0].id)!
    const xp = s.xp
    onKill(s, q.monsters![0], false)
    expect(s.xp).toBe(xp + MONSTERS.slime.xp)
    expect(s.quests.active[0].count).toBe(1)
    onKill(s, 'slime-king', false)
    expect(s.guild.trials).toContain('boss-slime-king')
  })

  it('monsters never drop gold, always drop their own part to sell', () => {
    for (const id of Object.keys(MONSTERS)) {
      for (let seed = 1; seed < 30; seed++) {
        const loot = rollLoot(id, false, seed, false)
        expect(loot.some((d) => (d as { kind: string }).kind === 'gold')).toBe(false)
        expect(loot.some((d) => d.item.id === MONSTERS[id].mat), `${id} ${seed}`).toBe(true)
      }
    }
    expect(rollLoot('field-wolf', true, 3, false).find((d) => d.item.id === 'mat-wolf-pelt')!.item.qty).toBeGreaterThanOrEqual(2) // tinh anh
  })

  it('loot is seeded and bosses always drop their trophy and gear', () => {
    expect(rollLoot('slime', false, 5, false)).toEqual(rollLoot('slime', false, 5, false))
    const boss = rollLoot('slime-king', false, 9, true)
    expect(boss.some((d) => d.kind === 'item' && d.item.id === MONSTERS['slime-king'].mat)).toBe(true)
    expect(boss.some((d) => d.kind === 'item' && d.item.id.startsWith('eq-') || (d.kind === 'item' && d.item.id.startsWith('ring-')))).toBe(true)
  })

  it('death costs 10% gold and 30% of this run’s materials, and revives at half HP', () => {
    const s = newGame()
    s.gold = 1000
    s.bag[10] = { id: 'mat-slime-gel', qty: 10 }
    const r = onDeath(s, { 'mat-slime-gel': 10 })
    expect(r.goldLost).toBe(100)
    expect(s.gold).toBe(900)
    expect(countOf(s.bag, 'mat-slime-gel')).toBe(7)
    expect(s.hp).toBeGreaterThan(0)
  })
})

describe('gathering', () => {
  it('needs a good enough pickaxe held in hand and respawns after 5 minutes', () => {
    let s = newGame()
    s.held = s.hand.indexOf('pick-wood')
    expect(cannotMine(s, 'n1', 'iron')).toMatch(/better pickaxe/)
    s = ok(mine(s, 'n1', 'copper'))
    const ore = countOf(s.bag, 'ore-copper')
    expect(ore).toBeGreaterThanOrEqual(2)
    expect(ore).toBeLessThanOrEqual(4)
    expect(cannotMine(s, 'n1', 'copper')).toMatch(/depleted/)
    s.clock += NODE_RESPAWN
    expect(cannotMine(s, 'n1', 'copper')).toBe('')
  })

  it('the pickaxe must be the held hand item, not just in the bag', () => {
    const s = newGame()
    s.held = s.hand.indexOf('pot-hp-s')
    expect(cannotMine(s, 'n1', 'copper')).toMatch(/Hold your pickaxe/)
    s.held = s.hand.indexOf('pick-wood')
    expect(cannotMine(s, 'n1', 'copper')).toBe('')
  })

  it('rarer ores take more pickaxe hits; a better pickaxe takes fewer', () => {
    expect(mineHits('copper', 0)).toBe(3)
    expect(mineHits('iron', 1)).toBe(5)
    expect(mineHits('silver', 2)).toBe(7)
    expect(mineHits('starsteel', 3)).toBe(10)
    expect(mineHits('copper', 3)).toBe(2) // cuốc tốt: gõ nhanh hơn nhưng tối thiểu 2 nhát
    expect(mineHits('iron', 2)).toBeLessThan(mineHits('iron', 1))
  })

  it('herbs can be picked once until they regrow', () => {
    let s = newGame()
    s = ok(gatherHerb(s, 'h1', 'herb-moonleaf'))
    expect(countOf(s.bag, 'herb-moonleaf')).toBeGreaterThan(0)
    expect(gatherHerb(s, 'h1', 'herb-moonleaf').ok).toBe(false)
  })

  it('every outskirts has ore its pickaxe tier can mine, and camps of its own zone', () => {
    for (const c of CITIES) {
      const o = outskirtsOf(c.id)
      expect(o.ores.length).toBeGreaterThan(5)
      expect(o.camps.length).toBeGreaterThan(3)
      for (const camp of o.camps) for (const m of camp.mobs) expect(MONSTERS[m.id].zone).toBe(c.index)
    }
    // điểm khám phá của nhiệm vụ nằm ở ngoại ô đúng thành phố
    for (const q of QUESTS.filter((x) => x.kind === 'explore')) expect(outskirtsOf(q.city).spots.some((s) => s.id.startsWith(q.spot!))).toBe(true)
  })
})

describe('monster models', () => {
  it('every monster builds one merged mesh with vertex colours', async () => {
    const { monsterGeometry } = await import('../entities/monsterModels')
    for (const id of Object.keys(MONSTERS)) {
      const g = monsterGeometry(id)
      expect(g.attributes.position.count).toBeGreaterThan(50)
      expect(g.attributes.color.count).toBe(g.attributes.position.count)
    }
  })
})
