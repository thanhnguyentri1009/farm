import type { FloorLayout, Room } from './layout'

/*
 * Hình dạng hang bằng trường khoảng cách (SDF): âm = trong hang, dương = trong đá.
 * Một trường duy nhất cho mọi việc: dựng vách, va chạm, camera, đặt quái, tìm đường.
 */

/** Mẫu phòng thường: khoảng cách ký hiệu theo toạ độ phòng, bán kính chuẩn 1 (nhân `r` thật) */
const box = (x: number, z: number, hw: number, hd: number, r: number) => {
  const qx = Math.abs(x) - hw + r
  const qz = Math.abs(z) - hd + r
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r
}
const disc = (x: number, z: number, cx: number, cz: number, r: number) => Math.hypot(x - cx, z - cz) - r
/** Hợp mượt: hai khối đá ăn vào nhau thành hõm tròn, không ra góc nhọn */
const join = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - (h * h * k) / 4
}

type Sdf = (x: number, z: number) => number
/** 8 mẫu phòng thường; tâm luôn rỗng và mỗi cạnh đều nối được hành lang */
export const ROOM_SHAPES: { name: string; sdf: Sdf }[] = [
  { name: 'dome', sdf: (x, z) => disc(x, z, 0, 0, 0.95) },
  { name: 'gallery', sdf: (x, z) => box(x, z, 1, 0.72, 0.5) },
  { name: 'nave', sdf: (x, z) => box(x, z, 0.72, 1, 0.5) },
  { name: 'kidney', sdf: (x, z) => join(disc(x, z, -0.4, -0.25, 0.62), disc(x, z, 0.42, 0.25, 0.6), 0.4) },
  { name: 'trefoil', sdf: (x, z) => join(join(disc(x, z, 0, 0.42, 0.55), disc(x, z, -0.45, -0.3, 0.52), 0.35), disc(x, z, 0.45, -0.3, 0.52), 0.35) },
  { name: 'cross', sdf: (x, z) => join(box(x, z, 1, 0.5, 0.35), box(x, z, 0.5, 1, 0.35), 0.35) },
  { name: 'alcoves', sdf: (x, z) => join(disc(x, z, 0, 0, 0.72), Math.min(disc(x, z, 0.68, 0.62, 0.3), disc(x, z, -0.68, -0.62, 0.3)), 0.3) },
  { name: 'hall', sdf: (x, z) => box(x, z, 0.92, 0.92, 0.42) },
]
/** Phòng cố định (trùm, dốc, đấu trường): bán kính theo hw / hd */
const special: Record<'arena' | 'throne' | 'ramp', (r: Room, x: number, z: number) => number> = {
  arena: (r, x, z) => disc(x, z, 0, 0, r.hw),
  throne: (r, x, z) => box(x, z, r.hw, r.hd, 7),
  ramp: (r, x, z) => box(x, z, r.hw, r.hd, 3),
}

/** Nhiễu giá trị 2D mượt, xác định theo toạ độ (−1…1) */
const hash = (ix: number, iz: number) => {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1
}
export function noise(x: number, z: number) {
  const ix = Math.floor(x)
  const iz = Math.floor(z)
  const fx = x - ix
  const fz = z - iz
  const u = fx * fx * (3 - 2 * fx)
  const v = fz * fz * (3 - 2 * fz)
  return (hash(ix, iz) * (1 - u) + hash(ix + 1, iz) * u) * (1 - v) + (hash(ix, iz + 1) * (1 - u) + hash(ix + 1, iz + 1) * u) * v
}

export const CORRIDOR = 4
const segDist = (px: number, pz: number, a: { x: number; z: number }, b: { x: number; z: number }) => {
  const dx = b.x - a.x
  const dz = b.z - a.z
  const t = Math.min(1, Math.max(0, ((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz || 1)))
  return Math.hypot(px - a.x - dx * t, pz - a.z - dz * t)
}

export function roomSdf(r: Room, x: number, z: number) {
  const dx = x - r.x
  const dz = z - r.z
  if (typeof r.shape === 'string') return special[r.shape](r, dx, dz)
  return ROOM_SHAPES[r.shape].sdf(dx / r.hw, dz / r.hd) * Math.min(r.hw, r.hd)
}

/** Khoảng cách tới vách: phòng + hành lang + cột đá, vách gồ ghề nhẹ (cửa thì phẳng để chấn song khít) */
export function shapeSdf(l: FloorLayout, x: number, z: number) {
  let d = 99
  for (const r of l.rooms) {
    if (Math.abs(x - r.x) > r.hw + 8 || Math.abs(z - r.z) > r.hd + 8) continue
    d = Math.min(d, roomSdf(r, x, z))
  }
  let gate = 99
  for (const k of l.links) {
    let c = 99
    for (let i = 1; i < k.path.length; i++) c = Math.min(c, segDist(x, z, k.path[i - 1], k.path[i]) - CORRIDOR / 2)
    if (c < 8) d = join(d, c, 1.2)
    for (const g of k.gates) gate = Math.min(gate, Math.hypot(x - g.x, z - g.z))
  }
  const rough = Math.min(1, Math.max(0, (gate - 2.5) / 2))
  d += (noise(x * 0.42, z * 0.42) * 0.55 + noise(x * 1.1 + 40, z * 1.1) * 0.22) * rough
  for (const p of l.pillars) d = Math.max(d, p.r + noise(x * 0.9, z * 0.9) * 0.18 - Math.hypot(x - p.x, z - p.z))
  return d
}

/** Trường đã nướng thành lưới: tra O(1) khi chơi */
export type Field = { x0: number; z0: number; cell: number; nx: number; nz: number; data: Float32Array }
export const CELL = 0.5
export function bakeField(l: FloorLayout): Field {
  const pad = 6
  let x0 = Infinity
  let x1 = -Infinity
  let z0 = Infinity
  let z1 = -Infinity
  for (const r of l.rooms) {
    x0 = Math.min(x0, r.x - r.hw)
    x1 = Math.max(x1, r.x + r.hw)
    z0 = Math.min(z0, r.z - r.hd)
    z1 = Math.max(z1, r.z + r.hd)
  }
  x0 = Math.floor(x0 - pad)
  z0 = Math.floor(z0 - pad)
  const nx = Math.ceil((x1 + pad - x0) / CELL) + 1
  const nz = Math.ceil((z1 + pad - z0) / CELL) + 1
  const data = new Float32Array(nx * nz)
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) data[j * nx + i] = shapeSdf(l, x0 + i * CELL, z0 + j * CELL)
  return { x0, z0, cell: CELL, nx, nz, data }
}
/** Khoảng cách tới vách tại (x, z), nội suy song tuyến; ngoài lưới = đá */
export function sampleField(f: Field, x: number, z: number) {
  const u = (x - f.x0) / f.cell
  const v = (z - f.z0) / f.cell
  const i = Math.floor(u)
  const j = Math.floor(v)
  if (i < 0 || j < 0 || i >= f.nx - 1 || j >= f.nz - 1) return 9
  const a = u - i
  const b = v - j
  const k = j * f.nx + i
  return (f.data[k] * (1 - a) + f.data[k + 1] * a) * (1 - b) + (f.data[k + f.nx] * (1 - a) + f.data[k + f.nx + 1] * a) * b
}
