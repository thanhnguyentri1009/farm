import { LAND } from '../../shared/engine/config'
import { ANIMALS, type Animal, type AnimalKind } from '../data/animals'
import { resolveCollisions } from '../../shared/engine/colliders'
import { allIds, areaRect, distToRect, live, PENS, type BuildingId, type PenDef } from './placement'
import { gridIndex, useFarm } from './farmStore'

/*
 * Vật nuôi đi lang thang trong hàng rào: chọn một điểm gần đó, đi tới, đứng ăn cỏ một lúc rồi đi tiếp.
 * Không giẫm lên ô đất, không chui vào công trình. Vị trí chỉ sống trong bộ nhớ (không lưu).
 */

export type Motion = {
  x: number
  z: number
  heading: number
  tx: number
  tz: number
  wait: number   // còn đứng yên bao lâu (giây)
  moving: boolean
  phase: number  // pha bước chân
  stuck: number
  vel: number    // tốc độ hiện tại (m/s), tăng/giảm mượt
}

export const motions = new Map<number, Motion>()

const EDGE = 1.2
const rand = (a: number, b: number) => a + Math.random() * (b - a)

// Thời gian đứng nghỉ theo loài: gà hay đứng nhấp nhổm, bò thì nhai cỏ lâu
const WAIT: Record<AnimalKind, [number, number]> = {
  chicken: [0.4, 2.5],
  sheep:   [2.0, 7.0],
  cow:     [4.0, 13.0],
}

// Tốc độ quay: gà quay nhanh giật, bò xoay chậm chạp
const TURN_SPEED: Record<AnimalKind, number> = {
  chicken: 6.0,
  sheep:   3.0,
  cow:     1.8,
}

/** Chỗ (x, z) có đứng được không: trong hàng rào, không trên ô đất, không sát công trình */
function freeSpot(x: number, z: number, r: number) {
  if (x < LAND.x0 + EDGE || x > LAND.x1 - EDGE || z < LAND.z0 + EDGE || z > LAND.z1 - EDGE) return false
  const plots = useFarm.getState().plots
  const i = gridIndex(x, z)
  if (i !== null && plots[i]) return false
  for (const id of allIds()) if (distToRect(x, z, areaRect(id, live[id])) < r + 0.4) return false
  return true
}

function pickTarget(m: Motion, kind: AnimalKind) {
  const r = ANIMALS[kind].radius
  // khoảng di chuyển: gà đi lăng quăng gần, bò đi xa hơn
  const maxD = kind === 'chicken' ? 3.5 : kind === 'sheep' ? 6 : 9
  for (let k = 0; k < 12; k++) {
    const a = Math.random() * Math.PI * 2
    const d = rand(1.0, maxD)
    const tx = m.x + Math.sin(a) * d
    const tz = m.z + Math.cos(a) * d
    if (freeSpot(tx, tz, r)) {
      m.tx = tx
      m.tz = tz
      return
    }
  }
  m.tx = (LAND.x0 + LAND.x1) / 2 + rand(-3, 3)
  m.tz = (LAND.z0 + LAND.z1) / 2 + rand(-3, 3)
}

/** Trạng thái di chuyển của con vật; con mới mua xuất hiện trước quầy chợ */
export function getMotion(id: number, kind: AnimalKind): Motion {
  let m = motions.get(id)
  if (!m) {
    const p = live.barn
    const fx = Math.sin(p.rotY)
    const fz = Math.cos(p.rotY)
    const x = p.x + fx * 2.8 + rand(-1.2, 1.2) * fz
    const z = p.z + fz * 2.8 - rand(-1.2, 1.2) * fx
    m = { x, z, heading: Math.random() * Math.PI * 2, tx: x, tz: z, wait: rand(0.3, 1.5), moving: false, phase: 0, stuck: 0, vel: 0 }
    motions.set(id, m)
    pickTarget(m, kind)
  }
  return m
}

/** Vật nuôi trong chuồng: đi lại trong hệ toạ độ của chuồng (dời chuồng thì cả đàn đi theo) */
type PenMotion = { lx: number; lz: number; lh: number; tx: number; tz: number; lvel: number }
const inPen = new Map<number, PenMotion>()

function penTarget(m: PenMotion, kind: AnimalKind, roam: PenDef['roam']) {
  const r = ANIMALS[kind].radius
  m.tx = rand(roam.x0 + r, roam.x1 - r)
  m.tz = rand(roam.z0 + r, roam.z1 - r)
}

function stepInPen(a: Animal, pen: BuildingId, dt: number): Motion {
  const def = PENS[a.kind]
  const roam = def.roam
  const r = ANIMALS[a.kind].radius
  let pm = inPen.get(a.id)
  const m = motions.get(a.id) ?? ({ x: 0, z: 0, heading: 0, tx: 0, tz: 0, wait: rand(0.3, 2), moving: false, phase: 0, stuck: 0, vel: 0 } as Motion)
  if (!m.vel) m.vel = 0
  motions.set(a.id, m)
  if (!pm) {
    pm = { lx: rand(roam.x0 + r, roam.x1 - r), lz: rand(roam.z0 + r, roam.z1 - r), lh: Math.random() * Math.PI * 2, tx: 0, tz: 0, lvel: 0 }
    penTarget(pm, a.kind, roam)
    inPen.set(a.id, pm)
  }
  if (m.wait > 0) {
    m.wait -= dt
    m.moving = false
    // tốc độ về 0 khi đứng nghỉ
    m.vel += (0 - m.vel) * Math.min(1, dt * 8)
    if (m.wait <= 0) penTarget(pm, a.kind, roam)
  } else {
    const dx = pm.tx - pm.lx
    const dz = pm.tz - pm.lz
    if (Math.hypot(dx, dz) < 0.15) {
      m.wait = rand(...WAIT[a.kind])
      m.moving = false
    } else {
      let diff = Math.atan2(dx, dz) - pm.lh
      diff = Math.atan2(Math.sin(diff), Math.cos(diff))
      pm.lh += Math.sign(diff) * Math.min(Math.abs(diff), dt * TURN_SPEED[a.kind])
      // tốc độ tăng dần khi quay đúng hướng, giảm khi sai hướng
      const targetVel = Math.abs(diff) < 0.9 ? ANIMALS[a.kind].speed : 0
      pm.lvel += (targetVel - pm.lvel) * Math.min(1, dt * (targetVel > pm.lvel ? 5 : 9))
      const step = pm.lvel * dt
      pm.lx = Math.min(roam.x1 - r, Math.max(roam.x0 + r, pm.lx + Math.sin(pm.lh) * step))
      pm.lz = Math.min(roam.z1 - r, Math.max(roam.z0 + r, pm.lz + Math.cos(pm.lh) * step))
      m.vel = pm.lvel
      m.moving = pm.lvel > 0.08
      m.phase += (step / ANIMALS[a.kind].stride) * Math.PI
    }
  }
  // đổi sang toạ độ thế giới theo vị trí chuồng hiện tại
  const p = live[pen]
  const c = Math.cos(p.rotY)
  const s = Math.sin(p.rotY)
  m.x = p.x + pm.lx * c + pm.lz * s
  m.z = p.z - pm.lx * s + pm.lz * c
  m.heading = pm.lh + p.rotY
  return m
}

/** Bỏ trạng thái của con vật (đã bán) */
export function forgetAnimal(id: number) {
  motions.delete(id)
  inPen.delete(id)
}

/** Một bước mô phỏng cho con vật: trong chuồng nếu có chuồng, không thì thả rông quanh chợ */
export function stepAnimal(a: Animal, dt: number): Motion {
  if (a.pen && live[a.pen]) return stepInPen(a, a.pen, dt)
  return stepFree(a.id, a.kind, dt)
}

function stepFree(id: number, kind: AnimalKind, dt: number): Motion {
  const m = getMotion(id, kind)
  const info = ANIMALS[kind]
  if (m.wait > 0) {
    m.wait -= dt
    m.moving = false
    m.vel += (0 - m.vel) * Math.min(1, dt * 8)
    if (m.wait <= 0) pickTarget(m, kind)
    return m
  }
  const dx = m.tx - m.x
  const dz = m.tz - m.z
  if (Math.hypot(dx, dz) < 0.2) {
    m.wait = rand(...WAIT[kind])
    m.moving = false
    return m
  }
  const want = Math.atan2(dx, dz)
  let diff = want - m.heading
  diff = Math.atan2(Math.sin(diff), Math.cos(diff))
  m.heading += Math.sign(diff) * Math.min(Math.abs(diff), dt * TURN_SPEED[kind])
  // tốc độ tăng mượt khi hướng đúng, giảm nhanh khi quay
  const targetVel = Math.abs(diff) < 0.9 ? info.speed : 0
  m.vel += (targetVel - m.vel) * Math.min(1, dt * (targetVel > m.vel ? 5 : 9))
  const step = m.vel * dt
  const wx = m.x + Math.sin(m.heading) * step
  const wz = m.z + Math.cos(m.heading) * step
  const resolved = resolveCollisions(wx, wz, info.radius)
  const pushed = Math.hypot(resolved.x - wx, resolved.z - wz)
  m.x = Math.min(LAND.x1 - EDGE, Math.max(LAND.x0 + EDGE, resolved.x))
  m.z = Math.min(LAND.z1 - EDGE, Math.max(LAND.z0 + EDGE, resolved.z))
  m.moving = m.vel > 0.08
  m.phase += (step / info.stride) * Math.PI
  m.stuck = pushed > step * 0.5 && step > 0 ? m.stuck + dt : 0
  if (m.stuck > 0.6) {
    m.stuck = 0
    m.wait = 0.4
  }
  return m
}
