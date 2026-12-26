import { resolveCollisions } from '../../../shared/engine/colliders'
import { sfx } from '../../core/audio'
import { CONE_ARC, addMark, addNum, battle, hurtPlayer, killMob, type Mob } from '../battle'
import { player } from '../playerState'
import { aim, charge, radius, type Attack } from './bossKit'
import { spawnBud, type Brain } from './brain'
import { hazards } from './hazards'
import { crashPost, puff, strike } from './rootHazards'

/* Hai trùm của Hầm Rễ Mục (dungeons.md 8.2): Lợn Rừng Vỏ Cây và Mộc Tinh Thối Rữa. */

// ─── Lợn Rừng Vỏ Cây ───

const BARK_BACK = 14
const DAZED = 3.2
/** Húc trúng cột rễ: vỡ vỏ, choáng; 14 giây sau vỏ mọc lại */
const crash = (m: Mob, b: Brain) => {
  if (!crashPost(m.x, m.z, radius(m) + 0.7)) return
  b.act = ''
  b.cd = 1
  b.bark = false
  b.t2 = battle.time + BARK_BACK
  b.openUntil = battle.time + DAZED
  m.state = 'recover'
  m.timer = DAZED
  addNum(m.x, 3, m.z, 'Bark broken!', '#ffe27a', true)
}
const GORE: Attack = {
  id: 'gore', weight: 2, windup: 0.6, time: 0.05, recover: 0.8, cd: 1.6, mult: 0.9, max: 3.6,
  start: (m, b) => {
    aim(m, b)
    addMark(m.x + b.dx * 1.7, m.z + b.dz * 1.7, 1.9, 0.6)
  },
  finish: (m, b, a) => {
    sfx('swing')
    if (Math.hypot(player.x - m.x - b.dx * 1.7, player.z - m.z - b.dz * 1.7) < 2.1) hurtPlayer(m.atk, a.mult, m.x, m.z, { melee: m })
  },
}
export const BOAR: Attack[] = [charge('charge', 4, 0.9, 14, 1.2, 1.2, 2.2, crash), GORE]

export function stepBoar(m: Mob, b: Brain) {
  if (b.bark || battle.time < b.t2) return
  b.bark = true
  addNum(m.x, 3, m.z, 'Bark regrown', '#c9a06a', true)
}

// ─── Mộc Tinh Thối Rữa ───

/** Tầm với của Quét Cành */
const REACH = 5.4
const BEAT = 0.75
const swing = (m: Mob, a: Attack) => {
  sfx('swing')
  battle.shake = Math.max(battle.shake, 0.2)
  const d = Math.hypot(player.x - m.x, player.z - m.z)
  const off = Math.atan2(player.x - m.x, player.z - m.z) - m.facing
  if (d < REACH && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < CONE_ARC / 2) hurtPlayer(m.atk, a.mult, m.x, m.z, { melee: m })
}
/** Quét `n` lượt; giữa hai lượt ngắm lại và báo lại từ đầu */
const sweep = (id: string, n: number, from: number, to: number): Attack => ({
  id, from, to, weight: 3, windup: 0.8, time: 0.05 + (n - 1) * BEAT, recover: 0.9, cd: 2, mult: 1.2, max: REACH,
  start: (m, b) => {
    aim(m, b)
    b.detour = 0
    addMark(m.x, m.z, REACH, 0.8, -1, m.facing)
  },
  during: (m, b, a, u) => {
    if (b.detour >= n - 1 || u * a.time < b.detour * BEAT) return
    swing(m, a)
    b.detour++
    aim(m, b)
    addMark(m.x, m.z, REACH, BEAT, -1, m.facing)
  },
  finish: (m, _b, a) => swing(m, a),
})
const CHAIN = 5
const CHAIN_GAP = 0.45
const ROOTS: Attack = {
  id: 'roots', weight: 3, windup: 0.4, time: CHAIN * CHAIN_GAP, recover: 0.8, cd: 2.4, mult: 0.9, max: 30,
  start: (m, b) => {
    aim(m, b)
    b.detour = 0
    sfx('mine')
  },
  // vòng sau mọc dưới chân người chơi: chạy liên tục thì cả năm vòng đều hụt
  during: (m, b, a, u) => {
    if (b.detour >= CHAIN || u * a.time < b.detour * CHAIN_GAP) return
    b.detour++
    strike(player.x, player.z, 1.35, 0.7, { atk: m.atk, mult: a.mult })
  },
}
const FRUIT: Attack = {
  id: 'fruit', from: 3, weight: 3, windup: 0.4, time: 0.05, recover: 1, cd: 3, mult: 1, max: 30,
  start: (m) => {
    battle.shake = Math.max(battle.shake, 0.3)
    addNum(m.x, 4, m.z, '!', '#ffb347', true)
  },
  finish: (m, _b, a) => {
    for (let i = 0; i < 8; i++) {
      const g = i * 0.898 + battle.rand() * 0.5
      const d = i ? 2.6 + battle.rand() * 4.4 : 0
      strike(player.x + Math.sin(g) * d, player.z + Math.cos(g) * d, 1.45, 1, { atk: m.atk, mult: a.mult, fruit: true })
    }
  },
}
export const TREANT: Attack[] = [sweep('sweep', 1, 1, 2), sweep('sweep2', 2, 3, 3), ROOTS, FRUIT]

const KNEEL = 5
const BUD_AT = 11.5
/** Pha 2: cắm rễ và nuôi 3 nụ; phá hết nụ thì khuỵu 5 giây. Trả về true khi đang cắm rễ (đứng yên) */
export function stepTreant(m: Mob, b: Brain, dt: number) {
  if (b.phase === 1) return false
  if (!b.split) {
    b.split = true
    b.heal = 0
    const l = hazards.layout
    const c = l ? l.rooms[l.final] : { x: m.homeX, z: m.homeZ }
    for (let i = 0; i < 3; i++) {
      const a = i * 2.094 + 0.52
      const at = resolveCollisions(c.x + Math.sin(a) * BUD_AT, c.z + Math.cos(a) * BUD_AT, 0.8, 0)
      spawnBud(m, at.x, at.z)
    }
    addNum(m.x, 4, m.z, 'Destroy the buds!', '#ffe27a', true)
    battle.shake = 0.5
    sfx('boom')
  }
  let buds = 0
  for (const o of battle.mobs) if (o.id === 'heal-bud' && o.state !== 'dead') {
    // pha cuối: nụ còn sót héo theo
    if (b.phase > 2) killMob(o)
    else buds++
  }
  if (b.phase > 2) {
    b.trailT -= dt
    if (b.trailT <= 0) {
      b.trailT = 4
      puff(m.x, m.z, 3, 4)
    }
    return false
  }
  if (buds) {
    // không hồi vượt mốc đã qua, để nụ là áp lực chứ không kéo trận dài vô tận
    m.hp = Math.max(m.hp, Math.min(m.max * 0.6, m.hp + m.max * 0.01 * buds * dt))
    b.trailT -= dt
    if (b.trailT <= 0) {
      b.trailT = 1
      if (m.hp < m.max * 0.6) addNum(m.x, 3.4, m.z, `+${Math.round(m.max * 0.01 * buds)}`, '#7fe07f')
    }
    return true
  }
  if (b.heal === 0) {
    b.heal = 1
    b.act = ''
    b.openUntil = battle.time + KNEEL
    m.state = 'recover'
    m.timer = KNEEL
    addNum(m.x, 3.6, m.z, 'Exposed!', '#ffe27a', true)
    sfx('boom')
  }
  return false
}
