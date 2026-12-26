import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as THREE from 'three'
import { BlendRig } from './blendRig.mjs'
import { bakeAo, flatten, simplify } from './mesh.mjs'
import { buildAtlas, save } from './atlas.mjs'
import { subdivide } from './mobMesh.mjs'
import { FPS, writeMoves } from './moves.mjs'
import { top4 } from './pose.mjs'
import { writeGlb } from './glb.mjs'
import { BEASTS } from './beasts.mjs'

/*
 * Dựng quái thú từ model .blend miễn phí (CC0): node scripts/heroes/animals.mjs [tên…]
 * Lưới + ảnh → một lưới nhẹ, một bộ ảnh; hoạt ảnh gốc (hoặc tự viết trong beasts.mjs) → bảng ma trận xương nướng sẵn.
 */
const SRC = process.env.HERO_SRC
const TOOLS = new URL(`file:///${path.join(process.env.HERO_TOOLS, 'node_modules/meshoptimizer/index.js').replace(/\\/g, '/')}`).href
const OUT = process.env.HERO_OUT ?? fileURLToPath(new URL('../../public/assets/models/creatures', import.meta.url))
/** Hướng của model gốc → game (y lên, mặt nhìn +z) */
const AXES = {
  'z-': new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1),
  'z+': new THREE.Matrix4().set(-1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1),
  y: new THREE.Matrix4(),
}
const V = (...a) => new THREE.Vector3(...a)

/** Model gốc không có uv: chiếu từ trên xuống, tách ô theo nhóm xương và mặt trên / dưới để không chồng nhau */
function planar(p, groups) {
  const vt = []
  const lo = [0, 2].map((k) => Math.min(...p.v.map((v) => v[k]))), hi = [0, 2].map((k) => Math.max(...p.v.map((v) => v[k])))
  const cells = groups.length * 2, seen = new Map()
  p.faces = p.faces.map((f) => {
    const [a, b, c] = f.map(([i]) => V(...p.v[i])), up = b.sub(a).cross(c.sub(a)).y >= 0 ? 1 : 0
    const bone = p.gw[f[0][0]][0][0], g = groups.findIndex((x) => x.test(bone)), cell = g * 2 + up
    return f.map(([i]) => {
      const key = i * cells + cell
      if (!seen.has(key)) { seen.set(key, vt.length); vt.push([(p.v[i][0] - lo[0]) / (hi[0] - lo[0]), (cell + 0.03 + ((p.v[i][2] - lo[1]) / (hi[1] - lo[1])) * 0.94) / cells]) }
      return [i, seen.get(key)]
    })
  })
  p.vt = vt
}

async function build(id) {
  const t0 = Date.now(), s = BEASTS[id], dir = path.join(SRC, s.dir)
  const rig = new BlendRig(path.join(dir, s.file), s.rig)
  const packed = rig.images()
  const tex = (n) => { if (!n) return undefined; const f = path.join(dir, n); if (fs.existsSync(f)) return f; if (!packed[n]) throw new Error(`thiếu ảnh ${n}: ${Object.keys(packed)}`); const t = path.join(dir, `pk_${n.replace(/\W/g, '_')}`); fs.writeFileSync(t, packed[n]); return t }
  // ─── lưới trong không gian game, cao / dài theo `size` ───
  let parts = rig.parts.flatMap((p) => {
    for (let k = 0; k < (s.subdiv ?? 0); k++) p = subdivide(p)
    return Object.entries(s.skins[p.name] ?? {}).map(([m, skin]) => ({ ...p, faces: p.faces.filter((_, i) => m === '*' || p.mat[i] === +m), ...skin, tex: tex(skin.tex), normal: tex(skin.normal), name: `${p.name}${m}` })).filter((p2) => p2.faces.length)
      .map((q) => (s.drop ? { ...q, faces: q.faces.filter((f) => !s.drop.test(q.gw[f[0][0]][0]?.[0])) } : q))
  })
  const A = AXES[s.up].clone()
  const box = new THREE.Box3()
  for (const p of parts) for (const f of p.faces) for (const [i] of f) box.expandByPoint(V(...p.v[i]).applyMatrix4(A))
  const k = s.size / (box.max[s.by ?? 'y'] - box.min[s.by ?? 'y'])
  const st = s.stretch ?? [1, 1, 1]
  const S = new THREE.Matrix4().makeScale(k * st[0], k * st[1], k * st[2]).multiply(new THREE.Matrix4().makeTranslation(-(box.max.x + box.min.x) / 2, -box.min.y, -(box.max.z + box.min.z) / 2 + (s.shift ?? 0) / k)).multiply(A)
  // bàn chân chạm đất ở tư thế đứng (tư thế gắn xương của vài model lơ lửng)
  const stand = s.clips.idle.action && s.ground !== false ? rig.frame(rig.curves(s.clips.idle.action), s.clips.idle.from) : null
  if (stand) {
    let low = Infinity
    const o = V(), q = V()
    for (const p of parts) for (const f of p.faces) for (const [i] of f) { o.set(0, 0, 0); let t = 0; for (const [b, w] of p.gw[i]) { o.addScaledVector(q.set(...p.v[i]).applyMatrix4(stand.get(b)), w); t += w } if (t) low = Math.min(low, o.divideScalar(t).applyMatrix4(S).y) }
    S.premultiply(new THREE.Matrix4().makeTranslation(0, -low, 0))
  }
  const I = S.clone().invert()
  for (const p of parts) p.v = p.v.map((v) => V(...v).applyMatrix4(S).toArray())
  if (s.planar) for (const p of parts) planar(p, s.planar)
  const at = (b) => V().setFromMatrixPosition(rig.at.get(b).rest).applyMatrix4(S)
  const ctx = { rig, at, parts, hit: null }
  for (const [n, p] of Object.entries(s.make?.(ctx) ?? {})) parts.push({ ...p, tex: tex(p.tex), name: n })
  for (const p of parts) {
    p.gw = p.gw.map((w) => (w.length ? top4(Object.fromEntries(w)) : [[rig.bones[0].name, 1]]))
    const f = p.paint
    if (f) p.paint = (c) => f(c, ctx)
  }
  bakeAo(parts, { cull: false })
  const flat = []
  for (const p of parts) { const f = flatten(p); await simplify(f, p.tris, TOOLS, p.err ?? 0.03, p.loose); flat.push(f) }
  const size = s.atlas ?? 1024
  const atlas = buildAtlas(flat, size)
  const mesh = { pos: [], nor: [], uv: [], w: [], idx: [] }
  for (const f of flat) { const b = mesh.pos.length; for (const q of ['pos', 'nor', 'uv', 'w']) for (const x of f[q]) mesh[q].push(x); for (const i of f.idx) mesh.idx.push(i + b) }
  // chỉ giữ xương có dính vào lưới
  const used = [...new Set(mesh.w.flatMap((w) => w.map((e) => e[0])))]
  const bones = [{ name: 'root', parent: null, t: [0, 0, 0] }, ...used.map((name) => ({ name, parent: 'root', t: [0, 0, 0] }))]
  fs.mkdirSync(OUT, { recursive: true })
  // tên xương gốc có thể trùng tên lưới (`body`): thêm tiền tố
  const renamed = bones.map((b) => (b.parent ? { ...b, name: `b.${b.name}` } : b))
  mesh.w = mesh.w.map((w) => w.map(([b, x]) => [`b.${b}`, x]))
  fs.writeFileSync(path.join(OUT, `${id}.glb`), writeGlb({ mesh, bones: renamed, inverse: bones.map(() => new THREE.Matrix4()), extras: {} }))
  // ─── chuyển động ───
  const E = new THREE.Matrix4()
  const clips = Object.entries(s.clips).map(([name, c]) => {
    const curves = c.action ? rig.curves(c.action) : {}
    const n = Math.max(2, Math.round(c.time * FPS) + 1)
    const frames = Array.from({ length: n }, (_, i) => {
      const u = i / (n - 1), extra = c.pose?.(u, ctx) ?? {}
      const turns = Object.entries(extra).filter(([b]) => b !== 'move' && b !== 'turn')
      let m = c.action ? rig.frame(curves, c.from + (c.to - c.from) * (c.ease ? c.ease(u) : u)) : null
      if (turns.length || !m) m = rig.posed(Object.fromEntries(turns), undefined, m && curves, c.from + (c.to - c.from) * u)
      const T = new THREE.Matrix4()
      if (extra.turn) T.makeRotationFromEuler(new THREE.Euler(...extra.turn))
      if (extra.move) T.premultiply(new THREE.Matrix4().makeTranslation(...extra.move))
      return bones.map((b) => (b.parent ? T.clone().multiply(S).multiply(m.get(b.name)).multiply(I) : E))
    })
    if (c.loop) frames[n - 1] = frames[0]
    return { name, time: c.time, frames, strike: c.strike, stride: c.stride }
  })
  const kb = writeMoves(path.join(OUT, `${id}.bin`), bones.length, clips, { height: s.size, ...(s.normal ? { normal: 1 } : {}) })
  const out = (n) => path.join(OUT, `${id}_${n}.webp`)
  save(out('color'), size, size, atlas.col, 4, ['-c:v', 'libwebp', '-quality', '86', '-pix_fmt', 'yuva420p'])
  if (s.normal) save(out('normal'), size, size, atlas.nor, 3, ['-c:v', 'libwebp', '-quality', '84'])
  save(out('orm'), size, size, atlas.orm, 3, ['-vf', `scale=${size / 4}:${size / 4}:flags=area`, '-c:v', 'libwebp', '-quality', '82'])
  console.log(`${id}: ${mesh.idx.length / 3} tam giác, ${bones.length} xương, chuyển động ${kb} KB, ảnh ${['color', 'normal', 'orm'].map((n) => (fs.existsSync(out(n)) ? Math.round(fs.statSync(out(n)).size / 1024) : 0)).join('+')} KB, ${((Date.now() - t0) / 1000).toFixed(1)} s`)
}
for (const id of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(BEASTS)) await build(id)
