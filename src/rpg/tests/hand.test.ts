import { describe, expect, it } from 'vitest'
import { drawFromHand, holdHand, setHand } from '../systems/character'
import { loadGame } from '../core/save'
import { HAND_SLOTS, WEAPON_HAND, newGame, type GameState, type Result } from '../systems/state'

const ok = (r: Result): GameState => {
  if (!r.ok) throw new Error(r.reason)
  return r.state
}

describe('hand slots (keys 1–5)', () => {
  it('new characters start with a potion and the pickaxe in hand', () => {
    const g = newGame()
    expect(g.hand).toHaveLength(HAND_SLOTS)
    expect(g.hand.slice(0, 2)).toEqual(['pot-hp-s', 'pick-wood'])
    expect(g.held).toBe(WEAPON_HAND)
  })

  it('only takes items that are in the bag, and moves an item instead of duplicating it', () => {
    let g = newGame()
    expect(setHand(g, 2, 'eq-iron-sword').ok).toBe(false)
    g = ok(setHand(g, 4, 'pot-hp-s'))
    expect(g.hand).toEqual([null, 'pick-wood', null, null, 'pot-hp-s'])
    g = ok(setHand(g, 4, null))
    expect(g.hand[4]).toBeNull()
    expect(setHand(g, 5, 'pick-wood').ok).toBe(false) // chỉ có 5 ô
  })

  it('selecting the held slot changes only `held`', () => {
    const g = newGame()
    const h = ok(holdHand(g, 3))
    expect(h.held).toBe(3)
    expect(h.hand).toEqual(g.hand)
    expect(holdHand(h, 3).ok).toBe(false) // đã cầm rồi
  })

  it('old saves without hand slots get the default hand', () => {
    const old = structuredClone(newGame()) as unknown as Record<string, unknown>
    delete old.hand
    delete old.held
    const r = loadGame(old)
    expect(r.ok && r.state.hand).toHaveLength(HAND_SLOTS)
    expect(r.ok && r.state.held).toBe(WEAPON_HAND)
  })
})

describe('what the right hand does on attack', () => {
  it('fights with the weapon slot or the equipped weapon; an empty slot means empty hands; a pickaxe mines; anything else is refused', async () => {
    const { handMode } = await import('../systems/combat')
    const g = newGame()
    expect(handMode(g)).toBe('weapon')
    g.held = 2
    expect(handMode(g)).toBe('empty')
    g.held = g.hand.indexOf('pot-hp-s')
    const none = structuredClone(g)
    none.bag = none.bag.map((x) => (x?.id === 'pot-hp-s' ? null : x))
    expect(handMode(none)).toBe('empty') // uống hết thì tay cũng trống
    g.held = g.hand.indexOf('pick-wood')
    expect(handMode(g)).toBe('pick')
    g.held = g.hand.indexOf('pot-hp-s')
    expect(handMode(g)).toBe('other')
    // vũ khí khác chưa trang bị
    g.bag[20] = { id: 'eq-copper-sword', qty: 1, uid: 99 }
    g.hand[3] = 'eq-copper-sword'
    g.held = 3
    expect(handMode(g)).toBe('other')
    g.equip.weapon = { id: 'eq-copper-sword', qty: 1, uid: 99 }
    expect(handMode(g)).toBe('weapon')
  })
})

describe('weapons in a hand slot', () => {
  const start = () => {
    const g = newGame()
    g.level = 30
    g.equip.weapon = { id: 'eq-copper-sword', qty: 1, uid: 1 }
    g.bag[20] = { id: 'eq-iron-sword', qty: 1, uid: 2 }
    g.hand[3] = 'eq-iron-sword'
    return g
  }

  it('are ready to use as soon as the slot is picked, and swap back when picked again', () => {
    const a = ok(drawFromHand(start(), 3))
    expect(a.equip.weapon?.id).toBe('eq-iron-sword')
    expect([a.held, a.hand[3], a.bag[20]?.id]).toEqual([WEAPON_HAND, 'eq-copper-sword', 'eq-copper-sword'])
    const b = ok(drawFromHand(a, 3))
    expect([b.equip.weapon?.id, b.hand[3]]).toEqual(['eq-copper-sword', 'eq-iron-sword'])
  })

  it('stay in the slot when the character cannot use them', () => {
    const g = start()
    g.level = 1
    expect(drawFromHand(g, 3).ok).toBe(false)
  })

  it('attacking with a weapon that was only held (old save) equips it', async () => {
    const { useRpg } = await import('../systems/rpgStore')
    const { combatInput, pc, stepPlayerCombat } = await import('../entities/playerCombat')
    useRpg.setState({ game: { ...start(), held: 3 } })
    combatInput.attack = true
    stepPlayerCombat(1, { value: 100 }, 0, 0)
    const g = useRpg.getState().game
    expect([g.equip.weapon?.id, g.held]).toEqual(['eq-iron-sword', WEAPON_HAND])
    pc.attackT = 0 // test sau đánh lại từ đầu
  })
})

describe('empty hands', () => {
  it('attacking with empty hands draws the weapon again; the weapon slot can also be picked directly', async () => {
    const { useRpg } = await import('../systems/rpgStore')
    const { combatInput, stepPlayerCombat } = await import('../entities/playerCombat')
    const g = newGame()
    g.equip.weapon = { id: 'eq-copper-sword', qty: 1, uid: 99 }
    g.held = 3
    useRpg.setState({ game: g })
    combatInput.attack = true
    stepPlayerCombat(0.016, { value: 100 }, 0, 0)
    expect(useRpg.getState().game.held).toBe(WEAPON_HAND)
    expect(ok(holdHand(g, WEAPON_HAND)).held).toBe(WEAPON_HAND)
    expect(holdHand(g, -2).ok).toBe(false)
  })
})
