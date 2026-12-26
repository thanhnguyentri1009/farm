import { battle, hitMob, hurtPlayer, addMark, addNum, type Mob } from '../battle'
import { pc } from '../playerCombat'
import { player } from '../playerState'
import { fireBurst } from '../skillFx'
import { playerStats } from '../../systems/stats'
import { useRpg } from '../../systems/rpgStore'
import { sfx } from '../../core/audio'
import { groundAt, type FloorLayout } from '../../systems/dungeons/layout'
import { env } from './roleAI'
import { chipWalls, resetDen, stepDen } from './denHazards'
import { resetRoots, stepRoots } from './rootHazards'

/*
 * Bẫy môi trường của hang: vũng nhầy, nấm nổ, đá lăn, nhầy dâng (dungeons.md 8.1).
 * Trạng thái trong mảng cố định dựng theo tầng, bước cùng nhịp mô phỏng, không cấp phát mỗi khung.
 */

export const FUSE = 0.8
export const BLAST = 2
const POOL_SLOW = 0.65
const FROST_SLOW = 0.75
export const BOULDER_R = 0.95
const BOULDER_EVERY = 5
const BOULDER_SPEED = 9

export type LiveShroom = { x: number; z: number; room: number; regrow: number; /** -1 = yên, ≥ 0 = đang rung, 'gone' khi at > time */ fuse: number; goneUntil: number }
export type Boulder = { x: number; z: number; live: boolean; hit: boolean; roll: number }

export const hazards = {
  layout: null as FloorLayout | null,
  shrooms: [] as LiveShroom[],
  boulders: Array.from({ length: 6 }, (): Boulder => ({ x: 0, z: 0, live: false, hit: false, roll: 0 })),
  boulderT: 2,
  lane: 0,
  /** axit đã rút (tầng Hồ Axit) */
  drained: false,
  /** độ cao mặt nhầy đang dâng; âm = chưa dâng */
  tide: -1,
  tideHurt: 0,
}

export function resetHazards(l: FloorLayout) {
  hazards.layout = l
  hazards.shrooms = l.shrooms.map((s) => ({ x: s.x, z: s.z, room: s.room, regrow: s.regrow ?? 0, fuse: -1, goneUntil: 0 }))
  for (const b of hazards.boulders) b.live = false
  Object.assign(hazards, { boulderT: 2, lane: 0, drained: false, tide: -1, tideHurt: 0 })
  env.frostUntil = 0
  resetRoots(l)
  resetDen(l)
  battle.onBlock = l.walls.length ? (x, z) => chipWalls(x, z, 0.35) : null
}

/** Phần trăm HP tối đa của người chơi, có tính né (không đỡ được, không gục khi `gentle`) */
export function hurtPct(pct: number, gentle = false) {
  const g = useRpg.getState().game
  let n = playerStats(g).maxHp * pct
  if (gentle) n = Math.min(n, g.hp - 1)
  if (n < 1) return
  if (battle.invulnerable()) return addNum(player.x, 2, player.z, 'Dodge', '#9fd3ff')
  addNum(player.x, 2, player.z, String(Math.round(n)), '#ff6b5b')
  battle.shake = Math.max(battle.shake, 0.25)
  battle.reveal()
  battle.onHurt?.(n, false)
}

/** Bẫy trúng quái: mất đúng `pct` HP tối đa, quy về "tấn công" để vẫn qua giáp, khiên và mốc đổi pha */
export function wound(m: Mob, pct: number) {
  m.hp = Math.max(1, m.hp - m.max * pct + 1)
  if (m.brain?.twin) m.brain.twin.hp = m.hp
  hitMob(m, 1, 1, 0, { type: 'fire' })
}

/** Nổ nấm: 10% HP người chơi, 25% HP quái thường (trùm 5%) */
export function blast(x: number, z: number, r = BLAST) {
  fireBurst(x, z, r)
  if (Math.hypot(player.x - x, player.z - z) < r) hurtPct(0.1)
  for (const m of battle.mobs) {
    if (m.state === 'dead' || Math.hypot(m.x - x, m.z - z) > r + (m.boss ? 1.4 : 0.4)) continue
    wound(m, m.boss ? 0.05 : m.elite ? 0.12 : 0.25)
  }
}

const near = (x: number, z: number, r: number) => (player.x - x) ** 2 + (player.z - z) ** 2 < r * r

export function stepHazards(dt: number) {
  const l = hazards.layout
  if (!l) return
  const t = battle.time
  let pace = env.frostUntil > t ? FROST_SLOW : 1

  stepRoots(l, dt)
  stepDen(l, dt)
  if (!hazards.drained)
    for (const p of l.pools) {
      if (!near(p.x, p.z, p.r * 0.92)) continue
      pace *= POOL_SLOW
      if (p.acid && Math.floor(t * 1) !== Math.floor((t - dt) * 1)) hurtPct(0.03)
      break
    }

  for (const s of hazards.shrooms) {
    if (s.goneUntil > t) continue
    if (s.fuse < 0) {
      let hit = near(s.x, s.z, 1.3)
      // quái đi ngang cũng làm nấm rung: dụ quái đứng gần nấm
      if (!hit) for (const m of battle.mobs) if ((m.state === 'chase' ? !m.boss || m.id === 'goblin-chief' : m.id === 'goblin-chief' && m.state === 'recover') && (m.x - s.x) ** 2 + (m.z - s.z) ** 2 < (m.boss ? 3 : 0.8)) hit = true
      if (hit) {
        s.fuse = 0
        addMark(s.x, s.z, BLAST, FUSE, 0, 0, 0, true)
        sfx('ice')
      }
      continue
    }
    s.fuse += dt
    if (s.fuse < FUSE) continue
    s.fuse = -1
    s.goneUntil = s.regrow ? t + s.regrow : Infinity
    blast(s.x, s.z)
  }

  if (l.boulders) stepBoulders(l, dt)

  if (hazards.tide >= 0) {
    const under = hazards.tide - groundAt(l.relief, player.x, player.z)
    if (under > 0.05) {
      pace *= POOL_SLOW
      hazards.tideHurt += dt
      // nhầy ngập chân: mất máu mỗi giây, càng cao càng rát
      if (hazards.tideHurt >= 1) {
        hazards.tideHurt = 0
        hurtPct(under > 0.6 ? 0.08 : 0.04)
      }
    }
  }
  battle.pace = pc.dodgeT > 0 ? 1 : pace
}

/** Slime đá lăn từ đỉnh dốc theo nhịp 5 giây; luôn chừa ít nhất hai làn trống */
function stepBoulders(l: FloorLayout, dt: number) {
  const s = l.boulders!
  const inside = player.z > s.z1 - 4 && player.z < s.z0 + 2
  hazards.boulderT -= dt
  if (hazards.boulderT <= 0) {
    hazards.boulderT = BOULDER_EVERY
    if (inside) {
      const n = s.lanes.length
      const a = hazards.lane
      hazards.lane = (hazards.lane + 1 + Math.floor(battle.rand() * (n - 1))) % n
      for (const i of [a, hazards.lane]) {
        const b = hazards.boulders.find((x) => !x.live)
        if (!b) break
        Object.assign(b, { x: s.lanes[i], z: s.z0, live: true, hit: false, roll: 0 })
        const len = Math.min(24, s.z0 - s.z1)
        addMark(s.lanes[i], s.z0 - len / 2, BOULDER_R, 1.1, len, Math.PI)
      }
      sfx('mine')
    }
  }
  for (const b of hazards.boulders) {
    if (!b.live) continue
    b.z -= BOULDER_SPEED * dt
    b.roll += (BOULDER_SPEED / BOULDER_R) * dt
    if (!b.hit && near(b.x, b.z, BOULDER_R + 0.35)) {
      b.hit = true
      const lv = l.level
      hurtPlayer(Math.round((5 + 2.4 * lv + 0.055 * lv * lv) * 0.9), 1.3, b.x, b.z + 1, { unblockable: true })
    }
    if (b.z < s.z1) b.live = false
  }
}
