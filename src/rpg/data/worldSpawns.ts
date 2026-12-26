import { rng, seedOf } from '../core/rng'
import { inSafeZone, trailDist } from './dungeons/forest'
import { zoneMonsters, MONSTERS } from './monsters'
import { CITY_SITES, WORLD_WALK, heightAt, roadDist, siteOf } from './world'

/*
 * Quái của thế giới lớn (thuần dữ liệu, cố định theo seed):
 * - Độ nguy hiểm theo vùng (1..5): quanh 3 thành xuất phát là bậc 1, xa dần bậc 2, quanh Ironpeak bậc 3,
 *   vùng hoang xa bậc 4, quanh Emberkeep bậc 5.
 * - Trại: rải theo lưới, mỗi trại 2–3 con cùng bậc với vùng (thỉnh thoảng có tinh anh).
 * - Quái lang thang: đi vòng theo lộ trình nhiều điểm; một số là quái cấp cao "đi lạc" trong vùng cấp thấp.
 *   Vị trí tính từ thời gian thật nên nó vẫn "đi" cả khi người chơi ở xa (không cần mô phỏng).
 */

export type WorldCamp = { id: number; x: number; z: number; tier: number; mobs: { id: string; elite: boolean }[] }
export type Roamer = { id: number; /** điểm neo của lộ trình */ ax: number; az: number; tier: number; mob: string; elite: boolean; stray: boolean; path: { x: number; z: number }[]; len: number; speed: number; phase: number }

const START = CITY_SITES.filter((c) => c.start)

/** Bậc nguy hiểm tại điểm (1 dễ … 5 khó nhất) */
export function tierAt(x: number, z: number) {
  const ek = siteOf('emberkeep')
  const ip = siteOf('ironpeak')
  if (Math.hypot(x - ek.x, z - ek.z) < 290) return 5
  if (Math.hypot(x - ip.x, z - ip.z) < 270) return 3
  const dS = Math.min(...START.map((c) => Math.hypot(x - c.x, z - c.z)))
  if (dS < 240) return 1
  if (dS < 400) return 2
  return 4
}

/** Không đặt quái ở đây: trong / sát thành, trên đường lớn, ngoài vùng đi được */
function blocked(x: number, z: number) {
  if (Math.abs(x) > WORLD_WALK - 20 || Math.abs(z) > WORLD_WALK - 20) return true
  if (roadDist(x, z) < 10) return true
  return CITY_SITES.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + 45)
}

const CAMP_GRID = 64

function buildCamps(): WorldCamp[] {
  const r = rng(seedOf('world-camps'))
  const out: WorldCamp[] = []
  for (let gx = -WORLD_WALK; gx < WORLD_WALK; gx += CAMP_GRID)
    for (let gz = -WORLD_WALK; gz < WORLD_WALK; gz += CAMP_GRID) {
      const x = gx + 10 + r() * (CAMP_GRID - 20)
      const z = gz + 10 + r() * (CAMP_GRID - 20)
      const keep = r()
      if (keep > 0.62 || blocked(x, z)) continue
      // sườn quá dốc: bỏ
      if (Math.abs(heightAt(x + 3, z) - heightAt(x - 3, z)) + Math.abs(heightAt(x, z + 3) - heightAt(x, z - 3)) > 5) continue
      const tier = tierAt(x, z)
      const kinds = zoneMonsters(tier)
      const n = 2 + (r() < 0.5 ? 1 : 0)
      const main = kinds[Math.floor(r() * kinds.length)]
      const mobs = Array.from({ length: n }, (_, k) => ({ id: k === 2 ? kinds[Math.floor(r() * kinds.length)] : main, elite: k === 0 && r() < 0.12 }))
      out.push({ id: out.length, x, z, tier, mobs })
    }
  return out
}

// lọc SAU khi rải để trại ở nơi khác giữ nguyên chỗ
export const WORLD_CAMPS = buildCamps().filter((c) => !inSafeZone(c.x, c.z, 8) && trailDist(c.x, c.z) > 10)

/** Lộ trình vòng quanh một điểm neo (5–7 điểm, tránh thành / đường lớn) */
function loop(r: () => number, ax: number, az: number, rad: number) {
  const n = 5 + Math.floor(r() * 3)
  const pts: { x: number; z: number }[] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.6
    const d = rad * (0.5 + r() * 0.5)
    let x = ax + Math.cos(a) * d
    let z = az + Math.sin(a) * d
    // điểm rơi vào thành / ngoài vùng: kéo về phía neo
    for (let k = 0; k < 6 && blocked(x, z) && roadDist(x, z) >= 10; k++) {
      x = (x + ax) / 2
      z = (z + az) / 2
    }
    pts.push({ x, z })
  }
  let len = 0
  for (let i = 0; i < n; i++) len += Math.hypot(pts[(i + 1) % n].x - pts[i].x, pts[(i + 1) % n].z - pts[i].z)
  return { pts, len }
}

const ROAMERS_N = 46

/** Lộ trình có đi xuyên tường thành không (tường vuông ~64 m quanh tâm; lấy mẫu mỗi ~5 m) */
function crossesCity(pts: { x: number; z: number }[]) {
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 5)
    for (let k = 0; k <= n; k++) {
      const x = a.x + ((b.x - a.x) * k) / n
      const z = a.z + ((b.z - a.z) * k) / n
      if (CITY_SITES.some((c) => Math.max(Math.abs(x - c.x), Math.abs(z - c.z)) < c.r + 6)) return true
    }
  }
  return false
}
/** Tỉ lệ quái lang thang trong vùng bậc 1–2 là quái cấp cao đi lạc (bậc +2, tinh anh) */
const STRAY_CHANCE = 0.3

function buildRoamers(): Roamer[] {
  const r = rng(seedOf('world-roamers'))
  const out: Roamer[] = []
  for (let tries = 0; out.length < ROAMERS_N && tries < 2000; tries++) {
    const ax = (r() * 2 - 1) * (WORLD_WALK - 80)
    const az = (r() * 2 - 1) * (WORLD_WALK - 80)
    if (blocked(ax, az)) continue
    const { pts, len } = loop(r, ax, az, 70 + r() * 70)
    if (crossesCity(pts) || pts.some((p) => inSafeZone(p.x, p.z, 10))) continue
    const local = tierAt(ax, az)
    const stray = local <= 2 && r() < STRAY_CHANCE
    const tier = stray ? Math.min(5, local + 2) : local
    const kinds = zoneMonsters(tier)
    // đi lạc: lấy con mạnh nhất của bậc đó cho đáng sợ
    const mob = stray ? kinds.reduce((a, b) => (MONSTERS[b].level > MONSTERS[a].level ? b : a)) : kinds[Math.floor(r() * kinds.length)]
    out.push({ id: out.length, ax, az, tier, mob, elite: stray, stray, path: pts, len, speed: 1 + r() * 0.6, phase: r() * len })
  }
  return out
}

export const ROAMERS = buildRoamers()

/** Vị trí quái lang thang ở thời điểm t (giây): đi đều trên lộ trình vòng */
export function roamerAt(ro: Roamer, t: number, out = { x: 0, z: 0 }) {
  let d = (((ro.phase + t * ro.speed) % ro.len) + ro.len) % ro.len
  const n = ro.path.length
  for (let i = 0; i < n; i++) {
    const a = ro.path[i]
    const b = ro.path[(i + 1) % n]
    const seg = Math.hypot(b.x - a.x, b.z - a.z)
    if (d <= seg || i === n - 1) {
      const k = seg > 0 ? Math.min(1, d / seg) : 0
      out.x = a.x + (b.x - a.x) * k
      out.z = a.z + (b.z - a.z) * k
      return out
    }
    d -= seg
  }
  return out
}
