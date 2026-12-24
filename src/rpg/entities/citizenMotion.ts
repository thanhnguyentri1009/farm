import { CITIZENS, CITIZEN_ROUTES } from '../data/town'

/*
 * Dân thường đi vòng theo tuyến khép kín. Logic thuần (không Three.js): vị trí lưu trong mảng số, cập nhật tại chỗ.
 */

type Route = { pts: { x: number; z: number }[]; cum: number[]; length: number }

const ROUTES: Route[] = CITIZEN_ROUTES.map((pts) => {
  const cum = [0]
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    cum.push(cum[i] + Math.hypot(b.x - a.x, b.z - a.z))
  }
  return { pts, cum, length: cum[pts.length] }
})

/** Trạng thái từng người: quãng đã đi trên tuyến, vị trí, hướng mặt, đang dừng hay không */
export const citizens = CITIZENS.map((c) => ({
  dist: c.start * ROUTES[c.route].length,
  x: 0,
  z: 0,
  facing: 0,
  stopped: false,
  phase: c.start * 10, // pha nhún bước
}))

/** Điểm trên tuyến ở quãng `d` (ghi vào `out`), trả về hướng đi */
function sample(r: Route, d: number, out: { x: number; z: number }) {
  const t = ((d % r.length) + r.length) % r.length
  let i = 0
  while (i < r.pts.length - 1 && r.cum[i + 1] < t) i++
  const a = r.pts[i]
  const b = r.pts[(i + 1) % r.pts.length]
  const seg = r.cum[i + 1] - r.cum[i] || 1
  const u = (t - r.cum[i]) / seg
  out.x = a.x + (b.x - a.x) * u
  out.z = a.z + (b.z - a.z) * u
  return Math.atan2(b.x - a.x, b.z - a.z)
}

const STOP_RANGE = 1.6 // người chơi đứng gần thế này thì dân dừng lại, quay mặt về phía người chơi

/** Bước mô phỏng; `talking` = chỉ số người đang nói chuyện với người chơi (−1 nếu không) */
export function stepCitizens(dt: number, px: number, pz: number, talking: number) {
  citizens.forEach((s, i) => {
    const c = CITIZENS[i]
    const near = Math.hypot(s.x - px, s.z - pz) < STOP_RANGE
    s.stopped = near || talking === i
    if (s.stopped) {
      const want = Math.atan2(px - s.x, pz - s.z)
      const diff = Math.atan2(Math.sin(want - s.facing), Math.cos(want - s.facing))
      s.facing += diff * Math.min(1, dt * 6)
      return
    }
    s.dist += c.speed * dt
    s.phase += c.speed * dt * 4
    const dir = sample(ROUTES[c.route], s.dist, s)
    const diff = Math.atan2(Math.sin(dir - s.facing), Math.cos(dir - s.facing))
    s.facing += diff * Math.min(1, dt * 5)
  })
}

/** Người dân gần nhất trong tầm `reach`, hoặc −1 */
export function citizenNear(px: number, pz: number, reach: number) {
  let best = -1
  let bestD = reach
  citizens.forEach((s, i) => {
    const d = Math.hypot(s.x - px, s.z - pz)
    if (d < bestD) {
      bestD = d
      best = i
    }
  })
  return best
}

// đặt vị trí ban đầu
citizens.forEach((s, i) => {
  s.facing = sample(ROUTES[CITIZENS[i].route], s.dist, s)
})
