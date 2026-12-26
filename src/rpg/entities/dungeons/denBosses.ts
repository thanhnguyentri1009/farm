import { resolveCollisions } from '../../../shared/engine/colliders'
import { MONSTERS } from '../../data/monsters'
import { sfx } from '../../core/audio'
import { CONE_ARC, addMark, addNum, battle, hurtPlayer, killMob, type Mob } from '../battle'
import { moveToward } from '../mobMove'
import { player } from '../playerState'
import { aim, type Attack } from './bossKit'
import { healMob, spawnRoster, type Brain } from './brain'
import { den } from './denHazards'
import { hazards } from './hazards'
import { roots, strike } from './rootHazards'

/* Hai trùm của tổ goblin (dungeons.md 8.3): Đồ Tể Mũi Cong và Thủ Lĩnh Goblin. */

const exposed = (m: Mob, b: Brain, seconds: number, text: string) => {
  b.openUntil = battle.time + seconds
  addNum(m.x, 3.2, m.z, text, '#ffe27a', true)
}
/** Người chơi trong quạt trước mặt? */
const inCone = (m: Mob, r: number) => {
  const off = Math.atan2(player.x - m.x, player.z - m.z) - m.facing
  return Math.hypot(player.x - m.x, player.z - m.z) < r && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < CONE_ARC / 2
}
const inLine = (m: Mob, b: Brain, len: number, half: number) => {
  const dx = player.x - m.x
  const dz = player.z - m.z
  const along = dx * b.dx + dz * b.dz
  return along > -0.4 && along < len + 0.3 && Math.abs(dx * b.dz - dz * b.dx) < half + 0.3 ? along : -1
}

// ─── Đồ Tể Mũi Cong ───

const STUCK = 2
const CHOP: Attack = {
  id: 'chop', weight: 4, windup: 0.85, time: 0.05, recover: STUCK, cd: 2, mult: 1.4, max: 5,
  start: (m, b) => {
    aim(m, b)
    addMark(m.x + b.dx * 2.4, m.z + b.dz * 2.4, 1.1, 0.85, 4.8, m.facing)
  },
  // dao cắm sâu vào sàn: hở 2 giây dù trúng hay hụt
  finish: (m, b, a) => {
    battle.shake = 0.4
    sfx('boom')
    if (inLine(m, b, 4.8, 1.1) >= 0) hurtPlayer(m.atk, a.mult, m.x, m.z, { melee: m })
    exposed(m, b, STUCK, 'Cleaver stuck!')
  },
}
const SWIPE: Attack = {
  id: 'swipe', weight: 3, windup: 0.6, time: 0.05, recover: 0.8, cd: 1.8, mult: 0.9, max: 4,
  start: (m, b) => {
    aim(m, b)
    addMark(m.x, m.z, 4, 0.6, -1, m.facing)
  },
  finish: (m, _b, a) => {
    sfx('swing')
    if (inCone(m, 4.1)) hurtPlayer(m.atk, a.mult, m.x, m.z, { melee: m })
  },
}
const HOOK_LEN = 10
/** Móc thịt có xích: kéo người chơi lại gần */
const HOOK: Attack = {
  id: 'hook', weight: 3, windup: 0.9, time: 0.15, recover: 0.7, cd: 2.4, mult: 0.6, min: 4.5, max: HOOK_LEN + 1,
  start: (m, b) => {
    aim(m, b)
    addMark(m.x + (b.dx * HOOK_LEN) / 2, m.z + (b.dz * HOOK_LEN) / 2, 0.55, 0.9, HOOK_LEN, m.facing)
  },
  finish: (m, b, a) => {
    sfx('swing')
    const along = inLine(m, b, HOOK_LEN, 0.55)
    if (along < 0 || battle.invulnerable()) return
    hurtPlayer(m.atk, a.mult, m.x, m.z, { melee: m })
    const pull = Math.max(0, Math.min(6, along - 2.4))
    Object.assign(roots.pull, { t: 0.3, x: (-b.dx * pull) / 0.3, z: (-b.dz * pull) / 0.3 })
  },
}
export const BUTCHER: Attack[] = [CHOP, SWIPE, HOOK]

const EAT = 2.5
const HUNGRY_EVERY = 16
/** Đói: đi tới mâm thịt gần nhất, ăn 2.5 giây hồi 10%. Phá đúng mâm đó thì hắn choáng. true = đang lo ăn */
export function stepButcher(m: Mob, b: Brain, dt: number) {
  if (b.act !== 'eat') {
    if (b.act || m.state !== 'chase' || m.hp > m.max * 0.8 || (b.trailT -= dt) > 0) return false
    let best: Mob | null = null
    let bd = 99
    for (const o of battle.mobs) {
      const d = Math.hypot(o.x - m.x, o.z - m.z)
      if (o.id !== 'meat-plate' || o.state === 'dead' || d >= bd) continue
      bd = d
      best = o
    }
    if (!best) return false
    b.act = 'eat'
    b.t = 0
    b.meal = best
    addNum(m.x, 3.4, m.z, 'Hungry! Smash the meat!', '#ffb347', true)
  }
  const meal = b.meal!
  if (meal.state === 'dead') {
    b.act = ''
    b.trailT = HUNGRY_EVERY
    m.state = 'recover'
    m.timer = 3
    exposed(m, b, 3, 'Robbed of dinner!')
    return true
  }
  if (Math.hypot(meal.x - m.x, meal.z - m.z) > 2.2) {
    moveToward(m, meal.x, meal.z, MONSTERS[m.id].speed * 1.15 * (m.slowUntil > battle.time ? 0.5 : 1), dt, 1.9)
    return true
  }
  if (!b.t) addMark(meal.x, meal.z, 1.2, EAT)
  b.t += dt
  m.state = 'windup'
  m.timer = EAT - b.t
  if (b.t < EAT) return true
  b.act = ''
  b.cd = 1
  b.trailT = HUNGRY_EVERY
  m.state = 'chase'
  killMob(meal)
  healMob(m, m.max * 0.1)
  addNum(m.x, 3.2, m.z, `+${Math.round(m.max * 0.1)}`, '#7fe07f', true)
  sfx('pickup')
  return true
}

// ─── Thủ Lĩnh Goblin ───

const SLASH_R = 4.3
/** nhịp ba nhát: 0.6 / 0.4 / 0.8 giây */
const BEATS = [0.4, 0.8]
const MULTS = [0.8, 0.8, 1.3]
const slash = (m: Mob, mult: number) => {
  sfx('swing')
  if (inCone(m, SLASH_R)) hurtPlayer(m.atk, mult, m.x, m.z, { melee: m })
}
const TRIPLE: Attack = {
  id: 'triple', weight: 4, windup: 0.6, time: BEATS[0] + BEATS[1], recover: 0.9, cd: 2, mult: 1, max: SLASH_R,
  start: (m, b) => {
    aim(m, b)
    b.detour = 0
    addMark(m.x, m.z, SLASH_R, 0.6, -1, m.facing)
  },
  during: (m, b, a, u) => {
    if (b.detour >= 2 || u * a.time < b.detour * BEATS[0]) return
    slash(m, MULTS[b.detour])
    aim(m, b)
    addMark(m.x, m.z, SLASH_R, BEATS[b.detour], -1, m.facing)
    b.detour++
  },
  finish: (m) => {
    battle.shake = 0.3
    slash(m, MULTS[2])
  },
}
const AXE_LEN = 11
const AXE: Attack = {
  id: 'axe', weight: 3, windup: 0.7, time: 1.5, recover: 0.6, cd: 2.2, mult: 1, min: 3, max: AXE_LEN + 1,
  start: (m, b) => {
    aim(m, b)
    b.detour = 0
    addMark(m.x + (b.dx * AXE_LEN) / 2, m.z + (b.dz * AXE_LEN) / 2, 0.9, 0.7, AXE_LEN, m.facing)
  },
  // rìu bay tới 11 m rồi quay về tay, mỗi lượt trúng một lần
  during: (m, b, a, u) => {
    const d = Math.sin(u * Math.PI) * AXE_LEN
    Object.assign(den.axe, { live: true, x: m.x + b.dx * d, z: m.z + b.dz * d })
    if (u > 0.5 && b.detour < 1) {
      b.detour = 1
      b.hit = false
    }
    if (b.hit || Math.hypot(player.x - den.axe.x, player.z - den.axe.z) > 1.2) return
    b.hit = true
    hurtPlayer(m.atk, a.mult, den.axe.x - b.dx * (u > 0.5 ? -1 : 1), den.axe.z - b.dz * (u > 0.5 ? -1 : 1))
  },
  finish: () => void (den.axe.live = false),
}
const KEGS: Attack = {
  id: 'kegs', from: 2, to: 2, weight: 4, windup: 0.5, time: 0.05, recover: 0.7, cd: 2.2, mult: 1, max: 40,
  start: (m, b) => void aim(m, b),
  finish: (m, _b, a) => {
    sfx('swing')
    for (let i = 0; i < 3; i++) {
      const g = battle.rand() * 6.28
      const d = i ? 2.8 + battle.rand() * 2.5 : 0
      strike(player.x + Math.sin(g) * d, player.z + Math.cos(g) * d, 2, 1.1 + i * 0.2, { atk: m.atk, mult: a.mult, fruit: true, boom: true })
    }
  },
}
const LEAP_R = 3.5
const LEAP: Attack = {
  id: 'leap', from: 3, weight: 5, windup: 0.9, time: 0.05, recover: 0.7, cd: 3, mult: 1.6, min: 2, max: 15, fly: 3.2,
  start: (m, b) => {
    aim(m, b)
    Object.assign(m, { attackX: player.x, attackZ: player.z, homeX: m.x, homeZ: m.z })
    addMark(player.x, player.z, LEAP_R, 0.9, 0, 0, 0, true)
    sfx('swing')
  },
  finish: (m, b, a) => {
    m.y = 0
    battle.shake = 0.5
    sfx('boom')
    const hit = Math.hypot(player.x - m.x, player.z - m.z) < LEAP_R + 0.2 && hurtPlayer(m.atk, a.mult, m.x, m.z, { unblockable: true }) > 0
    if (!hit) exposed(m, b, 2, 'Axe stuck!')
  },
}
export const CHIEF: Attack[] = [TRIPLE, AXE, KEGS, LEAP]

const RECALL = 35
/** Pha 2: gọi 2 trinh sát + 1 thầy bùa rồi lên bục ném thùng nổ; hết lính thì xuống đánh, 35 giây sau gọi lại. true = ở yên trên bục */
export function stepChief(m: Mob, b: Brain, dt: number) {
  if (b.act !== 'axe') den.axe.live = false
  if (b.phase !== 2) {
    if (b.phase === 3 && b.heal !== 3) {
      b.heal = 3
      addNum(m.x, 4, m.z, 'Enraged!', '#ff6b4a', true)
      battle.shake = 0.5
    }
    return false
  }
  const r = hazards.layout?.rooms[hazards.layout.final]
  let adds = 0
  for (const o of battle.mobs) if (o.minion && o.state !== 'dead' && o.brain?.room === b.room) adds++
  if (!adds) {
    b.trailT = b.split ? b.trailT - dt : 0
    if (b.trailT > 0) return false
    b.split = true
    b.trailT = RECALL
    addNum(m.x, 4, m.z, '📯 To me!', '#ffb347', true)
    sfx('horn')
    const list = ['den-scout', 'den-scout', 'goblin-shaman']
    list.forEach((id, i) => {
      const a = i * 2.094 + 1.05
      const at = resolveCollisions((r?.x ?? m.x) + Math.sin(a) * 13, (r?.z ?? m.z) + Math.cos(a) * 13, 0.6, 0)
      spawnRoster(id, at.x, at.z, { level: m.level - 1, room: b.room, difficulty: 'normal', minion: true }).state = 'chase'
    })
    return true
  }
  if (!r || b.act) return true
  // đi về bục giữa phòng
  if (Math.hypot(r.x - m.x, r.z - m.z) > 0.8) moveToward(m, r.x, r.z, MONSTERS[m.id].speed * 1.4, dt, 0.5)
  return true
}
