import { describe, expect, it } from 'vitest'
import { DUNGEONS, floorOf, poolAt } from '../data/dungeons'
import { ROLE } from '../data/dungeons/rules'
import { rosterOf } from '../data/dungeons'
import { rng, seedOf } from '../core/rng'
import { LINEUP, ROOM_BUDGET, encounter, rollLineup } from '../systems/dungeons/encounter'
import { generateFloor, SAFE_SEED, tryFloor } from '../systems/dungeons/floorGenerator'
import { sampleField } from '../systems/dungeons/floorShape'
import { validateFloor } from '../systems/dungeons/floorValidator'
import { groundAt } from '../systems/dungeons/layout'

const COUNT: Record<number, [number, number]> = { 1: [6, 7], 2: [6, 7], 3: [7, 8], 4: [7, 8], 5: [4, 4], 6: [8, 9], 7: [8, 9], 8: [8, 10], 9: [8, 10], 10: [4, 4] }
const FLOORS = Array.from({ length: 10 }, (_, i) => i + 1)

const OPEN = DUNGEONS.filter((d) => d.open).map((d) => d.id)
const CASES = OPEN.flatMap((id) => FLOORS.map((f) => [id, f] as const))

describe('floor generation', () => {
  it.each(CASES)('%s floor %i is playable for 40 different runs', (dungeon, floor) => {
    let fallback = 0
    for (let s = 0; s < 40; s++) {
      const { layout, field } = generateFloor(dungeon, floor, s * 7919 + 1)
      expect(validateFloor(layout, field), `floor ${floor} seed ${s}`).toEqual([])
      expect(layout.rooms.length).toBeGreaterThanOrEqual(COUNT[floor][0])
      expect(layout.rooms.length).toBeLessThanOrEqual(COUNT[floor][1])
      if (layout.fallback) fallback++
      const main = layout.rooms.filter((r) => r.main).length / layout.rooms.length
      if (floorOf(dungeon, floor).layout === 'generated' && ![6, 8, 9].includes(floor)) {
        expect(main).toBeGreaterThanOrEqual(0.5)
        expect(main).toBeLessThanOrEqual(0.8)
      }
      expect(layout.rooms.filter((r) => r.kind === 'mining').length).toBeLessThanOrEqual(1)
      if (floor === 5 || floor === 10) expect(layout.rooms[1].kind).toBe('rest')
    }
    expect(fallback).toBe(0)
  })
  it('the same seed gives the same floor, another seed gives another', () => {
    const a = generateFloor('slime_cave', 7, 5)
    expect(generateFloor('slime_cave', 7, 5).layout).toEqual(a.layout)
    expect(generateFloor('slime_cave', 7, 6).layout).not.toEqual(a.layout)
  })
  it('every fallback layout is valid', () => {
    for (const id of OPEN) for (const floor of id === 'slime_cave' ? [1, 2, 3, 4, 7, 8] : [1, 2, 3, 4, 6, 7]) {
      const b = tryFloor(id, floor, 1, seedOf('safe', id, floor, SAFE_SEED[floor] ?? 0))
      expect(b && validateFloor(b.layout, b.field), `${id} floor ${floor}`).toEqual([])
    }
  })
  it('the entrance is dry, open ground and the slope reaches 7 m', () => {
    for (const floor of FLOORS) {
      const { layout: l, field } = generateFloor('slime_cave', floor, 3)
      expect(sampleField(field, l.entry.x, l.entry.z)).toBeLessThan(-3)
      expect(l.pools.every((p) => Math.hypot(p.x - l.entry.x, p.z - l.entry.z) > p.r + 1)).toBe(true)
    }
    const { layout } = generateFloor('slime_cave', 6, 1)
    expect(groundAt(layout.relief, 0, 0)).toBe(0)
    expect(groundAt(layout.relief, 0, 175)).toBe(7)
  })
})

describe('encounters', () => {
  it('stays in budget with at most 6 active, 2 ranged and 1 support', () => {
    for (const d of DUNGEONS)
      for (const f of FLOORS)
        for (let s = 0; s < 20; s++) {
          const waves = encounter(rng(seedOf(d.id, f, s)), rollLineup(s, d.id, f), f, false)
          const all = waves.flat()
          expect(all.length).toBeGreaterThan(0)
          const role = (id: string) => rosterOf(id)!.role
          expect(all.reduce((n, m) => n + ROLE[role(m.id)].cost, 0)).toBeLessThanOrEqual(ROOM_BUDGET[f])
          expect(all.filter((m) => role(m.id) === 'ranged').length).toBeLessThanOrEqual(2)
          expect(all.filter((m) => role(m.id) === 'support').length).toBeLessThanOrEqual(1)
          for (const w of waves) expect(w.length).toBeLessThanOrEqual(6)
          if (f === 1) expect(all.length).toBeLessThanOrEqual(3)
          for (const m of all) expect(rosterOf(m.id)!.from).toBeLessThanOrEqual(f)
        }
  })
  it('a floor draws its monsters at random from every dungeon', () => {
    const seen = new Set<string>()
    for (let s = 0; s < 60; s++) {
      const a = rollLineup(s, 'slime_cave', 6)
      expect(rollLineup(s, 'slime_cave', 6)).toEqual(a)
      expect(new Set(a).size).toBe(LINEUP)
      a.forEach((id) => seen.add(id))
    }
    expect([...seen].sort()).toEqual(poolAt(6).map((m) => m.id).sort())
  })
  it('keeps the farm target and the monsters a floor is built around', () => {
    for (let s = 0; s < 30; s++) {
      expect(rollLineup(s, 'goblin_den', 9, 'moss-bat')).toContain('moss-bat')
      expect(rollLineup(s, 'rotwood_hollow', 4)).toContain('hunter-vine')
    }
  })
  it('an elite room has exactly one elite with company', () => {
    for (let s = 0; s < 30; s++) {
      const all = encounter(rng(s), rollLineup(s, 'slime_cave', 8), 8, true).flat()
      expect(all.filter((m) => m.elite).length).toBe(1)
      expect(all.length).toBeGreaterThan(1)
    }
  })
})
