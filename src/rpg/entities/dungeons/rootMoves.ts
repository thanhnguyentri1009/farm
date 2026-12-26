import { sfx } from '../../core/audio'
import { addMark, addNum, battle, killMob, type Mob } from '../battle'
import { player } from '../playerState'
import { healMob, isProp, type Brain } from './brain'
import { biteWard, puff, roots } from './rootHazards'
import { land } from './roleAI'

/* Đòn riêng của quái hầm rễ: nấm chạy nổ bào tử, dây leo quất kéo, tinh linh hồi máu, quái gặm mầm sáng. */

const BURST = 0.7
const BURST_R = 1.9
/** Dưới 20% HP: phồng 0.7 giây rồi nổ, để lại mây bào tử. true = đang lo việc nổ */
export function stepBurst(m: Mob, b: Brain, dt: number) {
  if (b.act !== 'burst') {
    if (m.hp >= m.max * 0.2 || m.state === 'idle' || m.state === 'patrol') return false
    b.act = 'burst'
    b.t = 0
    m.y = 0
    m.state = 'windup'
    addMark(m.x, m.z, BURST_R, BURST)
  }
  b.t += dt
  m.timer = BURST - b.t
  if (b.t < BURST) return true
  b.act = ''
  if (Math.hypot(player.x - m.x, player.z - m.z) < BURST_R + 0.2) land(m, b, 0.9)
  puff(m.x, m.z, BURST_R, 5)
  sfx('pickup')
  killMob(m)
  return true
}

const PULL = 3
const PULL_TIME = 0.22
/** Roi dây 9 m theo hướng đã ngắm; trúng thì kéo người chơi lại 3 m. true = quất trúng */
export function vineLash(m: Mob, b: Brain, len: number, width: number) {
  sfx('swing')
  const dx = player.x - m.x
  const dz = player.z - m.z
  const along = dx * b.dx + dz * b.dz
  if (along < 0 || along > len + 0.3 || Math.abs(dx * b.dz - dz * b.dx) > width + 0.3) return false
  if (battle.invulnerable()) return true
  const pull = Math.max(0, Math.min(PULL, along - 1.4))
  Object.assign(roots.pull, { t: PULL_TIME, x: (-b.dx * pull) / PULL_TIME, z: (-b.dz * pull) / PULL_TIME })
  return true
}

const CAST = 1.6
const HEAL_EVERY = 6
/** Tinh linh thối. dt = 0: hỏi có đồng đội không (và bắt đầu niệm nếu tới lượt); dt > 0: đang niệm */
export function castHeal(m: Mob, b: Brain, dt: number): boolean {
  let friend: Mob | null = null
  let hurt: Mob | null = null
  let fd = 14
  let hd = 14
  for (const o of battle.mobs) {
    if (o === m || o.state === 'dead' || !o.brain || o.boss || isProp(o) || o.brain.room !== b.room || o.id === m.id) continue
    const d = Math.hypot(o.x - m.x, o.z - m.z)
    if (d < fd) {
      fd = d
      friend = o
    }
    if (o.hp < o.max && d < hd) {
      hd = d
      hurt = o
    }
  }
  if (dt > 0) {
    b.t += dt
    m.timer = CAST - b.t
    if (b.t < CAST) return true
    b.act = ''
    b.cd = HEAL_EVERY
    m.state = 'recover'
    m.timer = 0.6
    if (!hurt) return true
    const n = Math.round(hurt.max * 0.08)
    healMob(hurt, n)
    addNum(hurt.x, 2, hurt.z, `+${n}`, '#7fe07f', true)
    sfx('magic')
    return true
  }
  if (hurt && b.cd <= 0) {
    b.act = 'cast'
    b.t = 0
    m.state = 'windup'
    m.timer = CAST
    addNum(m.x, 2.4, m.z, 'Healing…', '#c6e89a')
  }
  return !!friend
}

const BITE_EVERY = 1.6
/** Nửa bầy quái nhắm mầm sáng cho tới khi bị người chơi đánh hoặc cản đường. true = đang bận với mầm */
export function gnaw(m: Mob, b: Brain, dist: number, walk: (x: number, z: number, stop: number) => void) {
  const w = roots.ward
  if (!w.on || m.uid % 2 || b.last === 'angry' || dist < 2) return false
  const d = Math.hypot(w.x - m.x, w.z - m.z)
  if (d > 1.9) walk(w.x, w.z, 1.6)
  else {
    m.facing = Math.atan2(w.x - m.x, w.z - m.z)
    if (b.cd <= 0) {
      b.cd = BITE_EVERY
      biteWard(m.atk)
    }
  }
  return true
}
