import { beforeEach, describe, expect, it } from 'vitest'
import { FORESTS, caveMouth, inSafeZone, trailDist } from '../data/dungeons/forest'
import { battle, resetBattle } from '../entities/battle'
import { resetRelicGuard, wardFactor } from '../entities/relicGuard'
import { useRpg } from '../systems/rpgStore'
import { newGame } from '../systems/state'
import { CELL, cellData } from '../world/overworld/cells'

describe.each([['deerbrook', 'slime_cave'], ['timberhold', 'goblin_den']] as const)('the woods of %s', (city, first) => {
  const f = FORESTS[city]!
  const spots = [f.camp, ...f.mouths]
  it('keeps trails, the camp and the dungeon mouths clear of trees and rocks', () => {
    for (const t of f.trails) for (const p of t.pts) spots.push(p)
    const cells = new Set(spots.map((p) => `${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)}`))
    let trees = 0
    for (const key of cells) {
      const [ix, iz] = key.split(',').map(Number)
      const c = cellData(ix, iz)
      for (const [kind, plants] of c.parts) {
        if (kind.startsWith('bush')) continue
        for (const p of plants) {
          trees++
          expect(trailDist(p.x, p.z), `tree on the trail at ${p.x},${p.z}`).toBeGreaterThan(1.5)
          expect(Math.hypot(p.x - f.camp.x, p.z - f.camp.z)).toBeGreaterThan(6)
        }
      }
    }
    expect(trees).toBeGreaterThan(50)
  })
  it('leaves the cave outside the entrance, inside the safe zone', () => {
    const m = f.mouths.find((x) => x.dungeon === first)!
    const out = caveMouth(first)!
    expect(Math.hypot(out.x - m.x, out.z - m.z)).toBeGreaterThan(3)
    expect(inSafeZone(out.x, out.z)).toBe(true)
  })
})

describe('Everlasting Slime Drop', () => {
  beforeEach(() => {
    resetBattle(1, true, 3)
    resetRelicGuard()
  })
  it('cuts one hit by 30% every 20 seconds, and only while worn', () => {
    const g = newGame()
    useRpg.setState({ game: g })
    expect(wardFactor()).toBe(1)
    useRpg.setState({ game: { ...g, equip: { ...g.equip, relic: { uid: 9, id: 'relic-slime-drop', qty: 1 } } } })
    expect(wardFactor()).toBeCloseTo(0.7)
    battle.time = 19
    expect(wardFactor()).toBe(1)
    battle.time = 20.1
    expect(wardFactor()).toBeCloseTo(0.7)
  })
})
