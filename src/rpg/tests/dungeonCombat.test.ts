import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { resolveCollisions, setFieldCollider } from '../../shared/engine/colliders'
import { dungeonOf } from '../data/dungeons'
import { battle, hitMob, resetBattle, stepShots, type Mob } from '../entities/battle'
import { spawnBoss, spawnRoster } from '../entities/dungeons/brain'
import { hazards, resetHazards, stepHazards } from '../entities/dungeons/hazards'
import { resetRoles } from '../entities/dungeons/roleAI'
import { stepMobs } from '../entities/mobAI'
import { player } from '../entities/playerState'
import { generateFloor } from '../systems/dungeons/floorGenerator'
import { sampleField } from '../systems/dungeons/floorShape'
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
beforeEach(() => {
  resetBattle(1, true, 7)
  resetRoles()
  hurt = []
  battle.onHurt = (n) => void hurt.push(n)
  battle.invulnerable = () => false
  Object.assign(player, { x: 0, y: 0, z: 0, facing: 0 })
})
let off = () => {}
afterEach(() => off())
const o = (level: number, extra = {}) => ({ level, room: 0, difficulty: 'normal' as const, ...extra })

describe('roles', () => {
  it.each(['slime', 'slimeling', 'moss-bat', 'acid-slime', 'stone-slime'])('%s notices the player, warns at least 0.5 s, then can hit', (id) => {
    const m = spawnRoster(id, 0, 5, o(3))
    let warned = 0
    let shortest = 9
    step(14, () => {
      if (m.state === 'windup') warned += DT
      else if (warned) {
        shortest = Math.min(shortest, warned)
        warned = 0
      }
    })
    expect(hurt.length, 'never hit a standing player').toBeGreaterThan(0)
    expect(shortest).toBeGreaterThanOrEqual(0.5)
  })
  it('at most two melee monsters attack at once', () => {
    for (let i = 0; i < 6; i++) spawnRoster('slime', Math.sin(i) * 3, Math.cos(i) * 3, o(2))
    step(12, () => expect(battle.mobs.filter((m) => m.brain!.act).length).toBeLessThanOrEqual(2))
    expect(hurt.length).toBeGreaterThan(3)
  })
  it('monsters with a room do not heal or walk home when the player runs', () => {
    const m = spawnRoster('slime', 0, 4, o(1))
    step(1)
    m.hp = 10
    player.z = -60
    step(6)
    expect(m.hp).toBe(10)
    expect(m.z).toBeLessThan(0)
  })
  it('weak spots add 20% and a soul shield absorbs first', () => {
    const a = spawnRoster('slime', 9, 9, o(5))
    const b = spawnRoster('slime', -9, 9, o(5))
    const seq = () => {
      const s = [0.5, 0.5, 0.5, 0.5]
      battle.rand = () => s.shift() ?? 0.5
    }
    seq()
    hitMob(a, 30, 1, 0, { type: 'crush' })
    seq()
    hitMob(b, 30, 1, 0, { type: 'slash' })
    expect((b.max - b.hp) / (a.max - a.hp)).toBeCloseTo(1.2, 1)
    b.brain!.shield = 500
    const hp = b.hp
    hitMob(b, 30, 1, 0, { type: 'slash' })
    expect(b.hp).toBe(hp)
  })
  it('a splitting elite makes two weak copies once', () => {
    const e = spawnRoster('slime', 0, 5, o(5, { elite: 1 }))
    e.brain!.affixes = ['split']
    step(1)
    e.hp = e.max * 0.4
    step(1)
    expect(battle.mobs.filter((m) => m.minion).length).toBe(2)
    step(2)
    expect(battle.mobs.filter((m) => m.minion).length).toBe(2)
  })
})

describe('Twin Slimes', () => {
  const twins = () => spawnBoss(dungeonOf('slime_cave'), 'mid', 0, 6, 0, 'normal') as [Mob, Mob]
  it('share one health bar and fall together, rewarding once', () => {
    const [red, blue] = twins()
    let rewards = 0
    battle.onKill = (m) => void (m.minion || rewards++)
    hitMob(red, 60, 1, 0)
    expect(blue.hp).toBe(red.hp)
    for (let i = 0; i < 40 && red.state !== 'dead'; i++) hitMob(i % 2 ? red : blue, 60, 1, 0)
    expect([red.state, blue.state]).toEqual(['dead', 'dead'])
    expect(rewards).toBe(1)
  })
  it('heal while more than 12 m apart and stop when close', () => {
    const [red, blue] = twins()
    red.state = blue.state = 'chase'
    red.hp = blue.hp = 200
    red.stunUntil = 0
    step(2, () => {
      red.x = -9
      blue.x = 9
    })
    expect(red.hp).toBeGreaterThan(205)
    red.x = -2
    blue.x = 2
    const hp = red.hp
    step(1, () => {
      red.x = -2
      blue.x = 2
    })
    expect(red.hp).toBe(hp)
  })
})

describe('Slime King', () => {
  const king = () => {
    const [m] = spawnBoss(dungeonOf('slime_cave'), 'final', 0, 6, 0, 'normal')
    m.state = 'chase'
    return m
  }
  it('uses all three attacks and never one more than twice in a row', () => {
    const m = king()
    const used: string[] = []
    let was = ''
    step(90, () => {
      if (m.brain!.act && m.brain!.act !== was) used.push(m.brain!.act)
      was = m.brain!.act
      Object.assign(player, { x: Math.sin(battle.time) * 5, z: Math.cos(battle.time) * 5 })
    })
    expect(new Set(used)).toEqual(new Set(['slam', 'spit', 'charge']))
    for (let i = 2; i < used.length; i++) expect(used[i] === used[i - 1] && used[i] === used[i - 2]).toBe(false)
  })
  it('stops exactly at 50%, is immune briefly, then splits into four and shrinks', () => {
    const m = king()
    hitMob(m, 5000, 1, 0)
    expect(m.hp).toBe(m.max / 2)
    hitMob(m, 5000, 1, 0)
    expect(m.hp).toBe(m.max / 2)
    step(1.5)
    expect(battle.mobs.filter((x) => x.id === 'slimeling').length).toBe(4)
    step(2)
    expect(m.scale).toBeCloseTo(0.75, 1)
  })
  it('swallows a slimeling for 5% after 20 s unless it is killed in time', () => {
    const run = (stop: boolean) => {
      resetBattle(1, true, 3)
      const m = king()
      hitMob(m, 5000, 1, 0)
      battle.invulnerable = () => true
      step(23, () => {
        if (stop) for (const x of battle.mobs) if (x.id === 'slimeling') x.state = 'dead'
      })
      return m.hp - m.max / 2
    }
    expect(run(false)).toBeCloseTo(30, 0)
    expect(run(true)).toBe(0)
  })
  it('is exposed for 1.8 s after a slam (+25% damage)', () => {
    const m = king()
    let open = 0
    step(40, () => {
      if (m.brain!.openUntil > battle.time) open = Math.max(open, m.brain!.openUntil - battle.time)
    })
    expect(open).toBeGreaterThan(1.7)
  })
})

describe('hazards', () => {
  it('slime slows by 35%, and dodging keeps full distance', async () => {
    const { layout } = generateFloor('slime_cave', 10, 2)
    resetHazards(layout)
    Object.assign(player, { x: layout.pools[0].x, z: layout.pools[0].z })
    stepHazards(DT)
    expect(battle.pace).toBeCloseTo(0.65)
    const { pc } = await import('../entities/playerCombat')
    pc.dodgeT = 0.2
    stepHazards(DT)
    expect(battle.pace).toBe(1)
    pc.dodgeT = 0
  })
  it('a boom shroom shakes 0.8 s, blasts 25% off a monster, and regrows in the arena', () => {
    const { layout } = generateFloor('slime_cave', 5, 2)
    resetHazards(layout)
    const s = hazards.shrooms.find((x) => x.regrow)!
    const m = spawnRoster('slime', s.x + 0.9, s.z, o(3))
    Object.assign(player, { x: s.x - 1, z: s.z })
    const tick = (sec: number) => {
      for (let i = 0; i < sec * 60; i++) {
        battle.time += DT
        stepHazards(DT)
      }
    }
    tick(0.7)
    expect(m.hp).toBe(m.max)
    Object.assign(player, { x: s.x - 6 })
    tick(0.2)
    expect(1 - m.hp / m.max).toBeCloseTo(0.25, 1)
    expect(hurt).toEqual([])
    expect(s.goneUntil).toBeGreaterThan(battle.time)
    tick(21)
    expect(s.goneUntil).toBeLessThan(battle.time)
  })
  it('the wall field keeps bodies inside the cave everywhere', () => {
    const { layout, field } = generateFloor('slime_cave', 7, 4)
    off = setFieldCollider({ ...field, top: 5 })
    for (const r of layout.rooms)
      for (let a = 0; a < 6.28; a += 0.3) {
        // đi thẳng vào vách 40 bước: không bao giờ lọt ra ngoài
        const p = { x: r.x, z: r.z }
        for (let i = 0; i < 400; i++) {
          Object.assign(p, resolveCollisions(p.x + Math.sin(a) * 0.12, p.z + Math.cos(a) * 0.12, 0.3, 0))
          expect(sampleField(field, p.x, p.z)).toBeLessThan(-0.2)
        }
      }
  })
})
