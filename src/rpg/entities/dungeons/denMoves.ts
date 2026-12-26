import { sfx } from '../../core/audio'
import { addMark, addNum, battle, type Mob } from '../battle'
import { player } from '../playerState'
import { isProp, spawnRoster, type Brain } from './brain'
import { fireJet } from './denHazards'
import { roots } from './rootHazards'
import { land, wake } from './roleAI'
import { hazards } from './hazards'

/* Đòn riêng của tổ goblin: ngủ gật, thổi còi gọi lính, đẩy khiên, bùa tăng sức, lò phun lửa. */

const SNORE = 2.2
/** Lính ngủ gật: chỉ tỉnh khi bị đánh, bị đồng đội gọi, hoặc người chơi chạm sát */
export function doze(m: Mob, b: Brain, dt: number, dist: number) {
  b.trailT -= dt
  if (b.trailT <= 0) {
    b.trailT = SNORE
    if (dist < 14) addNum(m.x, 1.7, m.z, 'z Z', '#cfe0ff')
  }
  if (dist < 1.1) wake(m, b)
}

const HORN = 2
const HORN_AFTER = 1
/** Lính cầm còi: vào trận 1 giây (trước khi áp sát) thì thổi còi 2 giây; trúng đòn là hỏng (brain.ts lo phần ngắt). true = đang thổi */
export function stepHorn(m: Mob, b: Brain, dt: number) {
  if (b.act === 'horn') {
    b.t += dt
    m.timer = HORN - b.t
    if (b.t < HORN) return true
    b.act = ''
    b.horn = false
    b.cd = 1
    m.state = 'recover'
    m.timer = 0.5
    callHelp(m, b)
    return true
  }
  if (!b.horn || b.act || (b.close += dt) < HORN_AFTER) return false
  b.close = 0
  b.act = 'horn'
  b.t = 0
  m.state = 'windup'
  m.timer = HORN
  addNum(m.x, 2.4, m.z, '📯 Horn! Hit it!', '#ffb347', true)
  sfx('horn')
  return true
}
/** Hai trinh sát chạy vào từ cửa phòng xa người chơi nhất */
function callHelp(m: Mob, b: Brain) {
  sfx('level')
  const gates = hazards.layout?.links.flatMap((k) => k.gates).filter((g) => g.room === b.room) ?? []
  let at = { x: m.x, z: m.z }
  let far = -1
  for (const g of gates) {
    const d = Math.hypot(g.x - player.x, g.z - player.z)
    if (d > far) {
      far = d
      const r = hazards.layout!.rooms[b.room]
      const k = Math.hypot(r.x - g.x, r.z - g.z) || 1
      at = { x: g.x + ((r.x - g.x) / k) * 1.6, z: g.z + ((r.z - g.z) / k) * 1.6 }
    }
  }
  for (const s of [-0.8, 0.8]) {
    const c = spawnRoster('den-scout', at.x + s, at.z, { level: m.level, room: b.room, difficulty: 'normal', minion: true })
    c.hp = c.max = Math.round(c.max * 0.6)
    c.state = 'chase'
  }
  addNum(at.x, 2.2, at.z, 'Reinforcements!', '#ffb347', true)
}

const SHOVE_AFTER = 3
const SHOVE_WARN = 0.55
/** Khiên sắt: đứng sát trước mặt quá 3 giây thì bị húc văng 4 m. true = đang húc */
export function stepShove(m: Mob, b: Brain, dt: number, dist: number) {
  if (b.act === 'shove') {
    b.t += dt
    m.timer = SHOVE_WARN - b.t
    if (b.t < SHOVE_WARN) return true
    b.act = ''
    b.cd = 1.4
    m.state = 'recover'
    m.timer = 0.9
    sfx('swing')
    if (dist < 2.7 && !battle.invulnerable()) {
      land(m, b, 0.6)
      const d = dist || 1
      Object.assign(roots.pull, { t: 0.25, x: (((player.x - m.x) / d) * 4) / 0.25, z: (((player.z - m.z) / d) * 4) / 0.25 })
    }
    return true
  }
  b.close = dist < 2.5 ? b.close + dt : 0
  if (b.act || m.state !== 'chase' || b.close < SHOVE_AFTER) return false
  b.close = 0
  b.act = 'shove'
  b.t = 0
  m.state = 'windup'
  m.timer = SHOVE_WARN
  addMark(m.x, m.z, 2.5, SHOVE_WARN)
  return true
}

const HEX = 1.2
const HEX_EVERY = 8
export const HEX_SECONDS = 6
export const HEX_BONUS = 1.2
/** Thầy bùa. dt = 0: hỏi còn đồng đội không (và bắt đầu niệm nếu tới lượt); dt > 0: đang niệm */
export function castHex(m: Mob, b: Brain, dt: number): boolean {
  let friends = 0
  for (const o of battle.mobs) if (o !== m && o.state !== 'dead' && o.brain && !isProp(o) && o.id !== m.id && o.brain.room === b.room && Math.hypot(o.x - m.x, o.z - m.z) < 12) friends++
  if (dt > 0) {
    b.t += dt
    m.timer = HEX - b.t
    if (b.t < HEX) return true
    b.act = ''
    b.cd = HEX_EVERY
    m.state = 'recover'
    m.timer = 0.5
    for (const o of battle.mobs) if (o !== m && o.state !== 'dead' && o.brain && !isProp(o) && o.brain.room === b.room && Math.hypot(o.x - m.x, o.z - m.z) < 12) o.brain.buffUntil = battle.time + HEX_SECONDS
    addNum(m.x, 2.4, m.z, 'Hex: +20% damage', '#d58cff', true)
    sfx('magic')
    return true
  }
  if (friends && b.cd <= 0) {
    b.act = 'cast'
    b.t = 0
    m.state = 'windup'
    m.timer = HEX
    addMark(m.x, m.z, 2, HEX)
  }
  return friends > 0
}

const JET_EVERY = 4
/** Lò rèn phế liệu: đứng yên, cứ 4 giây phun một vệt lửa về phía người chơi */
export function stepForge(m: Mob, b: Brain, dt: number) {
  if (Math.hypot(player.x - m.x, player.z - m.z) > 12) return
  b.t2 -= dt
  m.facing = Math.atan2(player.x - m.x, player.z - m.z)
  if (b.t2 > 0) return
  b.t2 = JET_EVERY
  m.flash = 0.2
  fireJet(m.x, m.z, m.level)
  sfx('zap')
}
