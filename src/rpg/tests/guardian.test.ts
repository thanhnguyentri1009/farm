import { beforeEach, describe, expect, it } from 'vitest'
import { CLASSES } from '../data/classes'
import { SKILLS } from '../data/skills'
import { battle, hurtPlayer, resetBattle, spawnMob } from '../entities/battle'
import { absorbShield, guard } from '../entities/guard'
import { stepMobs } from '../entities/mobAI'
import { combatInput, guardFactor, pc, resetPlayerCombat, stepPlayerCombat } from '../entities/playerCombat'
import { player } from '../entities/playerState'
import { useRpg } from '../systems/rpgStore'
import { playerStats } from '../systems/stats'
import { runtime } from '../world/runtime'
import { armedGame } from './helpers'

/*
 * Hộ vệ (new-classes.md mục 7): đỡ phía trước, phản đòn, vỡ thế, 4 kỹ năng.
 */

const DT = 1 / 60
const stamina = { value: 100 }
let hurt: number[] = []

/** Một bước mô phỏng như RpgPlayer: lệnh của người chơi rồi quái, thời gian chạy tiếp */
function tick(n = 1) {
  for (let i = 0; i < n; i++) {
    stepPlayerCombat(DT, stamina, 0, 0)
    battle.time += DT
    stepMobs(DT)
  }
}

/** Đòn cận chiến ATK 100 từ (x, z); trả về sát thương nhận */
function hitFrom(x: number, z: number, opts: Parameters<typeof hurtPlayer>[4] = {}) {
  hurt = []
  hurtPlayer(100, 1, x, z, opts)
  return hurt[0] ?? 0
}

function setup(classId: 'guardian' | 'warrior' = 'guardian', level = 30) {
  const g = armedGame(classId)
  g.level = level
  useRpg.setState({ game: g })
  battle.pdef = 0
}

beforeEach(() => {
  runtime.current = { ...runtime.current, combat: true }
  resetBattle(1, false, 1)
  resetPlayerCombat()
  hurt = []
  battle.onHurt = (amount) => hurt.push(amount)
  player.x = 0
  player.z = 0
  player.facing = 0
  stamina.value = 100
})

describe('guardian block and riposte', () => {
  it('blocks 80% from the front for 12 stamina, nothing from behind', () => {
    setup()
    const open = hitFrom(0, 2)
    combatInput.block = true
    tick(30) // giơ khiên đã lâu: quá cửa sổ phản đòn
    const front = hitFrom(0, 2)
    expect(front / open).toBeLessThan(0.3)
    expect(stamina.value).toBe(88)
    // 60° lệch sang bên vẫn trong góc 140°; sau lưng thì không đỡ
    expect(hitFrom(Math.sin(1), Math.cos(1)) / open).toBeLessThan(0.3)
    expect(hitFrom(0, -2) / open).toBeGreaterThan(0.8)
  })

  it('a block raised just before a melee hit stops it, strikes back and restores stamina', () => {
    setup()
    const m = spawnMob('field-wolf', 0, 1.5)
    stamina.value = 50
    combatInput.block = true
    tick(6) // 0.1 s: trong cửa sổ 0.25 s
    const hp0 = m.hp
    expect(hitFrom(m.x, m.z, { melee: m })).toBe(0)
    expect(m.hp).toBeLessThan(hp0)
    expect(stamina.value).toBe(65)
    // bắn từ xa: không phản đòn được, chỉ đỡ
    expect(hitFrom(0, 5)).toBeGreaterThan(0)
  })

  it('runs out of stamina: guard breaks, the hit lands in full and blocking stops for 1.5 s', () => {
    setup()
    const open = hitFrom(0, 2)
    combatInput.block = true
    tick(30)
    stamina.value = 5
    expect(hitFrom(0, 2) / open).toBeGreaterThan(0.8)
    stamina.value = 100
    tick(60) // 1 s: vẫn vỡ thế
    expect(hitFrom(0, 2) / open).toBeGreaterThan(0.8)
    tick(40)
    expect(hitFrom(0, 2) / open).toBeLessThan(0.3)
  })

  it('boss attacks marked unblockable ignore the shield', () => {
    setup()
    const open = hitFrom(0, 2)
    combatInput.block = true
    tick(30)
    expect(hitFrom(0, 2, { unblockable: true }) / open).toBeGreaterThan(0.8)
  })

  it('blocking slows walking to 45%', () => {
    setup()
    combatInput.block = true
    tick(1)
    expect(stepPlayerCombat(DT, stamina, 0, 0)).toBeCloseTo(0.45)
  })

  it('the Warrior sword block is unchanged: 60% from the front, no stamina', () => {
    setup('warrior')
    const open = hitFrom(0, 2)
    combatInput.block = true
    tick(30)
    const r = hitFrom(0, 2) / open
    expect(r).toBeGreaterThan(0.3)
    expect(r).toBeLessThan(0.5)
    expect(stamina.value).toBe(100)
  })
})

describe('guardian skills', () => {
  it('has four skills at levels 3, 8, 15, 22 with their own cooldowns', () => {
    expect(CLASSES.guardian.skillIds).toEqual(['bash', 'taunt', 'bulwark', 'quake'])
    expect(SKILLS.mace.map((s) => s.cd)).toEqual([7, 14, 20, 30])
    expect(SKILLS.mace.map((s) => s.mp)).toEqual([10, 18, 25, 40])
  })

  it('Shield Bash stuns a monster so its attack is cancelled; bosses are immune', () => {
    setup()
    const m = spawnMob('field-wolf', 0, 2.5)
    m.state = 'chase'
    combatInput.skill = 0
    tick(1)
    expect(m.stunUntil).toBeGreaterThan(battle.time + 1.3)
    tick(60) // 1 s choáng: không đánh
    expect(hurt.length).toBe(0)
    expect(m.state).not.toBe('windup')
    const boss = spawnMob('slime-king', 0, 4)
    pc.cds[0] = 0
    combatInput.skill = 0
    tick(1)
    expect(boss.stunUntil).toBe(0)
  })

  it('Taunt pulls monsters past their leash and cuts damage taken by 20%', () => {
    setup()
    const m = spawnMob('field-wolf', 0, 6)
    combatInput.skill = 1
    tick(1)
    expect(m.state).toBe('chase')
    expect(guardFactor()).toBeCloseTo(0.8)
    m.homeX = 100 // đã ở xa chỗ sinh: bình thường sẽ quay về
    tick(1)
    expect(m.state).not.toBe('return')
    tick(60 * 5)
    expect(guardFactor()).toBe(1)
  })

  it('Bulwark adds a shield of 25% max HP that is used before HP and fades after 8 s', () => {
    setup()
    const max = playerStats(useRpg.getState().game).maxHp
    combatInput.skill = 2
    tick(1)
    expect(guard.shield).toBe(Math.round(max * 0.25))
    expect(useRpg.getState().shield).toBe(Math.round(max * 0.25))
    const s0 = guard.shield
    expect(absorbShield(10)).toBe(0)
    expect(guard.shield).toBe(s0 - 10)
    expect(absorbShield(s0)).toBe(10) // phần vượt lá chắn trừ vào HP
    combatInput.skill = 2
    pc.cds[2] = 0
    tick(1)
    tick(60 * 8 + 5)
    expect(guard.shield).toBe(0)
    expect(useRpg.getState().shield).toBe(0)
  })

  it('Earthquake hits everything within 6 m and slows them; bosses for half as long', () => {
    setup()
    const a = spawnMob('field-wolf', 3, 3)
    const far = spawnMob('field-wolf', 0, 9)
    const boss = spawnMob('slime-king', -4, 0)
    const hp = [a.hp, far.hp, boss.hp]
    combatInput.skill = 3
    tick(1)
    expect(a.hp).toBeLessThan(hp[0])
    expect(far.hp).toBe(hp[1])
    expect(a.slowUntil - battle.time).toBeGreaterThan(3.8)
    expect(boss.slowUntil - battle.time).toBeLessThan(2.1)
    expect(boss.hp).toBeLessThan(hp[2])
  })
})
