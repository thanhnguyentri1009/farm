import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import * as THREE from 'three'
import { Human } from './human.mjs'
import { gameWeights, poseHuman } from './pose.mjs'
import { Bvh, bakeAo, flatten, hideCovered, simplify, tuck } from './mesh.mjs'
import { buildAtlas, save } from './atlas.mjs'
import { makeCape, rigSkirt } from './cloth.mjs'
import { writeGlb } from './glb.mjs'
import { HEROES } from './heroes.mjs'
import { MONSTERS } from './monsters.mjs'
import { humanMoves, writeMoves } from './moves.mjs'
import { TOWNSFOLK } from './townsfolk.mjs'

/*
 * Dựng model 7 class và dân làng từ kho MakeHuman: node scripts/heroes/build.mjs [tên…]
 * HERO_SRC = thư mục chứa các gói đã tải (xem README.md), HERO_TOOLS = thư mục có node_modules/meshoptimizer.
 */
const SRC = process.env.HERO_SRC
const TOOLS = pathToFileURL(path.join(process.env.HERO_TOOLS, 'node_modules/meshoptimizer/index.js')).href
const MOBS = process.env.HERO_OUT ?? fileURLToPath(new URL('../../public/assets/models/creatures', import.meta.url))
const OUT = process.env.HERO_OUT ?? fileURLToPath(new URL('../../public/assets/models/heroes', import.meta.url))
const SIZE = 2048
/** Hạ số tam giác mọi món: một nhân vật (tính cả lượt vẽ bóng) không được thêm quá 5% cảnh thị trấn */
const LOD = 0.8
const ALL = { ...HEROES, ...TOWNSFOLK, ...MONSTERS }
const SIDES = ['L', 'R']
const V = (x, y, z) => new THREE.Vector3(x, y, z)

const pack = (p) => { const f = path.join(SRC, `x_mh_${p}`); if (!fs.existsSync(f)) throw new Error(`thiếu ${f}`); return f }

/** Ảnh màu / pháp tuyến ghi trong .mhmat của món đồ */
function textures(dir) {
  const f = fs.readdirSync(dir).find((x) => x.endsWith('.mhmat'))
  const m = fs.readFileSync(path.join(dir, f), 'utf8')
  const get = (k) => { const r = m.match(new RegExp(`^${k}\\s+(.+)$`, 'm')); const x = r && path.join(dir, r[1].trim()); return x && fs.existsSync(x) ? x : undefined }
  return { tex: get('diffuseTexture'), normal: get('normalmapTexture') }
}

/** Giữ các mảnh rời (liền khối theo đỉnh) có tâm thoả điều kiện: lấy riêng giáp vai, giáp ngực… từ một bộ giáp */
function keepPieces(p, ok) {
  const up = p.v.map((_, i) => i)
  const find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }
  for (const f of p.faces) for (const c of f) up[find(c[0])] = find(f[0][0])
  const sum = new Map()
  for (const f of p.faces) for (const [i] of f) { const r = find(i), s = sum.get(r) ?? [0, 0, 0, 0]; for (let k = 0; k < 3; k++) s[k] += p.v[i][k]; s[3]++; sum.set(r, s) }
  const keep = new Map([...sum].map(([r, s]) => [r, ok([s[0] / s[3], s[1] / s[3], s[2] / s[3]])]))
  p.faces = p.faces.filter((f) => keep.get(find(f[0][0])))
}

async function build(id) {
  const t0 = Date.now()
  const spec = ALL[id]
  const size = spec.lite ? SIZE / 2 : SIZE
  const h = new Human(path.join(SRC, 'mhsrc/makehuman/data'), spec.body)
  const { bake, joints, pose } = poseHuman(h, spec.curl ?? 1)
  const parts = {}
  const ctx = { h, joints, parts, pack }
  // ─── mặc đồ ───
  const del = new Set()
  for (const [name, s] of Object.entries(spec.wear)) {
    const p = bake(h.wear(pack(s.from), s))
    if (s.pick) keepPieces(p, (c) => s.pick(c, h))
    for (const i of p.del) del.add(i)
    parts[name] = { ...p, ...s, name, ...(s.auto ? textures(pack(s.from)) : { tex: s.tex && pack(s.tex), normal: s.normal && pack(s.normal) }) }
  }
  const body = bake(h.body())
  body.faces = body.faces.filter((f) => !f.every((c) => del.has(c[0])))
  for (const p of [body, ...Object.values(parts)]) p.gw = p.w.map(gameWeights)
  for (const [u, o] of spec.tuck ?? []) tuck(parts[u], o.map((n) => parts[n]))
  // ─── xương áo choàng, chi tiết tự dựng ───
  const backBvh = new Bvh([body, ...Object.values(parts).filter((p) => p.solid)])
  const back = (x, y) => { const t = backBvh.hit([x, y, -1], [0, 0, 1], 2); return t < Infinity ? -1 + t : -0.12 }
  const sy = joints.shoulderL.y
  joints.cape = V(0, sy, back(0, sy) - 0.01)
  joints.cape2 = V(0, sy - 0.34, joints.cape.z - 0.03)
  joints.cape3 = V(0, sy - 0.66, joints.cape.z - 0.05)
  ctx.back = back
  // vũ khí: hình dựng trong toạ độ xương handslot (+y là trục cầm) → tư thế chữ A của lưới, dính cứng vào bàn tay
  ctx.hold = (s, m) => {
    const M = pose[`hand${s}`].clone().invert().multiply(new THREE.Matrix4().makeTranslation(joints[`handslot${s}`])).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2))
    return { ...m, v: m.v.map((p) => V(...p).applyMatrix4(M).toArray()), gw: m.v.map(() => [[`hand${s}`, 1]]) }
  }
  ctx.front = (x, y) => 1 - backBvh.hit([x, y, 1], [0, 0, -1], 2)
  ctx.hit = (o, d, m) => backBvh.hit(o, d, m)
  if (spec.cape) parts.cape = { ...makeCape(joints, back, spec.cape), ...spec.cape, name: 'cape', tex: spec.cape.tex && pack(spec.cape.tex) }
  for (const [n, p] of Object.entries(spec.make?.(ctx) ?? {})) parts[n] = { ...p, name: n, tex: p.tex && pack(p.tex), normal: p.normal && pack(p.normal) }
  // ─── che khuất ───
  const over = Object.values(parts).filter((p) => p.covers)
  let hidden = over.length ? hideCovered(body, over, 0.05, spec.tuck ? 0.045 : 0.012) : 0
  for (const p of Object.values(parts)) if (p.under) hidden += hideCovered(p, p.under.map((n) => parts[n]), 0.05)
  if (spec.hideBody) body.faces = body.faces.filter((f) => !f.every((c) => spec.hideBody(body.v[c[0]], body.gw[c[0]], ctx)))
  let skirt = null
  if (spec.skirt) skirt = rigSkirt(spec.skirt.map((n) => parts[n]), joints, spec.flare)
  ctx.skirt = skirt
  // da chia ô: đầu nét nhất, bàn tay, phần còn lại
  const zone = (f) => { const c = {}; for (const [i] of f) { const b = body.gw[i][0][0]; c[/^(head|neck|lid)$/.test(b) ? 'head' : /^hand/.test(b) ? 'hands' : 'skin'] = 1 } return c.head ? 'head' : c.hands ? 'hands' : 'skin' }
  const skin = { tex: pack(spec.skin.tex), rough: 0.55, paint: spec.skin.paint && ((c) => spec.skin.paint(c, ctx)) }
  const tile = { head: [640, 1152], hands: [448, 192], skin: [256, 256], ...spec.skin.tile }
  for (const z of ['head', 'hands', 'skin']) {
    const faces = body.faces.filter((f) => zone(f) === z)
    if (faces.length) parts[z] = { v: body.v, vt: body.vt, gw: body.gw, faces, tile: tile[z], tris: spec.skin.tris?.[z], ...skin, name: z, skin: true, keepAll: z === 'hands' }
  }
  const list = Object.values(parts)
  for (const p of list) { const f = p.paint; if (f && !p.skin) p.paint = (c) => f(c, ctx) }
  const culled = bakeAo(list, { solid: list.filter((p) => !p.noShadow) })
  const flat = []
  for (const p of list) {
    if (!p.faces.length) continue
    const f = flatten(p)
    const n0 = f.idx.length / 3
    await simplify(f, p.tris && Math.round(p.tris * (spec.lod ?? (spec.lite ? 0.62 : LOD))), TOOLS, p.err)
    flat.push(f)
    console.log(`  ${p.name.padEnd(10)} ${n0} → ${f.idx.length / 3} tam giác`)
  }
  const atlas = buildAtlas(flat, size)
  // ─── gộp ───
  const mesh = { pos: [], nor: [], uv: [], w: [], idx: [] }
  for (const f of flat) {
    const b = mesh.pos.length
    for (const k of ['pos', 'nor', 'uv', 'w']) for (const x of f[k]) mesh[k].push(x)
    for (const i of f.idx) mesh.idx.push(i + b)
  }
  // bàn chân (đế giày) chạm đất; quái không có chân thì đo theo lưới da gốc
  const low = (pos, w) => pos.reduce((m, p, i) => (w[i].some((e) => /foot|toe/.test(e[0])) ? Math.min(m, p[1]) : m), Infinity)
  const foot = Math.min(low(mesh.pos, mesh.w), low(body.v, body.gw))
  const lift = -foot
  // ─── xương ───
  const names = [['root', null], ['hips', 'root'], ['spine', 'hips'], ['chest', 'spine'], ['neck', 'chest'], ['head', 'neck'], ['cape', 'chest'], ['cape2', 'cape'], ['cape3', 'cape2']]
  for (const s of SIDES) names.push([`shoulder${s}`, 'chest'], [`upperArm${s}`, `shoulder${s}`], [`foreArm${s}`, `upperArm${s}`], [`hand${s}`, `foreArm${s}`], [`handslot${s}`, `hand${s}`], [`thigh${s}`, 'hips'], [`shin${s}`, `thigh${s}`], [`foot${s}`, `shin${s}`], [`toe${s}`, `foot${s}`])
  names.push(['lid', 'head'])
  for (const b of skirt?.bones ?? []) { joints[b.name] = V(...b.at); names.push([b.name, b.parent]) }
  const q90 = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0))
  const J = (n) => (n === 'root' ? V(0, 0, 0) : joints[n].clone().add(V(0, lift, 0)))
  const bones = names.map(([name, parent]) => ({ name, parent, t: J(name).sub(parent ? J(parent) : V(0, 0, 0)).toArray(), q: /handslot/.test(name) ? q90.toArray() : null }))
  const inverse = names.map(([name]) => {
    const at = J(name)
    const P = (pose[name] ?? new THREE.Matrix4()).clone()
    // hình ở tọa độ chữ A → (Pose) → tư thế gốc → về gốc xương
    return new THREE.Matrix4().makeTranslation(-at.x, -at.y, -at.z).multiply(new THREE.Matrix4().makeTranslation(0, lift, 0)).multiply(P)
  })
  const extras = { height: spec.body.height, ...(skirt ? { skirt: { ...skirt.data, top: skirt.data.top + lift, knee: skirt.data.knee + lift, hem: skirt.data.hem + lift } } : {}) }
  const dir = spec.kind === 'creature' ? MOBS : OUT
  fs.mkdirSync(dir, { recursive: true })
  const glb = writeGlb({ mesh, bones, inverse, extras })
  fs.writeFileSync(path.join(dir, `${id}.glb`), glb)
  if (spec.kind === 'creature') console.log('  chuyển động', writeMoves(path.join(dir, `${id}.bin`), bones.length, humanMoves(bones, inverse, spec.moves ?? {}, extras.skirt), { height: spec.body.height }), 'KB')
  const out = (n) => path.join(dir, `${id}_${n}.webp`)
  save(out('color'), size, size, atlas.col, 4, ['-c:v', 'libwebp', '-quality', '86', '-pix_fmt', 'yuva420p'])
  if (!spec.lite) save(out('normal'), size, size, atlas.nor, 3, ['-vf', `scale=${size / 2}:${size / 2}:flags=area`, '-c:v', 'libwebp', '-quality', '88'])
  save(out('orm'), size, size, atlas.orm, 3, ['-vf', `scale=${size / 4}:${size / 4}:flags=area`, '-c:v', 'libwebp', '-quality', '82'])
  const kb = (f) => Math.round(fs.statSync(f).size / 1024)
  console.log(`${id}: ${mesh.idx.length / 3} tam giác, ${mesh.pos.length} đỉnh, che ${hidden}, khuất ${culled}, atlas ×${atlas.scale.toFixed(2)}, GLB ${kb(path.join(dir, `${id}.glb`))} KB, ảnh ${kb(out('color'))}+${spec.lite ? 0 : kb(out('normal'))}+${kb(out('orm'))} KB, ${((Date.now() - t0) / 1000).toFixed(1)} s`)
}

const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(ALL)
for (const id of ids) await build(id)
