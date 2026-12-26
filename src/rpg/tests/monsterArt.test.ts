/// <reference types="node" />
// @vitest-environment node
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MONSTERS } from '../data/monsters'
import type { Mob } from '../entities/battle'
import { readMoves, type Moves } from '../entities/creatures/creatureModel'
import { CORPSE, motion, stepMotion, writeRows } from '../entities/creatures/creatureMotion'

const DIR = 'public/assets/models/creatures'
const IDS = readdirSync(DIR).filter((f) => f.endsWith('.bin')).map((f) => f.slice(0, -4))
const read = (id: string) => {
  const b = readFileSync(`${DIR}/${id}.bin`)
  return readMoves(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer)
}
/** Quái dựng bằng shader thạch, không có model */
const SLIMES = ['slime', 'slime-king']

describe('creature models', () => {
  it('every field monster has a model with all its files', () => {
    for (const id of Object.keys(MONSTERS).filter((k) => !MONSTERS[k].lair && !SLIMES.includes(k))) expect(IDS, id).toContain(id)
    for (const id of IDS) for (const f of [`${id}.glb`, `${id}_color.webp`, `${id}_orm.webp`, ...(read(id).moves.normal ? [`${id}_normal.webp`] : [])]) expect(existsSync(`${DIR}/${f}`), f).toBe(true)
  })

  it('baked motion covers every clip and holds only finite numbers', () => {
    for (const id of IDS) {
      const { moves, data, rows } = read(id)
      const clips = Object.values(moves.clips)
      for (const c of ['idle', 'walk', 'attack', 'death'] as const) expect(moves.clips[c], `${id} ${c}`).toBeDefined()
      expect(rows).toBe(Math.max(...clips.map((c) => c.at + c.frames)))
      expect(moves.clips.attack.strike, id).toBeGreaterThan(0.1)
      expect(moves.clips.walk.stride, id).toBeGreaterThan(0.1)
      // số thực 16 bit: mũ toàn 1 = vô cực / NaN
      expect(data.some((x) => (x & 0x7c00) === 0x7c00), id).toBe(false)
      const glb = readFileSync(`${DIR}/${id}.glb`)
      const json = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)))
      expect(json.skins[0].joints.length, id).toBe(moves.bones)
    }
  })
})

describe('creature motion', () => {
  const clips = (): Moves['clips'] => read('goblin-scout').moves.clips
  const mob = (state: Mob['state'], timer = 0, act = '', asleep = false) => ({ state, timer, act, asleep })

  it('winds up without striking, then strikes right after the warning ends', () => {
    const c = clips()
    const m = motion(1)
    for (let t = 0.6; t > 0; t -= 1 / 60) stepMotion(m, mob('windup', t), c, 0, 1 / 60)
    expect(m.act).toBe('attack')
    expect(m.u).toBeLessThan(c.attack.strike!)
    let hit = 0
    while (m.u < c.attack.strike! && hit < 1) {
      stepMotion(m, mob('recover', 0.8), c, 0, 1 / 60)
      hit += 1 / 60
    }
    expect(hit).toBeLessThan(0.15)
    for (let i = 0; i < 120; i++) stepMotion(m, mob('chase'), c, 0, 1 / 60)
    expect(m.act).toBeNull()
  })

  it('falls once, stays down, and gets up when it respawns', () => {
    const c = clips()
    const m = motion(1)
    for (let t = 0; t < CORPSE; t += 1 / 60) stepMotion(m, mob('dead'), c, 0, 1 / 60)
    expect([m.act, m.u]).toEqual(['death', 1])
    for (let i = 0; i < 60; i++) stepMotion(m, mob('idle'), c, 0, 1 / 60)
    expect(m.act).toBeNull()
  })

  it('keeps every sampled row inside its own clip', () => {
    const c = clips()
    const m = motion(7)
    const rows = new Float32Array(4)
    const mix = new Float32Array(2)
    for (let i = 0; i < 300; i++) {
      stepMotion(m, mob(i % 90 < 40 ? 'windup' : 'chase', 0.6 - (i % 90) / 60), c, 0.05, 1 / 60)
      writeRows(m, c, i / 60, 0, rows, mix, 0)
      expect(rows[0]).toBeLessThanOrEqual(c.idle.at + c.idle.frames - 1)
      expect(rows[1]).toBeGreaterThanOrEqual(c.walk.at)
      expect(rows[1]).toBeLessThanOrEqual(c.walk.at + c.walk.frames - 1)
      if (m.act) expect(rows[2]).toBeGreaterThanOrEqual(c.attack.at)
      expect(mix[1]).toBeLessThanOrEqual(1)
    }
  })
})
