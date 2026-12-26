/* Phụ trợ lưới cho quái: chia mịn (Catmull–Clark), gộp mảnh. */

/** Chia mịn một bậc: giữ uv và trọng số xương; dành cho model gốc ít đa giác */
export function subdivide(p) {
  const V = p.v.length, add = (a, b, k = 1) => { a[0] += b[0] * k; a[1] += b[1] * k; a[2] += b[2] * k }
  const v = p.v.map((x) => [...x]), gw = p.gw.map((x) => x), vt = p.vt.map((x) => [...x]), faces = [], mat = []
  const mean = (ids) => { const m = {}; for (const i of ids) for (const [b, w] of p.gw[i]) m[b] = (m[b] ?? 0) + w / ids.length; return Object.entries(m).sort((a, b) => b[1] - a[1]) }
  const edges = new Map(), fp = []
  p.faces.forEach((f, n) => {
    const c = [0, 0, 0]; for (const [i] of f) add(c, p.v[i], 1 / f.length)
    fp.push(v.length); v.push(c); gw.push(mean(f.map((x) => x[0])))
    f.forEach(([i], k) => { const j = f[(k + 1) % f.length][0], key = i < j ? `${i},${j}` : `${j},${i}`; const e = edges.get(key) ?? { a: i, b: j, f: [] }; e.f.push(n); edges.set(key, e) })
  })
  const F = Array.from({ length: V }, () => [0, 0, 0, 0]), E = Array.from({ length: V }, () => [0, 0, 0, 0]), rim = Array.from({ length: V }, () => null)
  p.faces.forEach((f, n) => { for (const [i] of f) { add(F[i], v[fp[n]]); F[i][3]++ } })
  for (const e of edges.values()) {
    const m = [0, 0, 0]; add(m, p.v[e.a], 0.5); add(m, p.v[e.b], 0.5)
    for (const i of [e.a, e.b]) { add(E[i], m); E[i][3]++ }
    if (e.f.length !== 2) for (const i of [e.a, e.b]) { rim[i] ??= [0, 0, 0, 0]; add(rim[i], m); rim[i][3]++ }
    const q = e.f.length === 2 ? [0, 0, 0] : m
    if (e.f.length === 2) { add(q, m, 0.5); for (const n of e.f) add(q, v[fp[n]], 0.25) }
    e.id = v.length; v.push(q); gw.push(mean([e.a, e.b]))
  }
  for (let i = 0; i < V; i++) {
    const n = F[i][3]; if (!n) continue
    const q = [0, 0, 0]
    if (rim[i]) { add(q, p.v[i], 0.5); add(q, rim[i], 0.5 / rim[i][3]) } else { add(q, F[i], 1 / n / n); add(q, E[i], 2 / E[i][3] / n); add(q, p.v[i], (n - 3) / n) }
    v[i] = q
  }
  p.faces.forEach((f, n) => {
    const N = f.length, t = [0, 0]; for (const [, j] of f) { t[0] += p.vt[j][0] / N; t[1] += p.vt[j][1] / N }
    const tc = vt.push(t) - 1, te = f.map(([, j], k) => { const o = f[(k + 1) % N][1]; return vt.push([(p.vt[j][0] + p.vt[o][0]) / 2, (p.vt[j][1] + p.vt[o][1]) / 2]) - 1 })
    const id = (k) => { const a = f[k][0], b = f[(k + 1) % N][0]; return edges.get(a < b ? `${a},${b}` : `${b},${a}`).id }
    f.forEach(([i, j], k) => { const q = (k + N - 1) % N; faces.push([[i, j], [id(k), te[k]], [fp[n], tc], [id(q), te[q]]]); mat.push(p.mat?.[n] ?? 0) })
  })
  return { ...p, v, vt, gw, faces, mat }
}
