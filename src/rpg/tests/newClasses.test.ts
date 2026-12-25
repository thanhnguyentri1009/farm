import { beforeEach, describe, expect, it } from 'vitest'
import { CLASSES, CLASS_ORDER, weaponBlock, type ClassId } from '../data/classes'
import { CITIES } from '../data/cities'
import { ITEMS, TIER, TIERS, WEAPON_KINDS, equipId } from '../data/items'
import { RECIPES } from '../data/recipes'
import { shopStock } from '../data/shops'
import { loadGame } from '../core/save'
import { rng } from '../core/rng'
import { attackPower, rollEquipment } from '../systems/combat'
import { newGame } from '../systems/state'
import { playerStats } from '../systems/stats'
import { createCharacter } from '../../shared/character/characterLoader'
import { SKILLS } from '../data/skills'
import { battle, resetBattle, spawnMob } from '../entities/battle'
import { combatInput, resetPlayerCombat, stepPlayerCombat } from '../entities/playerCombat'
import { player } from '../entities/playerState'
import { runtime } from '../world/runtime'
import { useRpg } from '../systems/rpgStore'
import { armedGame } from './helpers'

const NEW: ClassId[] = ['assassin', 'guardian', 'summoner', 'healer']

describe('four new classes', () => {
  it('seven classes are selectable, with the Warrior first and unique accents', () => {
    expect(CLASS_ORDER).toHaveLength(7)
    expect(CLASS_ORDER[0]).toBe('warrior')
    expect(new Set(CLASS_ORDER.map((id) => CLASSES[id].accentColor)).size).toBe(7)
    for (const id of NEW) {
      const c = CLASSES[id]
      expect(c.passive, id).toBeTruthy()
      // kỹ năng đã làm (Hộ vệ) hoặc danh sách "Coming soon": đều mở ở cấp 3, 8, 15, 22
      const levels = SKILLS[c.weaponType].length ? SKILLS[c.weaponType].map((s) => s.level) : c.upcoming?.map((s) => s.level)
      expect(levels, id).toEqual([3, 8, 15, 22])
    }
  })

  it('base bonuses follow the design table and old classes are unchanged', () => {
    const base = playerStats(newGame('warrior'))
    const ref = { hp: base.maxHp - 20, def: base.def - 3, atk: base.atk, matk: base.matk, mp: base.maxMp, crit: base.crit }
    const a = playerStats(newGame('assassin'))
    expect(a.atk - ref.atk).toBe(2)
    expect(a.crit - ref.crit).toBeCloseTo(8)
    expect(a.maxHp - ref.hp).toBe(-10)
    const g = playerStats(newGame('guardian'))
    expect([g.maxHp - ref.hp, g.def - ref.def, g.atk - ref.atk]).toEqual([40, 6, -2])
    const s = playerStats(newGame('summoner'))
    expect([s.matk - ref.matk, s.maxMp - ref.mp]).toEqual([2, 30])
    const h = playerStats(newGame('healer'))
    expect([h.matk - ref.matk, h.maxMp - ref.mp, h.maxHp - ref.hp]).toEqual([2, 25, 10])
  })

  it('every new weapon type has 5 tiers, is sold at the weapon shop and can be crafted', () => {
    for (const w of ['dagger', 'mace', 'tome', 'holy'] as const) {
      for (const t of TIERS) {
        const it = ITEMS[equipId(t, w)]
        expect(it?.weapon, `${t} ${w}`).toBe(w)
        expect(it.level).toBe(TIER[t].level)
        const power = (it.stats?.atk ?? 0) + (it.stats?.matk ?? 0)
        expect(power).toBe(Math.round(TIER[t].atk * (w === 'mace' ? 0.9 : 1)))
        if (t !== 'wood') expect(RECIPES.some((r) => r.output === it.id)).toBe(true)
      }
      expect(ITEMS[equipId('copper', w)].stats?.[w === 'tome' || w === 'holy' ? 'matk' : 'atk']).toBeGreaterThan(0)
      expect(shopStock('weapons', CITIES[0])).toContain(equipId('wood', w))
    }
    expect(ITEMS['eq-wood-tome'].name).toBe('Apprentice Spellbook')
    expect(ITEMS['eq-iron-tome'].name).toBe('Iron-Bound Spellbook')
  })

  it('other classes cannot use the new weapons, with a clear message', () => {
    expect(weaponBlock('warrior', 'dagger')).toBe('A Warrior cannot use twin daggers.')
    expect(weaponBlock('assassin', 'sword')).toBe('An Assassin cannot use a sword.')
    expect(weaponBlock('healer', 'holy')).toBe('')
  })

  it('magic weapons (tome, holy staff) hit with MATK, daggers and maces with ATK', () => {
    expect(attackPower(armedGame('summoner'))).toBe(playerStats(armedGame('summoner')).matk)
    expect(attackPower(armedGame('healer'))).toBe(playerStats(armedGame('healer')).matk)
    expect(attackPower(armedGame('assassin'))).toBe(playerStats(armedGame('assassin')).atk)
  })

  it('about 60% of weapon drops match the player class weapon', () => {
    const r = rng(7)
    let weapons = 0
    let own = 0
    for (let i = 0; i < 4000; i++) {
      const it = ITEMS[rollEquipment(r, 2, 'drop', 0, 'tome').id]
      if (!it.weapon) continue
      weapons++
      if (it.weapon === 'tome') own++
    }
    expect(own / weapons).toBeGreaterThan(0.55)
    expect(own / weapons).toBeLessThan(0.65)
    expect(WEAPON_KINDS.filter((k) => k !== 'tome').every((k) => ITEMS[equipId('iron', k)])).toBe(true)
  })

  it('a new-class save loads back as the same class; unknown classes are refused', () => {
    const g = newGame('summoner', 'Bram')
    const back = loadGame(JSON.parse(JSON.stringify(g)))
    expect(back.ok && back.state.classId).toBe('summoner')
    expect(loadGame({ ...JSON.parse(JSON.stringify(g)), classId: 'pirate' }).ok).toBe(false)
  })

  it('each new class model holds its own weapon (twin daggers in both hands, mace with a tower shield)', () => {
    const a = createCharacter('assassin', { weapon: 'dagger' })
    expect(a.model.getObjectByName('handslotR')!.getObjectByName('dagger')).toBeTruthy()
    expect(a.model.getObjectByName('handslotL')!.getObjectByName('dagger')).toBeTruthy()
    const g = createCharacter('guardian', { weapon: 'mace' })
    expect(g.model.getObjectByName('handslotR')!.getObjectByName('mace')).toBeTruthy()
    expect(g.model.getObjectByName('handslotL')!.getObjectByName('towerShield')).toBeTruthy()
    // mũ trụ kín: không hiện lớp mặt
    expect(g.model.getObjectByName('face')!.visible).toBe(false)
    expect(createCharacter('summoner', { weapon: 'tome' }).model.getObjectByName('tome')).toBeTruthy()
    expect(createCharacter('healer', { weapon: 'holy' }).model.getObjectByName('holy')).toBeTruthy()
  })
})

describe('new class basic attacks', () => {
  const DT = 1 / 60
  beforeEach(() => {
    runtime.current = { ...runtime.current, combat: true }
    resetBattle(1, false, 1)
    resetPlayerCombat()
    player.x = 0
    player.z = 0
    player.facing = 0
  })

  it('twin daggers chain four quick hits on a monster in front', () => {
    useRpg.setState({ game: armedGame('assassin') })
    spawnMob('slime', 0, 1.2)
    const m = battle.mobs[0]
    const hp0 = m.hp
    let hits = 0
    let last = m.hp
    for (let t = 0; t < 2.05 && m.state !== 'dead'; t += DT) {
      combatInput.attack = true
      stepPlayerCombat(DT, { value: 100 }, 0, 0)
      if (m.hp < last) hits++
      last = m.hp
    }
    expect(hp0 - m.hp).toBeGreaterThan(0)
    // 2 nhát / giây: khoảng 4 nhát trong 2 giây
    expect(hits).toBeGreaterThanOrEqual(3)
    expect(hits).toBeLessThanOrEqual(5)
  })

  it('tome and holy staff shoot their own coloured bolts', () => {
    for (const [id, fx] of [['summoner', 6], ['healer', 5]] as const) {
      resetBattle(1, false, 1)
      resetPlayerCombat()
      useRpg.setState({ game: armedGame(id) })
      combatInput.attack = true
      stepPlayerCombat(DT, { value: 100 }, 0, 0)
      const shot = battle.shots.find((s) => s.alive)
      expect(shot?.kind, id).toBe(fx)
    }
  })
})
