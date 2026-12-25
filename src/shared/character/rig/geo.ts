import * as THREE from 'three'
import { BONE_INDEX, bodyScaleY, chibi, type BoneName } from './skeleton'

/*
 * Dựng hình nhân vật bằng code: mọi phần (thân, quần áo, tóc, vũ khí) đổ vào một Builder rồi ra MỘT BufferGeometry
 * có màu đỉnh + độ nhám / kim loại theo đỉnh (aPbr) + trọng số xương → cả người là một SkinnedMesh, một vật liệu.
 */

export type V3 = readonly [number, number, number]
/** Trọng số xương của một đỉnh: [xương, trọng số][] (tối đa 4, tự chuẩn hoá) */
export type Weights = readonly (readonly [BoneName, number])[]
export type WeightFn = (x: number, y: number, z: number) => Weights

export type Surface = { color: THREE.ColorRepresentation; rough?: number; metal?: number }

const tmpC = new THREE.Color()

export class Builder {
  pos: number[] = []
  col: number[] = []
  pbr: number[] = []
  si: number[] = []
  sw: number[] = []
  idx: number[] = []
  nor: number[] = []

  get count() {
    return this.pos.length / 3
  }

  /**
   * Thêm một khối (geometry có index, đã có normal). `paint(i)` trả về bề mặt cho đỉnh i (màu, nhám, kim loại).
   * `weights` = hàm theo vị trí đỉnh hoặc một xương cố định
   */
  add(geo: THREE.BufferGeometry, paint: Surface | ((i: number, x: number, y: number, z: number) => Surface), weights: WeightFn | BoneName) {
    const p = geo.getAttribute('position')
    const n = geo.getAttribute('normal')
    const base = this.count
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      const y = p.getY(i)
      const z = p.getZ(i)
      this.pos.push(x, y, z)
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i))
      const s = typeof paint === 'function' ? paint(i, x, y, z) : paint
      tmpC.set(s.color)
      this.col.push(tmpC.r, tmpC.g, tmpC.b)
      this.pbr.push(s.rough ?? 0.75, s.metal ?? 0)
      const w = typeof weights === 'string' ? ([[weights, 1]] as Weights) : weights(x, y, z)
      pushWeights(this, w)
    }
    const index = geo.getIndex()
    if (index) for (let i = 0; i < index.count; i++) this.idx.push(base + index.getX(i))
    else for (let i = 0; i < p.count; i++) this.idx.push(base + i)
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setAttribute('aPbr', new THREE.Float32BufferAttribute(this.pbr, 2))
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4))
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4))
    g.setIndex(this.idx)
    return g
  }
}

/** Nắn geometry nhân vật sang tỉ lệ chibi (theo trọng số xương đầu), sửa pháp tuyến theo độ co dọc */
export function warpChibi(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = g.getAttribute('position')
  const nor = g.getAttribute('normal')
  const si = g.getAttribute('skinIndex')
  const sw = g.getAttribute('skinWeight')
  const head = BONE_INDEX.head
  for (let i = 0; i < pos.count; i++) {
    let w = 0
    for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === head) w += sw.getComponent(i, k)
    const y = pos.getY(i)
    const p = chibi([pos.getX(i), y, pos.getZ(i)], w)
    pos.setXYZ(i, p[0], p[1], p[2])
    if (nor) {
      // co dọc không đều: pháp tuyến nhân nghịch đảo hệ số co (phần đầu phóng đều nên giữ nguyên)
      const sy = bodyScaleY(y) + (1 - bodyScaleY(y)) * w
      vt.set(nor.getX(i), nor.getY(i) / sy, nor.getZ(i)).normalize()
      nor.setXYZ(i, vt.x, vt.y, vt.z)
    }
  }
  g.computeBoundingBox()
  g.computeBoundingSphere()
  return g
}

function pushWeights(b: Builder, w: Weights) {
  // gộp xương trùng, lấy 4 xương nặng nhất, chuẩn hoá
  const m = new Map<number, number>()
  for (const [bone, v] of w) if (v > 0) m.set(BONE_INDEX[bone], (m.get(BONE_INDEX[bone]) ?? 0) + v)
  const list = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4)
  const sum = list.reduce((s, x) => s + x[1], 0) || 1
  for (let k = 0; k < 4; k++) {
    b.si.push(list[k]?.[0] ?? 0)
    b.sw.push(list[k] ? list[k][1] / sum : 0)
  }
}

// ─── Ống loft ───

/** Một vòng cắt ngang của ống. rx / rz: bán kính theo hai trục khung vòng; sq > 2 = vuông hơn; oz: lệch tâm theo trục v */
export type Ring = { p: V3; rx: number; rz: number; sq?: number; oz?: number; ox?: number; /** nếp li: biên độ (tỉ lệ bán kính) và số nếp */ wave?: number; waves?: number }

const va = new THREE.Vector3()
const vb = new THREE.Vector3()
const vt = new THREE.Vector3()
const vu = new THREE.Vector3()
const vv = new THREE.Vector3()

/**
 * Ống qua các vòng, khép kín (đỉnh dùng chung quanh vòng nên không có đường nối). `ref`: hướng để định trục u của vòng
 * (mặc định +z: với ống dọc, u = +x, v = +z). capStart / capEnd: bịt đầu bằng một đỉnh giữa.
 * Trả về geometry + số đỉnh mỗi vòng để tô màu theo vòng (đỉnh i thuộc vòng floor(i / seg)).
 */
export function tube(rings: Ring[], seg: number, opts: { ref?: V3; capStart?: boolean; capEnd?: boolean; arc?: number; phase?: number } = {}) {
  const ref = new THREE.Vector3(...(opts.ref ?? [0, 0, 1]))
  const pos: number[] = []
  const idx: number[] = []
  const arc = opts.arc ?? Math.PI * 2
  const open = arc < Math.PI * 2 - 1e-6
  const cols = open ? seg + 1 : seg
  for (let r = 0; r < rings.length; r++) {
    const R = rings[r]
    va.set(...rings[Math.max(0, r - 1)].p)
    vb.set(...rings[Math.min(rings.length - 1, r + 1)].p)
    vt.subVectors(vb, va).normalize()
    vu.crossVectors(ref, vt)
    if (vu.lengthSq() < 1e-8) vu.set(1, 0, 0)
    vu.normalize()
    vv.crossVectors(vt, vu).normalize()
    const e = 2 / (R.sq ?? 2)
    for (let k = 0; k < cols; k++) {
      const a = (k / seg) * arc - (open ? arc / 2 : 0) + (opts.phase ?? 0)
      const c = Math.cos(a)
      const s = Math.sin(a)
      const wv = R.wave ? 1 + R.wave * Math.sin((R.waves ?? 12) * a) : 1
      const cx = Math.sign(c) * Math.abs(c) ** e * R.rx * wv + (R.ox ?? 0)
      const cz = Math.sign(s) * Math.abs(s) ** e * R.rz * wv + (R.oz ?? 0)
      pos.push(R.p[0] + vu.x * cx + vv.x * cz, R.p[1] + vu.y * cx + vv.y * cz, R.p[2] + vu.z * cx + vv.z * cz)
    }
  }
  for (let r = 0; r < rings.length - 1; r++)
    for (let k = 0; k < seg; k++) {
      const a = r * cols + k
      const b = r * cols + ((k + 1) % cols)
      const c = (r + 1) * cols + k
      const d = (r + 1) * cols + ((k + 1) % cols)
      // (b−a)×(c−a) = v×t = u: normal hướng ra ngoài
      idx.push(a, b, c, b, d, c)
    }
  const cap = (ring: number, flip: boolean) => {
    const R = rings[ring]
    const center = pos.length / 3
    pos.push(R.p[0], R.p[1], R.p[2])
    for (let k = 0; k < seg; k++) {
      const a = ring * cols + k
      const b = ring * cols + ((k + 1) % cols)
      if (flip) idx.push(center, b, a)
      else idx.push(center, a, b)
    }
  }
  if (opts.capStart) cap(0, true)
  if (opts.capEnd) cap(rings.length - 1, false)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return { geo: g, cols }
}

/** Ống tròn đơn giản dọc theo đường p0 → p1 với bán kính hai đầu */
export function rod(p0: V3, p1: V3, r0: number, r1: number, seg = 8, n = 2) {
  const rings: Ring[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    rings.push({ p: [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, p0[2] + (p1[2] - p0[2]) * t], rx: r0 + (r1 - r0) * t, rz: r0 + (r1 - r0) * t })
  }
  const ref: V3 = Math.abs(p1[1] - p0[1]) > Math.abs(p1[2] - p0[2]) ? [0, 0, 1] : [0, 1, 0]
  return tube(rings, seg, { ref, capStart: true, capEnd: true }).geo
}

/** Khối cầu biến dạng: `shape(dx, dy, dz)` nhận hướng đơn vị, trả về điểm. Lọc ô bằng `keep` (mũ tóc, mặt) */
export function blob(shape: (dx: number, dy: number, dz: number) => V3, wSeg: number, hSeg: number, keep?: (dx: number, dy: number, dz: number) => boolean) {
  const pos: number[] = []
  const dirs: number[] = []
  const idx: number[] = []
  for (let j = 0; j <= hSeg; j++) {
    const v = j / hSeg
    const phi = v * Math.PI
    for (let i = 0; i <= wSeg; i++) {
      const th = (i / wSeg) * Math.PI * 2
      const dx = Math.sin(phi) * Math.sin(th)
      const dy = Math.cos(phi)
      const dz = Math.sin(phi) * Math.cos(th)
      const p = shape(dx, dy, dz)
      pos.push(p[0], p[1], p[2])
      dirs.push(dx, dy, dz)
    }
  }
  const row = wSeg + 1
  for (let j = 0; j < hSeg; j++)
    for (let i = 0; i < wSeg; i++) {
      const a = j * row + i
      const b = a + 1
      const c = a + row
      const d = c + 1
      if (keep) {
        const k = (n: number) => keep(dirs[n * 3], dirs[n * 3 + 1], dirs[n * 3 + 2])
        if (!(k(a) && k(b) && k(c) && k(d))) continue
      }
      idx.push(a, c, b, b, c, d)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  // đường nối kinh tuyến 0 / 2π: hai cột đỉnh trùng vị trí, gộp normal cho mượt
  const n = g.getAttribute('normal') as THREE.BufferAttribute
  for (let j = 0; j <= hSeg; j++) {
    const a = j * row
    const b = a + wSeg
    const x = n.getX(a) + n.getX(b)
    const y = n.getY(a) + n.getY(b)
    const z = n.getZ(a) + n.getZ(b)
    const l = Math.hypot(x, y, z) || 1
    n.setXYZ(a, x / l, y / l, z / l)
    n.setXYZ(b, x / l, y / l, z / l)
  }
  return { geo: g, dirs }
}

/** Ellipsoid đặt tại c, bán kính r */
export function ellipsoid(c: V3, r: V3, wSeg = 12, hSeg = 8) {
  return blob((dx, dy, dz) => [c[0] + dx * r[0], c[1] + dy * r[1], c[2] + dz * r[2]], wSeg, hSeg).geo
}

/** Xoay / dời một geometry (dựng ở gốc rồi đặt vào chỗ) */
export function place(geo: THREE.BufferGeometry, at: V3, rot: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale))
  geo.applyMatrix4(m)
  return geo
}

// ─── Trọng số xương ───

const smooth = (t: number) => t * t * (3 - 2 * t)
const clamp01 = (t: number) => Math.min(1, Math.max(0, t))

/**
 * Trọng số cho một chuỗi xương (tay, chân): khớp j0 → j1 → … ; đoạn i do bones[i] điều khiển.
 * Gần khớp giữa hai đoạn thì pha trộn trong khoảng `blend` m để khuỷu / gối uốn mềm. `parent` pha ở đầu chuỗi
 */
export function chain(joints: V3[], bones: BoneName[], blend: number, parent?: BoneName): WeightFn {
  return (x, y, z) => {
    let best = 0
    let bestD = Infinity
    let bestT = 0
    for (let i = 0; i < bones.length; i++) {
      const a = joints[i]
      const b = joints[i + 1]
      const ex = b[0] - a[0]
      const ey = b[1] - a[1]
      const ez = b[2] - a[2]
      const L2 = ex * ex + ey * ey + ez * ez
      const t = clamp01(((x - a[0]) * ex + (y - a[1]) * ey + (z - a[2]) * ez) / L2)
      const d = Math.hypot(a[0] + ex * t - x, a[1] + ey * t - y, a[2] + ez * t - z)
      if (d < bestD - 1e-9) {
        bestD = d
        best = i
        bestT = t
      }
    }
    const a = joints[best]
    const b = joints[best + 1]
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const s = bestT * L
    const prev = best > 0 ? bones[best - 1] : parent
    if (prev && s < blend) {
      const k = 0.5 + 0.5 * smooth(s / blend)
      return [[bones[best], k], [prev, 1 - k]]
    }
    if (best < bones.length - 1 && L - s < blend) {
      const k = 0.5 + 0.5 * smooth((L - s) / blend)
      return [[bones[best], k], [bones[best + 1], 1 - k]]
    }
    return [[bones[best], 1]]
  }
}

/** Pha trộn theo độ cao giữa các xương xếp chồng: stops = [[y, xương]] tăng dần */
export function byHeight(stops: [number, BoneName][], blend: number): WeightFn {
  return (_x, y) => {
    for (let i = 0; i < stops.length - 1; i++) {
      const [y1, b1] = stops[i + 1]
      if (y < y1 - blend) return [[stops[i][1], 1]]
      if (y < y1 + blend) {
        const k = smooth((y - (y1 - blend)) / (2 * blend))
        return [[stops[i][1], 1 - k], [b1, k]]
      }
    }
    return [[stops[stops.length - 1][1], 1]]
  }
}

export { smooth, clamp01 }
