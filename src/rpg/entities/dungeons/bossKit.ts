import { resolveCollisions } from '../../../shared/engine/colliders'
import { MONSTERS } from '../../data/monsters'
import { sfx } from '../../core/audio'
import { addMark, addNum, addShot, battle, hurtPlayer, type Mob } from '../battle'
import { player } from '../playerState'
import type { Brain } from './brain'

/* Khuôn đòn dùng chung của mọi trùm: ngắm, lao, bắn chùm, dập. Bảng đòn từng trùm ở bossAI và rootBosses. */

export type Attack = { id: string; /** chỉ dùng từ pha / tới pha này */ from?: number; to?: number; weight: number; windup: number; time: number; recover: number; cd: number; mult: number; min?: number; max: number; /** nhảy cao bấy nhiêu mét, bay tới chỗ đã đánh dấu trong lúc báo */ fly?: number; start: (m: Mob, b: Brain, a: Attack) => void; during?: (m: Mob, b: Brain, a: Attack, u: number, dt: number) => void; finish?: (m: Mob, b: Brain, a: Attack) => void }

export const aim = (m: Mob, b: Brain) => {
  const d = Math.hypot(player.x - m.x, player.z - m.z) || 1
  b.dx = (player.x - m.x) / d
  b.dz = (player.z - m.z) / d
  m.facing = Math.atan2(b.dx, b.dz)
  return d
}
export const radius = (m: Mob) => 0.4 * MONSTERS[m.id].size * m.scale

/** Lao thẳng `len` m, báo vệt đường */
export const charge = (id: string, weight: number, windup: number, len: number, width: number, mult: number, cd: number, crash?: (m: Mob, b: Brain) => void): Attack => ({
  id, weight, windup, time: len / 13, recover: 0.9, cd, mult, min: 2, max: Math.max(13, len + 2),
  start: (m, b) => {
    aim(m, b)
    addMark(m.x + (b.dx * len) / 2, m.z + (b.dz * len) / 2, width, windup, len, m.facing)
  },
  during: (m, b, a, _u, dt) => {
    m.x += b.dx * 13 * dt
    m.z += b.dz * 13 * dt
    const r = resolveCollisions(m.x, m.z, radius(m), 0)
    const wall = Math.abs(r.x - m.x) + Math.abs(r.z - m.z) > 0.05
    m.x = r.x
    m.z = r.z
    if (wall) {
      b.t = a.windup + a.time // đụng vách: dừng
      crash?.(m, b)
    }
    if (!b.hit && Math.hypot(player.x - m.x, player.z - m.z) < width + 0.4) {
      b.hit = true
      hurtPlayer(m.atk, a.mult, m.x - b.dx, m.z - b.dz, { melee: m })
    }
  },
})

/** Bắn `n` tia axit toả hình quạt */
export const spit = (id: string, weight: number, windup: number, n: number, mult: number, cd: number, kind: number): Attack => ({
  id, weight, windup, time: 0.05, recover: 0.7, cd, mult, max: 15,
  start: (m, b) => {
    aim(m, b)
    for (let i = 0; i < n; i++) {
      const a = m.facing + (i - (n - 1) / 2) * 0.32
      addMark(m.x + Math.sin(a) * 5, m.z + Math.cos(a) * 5, 0.4, windup, 10, a)
    }
  },
  finish: (m, _b, a) => {
    for (let i = 0; i < n; i++) {
      const g = m.facing + (i - (n - 1) / 2) * 0.32
      addShot(m.x + Math.sin(g) * radius(m), m.z + Math.cos(g) * radius(m), Math.sin(g), Math.cos(g), 13, 13, false, { atk: Math.round(m.atk * a.mult), kind, puddle: Math.max(1, Math.round(m.atk * 0.15)) })
    }
    sfx('pew')
  },
})

export const SLAM: Attack = {
  id: 'slam', weight: 3, windup: 1, time: 0.05, recover: 1.8, cd: 4.5, mult: 1.4, max: 14, fly: 4,
  start: (m) => {
    m.attackX = player.x
    m.attackZ = player.z
    m.homeX = m.x
    m.homeZ = m.z
    // dập từ trên cao xuống: không đỡ được
    addMark(m.attackX, m.attackZ, 4, 1, 0, 0, 0, true)
    sfx('swing')
  },
  finish: (m, b, a) => {
    m.y = 0
    battle.shake = 0.5
    sfx('boom')
    if (Math.hypot(player.x - m.x, player.z - m.z) < 4.2) hurtPlayer(m.atk, a.mult, m.x, m.z, { unblockable: true })
    // xẹp xuống: sơ hở 1.8 giây
    b.openUntil = battle.time + a.recover
    addNum(m.x, 3, m.z, 'Exposed!', '#ffe27a', true)
  },
}
