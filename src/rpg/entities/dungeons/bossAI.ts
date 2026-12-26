import { resolveCollisions } from '../../../shared/engine/colliders'
import { MONSTERS } from '../../data/monsters'
import { sfx } from '../../core/audio'
import { addMark, addNum, battle, killMob, type Mob } from '../battle'
import { moveToward } from '../mobMove'
import { player } from '../playerState'
import { healMob, spawnRoster, type Brain } from './brain'
import { SLAM, charge, radius, spit, type Attack } from './bossKit'
import { BUTCHER, CHIEF, stepButcher, stepChief } from './denBosses'
import { BOAR, TREANT, stepBoar, stepTreant } from './rootBosses'

/*
 * Trùm: mỗi pha một danh sách đòn có trọng số và hồi chiêu, không lặp một đòn quá 2 lần liền (dungeons.md 6.5).
 * Thêm trùm mới = thêm một bảng đòn; phần chọn đòn, báo đòn, sơ hở dùng chung.
 */

const KING = [SLAM, spit('spit', 2, 0.7, 3, 0.8, 3, 8), charge('charge', 2, 0.6, 8, 1.6, 1, 3)]
const TABLES: Record<string, Attack[]> = {
  'slime-king': KING,
  'bark-boar': BOAR,
  'rotten-treant': TREANT,
  'hook-butcher': BUTCHER,
  'goblin-chief': CHIEF,
  'twin-red': [charge('charge', 1, 0.7, 8, 1.1, 1, 2.4)],
  'twin-blue': [spit('spit', 1, 0.75, 1, 0.8, 1.8, 8)],
}
/** Trùm nhanh hơn từ pha nào, bao nhiêu lần */
const FAST: Record<string, [phase: number, k: number]> = { 'slime-king': [2, 1.2], 'rotten-treant': [3, 1.15], 'goblin-chief': [3, 1.25] }
const TWIN_TETHER = 12

/** Slime con còn sống quanh trùm */
const minions = (room: number) => battle.mobs.filter((o) => o.minion && o.state !== 'dead' && o.brain?.room === room && o.id === 'slimeling')

export function stepBoss(m: Mob, b: Brain, dt: number) {
  const t = battle.time
  const table = TABLES[m.id]
  if (!table || m.state === 'idle' || m.state === 'patrol') {
    // chờ phòng khoá cửa mới vào trận (sceneRun đánh thức)
    if (m.state !== 'idle') m.state = 'idle'
    return
  }
  const fast = b.phase === FAST[m.id]?.[0] ? FAST[m.id][1] : 1
  const dist = Math.hypot(player.x - m.x, player.z - m.z)
  if (m.id === 'slime-king') stepKing(m, b, dt)
  else if (m.id === 'bark-boar') stepBoar(m, b)
  // cắm rễ thì đứng yên một chỗ, vẫn ra đòn
  const rooted = (m.id === 'rotten-treant' && stepTreant(m, b, dt)) || (m.id === 'goblin-chief' && b.immuneUntil <= t && stepChief(m, b, dt))
  if (b.twin && m.id === 'twin-red') {
    // sát thương độc trừ thẳng vào một thân: kéo hai thanh máu về bằng nhau
    if (b.twin.hp !== m.hp) m.hp = b.twin.hp = Math.min(m.hp, b.twin.hp)
    // đứng xa nhau quá 12 m: cả hai hồi 1% mỗi giây
    const apart = Math.hypot(b.twin.x - m.x, b.twin.z - m.z)
    if (apart > TWIN_TETHER && m.hp < m.max) {
      healMob(m, m.max * 0.01 * dt)
      b.heal += dt
      if (b.heal > 1) {
        b.heal = 0
        addNum(m.x, 2.4, m.z, '+HP', '#7fe07f')
        addNum(b.twin.x, 2.4, b.twin.z, '+HP', '#7fe07f')
      }
    }
  }
  if (b.immuneUntil > t) return
  b.cd = Math.max(0, b.cd - dt * fast)
  if (m.id === 'hook-butcher' && stepButcher(m, b, dt)) return

  if (b.act) {
    const a = table.find((x) => x.id === b.act)!
    b.t += dt * fast
    if (b.t < a.windup) {
      m.timer = a.windup - b.t
      if (a.fly) {
        // nhảy lên và bay tới chỗ đã đánh dấu
        const u = b.t / a.windup
        m.x = m.homeX + (m.attackX - m.homeX) * u
        m.z = m.homeZ + (m.attackZ - m.homeZ) * u
        m.y = Math.sin(u * Math.PI) * a.fly
      }
      return
    }
    if (b.t < a.windup + a.time) return a.during?.(m, b, a, (b.t - a.windup) / a.time, dt * fast)
    a.finish?.(m, b, a)
    b.act = ''
    b.cd = a.cd * (0.7 + battle.rand() * 0.4)
    m.state = 'recover'
    // sơ hở thì đứng im cho tới hết
    m.timer = Math.max(a.recover, b.openUntil - t)
    return
  }
  if (m.state === 'recover') {
    m.timer -= dt
    if (m.timer <= 0) m.state = 'chase'
    return
  }
  m.state = 'chase'
  // thân xanh giữ khoảng cách để bắn, nhưng không chạy xa thân đỏ
  const keep = m.id === 'twin-blue' ? 7 : 2 + radius(m)
  const speed = MONSTERS[m.id].speed * fast * (m.slowUntil > t ? 0.5 : 1)
  if (rooted) m.facing = Math.atan2(player.x - m.x, player.z - m.z)
  else if (dist > keep + 0.5) moveToward(m, player.x, player.z, speed, dt, keep)
  else if (m.id === 'twin-blue' && dist < 4.5) moveToward(m, m.x * 2 - player.x, m.z * 2 - player.z, speed, dt)
  if (b.cd <= 0) choose(m, b, table, dist)
}

function choose(m: Mob, b: Brain, table: Attack[], dist: number) {
  let total = 0
  const ok = (a: Attack) => b.phase >= (a.from ?? 1) && b.phase <= (a.to ?? 9) && dist <= a.max && dist >= (a.min ?? 0) && !(table.length > 1 && b.last === a.id && b.repeat >= 2)
  for (const a of table) if (ok(a)) total += a.weight
  if (!total) return
  let r = battle.rand() * total
  for (const a of table) {
    if (!ok(a) || (r -= a.weight) > 0) continue
    b.repeat = b.last === a.id ? b.repeat + 1 : 1
    b.last = a.id
    b.act = a.id
    b.t = 0
    b.hit = false
    m.state = 'windup'
    m.timer = a.windup
    a.start(m, b, a)
    return
  }
}

/** Slime Vương pha 2: nhỏ lại 25%, tách 4 Slime con; mỗi 20 giây nuốt một con để hồi 5% */
function stepKing(m: Mob, b: Brain, dt: number) {
  if (b.phase === 1) return
  m.scale += (0.75 - m.scale) * Math.min(1, dt * 3)
  if (!b.split) {
    b.split = true
    m.y = 0
    battle.shake = 0.4
    sfx('boom')
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * 6.28 + 0.8
      const at = resolveCollisions(m.x + Math.sin(a) * 2.6, m.z + Math.cos(a) * 2.6, 0.4, 0)
      const c = spawnRoster('slimeling', at.x, at.z, { level: m.level, room: b.room, difficulty: 'normal', minion: true })
      c.state = 'chase'
    }
    return
  }
  b.t2 -= dt
  if (b.t2 > 0) return
  const list = minions(b.room)
  if (!list.length) {
    b.t2 = 4
    return
  }
  // đang nuốt: 2 giây để hạ con slime bị kéo vào
  const prey = list.reduce((p, o) => (Math.hypot(o.x - m.x, o.z - m.z) < Math.hypot(p.x - m.x, p.z - m.z) ? o : p))
  if (b.t2 > -2) {
    if (b.t2 + dt > 0) {
      addNum(m.x, 3, m.z, 'Swallowing…', '#7fe07f', true)
      addMark(prey.x, prey.z, 0.9, 2)
    }
    prey.stunUntil = battle.time + 0.2
    prey.x += (m.x - prey.x) * dt * 0.9
    prey.z += (m.z - prey.z) * dt * 0.9
    return
  }
  prey.brain!.xp = 0
  killMob(prey)
  healMob(m, m.max * 0.05)
  addNum(m.x, 3, m.z, `+${Math.round(m.max * 0.05)}`, '#7fe07f', true)
  b.t2 = 20
}
