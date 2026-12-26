import { useEffect } from 'react'

/**
 * Va chạm đơn giản trên mặt đất (x, z): hình tròn và hình chữ nhật xoay được.
 * Mỗi vật thể tự đăng ký khối va chạm của mình; nhân vật bị đẩy ra khỏi tất cả.
 */
export type Collider = ({ kind: 'circle'; x: number; z: number; r: number } | { kind: 'box'; x: number; z: number; rotY: number; hw: number; hd: number }) & {
  /** Khoảng cao (thế giới) của vật: có thì chỉ chặn khi thân người chơi chồng lên (nhà nhiều tầng) */
  y0?: number
  y1?: number
}

/** Toạ độ đặt vật thể: tâm (x, z) và góc xoay quanh trục y, giống rotation-y của three.js */
export type Placement = { x: number; z: number; rotY: number }

/** Khối va chạm khai báo theo toạ độ cục bộ của vật thể */
export type LocalCollider = { circle: [x: number, z: number, r: number] } | { box: [x: number, z: number, w: number, d: number, rotY?: number] }

/** Trường khoảng cách nướng sẵn trên lưới (hang động): âm = đi được, dương = trong đá; tra O(1) thay cho hàng trăm khối */
export type FieldCollider = { x0: number; z0: number; cell: number; nx: number; nz: number; data: Float32Array; /** đỉnh vách: camera cao hơn thì không bị che */ top: number }

const colliders = new Set<Collider>()
let field: FieldCollider | null = null

/** Đặt trường va chạm của scene hiện tại; trả về hàm gỡ */
export function setFieldCollider(f: FieldCollider) {
  field = f
  return () => {
    if (field === f) field = null
  }
}
function fieldAt(f: FieldCollider, x: number, z: number) {
  const u = Math.min(f.nx - 1.001, Math.max(0, (x - f.x0) / f.cell))
  const v = Math.min(f.nz - 1.001, Math.max(0, (z - f.z0) / f.cell))
  const i = Math.floor(u)
  const j = Math.floor(v)
  const a = u - i
  const b = v - j
  const k = j * f.nx + i
  return (f.data[k] * (1 - a) + f.data[k + 1] * a) * (1 - b) + (f.data[k + f.nx] * (1 - a) + f.data[k + f.nx + 1] * a) * b
}

export function addColliders(list: Collider[]) {
  list.forEach((c) => colliders.add(c))
  return () => list.forEach((c) => colliders.delete(c))
}

/** Đổi toạ độ cục bộ (lx, lz) của vật thể ra toạ độ thế giới */
export function localToWorld(p: Placement, lx: number, lz: number) {
  const c = Math.cos(p.rotY)
  const s = Math.sin(p.rotY)
  return { x: p.x + lx * c + lz * s, z: p.z - lx * s + lz * c }
}

export function toWorldColliders(p: Placement, list: LocalCollider[]): Collider[] {
  return list.map((l) => {
    if ('circle' in l) {
      const [x, z, r] = l.circle
      return { kind: 'circle', ...localToWorld(p, x, z), r }
    }
    const [x, z, w, d, rot = 0] = l.box
    return { kind: 'box', ...localToWorld(p, x, z), rotY: p.rotY + rot, hw: w / 2, hd: d / 2 }
  })
}

/** Đăng ký khối va chạm khi component hiện ra, gỡ khi nó biến mất */
export function useColliders(p: Placement, list: LocalCollider[]) {
  useEffect(() => addColliders(toWorldColliders(p, list)), []) // eslint-disable-line react-hooks/exhaustive-deps
}

/** Thân người chơi tính từ chân: thấp hơn thì bước qua, cao hơn thì đi dưới */
const BODY_LOW = 0.1
const BODY_HIGH = 1.6

/** Đẩy một hình tròn bán kính `radius` tại (x, z) ra khỏi mọi khối va chạm; `y` = cao độ chân (bỏ qua vật ở tầng khác) */
export function resolveCollisions(x: number, z: number, radius: number, y?: number) {
  for (let pass = 0; pass < 3; pass++) {
    let moved = false
    for (const c of colliders) {
      if (y !== undefined && c.y0 !== undefined && c.y1 !== undefined && (y + BODY_HIGH < c.y0 || y + BODY_LOW > c.y1)) continue
      if (c.kind === 'circle') {
        const dx = x - c.x
        const dz = z - c.z
        const d = Math.hypot(dx, dz)
        const min = c.r + radius
        if (d < min) {
          const nx = d > 1e-6 ? dx / d : 1
          const nz = d > 1e-6 ? dz / d : 0
          x = c.x + nx * min
          z = c.z + nz * min
          moved = true
        }
        continue
      }
      // hình chữ nhật: tính trong hệ cục bộ của nó
      const cos = Math.cos(c.rotY)
      const sin = Math.sin(c.rotY)
      const dx = x - c.x
      const dz = z - c.z
      const lx = dx * cos - dz * sin
      const lz = dx * sin + dz * cos
      const qx = Math.max(-c.hw, Math.min(c.hw, lx))
      const qz = Math.max(-c.hd, Math.min(c.hd, lz))
      let ox = lx - qx
      let oz = lz - qz
      const d = Math.hypot(ox, oz)
      if (d >= radius) continue
      let nx: number
      let nz: number
      if (d > 1e-6) {
        // ở ngoài, sát cạnh/góc: đẩy theo hướng ra xa điểm gần nhất
        nx = qx + (ox / d) * radius
        nz = qz + (oz / d) * radius
      } else {
        // ở trong: ra theo cạnh gần nhất
        const ex = c.hw - Math.abs(lx)
        const ez = c.hd - Math.abs(lz)
        ox = ex < ez ? Math.sign(lx || 1) * (c.hw + radius) : lx
        oz = ex < ez ? lz : Math.sign(lz || 1) * (c.hd + radius)
        nx = ox
        nz = oz
      }
      x = c.x + nx * cos + nz * sin
      z = c.z - nx * sin + nz * cos
      moved = true
    }
    if (field) {
      // đẩy ngược chiều dốc của trường (vào trong hang) tới khi cách vách đúng `radius`
      const d = fieldAt(field, x, z) + radius
      if (d > 1e-4) {
        const e = field.cell
        let gx = fieldAt(field, x + e, z) - fieldAt(field, x - e, z)
        let gz = fieldAt(field, x, z + e) - fieldAt(field, x, z - e)
        const l = Math.hypot(gx, gz)
        if (l > 1e-6) {
          gx /= l
          gz /= l
          x -= gx * Math.min(d, 1)
          z -= gz * Math.min(d, 1)
          moved = true
        }
      }
    }
    if (!moved) break
  }
  return { x, z }
}

/** Điểm (x, y, z) nằm trong một khối va chạm có khai báo độ cao (dùng cho camera; khối không có y0/y1 bỏ qua) */
export function pointBlocked(x: number, y: number, z: number, pad = 0.15) {
  if (field && y < field.top && fieldAt(field, x, z) > -pad) return true
  for (const c of colliders) {
    if (c.y0 === undefined || c.y1 === undefined || y < c.y0 || y > c.y1) continue
    if (c.kind === 'circle') {
      if (Math.hypot(x - c.x, z - c.z) < c.r + pad) return true
      continue
    }
    const cos = Math.cos(c.rotY)
    const sin = Math.sin(c.rotY)
    const dx = x - c.x
    const dz = z - c.z
    if (Math.abs(dx * cos - dz * sin) < c.hw + pad && Math.abs(dx * sin + dz * cos) < c.hd + pad) return true
  }
  return false
}
