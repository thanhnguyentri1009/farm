import { resolveCollisions } from '../../shared/engine/colliders'
import { MONSTERS } from '../data/monsters'
import type { Mob } from './battle'

/** Bước về phía (tx, tz), xoay dần theo hướng đi; trả về khoảng cách còn lại, -1 nếu bị vật cản đẩy ra */
export function moveToward(m: Mob, tx: number, tz: number, speed: number, dt: number, stopAt = 0) {
  const dx = tx - m.x
  const dz = tz - m.z
  const d = Math.hypot(dx, dz)
  if (d <= stopAt || d < 1e-3) return d
  const step = Math.min(d - stopAt, speed * dt)
  m.x += (dx / d) * step
  m.z += (dz / d) * step
  const want = Math.atan2(dx, dz)
  m.facing += Math.atan2(Math.sin(want - m.facing), Math.cos(want - m.facing)) * Math.min(1, dt * 8)
  const r = resolveCollisions(m.x, m.z, 0.35 * MONSTERS[m.id].size * m.scale, 0)
  const pushed = Math.abs(r.x - m.x) + Math.abs(r.z - m.z) > 0.01
  m.x = r.x
  m.z = r.z
  return pushed ? -1 : d
}
