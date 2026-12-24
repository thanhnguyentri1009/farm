import { beforeEach, describe, expect, it } from 'vitest'
import { CLASS_ORDER, CLASSES } from '../data/classes'
import { SKILLS } from '../data/skills'
import { battle, resetBattle, stepShots } from '../entities/battle'
import { stepMobs } from '../entities/mobAI'
import { combatInput, pc, resetPlayerCombat, stepPlayerCombat } from '../entities/playerCombat'
import { FX_KINDS, clearFx, fxAlive, fxPools, stepFx } from '../entities/skillFx'
import { useRpg } from '../systems/rpgStore'
import { newGame } from '../systems/state'
import { playerStats } from '../systems/stats'
import { runtime } from '../world/runtime'

const DT = 1 / 60
const liveFx = () => FX_KINDS.reduce((n, k) => n + fxPools[k].filter(fxAlive).length, 0)

describe('skills in town (no monsters)', () => {
  beforeEach(() => {
    runtime.current = { ...runtime.current, combat: false }
    resetBattle(0, false, 1)
    resetPlayerCombat()
  })

  it('every skill of every class casts, costs MP, cools down and leaves nothing behind', () => {
    for (const id of CLASS_ORDER)
      SKILLS[CLASSES[id].weaponType].forEach((sk, i) => {
        resetPlayerCombat()
        clearFx()
        const g = newGame(id, 'Test')
        g.level = 30
        g.mp = playerStats(g).maxMp
        useRpg.setState({ game: g })
        combatInput.skill = i
        stepPlayerCombat(DT, { value: 100 }, 0, 0)
        expect(useRpg.getState().game.mp, sk.id).toBe(g.mp - sk.mp)
        expect(pc.cds[i], sk.id).toBe(sk.cd)
        let peak = 0
        for (let t = 0; t < 3; t += DT) {
          stepFx(DT)
          peak = Math.max(peak, liveFx())
          stepPlayerCombat(DT, { value: 100 }, 0, 0)
          battle.time += DT
          stepMobs(DT)
          stepShots(DT, 0, 0)
        }
        expect(battle.shots.some((s) => s.alive), sk.id).toBe(false)
        expect(peak, `${sk.id} has its own magic effect`).toBeGreaterThan(8)
        expect(liveFx(), sk.id).toBe(0)
        expect(battle.marks.some((m) => m.alive), sk.id).toBe(false)
        expect(pc.dodgeT, sk.id).toBeLessThanOrEqual(0)
      })
  })

  it('holding right click does not slow you down in town', () => {
    combatInput.block = true
    expect(stepPlayerCombat(DT, { value: 100 }, 0, 0)).toBe(1)
  })
})
