import { describe, expect, it } from 'vitest'
import { CLASSES, CLASS_ORDER, validateName, weaponBlock } from '../data/classes'
import { ITEMS } from '../data/items'
import { SKILLS } from '../data/skills'
import { loadGame } from '../core/save'
import { cannotEquip } from '../systems/character'
import { SAVE_VERSION, newGame } from '../systems/state'
import { playerStats } from '../systems/stats'

describe('class definitions', () => {
  it('each class has a real first weapon of its own type and its own skills', () => {
    for (const id of CLASS_ORDER) {
      const c = CLASSES[id]
      expect(ITEMS[c.firstWeaponId]?.weapon, id).toBe(c.weaponType)
      expect(c.skillIds).toEqual(SKILLS[c.weaponType].map((s) => s.id))
    }
  })

  it('new characters start unarmed (they buy a weapon) with their class base bonus', () => {
    const base = playerStats(newGame('warrior'))
    const archer = playerStats(newGame('archer'))
    const mage = playerStats(newGame('mage'))
    for (const id of CLASS_ORDER) expect(newGame(id).equip.weapon, id).toBeNull()
    expect(newGame().gold).toBeGreaterThanOrEqual(ITEMS['eq-wood-sword'].value) // đủ tiền mua vũ khí gỗ
    expect(archer.crit - base.crit).toBeCloseTo(5)
    expect(base.maxHp - mage.maxHp).toBe(20)
    expect(mage.maxMp - base.maxMp).toBe(30)
    const g = newGame('mage', 'Linh')
    expect(g.name).toBe('Linh')
    expect(g.mp).toBe(playerStats(g).maxMp) // bắt đầu đầy mana
  })
})

describe('weapon restriction', () => {
  it('blocks other weapon types with a clear message', () => {
    const s = newGame('warrior')
    s.bag[3] = { id: 'eq-wood-staff', qty: 1, uid: 50, rarity: 'common', plus: 0, affixes: [] }
    expect(cannotEquip(s, 3)).toBe('A Warrior cannot use a staff.')
    expect(weaponBlock('archer', 'sword')).toBe('An Archer cannot use a sword.')
    expect(weaponBlock('mage', 'staff')).toBe('')
    expect(weaponBlock('mage', undefined)).toBe('') // giáp: ai cũng mặc được
  })
})

describe('name validation', () => {
  it('accepts Vietnamese letters, numbers and inner spaces; trims and normalises', () => {
    const r = validateName('  Nguyễn  Văn A2 ')
    expect(r.ok && r.name).toBe('Nguyễn Văn A2')
    // dạng tổ hợp (NFD) được chuẩn hoá về NFC
    const nfd = validateName('Tue\u0302\u0301')
    expect(nfd.ok && nfd.name).toBe('Tuế')
  })
  it('rejects too short, too long and symbols', () => {
    expect(validateName(' a ').ok).toBe(false)
    expect(validateName('x'.repeat(17)).ok).toBe(false)
    expect(validateName('ừ'.repeat(16)).ok).toBe(true)
    expect(validateName('<script>').ok).toBe(false)
    expect(validateName('Ann😀').ok).toBe(false)
  })
})

describe('save v1 → v2 migration', () => {
  type Raw = Record<string, unknown> & { equip: Record<string, unknown>; bag: unknown[] }
  const v1 = (): Raw => {
    const g = structuredClone(newGame()) as unknown as Raw
    delete g.classId
    delete g.name
    g.version = 1
    return g
  }
  it('turns an old save into a Warrior and keeps everything', () => {
    const old = v1()
    const r = loadGame(old)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.state.classId).toBe('warrior')
    expect(r.state.name).toBe('Adventurer')
    expect(r.state.version).toBe(SAVE_VERSION)
    expect(r.state.equip.weapon?.id).toBe('eq-wood-sword')
    expect(r.state.gold).toBe(old.gold)
  })
  it('moves a non-sword weapon to the bag (or storage) instead of deleting it', () => {
    const old = v1()
    const bow = { id: 'eq-copper-bow', qty: 1, uid: 77, rarity: 'rare', plus: 2, affixes: [] }
    old.equip = { ...old.equip, weapon: bow }
    expect(ITEMS['eq-copper-bow']?.weapon).toBe('bow')
    let r = loadGame(old)
    expect(r.ok && r.state.bag.some((s) => s?.uid === 77)).toBe(true)
    expect(r.ok && r.state.equip.weapon?.id).toBe('eq-wood-sword')
    old.bag = old.bag.map(() => ({ id: 'ore-copper', qty: 1 }))
    r = loadGame(old)
    expect(r.ok && r.state.storage.some((s) => s?.uid === 77)).toBe(true)
  })
  it('still refuses damaged or newer saves', () => {
    expect(loadGame({ version: 1, gold: -5 }).ok).toBe(false)
    expect(loadGame({ ...v1(), version: 99 }).ok).toBe(false)
  })
})
