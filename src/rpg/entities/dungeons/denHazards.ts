import { addColliders } from '../../../shared/engine/colliders'
import { sfx } from '../../core/audio'
import { statsAt } from '../../data/dungeons/rules'
import type { FloorLayout } from '../../systems/dungeons/layout'
import { addMark, addNum, addShot, battle, hurtPlayer, nearestMob } from '../battle'
import { player } from '../playerState'
import { fireBurst } from '../skillFx'
import { hurtPct, wound } from './hazards'

/*
 * Bẫy của tổ goblin: chông, nồi sôi, rào gỗ chặn tên, lò phun lửa, bom choáng, rìu ném của Thủ Lĩnh (dungeons.md 8.3).
 * Trạng thái là mảng cố định dựng theo tầng; view đọc trực tiếp trong useFrame.
 */

export const SPIKE_R = 1.05
/** kêu tách rồi bấy nhiêu giây sau chông bật */
export const SPIKE_DELAY = 0.7
/** chông nhô bao lâu, rồi bao lâu mới sập lại được */
export const SPIKE_UP = 0.8
const SPIKE_REARM = 2.4
const HEAT_R = 3.4
export const WALL_HW = 1.6
const WALL_HD = 0.3
export const WALL_HP = 9
export const JET_LEN = 8
const JET_STAY = 0.6
const BOMB_R = 3.6
const BOMB_FLY = 0.45

/** t < 0 = đang chờ; ≥ 0 = giây từ lúc bị giẫm */
export type Spike = { x: number; z: number; room: number; t: number; off: boolean }
export type Wall = { x: number; z: number; rotY: number; hp: number; flash: number; free: (() => void) | null }
/** Vệt lửa của lò: t đếm từ lúc báo */
export type Jet = { live: boolean; x: number; z: number; dx: number; dz: number; t: number; hit: boolean; level: number }

export const den = {
  spikes: [] as Spike[],
  walls: [] as Wall[],
  jets: Array.from({ length: 6 }, (): Jet => ({ live: false, x: 0, z: 0, dx: 0, dz: 1, t: 0, hit: false, level: 1 })),
  heat: 0,
  axe: { live: false, x: 0, z: 0 },
  bombs: 0,
  bomb: { t: -1, x0: 0, z0: 0, x: 0, z: 0 },
}
let solids: (() => void) | null = null

export function clearDen() {
  for (const w of den.walls) w.free?.()
  den.walls = []
  den.spikes = []
  solids?.()
  solids = null
}
export function resetDen(l: FloorLayout) {
  clearDen()
  den.spikes = l.spikes.map((s) => ({ ...s, t: -1, off: false }))
  den.walls = l.walls.map((w) => ({ ...w, hp: WALL_HP, flash: 0, free: addColliders([{ kind: 'box', x: w.x, z: w.z, rotY: w.rotY, hw: WALL_HW, hd: WALL_HD }]) }))
  if (l.cauldron) solids = addColliders([{ kind: 'circle', x: l.cauldron.x, z: l.cauldron.z, r: 1.35 }])
  for (const j of den.jets) j.live = false
  den.heat = den.bombs = 0
  den.bomb.t = -1
  den.axe.live = false
}

const near = (x: number, z: number, r: number) => (player.x - x) ** 2 + (player.z - z) ** 2 < r * r

/** Đòn quái hoặc viên đá trúng rào: đủ 9 lần thì rào gãy */
export function chipWalls(x: number, z: number, r: number) {
  for (const w of den.walls) {
    if (w.hp <= 0) continue
    const c = Math.cos(w.rotY)
    const s = Math.sin(w.rotY)
    const dx = x - w.x
    const dz = z - w.z
    if (Math.abs(dx * c - dz * s) > WALL_HW + r || Math.abs(dx * s + dz * c) > WALL_HD + r) continue
    w.hp--
    w.flash = 0.2
    if (w.hp > 0) continue
    w.free?.()
    w.free = null
    addNum(w.x, 1.8, w.z, 'Barricade broken', '#ffb347', true)
    sfx('boom')
  }
}

/** Lò phun một vệt lửa: báo 1 giây rồi cháy */
export function fireJet(x: number, z: number, level: number) {
  const j = den.jets.find((q) => !q.live)
  if (!j) return
  const d = Math.hypot(player.x - x, player.z - z) || 1
  Object.assign(j, { live: true, x, z, dx: (player.x - x) / d, dz: (player.z - z) / d, t: 0, hit: false, level })
  addMark(x + (j.dx * JET_LEN) / 2, z + (j.dz * JET_LEN) / 2, 0.85, 1, JET_LEN, Math.atan2(j.dx, j.dz), 0, true)
}

/** Ném bom choáng vào quái gần nhất (hoặc phía trước mặt). false = hết bom hoặc bom trước còn đang bay */
export function throwBomb() {
  if (den.bombs <= 0 || den.bomb.t >= 0) return false
  den.bombs--
  const m = nearestMob(player.x, player.z, 11)
  Object.assign(den.bomb, { t: 0, x0: player.x, z0: player.z, x: m ? m.x : player.x + Math.sin(player.facing) * 6, z: m ? m.z : player.z + Math.cos(player.facing) * 6 })
  addMark(den.bomb.x, den.bomb.z, BOMB_R, BOMB_FLY)
  sfx('swing')
  return true
}
export const bombAt = () => den.bomb.t / BOMB_FLY

function stun(x: number, z: number) {
  fireBurst(x, z, BOMB_R)
  for (const m of battle.mobs) {
    if (m.state === 'dead' || !m.brain || Math.hypot(m.x - x, m.z - z) > BOMB_R + 0.4) continue
    if (m.boss) {
      addNum(m.x, 3, m.z, 'Immune', '#cfd6df')
      continue
    }
    m.stunUntil = Math.max(m.stunUntil, battle.time + 3.5)
    // bỏ luôn đòn / tiếng còi đang dở
    m.brain.act = ''
    m.brain.asleep = false
    m.state = 'chase'
    addNum(m.x, 2.2, m.z, 'Stunned', '#ffe27a')
  }
}

export function stepDen(l: FloorLayout, dt: number) {
  for (const s of den.spikes) {
    if (s.t < 0) {
      if (s.off || !near(s.x, s.z, SPIKE_R)) continue
      s.t = 0
      addMark(s.x, s.z, SPIKE_R + 0.1, SPIKE_DELAY, 0, 0, 0, true)
      sfx('click')
      continue
    }
    const was = s.t
    s.t += dt
    if (was < SPIKE_DELAY && s.t >= SPIKE_DELAY) {
      sfx('mine')
      if (near(s.x, s.z, SPIKE_R + 0.15)) hurtPct(0.15)
      // goblin biết chỗ bẫy nên không giẫm, nhưng dụ chúng vào thì vẫn dính
      for (const m of battle.mobs) if (m.state !== 'dead' && m.brain && (m.x - s.x) ** 2 + (m.z - s.z) ** 2 < 1.7) wound(m, m.boss ? 0.03 : 0.2)
    }
    if (s.t > SPIKE_DELAY + SPIKE_REARM) s.t = -1
  }

  if (l.cauldron && near(l.cauldron.x, l.cauldron.z, HEAT_R)) {
    den.heat += dt
    if (den.heat >= 1) {
      den.heat = 0
      hurtPct(0.03)
    }
  } else den.heat = 0.5

  for (const w of den.walls) w.flash = Math.max(0, w.flash - dt)

  for (const j of den.jets) {
    if (!j.live) continue
    j.t += dt
    if (j.t >= 1 && !j.hit) {
      const dx = player.x - j.x
      const dz = player.z - j.z
      const along = dx * j.dx + dz * j.dz
      if (along > 0 && along < JET_LEN + 0.3 && Math.abs(dx * j.dz - dz * j.dx) < 1.05) {
        j.hit = true
        hurtPlayer(statsAt(j.level).atk, 0.9, j.x, j.z, { unblockable: true })
      }
    }
    if (j.t > 1 + JET_STAY) j.live = false
  }

  const b = den.bomb
  if (b.t >= 0 && (b.t += dt) >= BOMB_FLY) {
    b.t = -1
    stun(b.x, b.z)
  }
}

/** Đá của goblin: bay thẳng, chạm rào thì vỡ */
export const throwStone = (x: number, z: number, tx: number, tz: number, atk: number) => {
  const d = Math.hypot(tx - x, tz - z) || 1
  addShot(x, z, tx - x, tz - z, d / 0.45, d, false, { atk, kind: 9 })
}
