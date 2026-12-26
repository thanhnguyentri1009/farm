import { Bvh, loft } from './mesh.mjs'

/* Món tự dựng, ôm theo thân đã mặc đồ: thắt lưng, trâm cài, mũ trụ, ống tên. */

/** Bán kính vòng quanh một trục đứng ở cao độ y(góc): bắn tia từ ngoài vào, lấy bao lồi để không lún vào nếp vải */
export function wrap(parts, center, yOf, n = 40, max = 0.6) {
  // tay ở tư thế chữ A nằm ngang tầm hông: bỏ các mặt thuộc cánh tay
  const arm = (p) => ({ v: p.v, faces: p.faces.filter((f) => !f.some((c) => p.gw[c[0]].some((e) => /Arm|hand/.test(e[0]) && e[1] > 0.3))) })
  const bvh = new Bvh(parts.map(arm))
  const raw = Array.from({ length: n }, (_, j) => {
    const a = (j / n) * Math.PI * 2, d = [Math.sin(a), 0, Math.cos(a)], y = yOf(a)
    const t = bvh.hit([center[0] + d[0] * max, y, center[1] + d[2] * max], [-d[0], 0, -d[2]], max)
    return t < Infinity ? max - t : 0
  })
  // hàm đỡ → bán kính bao lồi
  const sup = raw.map((_, j) => Math.max(...raw.map((r, k) => r * Math.cos(((j - k) / n) * Math.PI * 2))))
  return raw.map((_, j) => Math.min(...sup.map((s, k) => { const c = Math.cos(((j - k) / n) * Math.PI * 2); return c > 0.05 ? s / c : Infinity })))
}

/** Dải vòng (thắt lưng, trâm): cao `h`, dày `t` */
export function band(parts, center, yOf, h, t, bone, n = 44) {
  const r = [-0.5, 0, 0.5].map((k) => wrap(parts, center, (a) => yOf(a) + k * h, n))
  const R = r[0].map((_, j) => Math.max(r[0][j], r[1][j], r[2][j]))
  const ring = (dy, dr) => R.map((x, j) => { const a = (j / n) * Math.PI * 2; return [center[0] + Math.sin(a) * (x + dr), yOf(a) + dy * h, center[1] + Math.cos(a) * (x + dr)] })
  const m = loft([ring(-0.5, -0.004), ring(-0.5, t), ring(0, t * 1.25), ring(0.5, t), ring(0.5, -0.004)])
  return { ...m, gw: m.v.map(() => (Array.isArray(bone) ? bone : [[bone, 1]])), R }
}

/** Khối elip nhỏ (khoá thắt lưng, đá quý) */
export function blob(c, r, bone, seg = 10, rows = 6, pow = 1) {
  const s = (x) => Math.sign(x) * Math.pow(Math.abs(x), pow)
  const rings = []
  for (let i = 0; i <= rows; i++) { const p = (i / rows - 0.5) * Math.PI; rings.push(Array.from({ length: seg }, (_, j) => { const a = (j / seg) * Math.PI * 2; return [c[0] + s(Math.sin(a)) * s(Math.cos(p)) * r[0], c[1] + s(Math.sin(p)) * r[1], c[2] + s(Math.cos(a)) * s(Math.cos(p)) * r[2]] })) }
  const m = loft(rings)
  return { ...m, gw: m.v.map(() => [[bone, 1]]) }
}

/** Ống có trục cong: pts = tâm từng vòng, r = bán kính */
export function tube(pts, r, bone, seg = 14) {
  const rings = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]
    const d = [0, 1, 2].map((k) => b[k] - a[k]); const l = Math.hypot(...d); d.forEach((x, k) => (d[k] = x / l))
    const u = Math.abs(d[2]) < 0.9 ? [d[1], -d[0], 0] : [0, d[2], -d[1]]; const q = Math.hypot(...u); u.forEach((x, k) => (u[k] = x / q))
    const w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]
    return Array.from({ length: seg }, (_, j) => { const t = (j / seg) * Math.PI * 2; return [0, 1, 2].map((k) => p[k] + (u[k] * Math.cos(t) + w[k] * Math.sin(t)) * r[i]) })
  })
  const m = loft(rings)
  return { ...m, gw: m.v.map(() => [[bone, 1]]) }
}

/** Gộp nhiều lưới thành một món (mỗi lưới một dải uv riêng theo chiều dọc) */
export function join(...list) {
  const o = { v: [], vt: [], faces: [], gw: [], part: [] }
  list.forEach((m, k) => {
    const a = o.v.length, b = o.vt.length
    o.v.push(...m.v); o.gw.push(...m.gw)
    o.vt.push(...m.vt.map(([u, v]) => [u, (k + 0.02 + v * 0.96) / list.length]))
    o.faces.push(...m.faces.map((f) => f.map(([i, j]) => [i + a, j + b])))
  })
  return o
}

/** Diềm lưới sắt quanh cổ, từ trong mũ trụ xoè xuống vai */
export function coif(parts, joints, top) {
  const n = 36, y1 = joints.shoulderL.y + 0.01, c = [0, joints.neck.z + 0.005]
  const R = wrap(parts, c, () => y1, n, 0.3)
  const at = (y, f, add = 0) => Array.from({ length: n }, (_, j) => { const a = (j / n) * Math.PI * 2, r = 0.078 + (Math.min(R[j], 0.17) + 0.012 - 0.078) * f + add; return [c[0] + Math.sin(a) * r, y, c[1] + Math.cos(a) * r] })
  const h = top - y1
  const m = loft([at(y1 - 0.012, 1), at(y1 + h * 0.12, 0.8), at(y1 + h * 0.3, 0.42), at(y1 + h * 0.6, 0.12), at(top, 0)])
  return { ...m, gw: m.v.map((p) => { const t = Math.min(1, Math.max(0, (p[1] - y1) / h)); return [['neck', t], ['chest', 1 - t]].filter((e) => e[1] > 0) }) }
}

/** Mũ trụ kín mặt: hai vách thép ghép sống mũi, đỉnh vát, khe mắt và lỗ thở vẽ trong `paint` */
export function greatHelm(h) {
  const eye = h.head('eye.L'), hd = h.head('head')
  let lo = Infinity, hi = -Infinity, zf = -Infinity, zb = Infinity, w = 0
  h.v.slice(0, 13380).forEach((p) => { if (p[1] > hd.y + 0.02) { hi = Math.max(hi, p[1]); if (p[1] > eye.y - 0.02) { zf = Math.max(zf, p[2]); zb = Math.min(zb, p[2]); w = Math.max(w, Math.abs(p[0])) } } lo = Math.min(lo, p[1]) })
  const cz = (zf + zb) / 2, rz = (zf - zb) / 2 + 0.02, rx = w + 0.02
  const bottom = eye.y - 0.2
  const prof = [[bottom - 0.03, 0.98], [bottom, 1.0], [bottom + 0.004, 1.03], [eye.y - 0.03, 1.05], [eye.y - 0.012, 1.05], [eye.y + 0.012, 1.05], [eye.y + 0.016, 1.07], [eye.y + 0.045, 1.07], [eye.y + 0.05, 1.045], [hi - 0.03, 0.98], [hi + 0.008, 0.8], [hi + 0.028, 0.5], [hi + 0.034, 0.02]]
  const n = 40
  const rings = prof.map(([y, s]) => Array.from({ length: n }, (_, j) => {
    const a = (j / n) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a)
    const ridge = Math.max(0, z) ** 14 * 0.018 * Math.min(1, s * 1.2)
    return [x * rx * s, y, cz + z * rz * s + ridge]
  }))
  const m = loft(rings)
  return { ...m, gw: m.v.map(() => [['head', 1]]), eyeY: eye.y, bottom, hi, cz, rx }
}
