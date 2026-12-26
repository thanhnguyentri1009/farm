import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { battle } from '../entities/battle'
import { resetRelicGuard, stepRelicRegen } from '../entities/relicGuard'
import { HOLD_MS, onInteract, pressInteract, releaseInteract, useHold } from '../systems/interact'
import { useRpg } from '../systems/rpgStore'
import { newGame } from '../systems/state'
import { playerStats } from '../systems/stats'

describe('hold to open a chest', () => {
  const open = vi.fn()
  let off = () => {}
  beforeEach(() => {
    // interact() hẹn giờ qua window; vitest chạy trong node nên trỏ về bộ hẹn giờ giả
    vi.useFakeTimers()
    vi.stubGlobal('window', globalThis)
    useHold.setState({ on: false })
    off = onInteract('node', open)
    useRpg.setState({ near: { kind: 'node', id: 'cave:c1', label: 'Open the chest', hold: true }, dialogue: null, panel: null })
  })
  afterEach(() => {
    releaseInteract()
    useRpg.setState({ near: null })
    off()
    open.mockClear()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
  it('only fills up while held, and letting go cancels it', () => {
    pressInteract()
    expect(useHold.getState().on).toBe(true)
    vi.advanceTimersByTime(HOLD_MS - 50)
    releaseInteract()
    expect(useHold.getState().on).toBe(false)
    vi.advanceTimersByTime(HOLD_MS * 2)
    expect(open).not.toHaveBeenCalled()
  })
  it('opens once after the full time, even if the key repeats', () => {
    pressInteract()
    pressInteract()
    vi.advanceTimersByTime(HOLD_MS * 3)
    expect(open).toHaveBeenCalledTimes(1)
  })
  it('does not open when you have walked away before the time is up', () => {
    pressInteract()
    useRpg.setState({ near: null })
    vi.advanceTimersByTime(HOLD_MS * 2)
    expect(open).not.toHaveBeenCalled()
  })
  it('never holds for ordinary things', () => {
    useRpg.setState({ near: { kind: 'node', id: 'cave:none', label: 'Look' } })
    pressInteract()
    expect(useHold.getState().on).toBe(false)
    expect(open).toHaveBeenCalledTimes(1)
  })
})

describe('Elder Tree Seed', () => {
  beforeEach(() => {
    resetRelicGuard()
    battle.time = 0
    const g = newGame('warrior', 'T')
    g.level = 20
    g.equip.relic = { id: 'relic-elder-seed', qty: 1, uid: 9, rarity: 'legendary', plus: 0, affixes: [] }
    g.hp = 10
    useRpg.setState({ game: g })
  })
  const run = (s: number, fighting = false) => {
    for (let t = 0; t < s; t += 0.1) stepRelicRegen(0.1, fighting)
    return useRpg.getState().game.hp
  }
  it('does nothing in a fight or in the first seconds after it', () => {
    expect(run(20, true)).toBe(10)
    expect(run(4)).toBe(10)
  })
  it('heals 1% a second once things are calm, up to the maximum', () => {
    run(5)
    const from = useRpg.getState().game.hp
    const max = playerStats(useRpg.getState().game).maxHp
    const gained = run(10) - from
    expect(gained).toBeGreaterThanOrEqual(9 * Math.round(max * 0.01))
    expect(gained).toBeLessThanOrEqual(11 * Math.round(max * 0.01))
    expect(run(200)).toBe(max)
  })
  it('does nothing without the relic', () => {
    const g = structuredClone(useRpg.getState().game)
    g.equip.relic = null
    useRpg.setState({ game: g })
    expect(run(20)).toBe(10)
  })
})
