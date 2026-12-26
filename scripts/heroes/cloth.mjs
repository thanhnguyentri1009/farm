/*
 * Vạt áo dài: thay vì bám theo đùi (hai chân xé vải, lòi chân), vạt treo vào 8 nan × 2 đốt quanh hông.
 * Lúc chơi, src/shared/character/hero/skirtSim.ts xoè từng nan vừa đủ để bao trọn gối, cổ chân và mũi giày.
 */
export const RIBS = 8

/** Gắn phần dưới hông của `part` vào nan; trả về dữ liệu khớp + bán kính vải lúc đứng yên */
export function rigSkirt(parts, joints, flare = 0.3) {
  const top = joints.hips.y - 0.02
  const knee = joints.shinL.y
  const c = joints.hips
  const hang = (p, i) => !Object.keys(p.w[i]).some((b) => /arm|wrist|finger|metacarpal|shoulder|clavicle/.test(b) && p.w[i][b] > 0.2)
  let hem = Infinity
  for (const p of parts) p.v.forEach((v, i) => { if (v[1] < top && hang(p, i)) hem = Math.min(hem, v[1]) })
  // gấu áo lượn theo từng hướng: viền thêu bám đúng mép vải
  const bins = 48
  const bin = (x, z) => ((Math.atan2(x - c.x, z - c.z) / (Math.PI * 2) + 1) % 1) * bins
  const edge = (pad) => {
    const low = Array(bins).fill(Infinity)
    for (const p of parts) p.v.forEach((v, i) => { if (v[1] < top && hang(p, i)) { const b = Math.floor(bin(v[0], v[2])) % bins; low[b] = Math.min(low[b], v[1]) } })
    const soft = low.map((_, i) => { let s = 0, n = 0; for (let k = -pad; k <= pad; k++) { const x = low[(i + k + bins) % bins]; if (x < hem + 0.2) { s += x; n++ } } return n ? s / n : hem })
    return (x, z) => { const b = bin(x, z) - 0.5, i = Math.floor(b), k = b - i; return soft[(i + bins) % bins] * (1 - k) + soft[(i + 1 + bins) % bins] * k }
  }
  // xoè vạt áo (nhất là phía sau) để bốt nằm gọn bên trong, đồng thời kéo gấu cho bằng
  const at = edge(1)
  for (const p of parts) p.v.forEach((v, i) => {
    if (v[1] > top || !hang(p, i)) return
    const t = Math.min(1, (top - v[1]) / (top - hem))
    v[1] = Math.max(hem + 0.012, v[1] + (hem + 0.02 - at(v[0], v[2])) * t * t)
    const x = v[0] - c.x, z = v[2] - c.z, a = Math.atan2(x, z)
    const k = 1 + flare * Math.pow(t, 0.9) * (1 + 0.05 * Math.sin(a * 9 + 1) * t)
    v[0] = c.x + x * k; v[2] = c.z + z * k * (1 + 0.1 * t) - 0.012 * t
  })
  const hemAt = edge(3)
  const dir = Array.from({ length: RIBS }, (_, i) => { const a = (i / RIBS) * Math.PI * 2; return [Math.sin(a), Math.cos(a)] })
  // tầm vươn của vải theo từng hướng ở cao độ gối và gấu
  const reach = (y) => dir.map((d) => {
    let s = 0, n = 0
    for (const p of parts) p.v.forEach((v, i) => {
      if (Math.abs(v[1] - y) > 0.05 || v[1] > top || !hang(p, i)) return
      const x = v[0] - c.x, z = v[2] - c.z, l = Math.hypot(x, z)
      if ((x * d[0] + z * d[1]) / l > 0.96) { s += x * d[0] + z * d[1]; n++ }
    })
    return n ? s / n : 0.2
  })
  const rKnee = reach(knee), rHem = reach(hem + 0.05)
  const R0 = 0.07
  const bones = []
  dir.forEach((d, i) => {
    bones.push({ name: `skirt${i}a`, parent: 'hips', at: [c.x + d[0] * R0, top, c.z + d[1] * R0] })
    bones.push({ name: `skirt${i}b`, parent: `skirt${i}a`, at: [c.x + d[0] * rKnee[i], knee, c.z + d[1] * rKnee[i]] })
  })
  for (const p of parts)
    p.v.forEach((v, i) => {
      if (v[1] > top + 0.05 || !hang(p, i)) return
      const x = v[0] - c.x, z = v[2] - c.z
      const f = (((Math.atan2(x, z) / (Math.PI * 2)) * RIBS) % RIBS + RIBS) % RIBS
      const i0 = Math.floor(f) % RIBS, i1 = (i0 + 1) % RIBS, k = f - Math.floor(f)
      const ease = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t) }
      const down = ease((top + 0.05 - v[1]) / 0.1), low = ease((knee + 0.09 - v[1]) / 0.18)
      const m = {}
      const add = (b, w) => { if (w > 1e-3) m[b] = (m[b] ?? 0) + w }
      if (down < 1) add('hips', 1 - down)
      for (const [r, w] of [[i0, 1 - k], [i1, k]]) { add(`skirt${r}a`, w * down * (1 - low)); add(`skirt${r}b`, w * down * low) }
      p.gw[i] = Object.entries(m)
      if (p.gw[i].length > 4) { p.gw[i].sort((a, b) => b[1] - a[1]); p.gw[i].length = 4; const s = p.gw[i].reduce((a, e) => a + e[1], 0); p.gw[i].forEach((e) => (e[1] /= s)) }
    })
  return { bones, hemAt, data: { top, knee, hem, r0: R0, rKnee, rHem }, hem }
}

/** Áo choàng: tấm vải có nếp, ôm sau lưng, treo vào 3 xương cape */
export function makeCape(joints, back, { len = 0.32, wTop = 0.17, wBottom = 0.36, folds = 5, gap = 0.03 }) {
  const y0 = joints.shoulderL.y + 0.035
  const rows = 26, cols = 28
  const v = [], vt = [], faces = [], gw = []
  const cy = [joints.cape.y, joints.cape2.y, joints.cape3.y]
  let zPrev = null
  for (let i = 0; i <= rows; i++) {
    const t = i / rows
    const y = y0 + (len - y0) * t
    const half = wTop + (wBottom - wTop) * Math.pow(t, 0.8)
    const row = []
    for (let j = 0; j <= cols; j++) {
      const s = (j / cols) * 2 - 1
      const x = s * half
      // mép trên vắt qua vai, càng xuống nếp gấp càng sâu
      const fold = Math.cos(s * Math.PI * folds) * 0.022 * Math.min(1, t * 2.2) + Math.cos(s * Math.PI * folds * 2.3 + 1) * 0.006 * t
      const wrap = (1 - t) * 0.05 * s * s
      let z = back(Math.max(-0.16, Math.min(0.16, x)), y) - gap + wrap
      if (zPrev) z = Math.min(z, zPrev[j] + 0.004)
      row.push(z)
      v.push([x, y, z + (i ? fold : 0)])
      vt.push([j / cols, 1 - t])
      const w = {}
      const k = y > cy[1] ? [0, 1, Math.max(0, (cy[1] + 0.1 - y) / 0.2)] : [1, 2, Math.min(1, Math.max(0, (cy[2] + 0.12 - y) / 0.24))]
      const q = y > cy[1] ? k[2] * 0.5 : k[2]
      const n = ['cape', 'cape2', 'cape3']
      if (i < 3) w.chest = 1 - i / 3
      const rest = 1 - (w.chest ?? 0)
      if (rest > 0) { w[n[k[0]]] = rest * (1 - q); if (q > 0) w[n[k[1]]] = rest * q }
      gw.push(Object.entries(w))
    }
    zPrev = zPrev ? row.map((z, j) => Math.min(z, zPrev[j] + 0.004)) : row
  }
  const m = cols + 1
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = i * m + j; faces.push([[a, a], [a + 1, a + 1], [a + m + 1, a + m + 1], [a + m, a + m]].reverse()) }
  return { v, vt, faces, gw, twoSided: true }
}
