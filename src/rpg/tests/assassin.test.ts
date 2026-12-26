import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { addColliders, resolveCollisions } from '../../shared/engine/colliders'
import { CLASSES } from '../data/classes'
import { SKILLS } from '../data/skills'
import { MONSTERS } from '../data/monsters'
import { rng } from '../core/rng'
import { battle, hitMob, hurtPlayer, resetBattle, spawnMob, stepShots } from '../entities/battle'
import { findBlink } from '../entities/blink'
import { stepMobs } from '../entities/mobAI'
import { combatInput, pc, resetPlayerCombat, stepPlayerCombat } from '../entities/playerCombat'
import { player } from '../entities/playerState'
import { hidden, isBehind, stealth } from '../entities/stealth'
import { attackPower } from '../systems/combat'
import { generateFloor, roomAt } from '../systems/dungeonGen'
import { useRpg } from '../systems/rpgStore'
import { buildDungeon, gateCollider } from '../world/dungeonLayout'
import { runtime } from '../world/runtime'
import { createCharacter } from '../../shared/character/characterLoader'
import { armedGame } from './helpers'

/*
 * Sát thủ (new-classes.md mục 6): đâm lén, lướt, ẩn thân, 4 kỹ năng.
 */

const DT = 1 / 60
const stamina = { value: 100 }
let hurt: number[] = []
let off: (() => void)[] = []

/** Một bước mô phỏng như RpgPlayer: người chơi, quái, đạn */
function tick(n = 1, mobs = true) {
  for (let i = 0; i < n; i++) {
    stepPlayerCombat(DT, stamina, 0, 0)
    battle.time += DT
    if (mobs) stepMobs(DT)
    stepShots(DT, attackPower(useRpg.getState().game), 0)
  }
}
const cast = (i: number) => {
  pc.cds[i] = 0
  combatInput.skill = i
  tick(1, false)
}
const mp = () => useRpg.getState().game.mp
/** Quái nhiều máu đứng yên, nhìn theo `facing` */
function dummy(x: number, z: number, facing = 0, id = 'field-wolf') {
  const m = spawnMob(id, x, z)
  m.hp = m.max = 1e9
  m.def = 0
  m.facing = facing
  return m
}
function setup(classId: 'assassin' | 'warrior' = 'assassin') {
  const g = armedGame(classId)
  g.level = 30
  g.mp = 100000
  useRpg.setState({ game: g })
  battle.pdef = 0
}
/** Sát thương trung bình của một đòn hệ số 1, không chí mạng */
function average(m: ReturnType<typeof dummy>) {
  const hp0 = m.hp
  for (let i = 0; i < 400; i++) hitMob(m, 1000, 1, 0)
  return (hp0 - m.hp) / 400
}

beforeEach(() => {
  runtime.current = { ...runtime.current, combat: true, bound: undefined, floorAt: () => 0 }
  resetBattle(1, false, 1)
  resetPlayerCombat()
  hurt = []
  battle.onHurt = (n) => hurt.push(n)
  Object.assign(player, { x: 0, y: 0, z: 0, facing: 0 })
  stamina.value = 100
  setup()
})
afterEach(() => {
  off.forEach((f) => f())
  off = []
})

describe('assassin passive and dash', () => {
  it('has four finished skills with the design costs', () => {
    expect(CLASSES.assassin.skillIds).toEqual(['shadowstep', 'knives', 'vanish', 'blossom'])
    expect(CLASSES.assassin.upcoming).toBeUndefined()
    expect(SKILLS.dagger.map((s) => s.cd)).toEqual([7, 9, 20, 30])
    expect(SKILLS.dagger.map((s) => s.mp)).toEqual([10, 18, 25, 40])
  })

  it('Backstab adds 30% inside the 120° arc behind the target, only with daggers', () => {
    const m = dummy(0, 2) // nhìn về +z: người chơi ở sau lưng
    const back = average(m)
    m.facing = Math.PI
    const front = average(m)
    expect(back / front).toBeGreaterThan(1.27)
    expect(back / front).toBeLessThan(1.33)
    m.facing = (59 * Math.PI) / 180
    expect(isBehind(m, (120 * Math.PI) / 180)).toBe(true)
    m.facing = (61 * Math.PI) / 180
    expect(isBehind(m, (120 * Math.PI) / 180)).toBe(false)
    m.facing = 0
    setup('warrior')
    expect(average(m) / front).toBeCloseTo(1, 1)
  })

  it('marks backstab numbers with a dagger', () => {
    hitMob(dummy(0, 2), 100, 1, 0)
    expect(battle.nums.some((n) => n.alive && n.text.startsWith('🗡️'))).toBe(true)
  })

  it('right click dashes once for 20 stamina, can be hit meanwhile, and never slows walking', () => {
    combatInput.block = true
    let moving = 0
    for (let i = 0; i < 40; i++) if (stepPlayerCombat(DT, stamina, 1, 0) === 0) moving++
    // 3 m ở 10 m/s = 0.3 giây
    expect(moving * DT * 10).toBeGreaterThan(2.9)
    expect(moving * DT * 10).toBeLessThan(3.3)
    expect(pc.dodgeX).toBe(1)
    expect(stamina.value).toBe(80)
    expect(stepPlayerCombat(DT, stamina, 0, 0)).toBe(1)
    combatInput.block = true
    tick(2)
    hurtPlayer(100, 1, 0, 2)
    expect(hurt).toHaveLength(1)
    resetPlayerCombat()
    stamina.value = 10
    combatInput.block = true
    tick(1)
    expect(pc.dodgeT).toBe(0)
    expect(stamina.value).toBe(10)
  })
})

describe('Shadow Step', () => {
  it('lands behind the target, facing it, and strikes', () => {
    const m = dummy(0, 6, Math.PI) // nhìn về phía người chơi
    cast(0)
    expect(player.z).toBeGreaterThan(6)
    expect(isBehind(m, 2)).toBe(true)
    expect(Math.cos(player.facing)).toBeCloseTo(-1)
    expect(m.hp).toBeLessThan(m.max)
  })

  it('without a target in range costs nothing', () => {
    dummy(0, 9)
    const before = mp()
    cast(0)
    expect(mp()).toBe(before)
    expect(pc.cds[0]).toBe(0)
    expect(player.z).toBe(0)
    expect(useRpg.getState().toast?.text).toMatch(/needs a target/)
  })

  it('picks a spot beside the target when its back is against a wall or a cliff', () => {
    const m = dummy(0, 5, Math.PI)
    off.push(addColliders([{ kind: 'box', x: 0, z: 6, rotY: 0, hw: 5, hd: 0.3 }]))
    const p = findBlink(8)!
    expect(p.z).toBeLessThan(5.7)
    off.pop()!()
    runtime.current.floorAt = (_x, z) => (z > 5.5 ? -10 : 0)
    const q = findBlink(8)!
    expect(q.mob).toBe(m)
    expect(q.z).toBeLessThanOrEqual(5.5)
  })

  it('does not reach a target on the other side of a wall', () => {
    dummy(0, 5, Math.PI)
    off.push(addColliders([{ kind: 'box', x: 0, z: 2.5, rotY: 0, hw: 20, hd: 0.05 }]))
    expect(findBlink(8)).toBeNull()
  })

  it('never crosses a wall or leaves the room in 1,000 random dungeon casts', () => {
    const r = rng(99)
    const ids = Object.keys(MONSTERS)
    let landed = 0
    let tries = 0
    for (let s = 0; landed < 1000 && s < 400; s++) {
      const f = generateFloor({ zone: 1, floor: 1, floors: 3, seed: s, ores: [], tag: 'deerbrook' })
      const b = buildDungeon(f)
      // mọi cửa đều khoá: điểm đến phải ở cùng phòng với người chơi
      const locked = f.rooms.flatMap((rm) => b.gates.filter((g) => g.room === rm.i)).map(gateCollider)
      const remove = addColliders([...b.colliders, ...locked])
      for (const rm of f.rooms.filter((x) => x.type === 'combat' || x.type === 'boss')) {
        for (let k = 0; k < 6; k++) {
          tries++
          resetBattle(1, true, s)
          const at = () => resolveCollisions(rm.x + (r() - 0.5) * rm.w, rm.z + (r() - 0.5) * rm.d, 0.3, 0)
          Object.assign(player, at())
          // một con trong phòng, một con ngay ngoài tường
          const inside = at()
          spawnMob(ids[Math.floor(r() * ids.length)], inside.x, inside.z).facing = r() * 7
          spawnMob('slime', rm.x + rm.w / 2 + 1.2, player.z)
          const p = findBlink(8)
          if (!p) continue
          landed++
          expect(roomAt(f, p.x, p.z)).toBe(rm.i)
          const q = resolveCollisions(p.x, p.z, 0.3, 0)
          expect(Math.hypot(q.x - p.x, q.z - p.z)).toBeLessThan(0.01)
        }
      }
      remove()
    }
    expect(landed).toBeGreaterThanOrEqual(1000)
    // hầu hết lần thử phải thành công, không phải né bằng cách luôn từ chối
    expect(landed / tries).toBeGreaterThan(0.4)
  })
})

describe('Venom Knives', () => {
  it('throws three knives that poison for 15% attack per second', () => {
    const m = dummy(0, 3, Math.PI)
    cast(1)
    expect(battle.shots.filter((s) => s.alive && s.kind === 7)).toHaveLength(3)
    tick(20, false)
    expect(battle.shots.some((s) => s.alive)).toBe(false)
    expect(battle.nums.filter((n) => n.alive)).toHaveLength(3)
    expect(m.poisonDps).toBe(Math.max(1, Math.round(attackPower(useRpg.getState().game) * 0.15)))
    expect(m.poisonUntil - battle.time).toBeGreaterThan(4.5)
  })
})

describe('Vanish', () => {
  it('lasts 4 seconds; monsters lose you and search the last seen spot, bosses do not', () => {
    const m = dummy(0, 7)
    const boss = dummy(8, 0, 0, 'slime-king')
    tick(5)
    expect(m.state).toBe('chase')
    cast(2)
    expect(hidden()).toBe(true)
    player.x = -30
    tick(120)
    expect(m.state).toBe('search')
    expect(Math.hypot(m.x, m.z)).toBeLessThan(1)
    expect(boss.state).not.toBe('search')
    tick(130)
    expect(hidden()).toBe(false)
    expect(['return', 'idle', 'patrol']).toContain(m.state)
  })

  it('monsters notice you again when it ends nearby; idle ones do not notice you while hidden', () => {
    cast(2)
    const m = dummy(0, 5)
    tick(60)
    expect(['idle', 'patrol']).toContain(m.state)
    tick(200)
    expect(['idle', 'patrol', 'return', 'search']).not.toContain(m.state)
  })

  it('attacking ends it and only the first hit is a critical for 1.5×', () => {
    const m = dummy(0, 1.2, Math.PI)
    const open = average(m)
    cast(2)
    combatInput.attack = true
    battle.nums.forEach((n) => (n.alive = false))
    const hp0 = m.hp
    tick(1, false)
    expect(hidden()).toBe(false)
    const first = hp0 - m.hp
    // 0.65 (nhát thường) × 1.5 chí mạng × 1.5 mở màn
    const expected = (open / 1000) * attackPower(useRpg.getState().game) * 0.65 * 2.25
    expect(first).toBeGreaterThan(expected * 0.85 - 1)
    expect(first).toBeLessThan(expected * 1.15 + 1)
    expect(average(m) / open).toBeCloseTo(1, 1)
  })

  it('taking damage ends it without the bonus; dodging does not end it', () => {
    cast(2)
    pc.iframes = 1
    hurtPlayer(10, 1, 0, 2)
    expect(hidden()).toBe(true)
    pc.iframes = 0
    hurtPlayer(10, 1, 0, 2)
    expect(hidden()).toBe(false)
    expect(stealth.ambushUntil).toBe(0)
  })

  it('a refused skill does not reveal you', () => {
    cast(2)
    cast(0) // Shadow Step không có mục tiêu
    expect(hidden()).toBe(true)
  })

  it('the character turns see-through and back, weapons included', () => {
    const ch = createCharacter('assassin', { weapon: 'dagger' })
    const parts = () => {
      const out: number[] = []
      ch.root.traverse((o) => {
        const mat = (o as { material?: { opacity: number } }).material
        if (mat) out.push(mat.opacity)
      })
      return out
    }
    ch.setGhost(true)
    expect(parts().length).toBeGreaterThanOrEqual(4)
    expect(parts().every((o) => o === 0.45)).toBe(true)
    ch.setGhost(false)
    expect(parts().every((o) => o === 1)).toBe(true)
  })
})

describe('Death Blossom', () => {
  it('strikes 8 times in 0.8 s while untouchable, and blocks other actions', () => {
    const m = dummy(0, 1.5, Math.PI)
    cast(3)
    let hits = 0
    let last = m.hp
    for (let i = 0; i < 47; i++) {
      combatInput.attack = combatInput.dodge = !!pc.flurry && pc.flurryLeft > 1
      tick(1, false)
      hurtPlayer(100, 1, 0, 2)
      if (m.hp < last) hits++
      last = m.hp
    }
    expect(hits).toBe(8)
    expect(hurt).toHaveLength(0)
    combatInput.attack = combatInput.dodge = false
    tick(10, false)
    hurtPlayer(100, 1, 0, 2)
    expect(hurt).toHaveLength(1)
  })
})
