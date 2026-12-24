import { beforeEach, expect, it, vi } from 'vitest'

const account = vi.hoisted(() => ({ currentUser: null as string | null }))
vi.mock('../../shared/account/auth', () => account)

import { SKILLS } from '../data/skills'
import { resetBattle } from '../entities/battle'
import { combatInput, resetPlayerCombat, stepPlayerCombat } from '../entities/playerCombat'
import { useRpg } from '../systems/rpgStore'
import { newGame } from '../systems/state'
import { playerStats } from '../systems/stats'

const step = (seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) stepPlayerCombat(1 / 60, { value: 100 }, 0, 0)
}
const play = (name: string, mp: number) => {
  account.currentUser = name
  useRpg.setState({ game: { ...newGame('mage', 'Test'), level: 30, hp: 5, mp } })
}

beforeEach(() => {
  resetBattle(0, false, 1)
  resetPlayerCombat()
})

it('turtle casts with no MP and is topped up to full HP and MP', () => {
  play('turtle', 0)
  combatInput.skill = 0
  step(0.1)
  expect(useRpg.getState().toast?.text).not.toBe('Not enough MP')
  step(2.1)
  const g = useRpg.getState().game
  expect([g.hp, g.mp]).toEqual([playerStats(g).maxHp, playerStats(g).maxMp])
})

it('other accounts still pay MP and get no free HP', () => {
  play('rabbit', 100)
  combatInput.skill = 0
  step(0.1)
  expect(useRpg.getState().game.mp).toBe(100 - SKILLS.staff[0].mp)
  step(2.1)
  expect(useRpg.getState().game.hp).toBe(5)
})
