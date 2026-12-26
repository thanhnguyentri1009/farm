import { resolveCollisions } from '../../../shared/engine/colliders'
import { MONSTERS } from '../../data/monsters'
import { sfx } from '../../core/audio'
import { addMark, addShot, battle, hurtPlayer, type Mob } from '../battle'
import { moveToward } from '../mobMove'
import { playerFx } from '../playerFx'
import { player } from '../playerState'
import { stealth } from '../stealth'
import { ELITE } from '../../data/monsters'
import { stepBoss } from './bossAI'
import { healMob, isProp, spawnRoster, type Brain } from './brain'
import { castHeal, gnaw, stepBurst, vineLash } from './rootMoves'
import { chipWalls, throwStone } from './denHazards'
import { HEX_BONUS, castHex, doze, stepForge, stepHorn, stepShove } from './denMoves'

/*
 * AI theo vai trò trong hầm (dungeons.md 6.3): giật mình → áp sát theo kiểu của vai trò → báo đòn → đánh → hở.
 * Cả phòng chia nhau lượt đánh: tối đa 2 con cận chiến ra đòn cùng lúc, đánh xa cách nhau 0.6 giây.
 */

const SIGHT = 12
const HEAR = 6
const SIGHT_COS = Math.cos(Math.PI / 3)
const PACK = 8
const MAX_MELEE = 2
const RANGED_GAP = 0.6

/** Đòn riêng của từng quái. reach = đứng trong khoảng này thì ra đòn */
type Move = { windup: number; time: number; recover: number; reach: number; dist: number; radius: number; line?: boolean; mult: number; cd: number; /** bắn vào chỗ người chơi đứng */ shoot?: boolean; hop?: number; /** nhát thứ hai sau bấy nhiêu giây, ngắm và báo lại */ beat?: number }
const MOVES: Record<string, Move> = {
  slime: { windup: 0.6, time: 0.38, recover: 0.9, reach: 3, dist: 3, radius: 1.1, mult: 1, cd: 0.9, hop: 1.1 },
  slimeling: { windup: 0.5, time: 0.18, recover: 0.7, reach: 1.5, dist: 1.1, radius: 0.8, mult: 1, cd: 0.8 },
  'moss-bat': { windup: 0.55, time: 0.5, recover: 1.2, reach: 6, dist: 7, radius: 0.8, line: true, mult: 1, cd: 1.6 },
  'acid-slime': { windup: 0.75, time: 0.1, recover: 0.8, reach: 11, dist: 0, radius: 1.5, mult: 1, cd: 1.7, shoot: true },
  'stone-slime': { windup: 0.85, time: 0.8, recover: 0.9, reach: 5.5, dist: 6, radius: 1, line: true, mult: 1.1, cd: 2 },
  'shroom-runner': { windup: 0.5, time: 0.2, recover: 0.7, reach: 1.7, dist: 1.2, radius: 0.85, mult: 1, cd: 0.8 },
  'bark-beetle': { windup: 0.8, time: 0.25, recover: 1.5, reach: 2.2, dist: 1.5, radius: 1.15, mult: 1, cd: 1.4 },
  'fang-squirrel': { windup: 0.55, time: 0.42, recover: 1.1, reach: 5.5, dist: 5, radius: 1, mult: 1, cd: 1.5, hop: 2.2 },
  'hunter-vine': { windup: 0.8, time: 0.12, recover: 1, reach: 9, dist: 9, radius: 0.55, line: true, mult: 1, cd: 1.8 },
  'rot-spirit': { windup: 0.8, time: 0.1, recover: 0.9, reach: 11, dist: 0, radius: 1.1, mult: 0.8, cd: 2, shoot: true },
  'den-scout': { windup: 0.5, time: 0.14, recover: 0.7, reach: 2, dist: 1.5, radius: 0.85, mult: 0.6, cd: 1.7, beat: 0.35 },
  'goblin-slinger': { windup: 0.75, time: 0.1, recover: 0.7, reach: 11, dist: 0, radius: 0.9, mult: 1, cd: 1.8, shoot: true },
  'den-warrior': { windup: 0.7, time: 0.18, recover: 1, reach: 2.3, dist: 1.7, radius: 1.15, mult: 0.75, cd: 1.3, beat: 0.5 },
  'goblin-shield': { windup: 0.75, time: 0.2, recover: 1.3, reach: 2.2, dist: 1.5, radius: 1.1, mult: 1, cd: 1.6 },
  'goblin-shaman': { windup: 0.8, time: 0.1, recover: 0.9, reach: 11, dist: 0, radius: 1.1, mult: 0.9, cd: 2, shoot: true },
}
const FALLBACK = MOVES.slime

const share = { rangedAt: -9, attacks: 0, seen: -1 }
export function resetRoles() {
  share.rangedAt = -9
  share.attacks = playerFx.attack
}

const attacking = () => {
  let n = 0
  for (const m of battle.mobs) if (m.brain && m.state !== 'dead' && m.brain.act && m.brain.role !== 'ranged' && m.brain.role !== 'support' && !m.boss) n++
  return n
}
/** Đòn trúng người chơi, kèm hiệu ứng đặc tính tinh anh */
export function land(m: Mob, b: Brain, mult: number, unblockable = false) {
  const dealt = hurtPlayer(m.atk, mult * (b.buffUntil > battle.time ? HEX_BONUS : 1), m.x, m.z, unblockable ? { unblockable } : { melee: m })
  if (dealt <= 0) return
  if (b.affixes.includes('leech')) healMob(m, dealt * 0.3)
  if (b.affixes.includes('frost')) env.frostUntil = battle.time + 2
}
/** Làm chậm người chơi do đòn băng giá (cộng vào tốc độ ở hazards) */
export const env = { frostUntil: 0 }

const turn = (m: Mob, dt: number, k = 8) => {
  const want = Math.atan2(player.x - m.x, player.z - m.z)
  m.facing += Math.atan2(Math.sin(want - m.facing), Math.cos(want - m.facing)) * Math.min(1, dt * k)
}

/** Đi tới điểm, tự vòng khi vướng cột / góc vách; kẹt 8 giây thì về chỗ sinh */
function walk(m: Mob, b: Brain, x: number, z: number, speed: number, dt: number, stop = 0) {
  let tx = x
  let tz = z
  if (b.detourT > 0) {
    b.detourT -= dt
    const a = Math.atan2(x - m.x, z - m.z) + b.detour
    tx = m.x + Math.sin(a) * 3
    tz = m.z + Math.cos(a) * 3
  }
  const ox = m.x
  const oz = m.z
  const d = moveToward(m, tx, tz, speed, dt, stop)
  if (Math.hypot(x - ox, z - oz) <= stop + 0.1) {
    b.stuck = 0
    return
  }
  if (d === -1 && Math.hypot(m.x - ox, m.z - oz) < speed * dt * 0.5) b.stuck += dt
  else b.stuck = Math.max(0, b.stuck - dt * 0.25)
  if (b.stuck > 0.5 && b.detourT <= 0) {
    b.detour = b.detour > 0 ? -1.2 : 1.2
    b.detourT = 0.9
  }
  if (b.stuck > 8) {
    m.x = m.homeX
    m.z = m.homeZ
    b.stuck = 0
  }
}

export function stepBrain(m: Mob, b: Brain, dt: number, unseen: boolean) {
  if (m.id === 'cocoon') return stepCocoon(m, b, dt)
  if (m.id === 'goblin-forge') return stepForge(m, b, dt)
  if (isProp(m)) return
  if (m.boss) return stepBoss(m, b, dt)
  const t = battle.time
  const dist = Math.hypot(player.x - m.x, player.z - m.z)
  const slow = m.slowUntil > t ? 0.5 : 1
  const speed = MONSTERS[m.id].speed * slow * (b.affixes.includes('stone') ? 0.8 : 1) * (b.affixes.includes('frenzy') && m.hp < m.max * 0.4 ? 1.25 : 1)
  if (b.affixes.length && m.state !== 'idle' && m.state !== 'patrol') stepAffixes(m, b, dt)
  b.cd = Math.max(0, b.cd - dt)

  // nấm chạy yếu máu: phồng lên rồi nổ thay cho đòn thường
  if (m.id === 'shroom-runner' && stepBurst(m, b, dt)) return
  if (b.act === 'cast') return m.id === 'goblin-shaman' ? castHex(m, b, dt) : castHeal(m, b, dt)
  if (b.act === 'horn') return stepHorn(m, b, dt)
  if (m.id === 'goblin-shield' && stepShove(m, b, dt, dist)) return
  if (b.act) return stepAct(m, b, dt)
  if (m.state === 'recover') {
    m.timer -= dt
    // dơi bay vút lên sau cú lao
    if (m.id === 'moss-bat') m.y = Math.min(2.4, m.y + dt * 4)
    if (m.timer <= 0) m.state = 'chase'
    return
  }
  if (m.id === 'moss-bat' && m.state !== 'windup') m.y += ((m.state === 'chase' ? 1.1 : 1.9) - m.y) * Math.min(1, dt * 3)

  switch (m.state) {
    case 'idle':
    case 'patrol': {
      if (b.asleep) return doze(m, b, dt, dist)
      // nhìn 12 m trong góc 120°, nghe 6 m
      const facing = dist > 0.01 ? ((player.x - m.x) * Math.sin(m.facing) + (player.z - m.z) * Math.cos(m.facing)) / dist : 1
      if (!unseen && (dist < HEAR || (dist < SIGHT && facing > SIGHT_COS))) return wake(m, b)
      m.timer -= dt
      if (m.timer <= 0) {
        m.state = m.state === 'idle' ? 'patrol' : 'idle'
        m.timer = 2 + battle.rand() * 2
        m.tx = m.homeX + (battle.rand() - 0.5) * 4
        m.tz = m.homeZ + (battle.rand() - 0.5) * 4
      }
      if (m.state === 'patrol' && speed > 0) moveToward(m, m.tx, m.tz, speed * 0.35, dt, 0.2)
      return
    }
    case 'windup':
    case 'return':
      m.state = 'chase'
      return
    case 'search':
      if (unseen) walk(m, b, stealth.seenX, stealth.seenZ, speed, dt, 0.6)
      else m.state = 'chase'
      return
  }
  // vừa bị đánh thức
  if (b.alert < 0) b.alert = 0.5
  if (b.alert > 0) {
    b.alert = Math.max(0, b.alert - dt)
    turn(m, dt)
    return
  }
  if (gnaw(m, b, dist, (x, z, stop) => walk(m, b, x, z, speed, dt, stop))) return
  if (unseen) {
    m.state = 'search'
    return
  }
  if (b.horn && stepHorn(m, b, dt)) return
  const mv = MOVES[m.id] ?? FALLBACK
  // hỗ trợ: đứng sau đồng đội và hồi máu; còn một mình mới tự bắn
  if (b.role === 'support' && (m.id === 'goblin-shaman' ? castHex(m, b, 0) : castHeal(m, b, 0))) {
    if (b.act) return
    if (dist < 8) walk(m, b, m.x * 2 - player.x, m.z * 2 - player.z, speed, dt)
    turn(m, dt)
    return
  }
  if (b.role === 'ranged' || b.role === 'support') {
    if (b.cd <= 0 && dist < mv.reach && t - share.rangedAt > RANGED_GAP) {
      share.rangedAt = t
      return begin(m, b, mv)
    }
    if (!speed) return turn(m, dt, 4)
    // giữ 7–11 m: lùi khi bị áp sát, đứng yên quay mặt khi vừa tầm
    if (dist < 6) walk(m, b, m.x * 2 - player.x, m.z * 2 - player.z, speed, dt)
    else if (dist > 10) walk(m, b, player.x, player.z, speed, dt, 8)
    turn(m, dt)
    return
  }
  const free = attacking() < MAX_MELEE
  if (b.role === 'assassin') {
    // lượn vòng quanh, chờ người chơi vừa đánh xong rồi lao vào
    const justHit = playerFx.attack !== share.seen
    share.seen = playerFx.attack
    if (b.cd <= 0 && free && dist < mv.reach && (justHit || dist < 2.5 || b.t2 > 2.2)) {
      b.t2 = 0
      return begin(m, b, mv)
    }
    b.t2 += dt
    // tầm ngắn hơn vòng lượn: rình đủ lâu thì xông thẳng vào
    if (b.cd <= 0 && free && b.t2 > 1.6 && mv.reach < 4) return walk(m, b, player.x, player.z, speed, dt, mv.reach * 0.7)
    const now = Math.atan2(m.x - player.x, m.z - player.z)
    // trinh sát goblin tìm đường ra sau lưng; con khác cứ lượn một chiều
    const back = Math.atan2(Math.sin(player.facing + Math.PI - now), Math.cos(player.facing + Math.PI - now))
    const a = now + (m.id === 'den-scout' ? Math.max(-0.7, Math.min(0.7, back)) : 0.7 * (m.uid % 2 ? 1 : -1))
    walk(m, b, player.x + Math.sin(a) * 4.2, player.z + Math.cos(a) * 4.2, speed, dt)
    turn(m, dt)
    return
  }
  if (b.cd <= 0 && free && dist < mv.reach) return begin(m, b, mv)
  if (b.cd <= 0 && free) walk(m, b, player.x, player.z, speed, dt, mv.reach * 0.7)
  else {
    // chưa tới lượt: đứng vây quanh, mỗi con một góc (bầy đàn tản ra hai phía)
    const a = m.uid * 2.4 + t * 0.15
    const ring = 2.6 + (m.uid % 3) * 0.5
    walk(m, b, player.x + Math.sin(a) * ring, player.z + Math.cos(a) * ring, speed * 0.75, dt, 0.4)
    if (dist < 4) turn(m, dt)
  }
}

/** Phát hiện người chơi: cả bầy trong 8 m cùng giật mình */
export function wake(m: Mob, b: Brain) {
  for (const o of battle.mobs) {
    if (!o.brain || o.state === 'dead' || o.brain.room !== b.room || Math.hypot(o.x - m.x, o.z - m.z) > PACK) continue
    if (o.state !== 'idle' && o.state !== 'patrol') continue
    o.state = 'chase'
    // đang ngủ thì lồm cồm dậy, chậm hơn
    o.brain.alert = o.brain.asleep ? 1.6 : 0.5
    o.brain.asleep = false
  }
}

function begin(m: Mob, b: Brain, mv: Move) {
  m.state = 'windup'
  b.act = 'move'
  b.t = 0
  b.hit = false
  b.repeat = 0
  const d = Math.hypot(player.x - m.x, player.z - m.z) || 1
  b.dx = (player.x - m.x) / d
  b.dz = (player.z - m.z) / d
  m.facing = Math.atan2(b.dx, b.dz)
  m.timer = mv.windup
  if (mv.shoot) {
    m.attackX = player.x
    m.attackZ = player.z
    addMark(m.attackX, m.attackZ, mv.radius, mv.windup + 0.35)
    return
  }
  const go = mv.line ? mv.dist : Math.min(mv.dist, d)
  m.attackX = m.x + b.dx * go
  m.attackZ = m.z + b.dz * go
  if (mv.line) addMark(m.x + b.dx * (go / 2), m.z + b.dz * (go / 2), mv.radius, mv.windup, go, m.facing)
  else addMark(m.attackX, m.attackZ, mv.radius + 0.2, mv.windup)
}

/** Đang ra đòn: báo → lao / nhảy / bắn → hở */
function stepAct(m: Mob, b: Brain, dt: number) {
  const mv = MOVES[m.id] ?? FALLBACK
  const was = b.t
  b.t += dt
  if (b.t < mv.windup) {
    m.timer = mv.windup - b.t
    return
  }
  if (m.id === 'hunter-vine') {
    if (!b.hit && vineLash(m, b, mv.dist, mv.radius)) land(m, b, mv.mult)
    b.hit = true
    if (b.t > mv.windup + mv.time) end(m, b, mv)
    return
  }
  if (mv.shoot) {
    const dx = m.attackX - m.x
    const dz = m.attackZ - m.z
    const d = Math.hypot(dx, dz) || 1
    if (m.id === 'goblin-slinger') {
      throwStone(m.x, m.z, m.attackX, m.attackZ, Math.round(m.atk * mv.mult * (b.buffUntil > battle.time ? HEX_BONUS : 1)))
      sfx('pew')
      return end(m, b, mv)
    }
    // vũng axit nhẹ: hại vì đứng lâu, không phải vì chạm một lần
    const acid = m.id === 'acid-slime'
    addShot(m.x, m.z, dx, dz, d / 0.45, d, false, { atk: Math.round(m.atk * mv.mult), kind: acid ? 8 : 3, puddle: acid ? Math.max(1, Math.round(m.atk * 0.18)) : 0 })
    sfx('pew')
    return end(m, b, mv)
  }
  const go = Math.hypot(m.attackX - m.x, m.attackZ - m.z)
  const total = mv.line ? mv.dist : Math.max(0.4, go)
  const u = Math.min(1, (b.t - mv.windup) / mv.time)
  const step = (total / mv.time) * dt
  if (mv.line || was < mv.windup + mv.time) {
    m.x += b.dx * Math.min(step, mv.line ? step : go)
    m.z += b.dz * Math.min(step, mv.line ? step : go)
  }
  const out = resolveCollisions(m.x, m.z, 0.35 * MONSTERS[m.id].size, 0)
  const wall = Math.abs(out.x - m.x) + Math.abs(out.z - m.z) > 0.05
  m.x = out.x
  m.z = out.z
  const near = Math.hypot(player.x - m.x, player.z - m.z)
  if (mv.line) {
    // lao thẳng: trúng khi quét qua người chơi
    if (m.id === 'moss-bat') m.y = Math.max(0.2, 1.1 - Math.sin(u * Math.PI) * 0.9)
    if (!b.hit && near < mv.radius + 0.3) {
      b.hit = true
      land(m, b, mv.mult)
    }
  } else {
    m.y = Math.sin(u * Math.PI) * (mv.hop ?? 0.25)
    if (u >= 1 && !b.hit) {
      b.hit = true
      if (near < mv.radius + 0.35) land(m, b, mv.mult)
      chipWalls(m.attackX, m.attackZ, 0.7)
      if (mv.beat && !b.repeat) return second(m, b, mv, mv.beat)
    }
  }
  // Slime đá đâm vách: choáng 2 giây
  if (wall && m.id === 'stone-slime') {
    m.stunUntil = battle.time + 2
    battle.shake = Math.max(battle.shake, 0.2)
    sfx('mine')
    return end(m, b, mv)
  }
  if (u >= 1) end(m, b, mv)
}

/** Nhịp hai: xoay theo người chơi và báo lại trước khi chém tiếp */
function second(m: Mob, b: Brain, mv: Move, beat: number) {
  begin(m, b, mv)
  // dấu của `begin` dài đúng một lần báo; nhịp hai ngắn hơn nên rút phần thời gian thừa
  for (const k of battle.marks) if (k.alive && k.t === 0 && k.x === m.attackX && k.z === m.attackZ) k.dur = beat
  b.repeat = 1
  b.t = mv.windup - beat
  m.y = 0
}

function end(m: Mob, b: Brain, mv: Move) {
  b.act = ''
  b.cd = mv.cd * (0.8 + battle.rand() * 0.6)
  m.state = 'recover'
  m.timer = mv.recover
  if (m.id !== 'moss-bat') m.y = 0
}

function stepAffixes(m: Mob, b: Brain, dt: number) {
  const t = battle.time
  if (b.affixes.includes('split') && !b.split && m.hp < m.max * 0.5) {
    b.split = true
    for (const s of [-1, 1]) {
      const c = spawnRoster(m.id, m.x + s * 1.2, m.z, { level: m.level, room: b.room, difficulty: 'normal', minion: true })
      c.hp = c.max = Math.max(1, Math.round(m.max * 0.15))
      c.atk = Math.round(m.atk / ELITE.atk)
      c.state = 'chase'
    }
  }
  if (b.affixes.includes('ward') && b.shield <= 0 && b.shieldAt > 0 && t > b.shieldAt) {
    b.shield = Math.round(m.max * 0.2)
    b.shieldAt = 0
  }
  if (b.affixes.includes('blaze') && (b.trailT -= dt) <= 0) {
    b.trailT = 0.7
    addMark(m.x, m.z, 0.9, 3, 0, 0, Math.max(1, Math.round(m.atk * 0.15)), true)
  }
  if (b.affixes.includes('thunder')) {
    b.thunderT -= dt
    if (b.thunderT <= 0) {
      if (b.heal !== 1) {
        // báo 3 đường thẳng 1 giây rồi phóng
        b.heal = 1
        b.thunderT = 1
        b.detour = Math.atan2(player.x - m.x, player.z - m.z)
        for (let i = -1; i <= 1; i++) {
          const a = b.detour + i * 0.5
          addMark(m.x + Math.sin(a) * 5, m.z + Math.cos(a) * 5, 0.45, 1, 10, a, 0, true)
        }
      } else {
        b.heal = 0
        b.thunderT = 8
        for (let i = -1; i <= 1; i++) addShot(m.x, m.z, Math.sin(b.detour + i * 0.5), Math.cos(b.detour + i * 0.5), 22, 10, false, { atk: Math.round(m.atk * 0.8), kind: 3 })
        sfx('zap')
      }
    }
  }
}

/** Kén: chỉ nở khi người chơi đã vào phòng; tối đa 4 con còn sống mỗi kén */
function stepCocoon(m: Mob, b: Brain, dt: number) {
  if (Math.hypot(player.x - m.x, player.z - m.z) > 18) return
  b.t2 -= dt
  if (b.t2 > 0) return
  b.t2 = 12
  let n = 0
  for (const o of battle.mobs) if (o.state !== 'dead' && o.minion && o.brain?.room === b.room) n++
  if (n >= 4) return
  const a = battle.rand() * 6.28
  const c = spawnRoster('slimeling', m.x + Math.sin(a) * 1.4, m.z + Math.cos(a) * 1.4, { level: m.level, room: b.room, difficulty: 'normal', minion: true })
  c.state = 'chase'
  m.flash = 0.2
  sfx('pickup')
}
