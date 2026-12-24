import { describe, expect, it } from 'vitest'
import { MAX_LEVEL, baseStats, xpToNext } from '../data/progression'
import { useRpg } from '../systems/rpgStore'
import { areaOf } from '../systems/areas'
import { FOUNTAIN, GUILD_DOOR, STREET } from '../data/town'

describe('progression', () => {
  it('follows the base-stat formulas of the spec', () => {
    expect(baseStats(1)).toEqual({ hp: 100, mp: 50, atk: 10, matk: 10, def: 5 })
    expect(baseStats(10)).toEqual({ hp: 190, mp: 77, atk: 19, matk: 19, def: 14 })
  })
  it('needs more XP for every level up to the cap', () => {
    for (let l = 1; l < MAX_LEVEL; l++) expect(xpToNext(l + 1)).toBeGreaterThan(xpToNext(l))
    expect(xpToNext(1)).toBe(40)
  })
})

describe('dialogue', () => {
  it('advances line by line and closes after the last one', () => {
    const s = useRpg.getState()
    s.openDialogue('Brann', ['a', 'b'], 'Blacksmith')
    expect(useRpg.getState().dialogue?.index).toBe(0)
    useRpg.getState().advanceDialogue()
    expect(useRpg.getState().dialogue?.lines[useRpg.getState().dialogue!.index]).toBe('b')
    useRpg.getState().advanceDialogue()
    expect(useRpg.getState().dialogue).toBeNull()
  })
})

describe('areas', () => {
  it('names the main places of Deerbrook', () => {
    expect(areaOf(FOUNTAIN.x + 4, 0, FOUNTAIN.z)).toBe('Fountain Plaza')
    expect(areaOf(STREET.cx, 0, (STREET.z0 + STREET.z1) / 2)).toBe('Market Street')
    expect(areaOf(GUILD_DOOR.x, 0, GUILD_DOOR.z - 2)).toBe('Guild Courtyard')
    expect(areaOf(GUILD_DOOR.x, 0.45, GUILD_DOOR.z + 6)).toBe('Adventurer’s Guild')
  })
})
