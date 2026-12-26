import * as THREE from 'three'
import { IS_MOBILE } from '../../../shared/engine/config'
import { rng, type Rng } from '../../core/rng'
import { noise, sampleField, type Field } from '../../systems/dungeons/floorShape'
import { groundAt, type FloorLayout } from '../../systems/dungeons/layout'
import { dungeonOf } from '../../data/dungeons'

/*
 * Dựng hang từ trường khoảng cách: nền, vách đá, trần. Cả tầng dùng chung một bộ đỉnh cho mỗi loại;
 * mỗi phòng chỉ là một danh sách chỉ số riêng, nên ẩn / hiện từng phòng không tốn thêm bộ nhớ và mạch nối liền khít.
 */

export const CEILING = 6.4
/** Camera cao hơn mức này thì vách không che nữa */
export const WALL_TOP = 6
const GRID = IS_MOBILE ? 1.5 : 1

export type Chunk = { room: number; geo: THREE.BufferGeometry }
export type CaveGeometry = { floor: Chunk[]; wall: Chunk[]; ceil: Chunk[]; dispose: () => void }

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** Phòng sở hữu một điểm: phòng có khung gần nhất (hành lang chia đôi giữa hai phòng) */
export function ownerOf(l: FloorLayout, x: number, z: number) {
  let best = 0
  let bd = Infinity
  for (const r of l.rooms) {
    const d = Math.max(Math.abs(x - r.x) - r.hw, Math.abs(z - r.z) - r.hd)
    if (d < bd) {
      bd = d
      best = r.i
    }
  }
  return best
}

type Mesh = { pos: number[]; uv: number[]; col: number[]; idx: number[][] }
const mesh = (n: number): Mesh => ({ pos: [], uv: [], col: [], idx: Array.from({ length: n }, () => []) })

/** Gộp thành các BufferGeometry dùng chung attribute, mỗi phòng một index */
function chunks(m: Mesh, l: FloorLayout): Chunk[] {
  const whole = new THREE.BufferGeometry()
  whole.setAttribute('position', new THREE.Float32BufferAttribute(m.pos, 3))
  whole.setAttribute('uv', new THREE.Float32BufferAttribute(m.uv, 2))
  whole.setAttribute('color', new THREE.Float32BufferAttribute(m.col, 3))
  whole.setIndex(m.idx.flat())
  // pháp tuyến tính trên cả tầng: không lộ vết nối giữa hai phòng
  whole.computeVertexNormals()
  return m.idx.flatMap((idx, room) => {
    if (!idx.length) return []
    const g = new THREE.BufferGeometry()
    for (const k of ['position', 'uv', 'color', 'normal'] as const) g.setAttribute(k, whole.getAttribute(k))
    g.setIndex(idx)
    const r = l.rooms[room]
    // bao cầu tự đặt: attribute chung cho cả tầng nên không tính theo toàn bộ đỉnh được
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(r.x, groundAt(l.relief, r.x, r.z) + 3, r.z), Math.hypot(r.hw + 16, r.hd + 16, 6))
    return [{ room, geo: g }]
  })
}

/** Nền và trần: lưới ô vuông phủ phần trong hang */
/** Kiểu hầm: chỉ hang slime mới có rêu và vệt nhầy xanh đậm */
const lookOf = (l: FloorLayout) => dungeonOf(l.dungeon).look ?? 'grotto'

function sheet(l: FloorLayout, f: Field, kind: 'floor' | 'ceil'): Mesh {
  const m = mesh(l.rooms.length)
  const green = lookOf(l) === 'grotto' ? 1 : 0.25
  const w = (f.nx - 1) * f.cell
  const d = (f.nz - 1) * f.cell
  const nx = Math.floor(w / GRID)
  const nz = Math.floor(d / GRID)
  const id = new Int32Array((nx + 1) * (nz + 1)).fill(-1)
  const reach = kind === 'floor' ? 1.9 : 1.7
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const x = f.x0 + i * GRID
      const z = f.z0 + j * GRID
      const s = sampleField(f, x, z)
      if (s > reach) continue
      id[j * (nx + 1) + i] = m.pos.length / 3
      const base = groundAt(l.relief, x, z)
      const n = noise(x * 0.23, z * 0.23)
      if (kind === 'floor') {
        // nền hơi gồ ghề, dâng thành sườn đá vụn ở chân vách
        m.pos.push(x, base + noise(x * 0.7, z * 0.7) * 0.03 + smooth(-0.9, 0.6, s) * 0.75, z)
        const ao = 0.55 + 0.45 * smooth(0.2, -2.6, s)
        const moss = green * smooth(0.12, 0.85, n + noise(x * 0.9, z * 0.9) * 0.35)
        m.col.push(ao * (1 - moss * 0.5), ao * (1 - moss * 0.18), ao * (1 - moss * 0.62))
      } else {
        // trần vòm: cao giữa phòng, thấp dần về vách
        const y = base + CEILING + n * 0.9 + noise(x * 0.8, z * 0.8) * 0.35 - smooth(-4, 0.5, s) * 1.5
        m.pos.push(x, y, z)
        const c = 0.5 + 0.25 * smooth(0, -3, s) + n * 0.1
        m.col.push(c * 0.85, c, c * 0.9)
      }
      m.uv.push(x / 3.2, z / 3.2)
    }
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const a = id[j * (nx + 1) + i]
      const b = id[j * (nx + 1) + i + 1]
      const c = id[(j + 1) * (nx + 1) + i]
      const e = id[(j + 1) * (nx + 1) + i + 1]
      if (a < 0 || b < 0 || c < 0 || e < 0) continue
      const o = m.idx[ownerOf(l, f.x0 + (i + 0.5) * GRID, f.z0 + (j + 0.5) * GRID)]
      if (kind === 'floor') o.push(a, c, b, b, c, e)
      else o.push(a, b, c, b, e, c)
    }
  return m
}

/** Đường viền d = 0 bằng marching squares, nối thành chuỗi điểm liên tục */
function contours(f: Field, step: number): { x: number; z: number }[][] {
  const nx = Math.floor(((f.nx - 1) * f.cell) / step)
  const nz = Math.floor(((f.nz - 1) * f.cell) / step)
  const v = (i: number, j: number) => sampleField(f, f.x0 + i * step, f.z0 + j * step)
  // khoá cạnh lưới: 2 loại cạnh (ngang / dọc) trên mỗi ô
  const next = new Map<number, number[]>()
  const pt = new Map<number, { x: number; z: number }>()
  const edge = (i: number, j: number, dir: 0 | 1) => {
    const k = (j * (nx + 1) + i) * 2 + dir
    if (!pt.has(k)) {
      const a = v(i, j)
      const b = dir ? v(i, j + 1) : v(i + 1, j)
      const t = a / (a - b)
      pt.set(k, { x: f.x0 + (i + (dir ? 0 : t)) * step, z: f.z0 + (j + (dir ? t : 0)) * step })
    }
    return k
  }
  const link = (a: number, b: number) => {
    for (const [p, q] of [[a, b], [b, a]]) {
      const l = next.get(p)
      if (l) l.push(q)
      else next.set(p, [q])
    }
  }
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const c = (v(i, j) < 0 ? 1 : 0) | (v(i + 1, j) < 0 ? 2 : 0) | (v(i + 1, j + 1) < 0 ? 4 : 0) | (v(i, j + 1) < 0 ? 8 : 0)
      if (c === 0 || c === 15) continue
      const T = () => edge(i, j, 0)
      const R = () => edge(i + 1, j, 1)
      const B = () => edge(i, j + 1, 0)
      const L = () => edge(i, j, 1)
      if (c === 1 || c === 14) link(L(), T())
      else if (c === 2 || c === 13) link(T(), R())
      else if (c === 4 || c === 11) link(R(), B())
      else if (c === 8 || c === 7) link(B(), L())
      else if (c === 3 || c === 12) link(L(), R())
      else if (c === 6 || c === 9) link(T(), B())
      else {
        link(L(), T())
        link(R(), B())
      }
    }
  const out: { x: number; z: number }[][] = []
  const seen = new Set<number>()
  for (const start of next.keys()) {
    if (seen.has(start)) continue
    const line = [pt.get(start)!]
    seen.add(start)
    let cur = start
    for (;;) {
      const n = next.get(cur)!.find((k) => !seen.has(k))
      if (n === undefined) break
      seen.add(n)
      line.push(pt.get(n)!)
      cur = n
    }
    if (line.length > 3) {
      line.push(line[0])
      out.push(line)
    }
  }
  return out
}

/** Vách: viền hang kéo lên thành nhiều vòng, phình / lõm theo nhiễu, ngả vào trong ở đỉnh để khớp trần */
const RINGS = [
  { y: -0.3, out: -0.35 }, { y: 0.7, out: 0.05 }, { y: 1.8, out: 0.35 }, { y: 3, out: 0.4 }, { y: 4.2, out: 0.15 }, { y: 5.3, out: -0.5 }, { y: 6.4, out: -1.7 },
]
function walls(l: FloorLayout, f: Field): Mesh {
  const m = mesh(l.rooms.length)
  const dry = lookOf(l) !== 'grotto'
  for (const line of contours(f, GRID)) {
    const first = m.pos.length / 3
    let arc = 0
    const e = 0.6
    let flip = false
    for (let i = 0; i < line.length; i++) {
      const p = line[i]
      if (i) arc += Math.hypot(p.x - line[i - 1].x, p.z - line[i - 1].z)
      let gx = sampleField(f, p.x + e, p.z) - sampleField(f, p.x - e, p.z)
      let gz = sampleField(f, p.x, p.z + e) - sampleField(f, p.x, p.z - e)
      const g = Math.hypot(gx, gz) || 1
      gx /= g
      gz /= g
      if (i === 1) {
        // chiều xoay tam giác: mặt trước phải quay vào trong hang
        const tx = p.x - line[0].x
        const tz = p.z - line[0].z
        flip = tx * gz - tz * gx < 0
      }
      const base = groundAt(l.relief, p.x, p.z)
      RINGS.forEach((r, k) => {
        const n = noise(p.x * 0.55 + k * 1.7, p.z * 0.55 - k * 2.3) * 0.5 + noise(p.x * 1.4 + k * 5, p.z * 1.4) * 0.22
        const o = r.out + (k ? n : n * 0.3)
        m.pos.push(p.x + gx * o, base + r.y + (k > 0 && k < 6 ? noise(p.x * 0.8 + k * 9, p.z * 0.8) * 0.3 : 0), p.z + gz * o)
        m.uv.push(arc / 3.2, r.y / 3.2)
        // sát đất tối và rêu, phần trên khô hơn; nhầy chảy vệt xanh
        const ao = 0.6 + 0.4 * smooth(0, 2.4, r.y) - 0.25 * smooth(4.6, 6.4, r.y)
        const drip = smooth(0.25, 0.6, noise(p.x * 0.8, p.z * 0.8 + 70)) * smooth(6, 2, r.y)
        const moss = (dry ? 0.3 : 1) * Math.max(drip * 0.8, smooth(2.2, 0.2, r.y) * smooth(-0.1, 0.7, n))
        m.col.push(ao * (1 - moss * 0.5), ao * (1 + moss * 0.1), ao * (1 - moss * 0.55))
      })
    }
    const R = RINGS.length
    for (let i = 0; i < line.length - 1; i++) {
      const o = m.idx[ownerOf(l, (line[i].x + line[i + 1].x) / 2, (line[i].z + line[i + 1].z) / 2)]
      for (let k = 0; k < R - 1; k++) {
        const a = first + i * R + k
        const b = a + R
        if (flip) o.push(a, b, a + 1, b, b + 1, a + 1)
        else o.push(a, a + 1, b, b, a + 1, b + 1)
      }
    }
  }
  return m
}

export function buildCave(l: FloorLayout, f: Field): CaveGeometry {
  const floor = chunks(sheet(l, f, 'floor'), l)
  const wall = chunks(walls(l, f), l)
  const ceil = chunks(sheet(l, f, 'ceil'), l)
  return {
    floor, wall, ceil,
    dispose: () => {
      for (const c of [...floor, ...wall, ...ceil]) c.geo.dispose()
    },
  }
}

// ─── đồ trang trí lặp ───

/** Một vật trang trí: thuộc phòng nào, ma trận, màu nhân */
export type Prop = { room: number; m: THREE.Matrix4; c: THREE.Color }
/** caps = nấm sáng, với tổ goblin là đuốc cắm đất; tents / scrap chỉ tổ goblin có */
export type CaveProps = { tents: Prop[]; scrap: Prop[]; rocks: Prop[]; spikes: Prop[]; icicles: Prop[]; caps: Prop[]; glow: { room: number; x: number; y: number; z: number }[] }

const Q = new THREE.Quaternion()
const E = new THREE.Euler()
const P = new THREE.Vector3()
const S = new THREE.Vector3()
const mat = (x: number, y: number, z: number, rx: number, ry: number, rz: number, sx: number, sy: number, sz: number) =>
  new THREE.Matrix4().compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz))

const apart = (list: Prop[], p: { x: number; z: number }, d: number) => !list.some((q) => Math.hypot(q.m.elements[12] - p.x, q.m.elements[14] - p.z) < d)

/** Rải đá, măng đá, nhũ đá, cụm nấm phát sáng dọc chân vách (không cản đường đi) */
export function buildProps(l: FloorLayout, f: Field): CaveProps {
  const r: Rng = rng(l.seed ^ 0x51f15e)
  const out: CaveProps = { tents: [], scrap: [], rocks: [], spikes: [], icicles: [], caps: [], glow: [] }
  const k = IS_MOBILE ? 0.55 : 1
  const doors = l.links.flatMap((q) => q.gates)
  const look = lookOf(l)
  const den = look === 'den'
  const clear = (x: number, z: number) => l.pois.some((p) => Math.hypot(p.x - x, p.z - z) < 2) || doors.some((g) => Math.hypot(g.x - x, g.z - z) < 2.6)
  for (const rm of l.rooms) {
    const area = (rm.hw * rm.hd) / 100
    const at = (lo: number, hi: number) => {
      for (let t = 0; t < 24; t++) {
        const x = rm.x + (r() * 2 - 1) * (rm.hw + 1)
        const z = rm.z + (r() * 2 - 1) * (rm.hd + 1)
        const d = sampleField(f, x, z)
        if (d < lo || d > hi || clear(x, z)) continue
        return { x, z, y: groundAt(l.relief, x, z) }
      }
      return null
    }
    for (let i = 0; i < 16 * area * k; i++) {
      const p = at(-0.75, 0.25)
      if (!p) continue
      const s = 0.18 + r() * r() * 0.75
      const c = 0.55 + r() * 0.35
      out.rocks.push({ room: rm.i, m: mat(p.x, p.y + s * 0.15 + 0.1, p.z, r() * 0.6, r() * 6.28, r() * 0.6, s * (0.8 + r() * 0.5), s * (0.6 + r() * 0.5), s), c: new THREE.Color(c * 0.92, c, c * 0.88) })
    }
    // sỏi nhỏ giữa phòng cho nền đỡ trống
    for (let i = 0; i < 9 * area * k; i++) {
      const p = at(-9, -1.4)
      if (!p) continue
      const s = 0.06 + r() * 0.1
      const c = 0.5 + r() * 0.3
      out.rocks.push({ room: rm.i, m: mat(p.x, p.y + s * 0.3, p.z, r() * 3, r() * 6.28, r() * 3, s * 1.3, s * 0.8, s), c: new THREE.Color(c, c, c * 0.95) })
    }
    // rễ leo vách: gốc sát chân vách, ngọn ngả theo trần vào giữa phòng
    // (tổ goblin: vách chống cọc gỗ, thưa hơn và không chồng lên nhau)
    if (look !== 'grotto')
      for (let i = 0; i < (den ? 9 : 20) * Math.sqrt(area) * k; i++) {
        const p = at(-0.35, 0.35)
        if (!p) continue
        const gx = sampleField(f, p.x + 0.6, p.z) - sampleField(f, p.x - 0.6, p.z)
        const gz = sampleField(f, p.x, p.z + 0.6) - sampleField(f, p.x, p.z - 0.6)
        if (den && !apart(out.spikes, p, 3.6)) continue
        const w = den ? 1 : 0.75 + r() * 0.55
        const c = 0.62 + r() * 0.35
        out.spikes.push({ room: rm.i, m: mat(p.x, p.y, p.z, 0, Math.atan2(-gx, -gz) + (den ? 0 : (r() - 0.5) * 0.5), 0, r() < 0.5 ? -w : w, 0.95 + r() * 0.12, w), c: new THREE.Color(c, c * 0.94, c * 0.86) })
      }
    for (let i = 0; look === 'grotto' && i < 7 * area * k; i++) {
      const p = at(-0.8, 0.2)
      if (!p) continue
      const h = 0.6 + r() * 1.5
      const w = 0.22 + r() * 0.22
      const c = 0.6 + r() * 0.3
      out.spikes.push({ room: rm.i, m: mat(p.x, p.y, p.z, (r() - 0.5) * 0.16, r() * 6.28, (r() - 0.5) * 0.16, w, h, w), c: new THREE.Color(c * 0.95, c, c * 0.9) })
    }
    for (let i = 0; i < (den ? 6 : 13) * area * k; i++) {
      const p = at(-8, -0.4)
      if (!p) continue
      const h = 0.5 + r() * 1.6
      const w = 0.14 + r() * 0.2
      const c = 0.5 + r() * 0.3
      out.icicles.push({ room: rm.i, m: mat(p.x, p.y + CEILING - 0.1 + noise(p.x * 0.23, p.z * 0.23) * 0.9, p.z, Math.PI + (r() - 0.5) * 0.1, r() * 6.28, 0, w, h, w), c: new THREE.Color(c * 0.92, c, c * 0.95) })
    }
    // lều da và đống phế liệu nép sát vách, quay mặt vào phòng
    if (den && rm.i !== l.final)
      for (const [list, n, gap] of [[out.tents, rm.hw > 9 ? 2 : 1, 4.5], [out.scrap, IS_MOBILE ? 1 : 3, 3]] as const)
        for (let i = 0; i < n; i++) {
          const p = at(-0.7, -0.1)
          if (!p || !apart(out.tents, p, 3.4) || !apart(out.scrap, p, gap) || !apart(out.spikes, p, 1.8)) continue
          const c = 0.8 + r() * 0.2
          const s = 0.85 + r() * 0.2
          list.push({ room: rm.i, m: mat(p.x, p.y, p.z, 0, Math.atan2(rm.x - p.x, rm.z - p.z), 0, s, s, s), c: new THREE.Color(c, c, c) })
        }
    // 2–3 cụm nấm phát sáng mỗi phòng: vừa là nguồn sáng vừa dẫn mắt
    const n = rm.hw > 14 ? 5 : 3
    for (let i = 0; i < n; i++) {
      const p = at(-1, -0.3)
      if (!p) continue
      out.glow.push({ room: rm.i, x: p.x, y: p.y + (den ? 2 : 0.9), z: p.z })
      if (den) {
        out.caps.push({ room: rm.i, m: mat(p.x, p.y, p.z, 0, r() * 6.28, 0, 1, 1, 1), c: new THREE.Color(1, 1, 1) })
        continue
      }
      const m = 4 + Math.floor(r() * 4)
      for (let j = 0; j < m; j++) {
        const a = r() * 6.28
        const d = r() * 0.55
        const s = 0.22 + r() * r() * 0.6
        const t = 0.8 + r() * 0.2
        out.caps.push({ room: rm.i, m: mat(p.x + Math.sin(a) * d, p.y + 0.05, p.z + Math.cos(a) * d, (r() - 0.5) * 0.35, r() * 6.28, (r() - 0.5) * 0.35, s, s * (0.9 + r() * 0.5), s), c: new THREE.Color(t, t, t) })
      }
    }
  }
  return out
}
