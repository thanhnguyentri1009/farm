import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dungeonOf } from '../data/dungeons'
import { battle, hitMob, resetBattle, stepShots, type Mob } from '../entities/battle'
import { spawnBoss, spawnRoster } from '../entities/dungeons/brain'
import { resetHazards, stepHazards } from '../entities/dungeons/hazards'
import { resetRoles } from '../entities/dungeons/roleAI'
import { TORCH_SECONDS, clearRoots, cloudOn, plantWard, roots, strike } from '../entities/dungeons/rootHazards'
import { stepMobs } from '../entities/mobAI'
import { player } from '../entities/playerState'
import { generateFloor } from '../systems/dungeons/floorGenerator'
import '../entities/guard'
import '../entities/stealth'

const DT = 1 / 60
let hurt: number[] = []
const step = (seconds: number, each?: () => void) => {
  for (let i = 0; i < seconds * 60; i++) {
    battle.time += DT
    stepMobs(DT)
    stepShots(DT, 10, 0)
    each?.()
  }
}
const o = (level: number, extra = {}) => ({ level, room: 0, difficulty: 'normal' as const, ...extra })
const quiet = () => resetHazards({ ...generateFloor('rotwood_hollow', 1, 1).layout, lash: [], clouds: [], posts: [] })
beforeEach(() => {
  resetBattle(1, true, 7)
  resetRoles()
  quiet()
  hurt = []
  battle.onHurt = (n) => void hurt.push(n)
  battle.invulnerable = () => false
  Object.assign(player, { x: 0, y: 0, z: 0, facing: 0 })
})
afterEach(clearRoots)

describe('Rotwood monsters', () => {
  it.each(['shroom-runner', 'bark-beetle', 'fang-squirrel', 'hunter-vine', 'rot-spirit'])('%s warns at least 0.5 s and can hit a standing player', (id) => {
    const m = spawnRoster(id, 0, 5, o(6))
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
    expect(shortest).toBeGreaterThanOrEqual(0.49)
  })
  it('a weak shroom runner swells, bursts and leaves spores that a torch burns away', () => {
    const m = spawnRoster('shroom-runner', 0, 1, o(5))
    m.state = 'chase'
    m.hp = m.max * 0.1
    step(1)
    expect(m.state).toBe('dead')
    expect(hurt.length).toBe(1)
    const layout = generateFloor('rotwood_hollow', 1, 1).layout
    const c = roots.clouds.find(cloudOn)!
    Object.assign(player, { x: c.x, z: c.z })
    layout.lash = []
    stepRootsOnce()
    expect(battle.breath).toBe(0.75)
    roots.torch = TORCH_SECONDS
    stepRootsOnce()
    stepRootsOnce()
    expect(battle.breath).toBe(1)
  })
  it('a bark beetle takes 60% less from the front but not from behind or while biting', () => {
    const lost = (z: number, act = '') => {
      const m = spawnRoster('bark-beetle', 0, z, o(6))
      m.facing = Math.PI
      m.brain!.act = act
      battle.rand = () => 0.5
      hitMob(m, 60, 1, 0)
      return m.max - m.hp
    }
    const front = lost(3)
    expect(lost(-3) / front).toBeCloseTo(2.5, 0)
    expect(lost(3, 'move') / front).toBeCloseTo(2.5, 0)
  })
  it('a hunter vine never moves and pulls its victim 3 m', () => {
    const m = spawnRoster('hunter-vine', 0, 8, o(6))
    m.state = 'chase'
    let near = 9
    step(6, () => {
      stepHazards(DT)
      near = Math.min(near, 8 - player.z)
    })
    expect([m.x, m.z]).toEqual([0, 8])
    expect(near).toBeLessThan(5.2)
  })
  it('a rot spirit heals a hurt ally by 8%, unless it is hit while casting', () => {
    const run = (stop: boolean) => {
      resetBattle(1, true, 7)
      const s = spawnRoster('rot-spirit', 0, 9, o(6))
      const a = spawnRoster('bark-beetle', 3, 9, o(6))
      Object.assign(player, { x: 0, z: -12 })
      s.state = 'chase'
      a.hp = a.max / 2
      a.stunUntil = 99
      step(4, () => {
        if (stop && s.brain!.act === 'cast') hitMob(s, 5, 1, 0)
      })
      return (a.hp - a.max / 2) / a.max
    }
    expect(run(false)).toBeCloseTo(0.08, 2)
    expect(run(true)).toBe(0)
  })
})
const stepRootsOnce = () => {
  battle.time += DT
  stepHazards(DT)
}

describe('Barkhide Boar', () => {
  it('shrugs off 60% until it rams a root pillar, which grows back after 25 s', () => {
    const { layout } = generateFloor('rotwood_hollow', 5, 3)
    resetHazards(layout)
    const post = roots.posts[0]
    const [m] = spawnBoss(dungeonOf('rotwood_hollow'), 'mid', post.x, post.z - 7, 3, 'normal')
    m.state = 'chase'
    m.facing = 0
    battle.rand = () => 0.5
    hitMob(m, 60, 1, 0)
    const barked = m.max - m.hp
    Object.assign(player, { x: post.x, z: post.z + 3 })
    for (let i = 0; i < 60 * 12 && m.brain!.bark; i++) {
      step(DT)
      stepHazards(DT)
    }
    expect(m.brain!.bark).toBe(false)
    expect(post.goneUntil - battle.time).toBeCloseTo(25, 0)
    const hp = m.hp
    hitMob(m, 60, 1, 0)
    // vỏ vỡ + đang choáng (hở 25%)
    expect((hp - m.hp) / barked).toBeCloseTo(2.5 * 1.25, 0)
    Object.assign(player, { x: 0, z: 0 })
    m.state = 'dead'
    for (let i = 0; i < 60 * 26; i++) stepRootsOnce()
    expect(post.free).not.toBeNull()
  })
})

describe('Rotting Treant', () => {
  const treant = () => {
    const [m] = spawnBoss(dungeonOf('rotwood_hollow'), 'final', 0, 6, 0, 'normal')
    m.state = 'chase'
    return m
  }
  const buds = () => battle.mobs.filter((x) => x.id === 'heal-bud' && x.state !== 'dead')
  const cycle = (sec: number, each?: () => void) =>
    step(sec, () => {
      stepHazards(DT)
      each?.()
    })
  it('phase 2 grows three buds of 8% HP that heal it; killing them all stuns it for 5 s', () => {
    const m = treant()
    hitMob(m, 9000, 1, 0)
    expect(m.hp).toBe(m.max * 0.6)
    cycle(1.4)
    expect(buds().length).toBe(3)
    expect(buds()[0].max).toBe(Math.round(m.max * 0.08))
    m.hp = m.max * 0.4
    cycle(2)
    expect((m.hp / m.max - 0.4) / 2).toBeCloseTo(0.03, 2)
    const at = [m.x, m.z]
    cycle(2)
    expect([m.x, m.z]).toEqual(at)
    for (const b of buds()) hitMob(b, 900, 1, 0)
    cycle(0.1)
    expect(m.brain!.openUntil - battle.time).toBeCloseTo(4.9, 1)
    expect(m.state).toBe('recover')
  })
  it('uses sweep and roots first, then double sweep and fruit below 30%', () => {
    const m = treant()
    const seen = (sec: number) => {
      const used = new Set<string>()
      cycle(sec, () => {
        if (m.brain!.act) used.add(m.brain!.act)
        Object.assign(player, { x: m.x + Math.sin(battle.time) * 4, z: m.z + Math.cos(battle.time) * 4 })
      })
      return used
    }
    expect(seen(40)).toEqual(new Set(['sweep', 'roots']))
    hitMob(m, 9000, 1, 0)
    cycle(1.4)
    hitMob(m, 9000, 1, 0)
    expect(m.hp).toBe(Math.ceil(m.max * 0.3))
    cycle(1.4)
    expect(buds().length).toBe(0)
    expect(seen(50)).toEqual(new Set(['sweep2', 'roots', 'fruit']))
    const last: Mob = m
    hitMob(last, 9000, 1, 0)
    expect(last.state).toBe('dead')
  })
})

describe('root hazards', () => {
  it('a root strikes for 12% only after its 0.9 s warning', () => {
    strike(0, 0, 1.2, 0.9)
    for (let i = 0; i < 50; i++) stepRootsOnce()
    expect(hurt).toEqual([])
    for (let i = 0; i < 10; i++) stepRootsOnce()
    expect(hurt.length).toBe(1)
  })
  it('half the monsters gnaw the sprout until the player hits them', () => {
    plantWard(0, 20, 7)
    const a = spawnRoster('shroom-runner', 0, 14, o(7))
    const b = spawnRoster('shroom-runner', 2, 14, o(7))
    for (const m of [a, b]) m.state = 'chase'
    step(6)
    expect(roots.ward.hp).toBeLessThan(roots.ward.max)
    const biter = [a, b].find((m) => m.uid % 2 === 0)!
    hitMob(biter, 1, 1, 0)
    const hp = roots.ward.hp
    step(5)
    expect(roots.ward.hp).toBe(hp)
  })
})
