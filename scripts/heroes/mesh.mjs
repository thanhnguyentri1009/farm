import * as THREE from 'three'
import { vertexNormals } from './human.mjs'

/* Xử lý lưới: dò tia (che khuất, bóng tiếp xúc), bỏ da nằm dưới quần áo, giảm số tam giác. */

export function triangles(part) {
  const out = []
  for (const f of part.faces) for (let i = 1; i + 1 < f.length; i++) out.push([f[0], f[i], f[i + 1]])
  return out
}

/** Cây hộp bao trên danh sách tam giác [ax..cz]; hit(o, d, tối đa) → khoảng cách hoặc Infinity */
export class Bvh {
  constructor(parts) {
    const t = []
    for (const p of parts) for (const f of triangles(p)) t.push([...p.v[f[0][0]], ...p.v[f[1][0]], ...p.v[f[2][0]]])
    this.t = t
    this.root = this.build(t.map((_, i) => i))
    this.t = t.map((x) => Float64Array.from(x))
  }
  build(ids) {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
    for (const i of ids) for (let k = 0; k < 9; k++) { const x = this.t[i][k]; const a = k % 3; if (x < lo[a]) lo[a] = x; if (x > hi[a]) hi[a] = x }
    if (ids.length <= 6) return { lo, hi, ids }
    const e = [0, 1, 2].map((k) => hi[k] - lo[k])
    const ax = e.indexOf(Math.max(...e))
    const c = (i) => this.t[i][ax] + this.t[i][ax + 3] + this.t[i][ax + 6]
    ids.sort((a, b) => c(a) - c(b))
    const m = ids.length >> 1
    return { lo, hi, ax, l: this.build(ids.slice(0, m)), r: this.build(ids.slice(m)) }
  }
  hit(o, d, max = 1e9, any = false) {
    const inv = d.map((x) => 1 / (Math.abs(x) < 1e-9 ? 1e-9 : x))
    let best = max, found = false
    const st = [this.root]
    while (st.length) {
      const n = st.pop()
      let t0 = 0, t1 = best
      for (let k = 0; k < 3; k++) {
        let a = (n.lo[k] - o[k]) * inv[k], b = (n.hi[k] - o[k]) * inv[k]
        if (a > b) { const s = a; a = b; b = s }
        if (a > t0) t0 = a
        if (b < t1) t1 = b
      }
      if (t0 > t1 + 1e-6) continue
      if (!n.ids) { if (d[n.ax] > 0) st.push(n.r, n.l); else st.push(n.l, n.r); continue } // nhánh gần xét trước
      for (const i of n.ids) {
        const T = this.t[i]
        const e1x = T[3] - T[0], e1y = T[4] - T[1], e1z = T[5] - T[2], e2x = T[6] - T[0], e2y = T[7] - T[1], e2z = T[8] - T[2]
        const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x
        const det = e1x * px + e1y * py + e1z * pz
        if (Math.abs(det) < 1e-14) continue
        const f = 1 / det
        const sx = o[0] - T[0], sy = o[1] - T[1], sz = o[2] - T[2]
        const u = f * (sx * px + sy * py + sz * pz)
        if (u < 0 || u > 1) continue
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x
        const v = f * (d[0] * qx + d[1] * qy + d[2] * qz)
        if (v < 0 || u + v > 1) continue
        const t = f * (e2x * qx + e2y * qy + e2z * qz)
        if (t > 1e-5 && t < best) { best = t; found = true; if (any) return t }
      }
    }
    return found ? best : Infinity
  }
}

const usedVerts = (part) => { const s = new Set(); for (const f of part.faces) for (const c of f) s.add(c[0]); return s }

/** Bỏ mặt của `under` nằm khuất dưới `over` (mọi đỉnh và láng giềng đều bị che trong khoảng `dist`) */
export function hideCovered(under, over, dist = 0.05, inset = 0.012) {
  const bvh = new Bvh(over)
  const n = vertexNormals(under)
  const cov = new Map()
  for (const i of usedVerts(under)) {
    const o = under.v[i].map((x, k) => x - n[i][k] * inset) // lùi vào trong: da hơi lòi qua vải vẫn tính là bị che
    cov.set(i, bvh.hit(o, n[i], dist + inset, true) < Infinity)
  }
  // co một vòng để mép cổ / cổ tay không hở
  const keep = new Set()
  for (const f of under.faces) if (f.some((c) => !cov.get(c[0]))) for (const c of f) keep.add(c[0])
  const before = under.faces.length
  under.faces = under.faces.filter((f) => f.some((c) => keep.has(c[0])))
  return before - under.faces.length
}

/** Nhét `under` xuống dưới `over`: chỗ nào vải trồi lên khỏi giáp (trong khoảng `reach`) thì ép vào, cách `gap` */
export function tuck(under, over, { gap = 0.006, reach = 0.05, deep = 0.03 } = {}) {
  const bvh = new Bvh(over)
  const n = vertexNormals(under)
  const used = usedVerts(under)
  const pull = new Map()
  for (const i of used) {
    const o = under.v[i].map((x, k) => x - n[i][k] * reach)
    const t = bvh.hit(o, n[i], reach + deep)
    if (t < Infinity) pull.set(i, Math.max(0, reach - t + gap))
  }
  // lan độ lún sang láng giềng để vải chuyển mượt vào mép giáp
  for (let r = 0; r < 2; r++) {
    const sum = new Map()
    for (const f of under.faces) for (const [i] of f) for (const [j] of f) { const s = sum.get(i) ?? [0, 0]; s[0] += pull.get(j) ?? 0; s[1]++; sum.set(i, s) }
    for (const [i, s] of sum) if (!((pull.get(i) ?? 0) > s[0] / s[1])) pull.set(i, (s[0] / s[1]) * 0.8)
  }
  for (const [i, d] of pull) for (let k = 0; k < 3; k++) under.v[i][k] -= n[i][k] * d
}

/** Hướng đều trên cầu (xoắn ốc Fibonacci) */
const DIRS = Array.from({ length: 72 }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / 72; const r = Math.sqrt(1 - y * y); const a = i * 2.399963; return [Math.cos(a) * r, y, Math.sin(a) * r] })

/** Bóng khuất theo đỉnh (0 tối – 1 thoáng). Mặt không tia nào thoát ra ngoài thì bỏ hẳn (không bao giờ thấy) */
export function bakeAo(parts, { solid = parts, cull = true } = {}) {
  const bvh = new Bvh(solid)
  let gone = 0
  for (const p of parts) {
    const n = vertexNormals(p)
    p.ao = p.v.map(() => 1)
    const dead = new Set()
    for (const i of usedVerts(p)) {
      let open = 0, sum = 0, any = false
      const o = p.v[i].map((x, k) => x + n[i][k] * 0.0025)
      for (const d of DIRS) {
        const c = d[0] * n[i][0] + d[1] * n[i][1] + d[2] * n[i][2]
        if (c < 0.05 && !p.twoSided) continue
        const w = Math.abs(c) * (0.75 + 0.25 * d[1])
        sum += w
        const t = bvh.hit(o, d, 0.45, true)
        if (t === Infinity) { open += w; any = true } else open += w * Math.min(1, t / 0.45) * 0.6
      }
      p.ao[i] = open / (sum || 1)
      if (!any) dead.add(i)
      // vải bị lớp khác che kín: để sáng, vì cử động mạnh làm nó ló ra thành đốm đen
      if (!any && p.keepAll) p.ao[i] = 0.85
    }
    // trung bình với láng giềng: đỉnh lọt vào lớp vải khác không để lại đốm đen
    for (let r = 0; r < 2; r++) {
      const s = p.ao.map((x) => [x, 1])
      for (const f of p.faces) for (const [i] of f) for (const [j] of f) if (i !== j) { s[i][0] += p.ao[j]; s[i][1]++ }
      p.ao = s.map((x) => x[0] / x[1])
    }
    if (p.aoMin) p.ao = p.ao.map((x) => p.aoMin + (1 - p.aoMin) * x)
    if (cull && !p.twoSided && !p.keepAll) {
      const b = p.faces.length
      p.faces = p.faces.filter((f) => f.some((c) => !dead.has(c[0])))
      gone += b - p.faces.length
    }
  }
  return gone
}

/** Tách đỉnh theo (vị trí, uv) thành mảng phẳng để giảm lưới và xuất file */
export function flatten(p) {
  const n = vertexNormals(p)
  const map = new Map(), src = [], uv = [], idx = []
  for (const t of triangles(p)) for (const [i, j] of t) {
    const k = `${i}/${j}`
    let id = map.get(k)
    if (id === undefined) { id = src.length; map.set(k, id); src.push(i); uv.push(j >= 0 ? p.vt[j] : [0, 0]) }
    idx.push(id)
  }
  return { p, idx, uv, pos: src.map((i) => p.v[i]), nor: src.map((i) => n[i]), ao: src.map((i) => p.ao?.[i] ?? 1), w: src.map((i) => p.gw[i]) }
}

/** loose: lưới bị cắt vụn theo uv (dơi) thì cho gộp qua đường cắt, nếu không gần như chẳng giảm được */
export async function simplify(f, target, tools, err = 0.02, loose = false) {
  const want = target * 3
  if (!target || f.idx.length <= want) return f
  const { MeshoptSimplifier: S } = await import(tools)
  await S.ready
  const pos = new Float32Array(f.pos.flat())
  const att = new Float32Array(f.pos.flatMap((_, i) => [...f.nor[i], ...f.uv[i]]))
  const [idx] = S.simplifyWithAttributes(new Uint32Array(f.idx), pos, 3, att, 5, [0.4, 0.4, 0.4, 0.6, 0.6], null, want, err, loose ? ['Permissive'] : [])
  f.idx = [...idx]
  // bỏ đỉnh thừa
  const map = new Map(), order = []
  f.idx = f.idx.map((i) => { let k = map.get(i); if (k === undefined) { k = order.length; map.set(i, k); order.push(i) } return k })
  for (const k of ['uv', 'pos', 'nor', 'ao', 'w']) f[k] = order.map((i) => f[k][i])
  return f
}

/** Lưới từ các vòng (mũ trụ, giáp vai…): rings[i][j] = điểm; khép kín theo j */
export function loft(rings, { closed = true, uvRect = [0, 0, 1, 1] } = {}) {
  const v = [], vt = [], faces = []
  const n = rings[0].length
  rings.forEach((r) => r.forEach((p) => v.push(p)))
  const m = closed ? n + 1 : n
  for (let i = 0; i < rings.length; i++) for (let j = 0; j < m; j++) vt.push([uvRect[0] + (uvRect[2] * j) / (m - 1), uvRect[1] + (uvRect[3] * i) / (rings.length - 1)])
  for (let i = 0; i + 1 < rings.length; i++)
    for (let j = 0; j < (closed ? n : n - 1); j++) {
      const a = i * n + j, b = i * n + ((j + 1) % n), c = a + n, d = b + n
      const ta = i * m + j
      faces.push([[a, ta], [b, ta + 1], [d, ta + m + 1], [c, ta + m]])
    }
  return { v, vt, faces }
}
export { THREE }
