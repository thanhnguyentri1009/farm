import { spawnSync } from 'node:child_process'

/*
 * Gộp mọi mảnh (da, vải, giáp, tóc, mắt) vào một bộ ảnh: màu + trong suốt, pháp tuyến, nhám / kim loại.
 * Mỗi điểm ảnh biết vị trí 3D của nó nên có thể vẽ viền chỉ vàng, vết bẩn, bóng khuất… thẳng lên vải (`paint`).
 */

const cache = new Map()
/** Ảnh → RGBA thô ở đúng cỡ cần (ffmpeg giải mã và thu nhỏ) */
export function image(file, w, h) {
  const k = `${file}|${w}|${h}`
  if (!cache.has(k)) {
    const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `scale=${w}:${h}:flags=area`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1 << 29 })
    if (r.status !== 0) throw new Error(`ffmpeg: ${file}: ${r.stderr}`)
    cache.set(k, { w, h, d: r.stdout })
  }
  return cache.get(k)
}
export function save(file, w, h, buf, channels, args) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', channels === 4 ? 'rgba' : 'rgb24', '-s', `${w}x${h}`, '-i', '-', ...args, file], { input: buf, maxBuffer: 1 << 29 })
  if (r.status !== 0) throw new Error(`ffmpeg: ${file}: ${r.stderr}`)
}
function sample(im, u, v, out) {
  const x = Math.min(im.w - 1.001, Math.max(0, u * im.w - 0.5)), y = Math.min(im.h - 1.001, Math.max(0, v * im.h - 0.5))
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0
  const i = (y0 * im.w + x0) * 4, j = i + im.w * 4
  for (let k = 0; k < 4; k++) out[k] = ((im.d[i + k] * (1 - fx) + im.d[i + 4 + k] * fx) * (1 - fy) + (im.d[j + k] * (1 - fx) + im.d[j + 4 + k] * fx) * fy) / 255
}

/** Xếp ô theo hàng, ô cao trước */
export function pack(tiles, size) {
  const order = [...tiles].sort((a, b) => b.h - a.h || b.w - a.w)
  let x = 0, y = 0, row = 0
  for (const t of order) {
    if (x + t.w > size) { x = 0; y += row; row = 0 }
    t.x = x; t.y = y; x += t.w; row = Math.max(row, t.h)
    if (y + t.h > size) return false
  }
  return true
}

export function buildAtlas(parts, size) {
  const tiles = parts.map((f) => {
    let u0 = 9, v0 = 9, u1 = -9, v1 = -9
    for (const i of f.idx) { const [u, v] = f.uv[i]; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v) }
    const mx = (u1 - u0) * 0.01, my = (v1 - v0) * 0.01
    return { f, w: f.p.tile[0], h: f.p.tile[1], u0: u0 - mx, v0: v0 - my, su: u1 - u0 + 2 * mx, sv: v1 - v0 + 2 * my }
  })
  let k = 1
  while (!pack(tiles, size)) { k *= 0.96; for (const t of tiles) { t.w = Math.floor(t.f.p.tile[0] * k / 4) * 4; t.h = Math.floor(t.f.p.tile[1] * k / 4) * 4 } if (k < 0.2) throw new Error('atlas') }
  const col = Buffer.alloc(size * size * 4), nor = Buffer.alloc(size * size * 3, 128), orm = Buffer.alloc(size * size * 3)
  for (let i = 2; i < nor.length; i += 3) nor[i] = 255
  for (const t of tiles) tile(t, size, col, nor, orm)
  for (const t of tiles) t.f.uv = t.f.uv.map(([u, v]) => [(t.x + ((u - t.u0) / t.su) * t.w) / size, (t.y + (1 - (v - t.v0) / t.sv) * t.h) / size])
  return { col, nor, orm, scale: k }
}

function tile(t, size, col, nor, orm) {
  const { f, w, h } = t
  const p = f.p
  const N = w * h
  const at = new Int32Array(N).fill(-1), B = new Float32Array(N * 3)
  // quét tam giác trong không gian uv: mỗi điểm ảnh → tam giác + toạ độ trọng tâm
  const P = f.uv.map(([u, v]) => [((u - t.u0) / t.su) * w - 0.5, (1 - (v - t.v0) / t.sv) * h - 0.5])
  for (let k = 0; k < f.idx.length; k += 3) {
    const a = P[f.idx[k]], b = P[f.idx[k + 1]], c = P[f.idx[k + 2]]
    const det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
    if (Math.abs(det) < 1e-9) continue
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]) - 1)), x1 = Math.min(w - 1, Math.ceil(Math.max(a[0], b[0], c[0]) + 1))
    const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]) - 1)), y1 = Math.min(h - 1, Math.ceil(Math.max(a[1], b[1], c[1]) + 1))
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const v = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / det
      const s = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / det
      const u = 1 - v - s
      const eps = -0.02
      if (u < eps || v < eps || s < eps) continue
      const i = y * w + x
      if (at[i] >= 0 && Math.min(u, v, s) < 0) continue
      at[i] = k; B[i * 3] = u; B[i * 3 + 1] = v; B[i * 3 + 2] = s
    }
  }
  const full = (s) => Math.max(8, Math.min(4096, Math.round(s)))
  const src = p.tex ? image(p.tex, full(w / t.su), full(h / t.sv)) : null
  const nsrc = p.normal ? image(p.normal, full(w / t.su), full(h / t.sv)) : null
  const rgba = [0, 0, 0, 1], nn = [0, 0, 0, 0]
  const C = new Float32Array(N * 4), H = new Float32Array(N), R = new Float32Array(N * 2), G = new Float32Array(N)
  const c = { p: [0, 0, 0], n: [0, 0, 0] }
  const mix = (arr, k, i, out) => { for (let q = 0; q < 3; q++) out[q] = arr[f.idx[k]][q] * B[i * 3] + arr[f.idx[k + 1]][q] * B[i * 3 + 1] + arr[f.idx[k + 2]][q] * B[i * 3 + 2] }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, k = at[i]
    if (k < 0) continue
    const u = t.u0 + ((x + 0.5) / w) * t.su, v = t.v0 + (1 - (y + 0.5) / h) * t.sv
    if (src) sample(src, u - Math.floor(u), 1 - (v - Math.floor(v)), rgba)
    else { rgba[0] = rgba[1] = rgba[2] = 0.5; rgba[3] = 1 }
    mix(f.pos, k, i, c.p); mix(f.nor, k, i, c.n)
    c.r = rgba[0]; c.g = rgba[1]; c.b = rgba[2]; c.a = rgba[3]
    c.lum = rgba[0] * 0.3 + rgba[1] * 0.59 + rgba[2] * 0.11
    c.u = u; c.v = v; c.rough = p.rough ?? 0.85; c.metal = p.metal ?? 0; c.h = 0; c.glow = 0
    c.bone = f.w[f.idx[k + (B[i * 3 + 1] > B[i * 3] ? (B[i * 3 + 2] > B[i * 3 + 1] ? 2 : 1) : B[i * 3 + 2] > B[i * 3] ? 2 : 0)]][0][0]
    c.ao = f.ao[f.idx[k]] * B[i * 3] + f.ao[f.idx[k + 1]] * B[i * 3 + 1] + f.ao[f.idx[k + 2]] * B[i * 3 + 2]
    p.paint?.(c)
    const ao = p.noAo ? 1 : Math.max(c.glow, Math.pow(Math.min(1, 0.22 + c.ao * 0.95), 0.9))
    C[i * 4] = c.r * ao; C[i * 4 + 1] = c.g * ao; C[i * 4 + 2] = c.b * ao; C[i * 4 + 3] = p.alpha ? c.a : 1
    H[i] = c.h; R[i * 2] = c.rough; R[i * 2 + 1] = c.metal; G[i] = c.glow
  }
  // lan màu ra ngoài mép mảnh uv để mipmap không lem nền
  let front = []
  for (let i = 0; i < N; i++) if (at[i] >= 0) front.push(i)
  for (let step = 0; step < 14 && front.length; step++) {
    const next = []
    for (const i of front) {
      const x = i % w
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j < 0 || j >= N || at[j] !== -1) continue
        at[j] = -2
        for (let q = 0; q < 4; q++) C[j * 4 + q] = q === 3 && p.alpha ? 0 : C[i * 4 + q]
        H[j] = H[i]; R[j * 2] = R[i * 2]; R[j * 2 + 1] = R[i * 2 + 1]
        next.push(j)
      }
    }
    front = next
  }
  const b = (x) => Math.max(0, Math.min(255, Math.round(x * 255)))
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x
    if (at[i] === -1) continue
    const o = ((t.y + y) * size + t.x + x)
    for (let q = 0; q < 4; q++) col[o * 4 + q] = b(C[i * 4 + q])
    orm[o * 3] = 255 - b(G[i]); // kênh đỏ: chỗ tự phát sáng thì tối
     orm[o * 3 + 1] = b(R[i * 2]); orm[o * 3 + 2] = b(R[i * 2 + 1])
    let nx = 0, ny = 0
    if (nsrc) {
      const u = t.u0 + ((x + 0.5) / w) * t.su, v = t.v0 + (1 - (y + 0.5) / h) * t.sv
      sample(nsrc, u - Math.floor(u), 1 - (v - Math.floor(v)), nn)
      nx = (nn[0] * 2 - 1) * (p.normalK ?? 1); ny = (nn[1] * 2 - 1) * (p.normalK ?? 1)
    }
    const hx = H[y * w + Math.min(w - 1, x + 1)] - H[y * w + Math.max(0, x - 1)], hy = H[Math.max(0, y - 1) * w + x] - H[Math.min(h - 1, y + 1) * w + x]
    nx -= hx; ny -= hy
    const l = Math.hypot(nx, ny, 1)
    nor[o * 3] = b((nx / l) * 0.5 + 0.5); nor[o * 3 + 1] = b((ny / l) * 0.5 + 0.5); nor[o * 3 + 2] = b((1 / l) * 0.5 + 0.5)
  }
}
