import { MONSTERS } from '../data/monsters'
import { resolveCollisions } from '../../shared/engine/colliders'
import { runtime } from '../world/runtime'
import { battle, type Mob } from './battle'
import { player } from './playerState'

/*
 * Tìm điểm đến của Bước Bóng: sau lưng quái, không xuyên tường, không ra ngoài vùng chơi, không rơi vực.
 */

const BODY = 0.3 // bán kính người chơi (RpgPlayer)
const PROBE = 0.15
const PROBE_STEP = 0.2
/** Chênh cao tối đa giữa điểm đến và chân quái */
const MAX_DROP = 1.2
/** Góc lệch so với chính sau lưng, thử lần lượt: sau lưng → chéo sau → hai bên → chéo trước */
const OFFSETS = [0, 0.7, -0.7, Math.PI / 2, -Math.PI / 2, 2.2, -2.2]

const free = (x: number, z: number, r: number, y: number) => {
  const p = resolveCollisions(x, z, r, y)
  return Math.abs(p.x - x) + Math.abs(p.z - z) < 1e-3
}

/** Đoạn thẳng không cắt khối va chạm nào (bước dò nhỏ hơn đường kính đầu dò nên không lọt qua tường mỏng) */
function clearPath(x0: number, z0: number, x1: number, z1: number, y: number) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / PROBE_STEP))
  for (let i = 1; i <= n; i++) if (!free(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n, PROBE, y)) return false
  return true
}

function landing(m: Mob) {
  const rt = runtime.current
  const dist = 0.4 * MONSTERS[m.id].size + 0.7
  const ground = rt.floorAt(m.x, m.z, player.y)
  for (const off of OFFSETS) {
    const a = m.facing + Math.PI + off
    const p = { x: m.x + Math.sin(a) * dist, z: m.z + Math.cos(a) * dist }
    const { x, z } = p
    rt.bound?.(p)
    if (p.x !== x || p.z !== z) continue
    if (Math.abs(rt.floorAt(x, z, player.y) - ground) > MAX_DROP) continue
    if (free(x, z, BODY, ground) && clearPath(m.x, m.z, x, z, ground)) return p
  }
  return null
}

/** Quái gần nhất trong tầm mà tới được, cùng điểm đáp; null = không có mục tiêu hợp lệ. Chỉ gọi lúc tung chiêu */
export function findBlink(range: number): { mob: Mob; x: number; z: number } | null {
  let best: { mob: Mob; x: number; z: number } | null = null
  let bestD = range
  for (const m of battle.mobs) {
    if (m.state === 'dead') continue
    const d = Math.hypot(m.x - player.x, m.z - player.z)
    if (d >= bestD || !clearPath(player.x, player.z, m.x, m.z, player.y)) continue
    const p = landing(m)
    if (!p) continue
    best = { mob: m, x: p.x, z: p.z }
    bestD = d
  }
  return best
}
