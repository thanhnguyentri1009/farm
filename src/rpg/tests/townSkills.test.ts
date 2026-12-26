import { beforeEach, describe, expect, it } from 'vitest'
import { CLASS_ORDER, CLASSES } from '../data/classes'
import { SKILLS } from '../data/skills'
import { battle, resetBattle, stepShots } from '../entities/battle'
import { stepMobs } from '../entities/mobAI'
import { combatInput, pc, resetPlayerCombat, stepPlayerCombat } from '../entities/playerCombat'
import { FX_KINDS, clearFx, fxAlive, fxPools, stepFx } from '../entities/skillFx'
import { useRpg } from '../systems/rpgStore'
import { newGame } from '../systems/state'
import { armedGame } from './helpers'
import { BOW_DRAW } from '../../shared/character/rig/clips'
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
        if (sk.effect.type === 'blink') return // cần mục tiêu: thử ở assassin.test.ts
        resetPlayerCombat()
        clearFx()
        const g = armedGame(id)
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

describe('unarmed (new character)', () => {
  beforeEach(() => {
    runtime.current = { ...runtime.current, combat: false }
    resetBattle(0, false, 1)
    resetPlayerCombat()
  })
  it('skills are locked until a weapon is equipped; no MP is spent', () => {
    const g = newGame('mage', 'Test')
    g.level = 30
    useRpg.setState({ game: g })
    combatInput.skill = 0
    stepPlayerCombat(DT, { value: 100 }, 0, 0)
    expect(useRpg.getState().game.mp).toBe(g.mp)
    expect(useRpg.getState().toast?.text).toMatch(/Equip a staff/)
  })
})

describe('bow timing', () => {
  beforeEach(() => {
    runtime.current = { ...runtime.current, combat: false }
    resetBattle(0, false, 1)
    resetPlayerCombat()
  })

  it('the arrow leaves only when the string is released, as an arrow', () => {
    const id = CLASS_ORDER.find((c) => CLASSES[c].weaponType === 'bow')!
    useRpg.setState({ game: armedGame(id) })
    combatInput.attack = true
    stepPlayerCombat(DT, { value: 100 }, 0, 0)
    const alive = () => battle.shots.filter((s) => s.alive)
    let t = DT
    // đang kéo dây: chưa có mũi tên, bấm thêm cũng không bắn chồng
    for (; t < BOW_DRAW.release - 2 * DT; t += DT) {
      combatInput.attack = true
      stepPlayerCombat(DT, { value: 100 }, 0, 0)
      expect(alive().length).toBe(0)
    }
    for (let k = 0; k < 4; k++) stepPlayerCombat(DT, { value: 100 }, 0, 0)
    expect(alive().length).toBe(1)
    expect(alive()[0].kind).toBe(1)
  })

  it('holding the attack button keeps the string drawn; letting go shoots', () => {
    const id = CLASS_ORDER.find((c) => CLASSES[c].weaponType === 'bow')!
    useRpg.setState({ game: armedGame(id) })
    const alive = () => battle.shots.filter((s) => s.alive)
    combatInput.attack = true
    combatInput.held = true
    // giữ 2 giây: dây căng, chưa có mũi tên
    for (let t = 0; t < 2; t += DT) stepPlayerCombat(DT, { value: 100 }, 0, 0)
    expect(alive().length).toBe(0)
    expect(pc.holding).toBe(true)
    // thả nút: mũi tên bay ra sau đoạn buông dây ngắn (≈ 0.1 s)
    combatInput.held = false
    for (let t = 0; t < BOW_DRAW.release - BOW_DRAW.hold + 2 * DT; t += DT) stepPlayerCombat(DT, { value: 100 }, 0, 0)
    expect(alive().length).toBe(1)
    expect(pc.holding).toBe(false)
  })
})
