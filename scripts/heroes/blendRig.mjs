import * as THREE from 'three'
import { Blend } from './blend.mjs'

/* Lưới, trọng số, xương và hoạt ảnh của một con thú trong file .blend (kể cả IK và ràng buộc chép góc / chép vị trí). */

const M4 = (a) => new THREE.Matrix4().fromArray(a)
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

export class BlendRig {
  constructor(file, { mesh: names, armature, mirror } = {}) {
    const b = (this.b = new Blend(file))
    const obs = b.all('OB')
    const arm = obs.find((o) => b.get(o, 'type') === 25 && (!armature || b.name(o) === armature))
    this.arm = arm
    const world = (o) => { const m = b.get(o, 'obmat'); return m ? M4(m) : new THREE.Matrix4() }
    const toArm = arm ? world(arm).invert() : new THREE.Matrix4()
    this.bones = []
    if (arm) {
      const walk = (l, parent) => { for (const x of l) { const name = b.get(x, 'name'); this.bones.push({ name, parent, rest: M4(b.get(x, 'arm_mat')), len: V(...b.get(x, 'arm_head')).distanceTo(V(...b.get(x, 'arm_tail'))) }); walk(b.list(x, 'childbase'), name) } }
      walk(b.list(b.deref(b.get(arm, 'data'))[0], 'bonebase'), null)
    }
    this.at = new Map(this.bones.map((x) => [x.name, x]))
    this.constraints = new Map()
    const pose = arm && b.deref(b.get(arm, 'pose'))[0]
    if (pose) for (const c of b.list(pose, 'chanbase')) for (const k of b.list(c, 'constraints')) {
      const d = b.deref(b.get(k, 'data'))[0]
      if (!d || b.get(k, 'enforce') === 0) continue
      const type = { 3: 'ik', 8: 'rot', 9: 'loc' }[b.get(k, 'type')]
      if (type) this.constraints.set(b.get(c, 'name'), [...(this.constraints.get(b.get(c, 'name')) ?? []), { type, target: b.get(d, 'subtarget'), chain: b.get(d, 'rootbone') }])
    }
    this.parts = obs.filter((o) => b.get(o, 'type') === 1 && names.includes(b.name(o))).map((o) => this.mesh(o, toArm.clone().multiply(world(o)), mirror))
    this.actions = new Map(b.all('AC').map((a) => [b.name(a), a]))
  }
  /** Lưới một vật thể trong không gian xương: {v, vt, faces, gw, mat} */
  mesh(o, toArm, mirror) {
    const { b } = this
    const me = b.deref(b.get(o, 'data'))[0]
    const groups = (b.byName.Object.fields.defbase ? b.list(o, 'defbase') : []).map((g) => b.get(g, 'name'))
    if (!groups.length && b.byName.Mesh.fields.vertex_group_names) for (const g of b.list(me, 'vertex_group_names')) groups.push(b.get(g, 'name'))
    const nv = b.get(me, 'totvert'), nl = b.get(me, 'totloop'), np = b.get(me, 'totpoly')
    const layers = (f) => { const cd = b.get(me, f); const p = b.get(cd, 'layers'); return p ? b.deref(p, 'CustomDataLayer').map((l) => ({ type: b.get(l, 'type'), name: b.get(l, 'name'), data: b.at.get(b.get(l, 'data')) })) : [] }
    const V0 = layers('vdata'), L0 = layers('ldata'), P0 = layers('pdata')
    const raw = b.b
    const vp = b.get(me, 'mvert') ? b.at.get(b.get(me, 'mvert')) : null
    const step = vp ? b.byName.MVert.size : 12, vd = (vp ?? V0.find((l) => l.name === 'position').data).d
    const v = Array.from({ length: nv }, (_, i) => V(raw.readFloatLE(vd + i * step), raw.readFloatLE(vd + i * step + 4), raw.readFloatLE(vd + i * step + 8)).applyMatrix4(toArm).toArray())
    const corner = b.get(me, 'mloop') ? ((k) => (i) => raw.readInt32LE(k.d + i * 8))(b.at.get(b.get(me, 'mloop'))) : ((k) => (i) => raw.readInt32LE(k.d + i * 4))(L0.find((l) => l.name === '.corner_vert').data)
    const uvl = b.get(me, 'mloopuv') ? { k: b.at.get(b.get(me, 'mloopuv')), s: b.byName.MLoopUV.size } : ((l) => l && { k: l.data, s: 8 })(L0.find((l) => l.type === 49))
    const vt = Array.from({ length: nl }, (_, i) => (uvl ? [raw.readFloatLE(uvl.k.d + i * uvl.s), raw.readFloatLE(uvl.k.d + i * uvl.s + 4)] : [0, 0]))
    let polys
    if (b.get(me, 'mpoly')) { const k = b.at.get(b.get(me, 'mpoly')), s = b.byName.MPoly; polys = Array.from({ length: np }, (_, i) => { const o2 = k.d + i * s.size; return [raw.readInt32LE(o2 + s.fields.loopstart.at), raw.readInt32LE(o2 + s.fields.totloop.at), raw.readInt16LE(o2 + s.fields.mat_nr.at)] }) } else {
      const k = b.at.get(b.get(me, 'poly_offset_indices')); polys = Array.from({ length: np }, (_, i) => { const a = raw.readInt32LE(k.d + i * 4); return [a, raw.readInt32LE(k.d + i * 4 + 4) - a, 0] })
    }
    void P0
    const faces = polys.map(([s, n]) => Array.from({ length: n }, (_, i) => [corner(s + i), s + i]))
    const mat = polys.map((p) => p[2])
    const dv = (b.get(me, 'dvert') && b.at.get(b.get(me, 'dvert'))) || V0.find((l) => l.type === 2)?.data
    const D = b.byName.MDeformVert, W = b.byName.MDeformWeight
    const gw = v.map((_, i) => {
      if (!dv) return []
      const o2 = dv.d + i * D.size, n = raw.readInt32LE(o2 + D.fields.totweight.at), k = b.at.get(b.ptr(o2 + D.fields.dw.at))
      const m = {}
      for (let j = 0; k && j < n; j++) { const g = groups[raw.readInt32LE(k.d + j * W.size + W.fields.def_nr.at)], x = raw.readFloatLE(k.d + j * W.size + W.fields.weight.at); if (this.at.has(g) && x > 0.01) m[g] = x }
      return Object.entries(m).sort((p, q) => q[1] - p[1])
    })
    const out = { name: b.name(o), v, vt, faces, gw, mat }
    if (mirror) mirrorX(out)
    return out
  }
  /** Ảnh đóng gói trong file → {tên: Buffer} */
  images() {
    const { b } = this, out = {}
    for (const im of b.all('IM')) {
      let p = b.get(im, 'packedfile')
      if (!p && b.byName.Image.fields.packedfiles) { const l = b.list(im, 'packedfiles')[0]; if (l) p = b.get(l, 'packedfile') }
      const pf = p && b.deref(p, 'PackedFile')[0]
      if (!pf) continue
      const k = b.at.get(b.get(pf, 'data'))
      out[b.name(im)] = b.b.subarray(k.d, k.d + b.get(pf, 'size'))
    }
    return out
  }
  curves(action) {
    const a = this.actions.get(action)
    if (!a) throw new Error(`không có hoạt ảnh ${action}: ${[...this.actions.keys()]}`)
    const { b } = this, out = {}
    for (const c of b.list(a, 'curves')) {
      const k = b.at.get(b.get(c, 'rna_path')); if (!k) continue
      const m = b.b.toString('latin1', k.d, b.b.indexOf(0, k.d)).match(/pose\.bones\["(.+?)"\]\.(\w+)/)
      if (!m) continue
      const keys = b.deref(b.get(c, 'bezt'), 'BezTriple').slice(0, b.get(c, 'totvert')).map((t) => b.get(t, 'vec'))
      ;((out[m[1]] ??= {})[m[2]] ??= [])[b.get(c, 'array_index')] = keys
    }
    return out
  }
  /** Bảng ma trận từng xương (không gian xương, tương đối so với tư thế gốc) ở một khung hình */
  frame(curves, f) {
    return this.solve(this.local(curves, f))
  }
  local(curves, f) {
    return (n) => {
      const c = curves[n]
      if (!c) return new THREE.Matrix4()
      const g = (k, i, d) => (c[k]?.[i] ? bezier(c[k][i], f) : d)
      const q = new THREE.Quaternion(g('rotation_quaternion', 1, 0), g('rotation_quaternion', 2, 0), g('rotation_quaternion', 3, 0), g('rotation_quaternion', 0, 1)).normalize()
      return new THREE.Matrix4().compose(V(g('location', 0, 0), g('location', 1, 0), g('location', 2, 0)), q, V(g('scale', 0, 1), g('scale', 1, 1), g('scale', 2, 1)))
    }
  }
  solve(local) {
    let P = new Map()
    const fixed = new Map()
    const get = (n) => {
      if (P.has(n)) return P.get(n)
      const b = this.at.get(n)
      let m
      if (fixed.has(n)) m = fixed.get(n).clone()
      else {
        m = b.parent ? get(b.parent).clone().multiply(this.at.get(b.parent).rest.clone().invert()).multiply(b.rest) : b.rest.clone()
        m.multiply(local(n))
        for (const c of this.constraints.get(n) ?? []) {
          if (c.type === 'ik' || !this.at.has(c.target)) continue
          const t = get(c.target), p = V(), q = new THREE.Quaternion(), s = V(), p2 = V(), q2 = new THREE.Quaternion()
          m.decompose(p, q, s); t.decompose(p2, q2, V())
          m.compose(c.type === 'loc' ? p2 : p, c.type === 'rot' ? q2 : q, s)
        }
      }
      P.set(n, m)
      return m
    }
    const all = () => { P = new Map(); for (const b of this.bones) get(b.name) }
    all()
    for (const [n, list] of this.constraints) for (const c of list) {
      if (c.type !== 'ik' || !this.at.has(c.target)) continue
      const chain = [n]
      while (this.at.get(chain[0]).parent && (!c.chain || chain.length < c.chain)) chain.unshift(this.at.get(chain[0]).parent)
      const goal = V().setFromMatrixPosition(get(c.target))
      const mats = chain.map((x) => get(x).clone())
      const tip = () => V(0, this.at.get(n).len, 0).applyMatrix4(mats[mats.length - 1])
      // xoay dần từng khớp từ ngọn về gốc cho đầu chuỗi chạm đích; xuất phát từ thế đang co nên gối không lật ngược
      for (let it = 0; it < 40 && tip().distanceTo(goal) > 1e-3; it++) for (let i = chain.length - 1; i >= 0; i--) {
        const o = V().setFromMatrixPosition(mats[i])
        const q = new THREE.Quaternion().setFromUnitVectors(tip().sub(o).normalize(), goal.clone().sub(o).normalize())
        const R = new THREE.Matrix4().makeTranslation(o).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(o.clone().negate()))
        for (let j = i; j < chain.length; j++) mats[j].premultiply(R)
      }
      chain.forEach((x, i) => fixed.set(x, mats[i]))
      all()
    }
    return new Map(this.bones.map((b) => [b.name, P.get(b.name).clone().multiply(b.rest.clone().invert())]))
  }
  /** Khung hình tự viết: xoay từng xương quanh trục của khung xương {tên: [rx, ry, rz]} (radian), có thể chồng lên hoạt ảnh gốc */
  posed(turns, move = [0, 0, 0], curves = null, f = 0) {
    const e = new THREE.Euler(), base = curves && this.local(curves, f)
    return this.solve((n) => {
      const t = turns[n], r = new THREE.Quaternion().setFromRotationMatrix(this.at.get(n).rest)
      const m = new THREE.Matrix4()
      if (t) m.makeRotationFromQuaternion(r.clone().invert().multiply(new THREE.Quaternion().setFromEuler(e.set(...t))).multiply(r))
      if (!this.at.get(n).parent) m.premultiply(new THREE.Matrix4().makeTranslation(V(...move).applyQuaternion(r.clone().invert())))
      return base ? base(n).multiply(m) : m
    })
  }
}

/** Giá trị đường cong bezier của Blender tại khung `f`; mỗi khoá = [tay trái xyz, khoá xyz, tay phải xyz] */
function bezier(k, f) {
  if (f <= k[0][3]) return k[0][4]
  const e = k[k.length - 1]
  if (f >= e[3]) return e[4]
  let i = 0
  while (k[i + 1][3] < f) i++
  const a = k[i], b = k[i + 1]
  const x = [a[3], Math.min(a[6], b[3]), Math.max(b[0], a[3]), b[3]], y = [a[4], a[7], b[1], b[4]]
  const at = (p, t) => { const s = 1 - t; return s * s * s * p[0] + 3 * s * s * t * p[1] + 3 * s * t * t * p[2] + t * t * t * p[3] }
  let lo = 0, hi = 1
  for (let n = 0; n < 24; n++) { const m = (lo + hi) / 2; if (at(x, m) < f) lo = m; else hi = m }
  return at(y, (lo + hi) / 2)
}

/** Ghép nửa còn lại qua mặt x = 0; nhóm xương đổi trái ↔ phải */
function mirrorX(p) {
  const swap = (n) => n.replace(/([._])([LR])(?=$|\.)/, (_, d, s) => d + (s === 'L' ? 'R' : 'L'))
  const n = p.v.length, nt = p.vt.length, map = p.v.map((v, i) => (Math.abs(v[0]) < 1e-3 ? i : -1))
  for (let i = 0; i < n; i++) if (map[i] < 0) { map[i] = p.v.length; p.v.push([-p.v[i][0], p.v[i][1], p.v[i][2]]); p.gw.push(p.gw[i].map(([b, w]) => [swap(b), w])) }
  p.vt.push(...p.vt.map((x) => [...x]))
  const f = p.faces.map((c) => [...c].reverse().map(([i, j]) => [map[i], j + nt]))
  p.faces.push(...f); p.mat.push(...p.mat)
}
