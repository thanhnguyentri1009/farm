import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dungeonOf } from '../data/dungeons'
import { addShot, battle, hitMob, resetBattle, stepShots, type Mob } from '../entities/battle'
import { HEX_SECONDS } from '../entities/dungeons/denMoves'
import { spawnBoss, spawnFixture, spawnRoster } from '../entities/dungeons/brain'
import { SPIKE_DELAY, clearDen, den, throwBomb } from '../entities/dungeons/denHazards'
import { hazards, resetHazards, stepHazards } from '../entities/dungeons/hazards'
import { resetRoles } from '../entities/dungeons/roleAI'
import { clearRoots } from '../entities/dungeons/rootHazards'
import { stepMobs } from '../entities/mobAI'
import { player } from '../entities/playerState'
import { generateFloor } from '../systems/dungeons/floorGenerator'
import type { FloorLayout } from '../systems/dungeons/layout'
import { useRpg } from '../systems/rpgStore'
import { newGame } from '../systems/state'
import '../entities/guard'
import '../entities/stealth'

const DT = 1 / 60
let hurt: number[] = []
let layout: FloorLayout
const step = (seconds: number, each?: () => void) => {
  for (let i = 0; i < seconds * 60; i++) {
    battle.time += DT
    stepHazards(DT)
    stepMobs(DT)
    stepShots(DT, 10, 0)
    each?.()
  }
}
const o = (level: number, extra = {}) => ({ level, room: 0, difficulty: 'normal' as const, ...extra })
const empty = (patch: Partial<FloorLayout> = {}) => {
  layout = { ...generateFloor('goblin_den', 1, 1).layout, spikes: [], shrooms: [], walls: [], cauldron: undefined, ...patch }
  resetHazards(layout)
}
beforeEach(() => {
  resetBattle(1, true, 7)
  resetRoles()
  empty()
  hurt = []
  battle.onHurt = (n) => void hurt.push(n)
  battle.invulnerable = () => false
  Object.assign(player, { x: 0, y: 0, z: 0, facing: 0 })
})
afterEach(() => {
  clearRoots()
  clearDen()
  battle.onBlock = null
})
const lost = (m: Mob, atk = 60) => {
  battle.rand = () => 0.5
  const hp = m.hp
  hitMob(m, atk, 1, 0)
  return hp - m.hp
}

describe('Goblin Warren monsters', () => {
  it.each(['den-scout', 'goblin-slinger', 'den-warrior', 'goblin-shield', 'goblin-shaman'])('%s warns before every hit and can hit a standing player', (id) => {
    const m = spawnRoster(id, 0, 5, o(11))
    let warned = 0
    let shortest = 9
    step(16, () => {
      if (m.state === 'windup') warned += DT
      else if (warned) {
        shortest = Math.min(shortest, warned)
        warned = 0
      }
    })
    expect(hurt.length).toBeGreaterThan(0)
    expect(shortest).toBeGreaterThanOrEqual(0.33)
  })
  it('a sleeper ignores the player, takes double from the first hit, then wakes', () => {
    const m = spawnRoster('den-scout', 0, 5, o(11))
    m.brain!.asleep = true
    step(3)
    expect(m.state).not.toBe('chase')
    expect(hurt).toEqual([])
    m.hp = m.max = 9000
    const first = lost(m)
    expect(m.brain!.asleep).toBe(false)
    expect(first / lost(m)).toBeCloseTo(2, 0)
  })
  it('the bugler calls two more scouts unless it is hit while blowing', () => {
    const run = (stop: boolean) => {
      resetBattle(1, true, 7)
      const m = spawnRoster('den-warrior', 0, 9, o(11))
      m.hp = m.max = 9000
      m.brain!.horn = true
      m.state = 'chase'
      step(7, () => {
        if (stop && m.brain!.act === 'horn') hitMob(m, 5, 1, 0)
      })
      return battle.mobs.length
    }
    expect(run(false)).toBe(3)
    expect(run(true)).toBe(1)
  })
  it('an ironshield blocks 60% from the front and shoves whoever hugs it', () => {
    const m = spawnRoster('goblin-shield', 0, 1.8, o(12))
    m.hp = m.max = 9000
    m.facing = Math.PI
    const front = lost(m, 600)
    m.facing = 0
    expect(lost(m, 600) / front).toBeCloseTo(2.5, 0)
    m.state = 'chase'
    let far = 0
    step(9, () => void (far = Math.max(far, Math.hypot(player.x - m.x, player.z - m.z))))
    expect(far).toBeGreaterThan(4)
  })
  it('a shaman hexes its allies for 6 s, and a hit breaks the cast', () => {
    const run = (stop: boolean) => {
      resetBattle(1, true, 7)
      const s = spawnRoster('goblin-shaman', 0, 9, o(12))
      const a = spawnRoster('den-warrior', 3, 9, o(12))
      a.stunUntil = 99
      s.state = 'chase'
      let best = 0
      step(4, () => {
        if (stop && s.brain!.act === 'cast') hitMob(s, 5, 1, 0)
        best = Math.max(best, a.brain!.buffUntil - battle.time)
      })
      return best
    }
    expect(run(false)).toBeCloseTo(HEX_SECONDS, 0)
    expect(run(true)).toBeLessThanOrEqual(0)
  })
  it('two bodyguards cover each other only while close together', () => {
    const a = spawnRoster('den-warrior', 0, 5, o(17))
    const b = spawnRoster('den-warrior', 3, 5, o(17))
    a.hp = a.max = 9000
    a.brain!.pair = b
    const near = lost(a)
    b.x = 14
    expect(lost(a) / near).toBeCloseTo(2.5, 0)
  })
})

describe('Goblin Warren traps', () => {
  it('spikes click first, then hurt; a pulled lever turns them off', () => {
    empty({ spikes: [{ x: 0, z: 0, room: 0 }] })
    step(SPIKE_DELAY - 0.1)
    expect(hurt).toEqual([])
    step(0.2)
    expect(hurt.length).toBe(1)
    step(4)
    const n = hurt.length
    den.spikes[0].off = true
    step(4)
    expect(hurt.length).toBeLessThanOrEqual(n + 1)
    expect(den.spikes[0].t).toBe(-1)
  })
  it('the cauldron burns only those who stand close', () => {
    empty({ cauldron: { x: 0, z: 3 } })
    step(3)
    expect(hurt.length).toBeGreaterThanOrEqual(2)
    hurt = []
    player.z = -6
    step(3)
    expect(hurt).toEqual([])
  })
  it('a barricade stops a stone and breaks after nine hits', () => {
    empty({ walls: [{ x: 0, z: 3, rotY: 0 }] })
    const throwOne = () => {
      addShot(0, 8, 0, -1, 20, 9, false, { atk: 50, kind: 9 })
      step(2)
    }
    for (let i = 0; i < 9; i++) throwOne()
    expect(hurt).toEqual([])
    expect(den.walls[0].free).toBeNull()
    throwOne()
    expect(hurt.length).toBe(1)
  })
  it('a stun bomb stops normal goblins but not a boss', () => {
    const m = spawnRoster('den-warrior', 0, 5, o(11))
    const [boss] = spawnBoss(dungeonOf('goblin_den'), 'mid', 1, 6, 0, 'normal')
    expect(throwBomb()).toBe(false)
    den.bombs = 1
    expect(throwBomb()).toBe(true)
    step(0.6)
    expect(den.bombs).toBe(0)
    expect(m.stunUntil).toBeGreaterThan(battle.time + 2)
    expect(boss.stunUntil).toBeLessThan(battle.time)
  })
  it('a forge breathes fire at the player after a 1 s warning', () => {
    spawnFixture('goblin-forge', 0, 5, 0, 14, 'normal')
    step(7)
    expect(hurt.length).toBeGreaterThan(0)
  })
})

describe('Hooknose Butcher', () => {
  const butcher = () => {
    const [m] = spawnBoss(dungeonOf('goblin_den'), 'mid', 0, 6, 0, 'normal')
    m.state = 'chase'
    return m
  }
  it('uses chop, swipe and hook, and the chop leaves him open', () => {
    const m = butcher()
    const used = new Set<string>()
    let open = 0
    step(50, () => {
      used.add(m.brain!.act)
      if (m.brain!.openUntil > battle.time) open += DT
      const d = Math.sin(battle.time * 0.4) > 0 ? 3 : 8
      Object.assign(player, { x: m.x, z: m.z - d })
    })
    for (const id of ['chop', 'swipe', 'hook']) expect(used).toContain(id)
    expect(open).toBeGreaterThan(2)
  })
  it('eats a platter to heal 10%, or is staggered when it is smashed', () => {
    const run = (smash: boolean) => {
      resetBattle(1, true, 7)
      Object.assign(player, { x: 0, z: -12 })
      const m = butcher()
      const plate = spawnFixture('meat-plate', 4, 8, 0, 15, 'normal')
      m.hp = m.max * 0.5
      let best = 0
      step(7, () => {
        if (smash && m.brain!.act === 'eat') hitMob(plate, 9000, 1, 0)
        best = Math.max(best, m.brain!.openUntil - battle.time)
      })
      return { hp: m.hp / m.max, open: best, plate: plate.state }
    }
    const fed = run(false)
    expect(fed.hp).toBeCloseTo(0.6, 2)
    expect(fed.plate).toBe('dead')
    const robbed = run(true)
    expect(robbed.hp).toBeCloseTo(0.5, 2)
    expect(robbed.open).toBeGreaterThan(2.5)
  })
})

describe('Goblin Chief', () => {
  it('slashes and throws, calls help at 70%, and leaps when enraged', () => {
    const l = generateFloor('goblin_den', 10, 3).layout
    layout = l
    resetHazards(l)
    const f = l.rooms[l.final]
    const [m] = spawnBoss(dungeonOf('goblin_den'), 'final', f.x, f.z, l.final, 'normal')
    m.state = 'chase'
    const seen = (sec: number) => {
      const used = new Set<string>()
      step(sec, () => {
        if (m.brain!.act) used.add(m.brain!.act)
        const d = Math.sin(battle.time * 0.5) > 0 ? 3 : 8
        Object.assign(player, { x: m.x + Math.sin(battle.time * 0.7) * d, z: m.z + Math.cos(battle.time * 0.7) * d })
      })
      return used
    }
    expect(seen(40)).toEqual(new Set(['triple', 'axe']))
    hitMob(m, 90000, 1, 0)
    expect(m.hp).toBe(Math.ceil(m.max * 0.7))
    step(1.6)
    const adds = () => battle.mobs.filter((x) => x.minion && x.state !== 'dead')
    expect(adds().map((x) => x.id).sort()).toEqual(['den-scout', 'den-scout', 'goblin-shaman'])
    expect(seen(14)).toContain('kegs')
    expect(Math.hypot(m.x - f.x, m.z - f.z)).toBeLessThan(2)
    for (const a of adds()) hitMob(a, 9000, 1, 0)
    step(3)
    hitMob(m, 90000, 1, 0)
    step(1.6)
    const last = seen(40)
    expect(last).toContain('leap')
    expect(last).not.toContain('kegs')
    hitMob(m, 90000, 1, 0)
    expect(m.state).toBe('dead')
  })
  it('sets off a powder keg he walks past', () => {
    const l = generateFloor('goblin_den', 10, 3).layout
    resetHazards(l)
    const keg = hazards.shrooms[0]
    const [m] = spawnBoss(dungeonOf('goblin_den'), 'final', keg.x + 1.5, keg.z, l.final, 'normal')
    m.state = 'chase'
    const hp = m.hp
    step(3)
    expect(m.hp).toBeLessThan(hp)
  })
})

describe('Chief’s Fang', () => {
  it('adds 8% damage only against targets below 30% HP, and only while worn', () => {
    const g = newGame()
    const hit = (worn: boolean, left: number) => {
      useRpg.setState({ game: { ...g, equip: { ...g.equip, relic: worn ? { uid: 9, id: 'relic-chief-fang', qty: 1 } : null } } })
      resetBattle(1, true, 7)
      const m = spawnRoster('den-warrior', 0, -5, o(11))
      m.max = 1e6
      m.hp = m.max * left
      return lost(m, 5000)
    }
    expect(hit(true, 0.2) / hit(false, 0.2)).toBeCloseTo(1.08, 2)
    expect(hit(true, 0.5)).toBe(hit(false, 0.5))
  })
})
