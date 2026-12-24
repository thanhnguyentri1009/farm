import { ADVENTURERS_GUILD as G } from '../engine/config'
import { addColliders, type Collider } from '../engine/colliders'
import { GUEST_Z, GUILD, IX, guildWorld } from './layout'

/*
 * Cửa của hội: mở / đóng bằng E. Góc θ theo kiểu rotation-y: cánh cửa chạy từ bản lề theo hướng (cos θ, -sin θ).
 * Trạng thái nằm ở biến module (đọc trong useFrame), không qua React; va chạm chỉ có khi cửa đóng.
 */

export type Door = {
  hx: number // bản lề (cục bộ)
  hz: number
  y: number // sàn tầng
  w: number
  h: number
  closed: number // góc khi đóng
  open: number // góc khi mở
  pair?: number // hai cánh cửa chính mở cùng nhau
}

const U = GUILD.floor2
const Q = Math.PI / 2
const ZF = GUILD.hz - GUILD.ext / 2
const leaf = (hx: number, hz: number, y: number, closed: number, open: number): Door => ({ hx, hz, y, w: 1, h: 2.2, closed, open })

export const DOORS: Door[] = [
  // cửa chính hai cánh, mở vào trong
  { hx: -GUILD.door.w / 2, hz: ZF, y: 0, w: GUILD.door.w / 2, h: GUILD.door.h, closed: 0, open: Q, pair: 1 },
  { hx: GUILD.door.w / 2, hz: ZF, y: 0, w: GUILD.door.w / 2, h: GUILD.door.h, closed: Math.PI, open: Q, pair: 1 },
  leaf(-9.55, -4, 0, 0, Q), // sảnh → bếp
  leaf(-0.5, -4, 0, 0, Q), // sau quầy → phòng hồ sơ
  leaf(4, -6, 0, -Q, 0), // hồ sơ → giám định
  leaf(IX + 0.2, -6, 0, -Q, -Math.PI), // giám định → chân tháp
  leaf(-5, -4, U, 0, Q), // phòng hội trưởng
  leaf(0, -4, U, 0, Q), // phòng họp
  leaf(6.5, -4, U, 0, Q), // phòng lưu trữ
  ...GUEST_Z.map((z) => leaf(-6.5, z - 0.5, U, -Q, -Math.PI)), // ba phòng nghỉ
  leaf(IX + 0.2, -6, U, -Q, -Math.PI), // lưu trữ → tháp
]

/** Đang mở hay đóng (cửa chính đóng sẵn, cửa trong mở sẵn cho dễ đi) */
export const doorOpen = DOORS.map((d) => d.pair === undefined)
/** Góc hiện tại (hoạt ảnh tiến dần tới góc đích) */
export const doorAngle = DOORS.map((d, i) => (doorOpen[i] ? d.open : d.closed))

const removers: ((() => void) | null)[] = DOORS.map(() => null)
let baseY = 0

/** Khối chặn của cánh cửa đang đóng (toạ độ thế giới) */
function doorCollider(d: Door): Collider {
  const cx = d.hx + Math.cos(d.closed) * (d.w / 2)
  const cz = d.hz - Math.sin(d.closed) * (d.w / 2)
  const c = guildWorld(cx, cz)
  return { kind: 'box', x: c.x, z: c.z, rotY: G.rotY + d.closed, hw: d.w / 2, hd: 0.12, y0: baseY + d.y, y1: baseY + d.y + d.h }
}

function syncCollider(i: number) {
  removers[i]?.()
  removers[i] = doorOpen[i] ? null : addColliders([doorCollider(DOORS[i])])
}

/** Đăng ký va chạm cho các cửa đang đóng; trả về hàm gỡ */
export function attachDoorColliders(y: number) {
  baseY = y
  DOORS.forEach((_, i) => syncCollider(i))
  return () => removers.forEach((r, i) => {
    r?.()
    removers[i] = null
  })
}

/** Mở / đóng cửa thứ i (cả cánh còn lại nếu là cửa đôi) */
export function toggleDoor(i: number) {
  const d = DOORS[i]
  const next = !doorOpen[i]
  DOORS.forEach((o, j) => {
    if (j !== i && (d.pair === undefined || o.pair !== d.pair)) return
    doorOpen[j] = next
    syncCollider(j)
  })
}

/** Cửa gần điểm (cục bộ) nhất trong tầm với, hoặc -1 */
export function doorNear(x: number, y: number, z: number, reach = 1.3) {
  let best = -1
  let bestD = reach
  DOORS.forEach((d, i) => {
    if (Math.abs(y - d.y) > 1) return
    const cx = d.hx + Math.cos(d.closed) * (d.w / 2)
    const cz = d.hz - Math.sin(d.closed) * (d.w / 2)
    const dist = Math.hypot(x - cx, z - cz)
    if (dist < bestD) {
      bestD = dist
      best = i
    }
  })
  return best
}

/** Người chơi đang đứng gần cửa nào / thang leo hướng nào (Player ghi mỗi khung hình, HUD đọc khi bấm E) */
export const guildAim = { door: -1, ladderUp: true }

const SWING = 4 // rad/s
/** Tiến hoạt ảnh cửa; trả về true nếu có cửa vừa xoay (cần cập nhật ma trận) */
export function stepDoors(dt: number) {
  let moved = false
  DOORS.forEach((d, i) => {
    const target = doorOpen[i] ? d.open : d.closed
    const diff = target - doorAngle[i]
    if (Math.abs(diff) < 1e-4) return
    doorAngle[i] += Math.sign(diff) * Math.min(Math.abs(diff), SWING * dt)
    moved = true
  })
  return moved
}
