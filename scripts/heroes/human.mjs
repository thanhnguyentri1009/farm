import fs from 'node:fs'
import path from 'node:path'
import * as THREE from 'three'

/*
 * Đọc dữ liệu MakeHuman (CC0): thân gốc, morph, khớp xương, trọng số da, và mặc trang phục .mhclo lên thân đã morph.
 * Đơn vị của MakeHuman là decimet; `Human` đổi sang mét, chân ở y = 0, mặt nhìn +z, bên trái nhân vật ở +x.
 */

const lines = (f) => fs.readFileSync(f, 'utf8').split(/\r?\n/)

/** OBJ → đỉnh, uv, mặt (mỗi mặt là danh sách [đỉnh, uv]) kèm tên nhóm */
export function readObj(file) {
  const v = [], vt = [], faces = []
  let group = ''
  for (const l of lines(file)) {
    const t = l.trim().split(/\s+/)
    if (t[0] === 'v') v.push([+t[1], +t[2], +t[3]])
    else if (t[0] === 'vt') vt.push([+t[1], +t[2]])
    else if (t[0] === 'g') group = t[1] ?? ''
    else if (t[0] === 'f') faces.push({ group, c: t.slice(1).map((s) => { const a = s.split('/'); return [a[0] - 1, a[1] ? a[1] - 1 : -1] }) })
  }
  return { v, vt, faces }
}

export class Human {
  constructor(data, spec) {
    this.data = data
    this.base = Human.obj ??= readObj(path.join(data, '3dobjs/base.obj'))
    this.v = this.base.v.map((p) => [...p])
    const m = 'macrodetails'
    const sex = spec.sex
    const mus = spec.muscle ?? 0.3 // 0 = trung bình, 1 = cơ bắp tối đa
    // 0 = trẻ / cân nặng trung bình, 1 = già hẳn / béo (gầy) tối đa; `child` cho goblin: đầu to, tay chân ngắn
    const old = spec.old ?? 0, child = spec.child ?? 0, fat = spec.weight ?? 0, thin = spec.thin ?? 0
    const ages = [['young', 1 - old - child], ['old', old], ['child', child]].filter((a) => a[1] > 0)
    for (const [age, w] of ages) this.morph(`${m}/${spec.race ?? 'caucasian'}-${sex}-${age}`, w)
    const each = (f) => { f('averagemuscle', 1 - mus); f('maxmuscle', mus) }
    each((k, w) => { for (const [age, a] of ages) for (const [kg, x] of [['averageweight', 1 - fat - thin], ['maxweight', fat], ['minweight', thin]]) if (w * a * x) this.morph(`${m}/universal-${sex}-${age}-${k}-${kg}`, w * a * x) })
    if (!child) each((k, w) => this.morph(`${m}/height/${sex}-young-${k}-averageweight-maxheight`, w * (spec.tall ?? 0.35)))
    each((k, w) => this.morph(`${m}/proportions/${sex}-young-${k}-averageweight-idealproportions`, w * (spec.ideal ?? 0.7)))
    for (const [t, w] of Object.entries(spec.morphs ?? {})) this.morph(t, w)
    // sang mét, theo chiều cao mong muốn
    let lo = Infinity, hi = -Infinity
    for (let i = 0; i < 13380; i++) { lo = Math.min(lo, this.v[i][1]); hi = Math.max(hi, this.v[i][1]) }
    this.scale = spec.height / (hi - lo)
    this.raw = this.v // giữ bản decimet cho phép đo tỉ lệ của .mhclo
    this.v = this.raw.map((p) => [p[0] * this.scale, (p[1] - lo) * this.scale, p[2] * this.scale])
    const rig = JSON.parse(fs.readFileSync(path.join(data, 'rigs/default.mhskel'), 'utf8'))
    this.bones = rig.bones
    this.joint = {}
    for (const [k, ids] of Object.entries(rig.joints)) {
      const c = new THREE.Vector3()
      for (const i of ids) c.add(new THREE.Vector3(...this.v[i]))
      this.joint[k] = c.divideScalar(ids.length)
    }
    const w = JSON.parse(fs.readFileSync(path.join(data, 'rigs/default_weights.mhw'), 'utf8')).weights
    this.w = this.v.map(() => ({}))
    for (const [b, list] of Object.entries(w)) for (const [i, x] of list) if (this.w[i]) this.w[i][b] = x
  }
  head(b) { return this.joint[this.bones[b].head] }
  tail(b) { return this.joint[this.bones[b].tail] }

  morph(name, k) {
    if (!k) return
    for (const l of lines(path.join(this.data, 'targets', `${name}.target`))) {
      if (!l || l[0] === '#') continue
      const [i, x, y, z] = l.trim().split(/\s+/).map(Number)
      const p = this.v[i]
      p[0] += x * k; p[1] += y * k; p[2] += z * k
    }
  }

  /** Thân: chỉ nhóm da, bỏ lưới phụ trợ */
  body() {
    return { v: this.v.map((p) => [...p]), vt: this.base.vt, faces: this.base.faces.filter((f) => f.group === 'body').map((f) => f.c), w: this.w }
  }

  /** Mặc một món .mhclo: vị trí nội suy theo thân đã morph, trọng số da lấy theo thân */
  wear(dir, { inflate = 0 } = {}) {
    const file = fs.readdirSync(dir).find((f) => f.endsWith('.mhclo'))
    const L = lines(path.join(dir, file))
    let obj = '', mode = ''
    const sc = [1, 1, 1], ref = [], del = new Set()
    for (const l of L) {
      const t = l.trim().split(/\s+/)
      if (!t[0] || t[0] === '#') continue
      if (t[0] === 'obj_file') obj = l.trim().slice(9).trim()
      else if (/^[xyz]_scale$/.test(t[0])) {
        const ax = 'xyz'.indexOf(t[0][0])
        sc[ax] = Math.abs(this.raw[+t[1]][ax] - this.raw[+t[2]][ax]) / +t[3]
      } else if (t[0] === 'verts') mode = 'v'
      else if (t[0] === 'delete_verts') mode = 'd'
      else if (/^[a-z]/i.test(t[0])) continue // dòng mô tả có thể chen giữa danh sách đỉnh
      else if (mode === 'v') ref.push(t.map(Number))
      else if (mode === 'd') {
        for (let i = 0; i < t.length; i++) {
          if (t[i] === '-') { for (let k = +t[i - 1]; k <= +t[i + 1]; k++) del.add(k); i++ } else del.add(+t[i])
        }
      }
    }
    const o = readObj(path.join(dir, obj))
    const v = [], w = []
    for (const r of ref) {
      if (r.length === 1) { v.push([...this.v[r[0]]]); w.push(this.w[r[0]]); continue }
      const [a, b, c, wa, wb, wc, dx = 0, dy = 0, dz = 0] = r
      const d = [dx * sc[0], dy * sc[1], dz * sc[2]]
      v.push([0, 1, 2].map((k) => wa * this.v[a][k] + wb * this.v[b][k] + wc * this.v[c][k] + d[k] * this.scale))
      const m = {}
      for (const [i, x] of [[a, wa], [b, wb], [c, wc]]) for (const [bn, y] of Object.entries(this.w[i])) m[bn] = Math.max(0, (m[bn] ?? 0) + Math.max(0, x) * y)
      w.push(m)
    }
    const part = { v, vt: o.vt, faces: o.faces.map((f) => f.c), w, del }
    if (inflate) { const n = vertexNormals(part); part.v.forEach((p, i) => { for (let k = 0; k < 3; k++) p[k] += n[i][k] * inflate }) }
    return part
  }
}

export function vertexNormals(part) {
  const n = part.v.map(() => [0, 0, 0])
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  for (const f of part.faces)
    for (let i = 1; i + 1 < f.length; i++) {
      const t = [f[0][0], f[i][0], f[i + 1][0]]
      a.set(...part.v[t[0]]); b.set(...part.v[t[1]]).sub(a); c.set(...part.v[t[2]]).sub(a)
      b.cross(c)
      for (const k of t) { n[k][0] += b.x; n[k][1] += b.y; n[k][2] += b.z }
    }
  for (const x of n) { const l = Math.hypot(...x) || 1; x[0] /= l; x[1] /= l; x[2] /= l }
  return n
}
