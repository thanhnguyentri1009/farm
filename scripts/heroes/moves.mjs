import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as THREE from 'three'
import { CapeSim } from '../../src/shared/character/rig/capeSim.ts'
import { SkirtSim } from '../../src/shared/character/hero/skirtSim.ts'

/*
 * Nướng sẵn chuyển động của quái: mỗi khung hình là một hàng ma trận xương (3×4, số thực 16 bit). Lúc chơi, shader đọc thẳng
 * từ texture này nên cả bầy cùng loài là một InstancedMesh, không cần mixer hay mô phỏng vải cho từng con.
 */
export const FPS = 20
const HEROES = fileURLToPath(new URL('../../public/assets/models/heroes/clips.bin', import.meta.url))
const Q = (x = 0, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'))

/** clips: [{name, time, frames: Matrix4[][] (khung × xương)}] */
export function writeMoves(file, bones, clips, meta) {
  const head = { ...meta, bones, clips: {} }
  const rows = clips.reduce((s, c) => s + c.frames.length, 0)
  const data = new Uint16Array(rows * bones * 12)
  let at = 0
  for (const c of clips) {
    head.clips[c.name] = { at, frames: c.frames.length, time: +c.time.toFixed(3), ...(c.strike ? { strike: +c.strike.toFixed(3) } : {}), ...(c.stride ? { stride: +c.stride.toFixed(3) } : {}) }
    for (const f of c.frames) {
      f.forEach((m, b) => { const e = m.elements; for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) data[(at * bones + b) * 12 + r * 4 + k] = THREE.DataUtils.toHalfFloat(e[k * 4 + r]) })
      at++
    }
  }
  const j = Buffer.from(JSON.stringify(head)), pad = Buffer.alloc((4 - ((4 + j.length) % 4)) % 4, 32), len = Buffer.alloc(4)
  len.writeUInt32LE(j.length + pad.length)
  fs.writeFileSync(file, Buffer.concat([len, j, pad, Buffer.from(data.buffer)]))
  return Math.round(fs.statSync(file).size / 1024)
}

let lib = null
function library() {
  if (lib) return lib
  const b = fs.readFileSync(HEROES), n = b.readUInt32LE(0)
  const buf = b.buffer.slice(b.byteOffset + 4 + n, b.byteOffset + b.length)
  return (lib = { ...JSON.parse(b.toString('utf8', 4, 4 + n)), data: new Int16Array(buf) })
}
/** Tư thế một clip người tại u (0..1): góc từng xương + độ dời hông theo chiều dài chân */
function sample(name, u) {
  const L = library(), c = L.clips[name], w = L.bones.length * 4 + 3
  const x = Math.min(1, Math.max(0, u)) * (c.frames - 1), i = Math.min(c.frames - 2, Math.floor(x)), k = x - i
  const at = (f, o, m) => Array.from({ length: m }, (_, q) => L.data[c.at + f * w + o + q])
  const q = {}
  L.bones.forEach((b, n) => (q[b] = new THREE.Quaternion(...at(i, n * 4, 4)).normalize().slerp(new THREE.Quaternion(...at(i + 1, n * 4, 4)).normalize(), k)))
  const h0 = at(i, L.bones.length * 4, 3), h1 = at(i + 1, L.bones.length * 4, 3)
  return { q, hip: h0.map((v, n) => (v * (1 - k) + h1[n] * k) / 8191) }
}

/** Thế tay cầm gậy / vũ khí dài dựng đứng */
const STAFF = { upperArmR: Q(-0.3, 0, -0.16), foreArmR: Q(-1.15, 0.1, 0), handR: Q(0, 0, 0) }
const ARM_R = ['upperArmR', 'foreArmR', 'handR']

/**
 * Bộ clip của quái dáng người.
 * o = { stance: 'sword' | 'staff' | 'bare', walk: 'walk' | 'run' | 'stroll', attack, hunch, head, arms, float }
 */
export function humanMoves(bones, inverse, o, skirt) {
  const leg = (() => { let y = 0; for (const n of ['shinL', 'footL']) y -= bones.find((b) => b.name === n).t[1]; return y })()
  const make = () => {
    const list = bones.map((b) => { const x = new THREE.Bone(); x.name = b.name; x.position.set(...b.t); if (b.q) x.quaternion.set(...b.q); return x })
    bones.forEach((b, i) => b.parent && list.find((x) => x.name === b.parent).add(list[i]))
    return list
  }
  const hips0 = bones.find((b) => b.name === 'hips').t
  const L = library()
  const clip = (name, src, { time, loop, speed = 0, u = (x) => x, arm = 0.3, sim = 1 } = {}) => {
    const c = L.clips[src]
    time ??= c.time
    const list = make(), get = (n) => list.find((x) => x.name === n), root = new THREE.Group()
    root.add(list[0])
    const cape = get('cape') && bones.some((b) => b.name === 'cape') ? new CapeSim(['cape', 'cape2', 'cape3'].map(get), root) : null
    const cloth = skirt ? new SkirtSim(get, skirt) : null
    if (cape) cape.t = 1
    if (cloth) cloth.t = 1
    const n = Math.max(2, Math.round(time * FPS) + 1), frames = [], hand = []
    const steps = 3
    const pose = (x) => {
      const s = sample(src, u(x))
      if (o.stance === 'staff' && arm < 1) for (const b of ARM_R) s.q[b] = STAFF[b].clone().slerp(s.q[b], arm)
      if (o.stance === 'sword' && arm < 1) { const g = sample('idle_sword', 0); for (const b of ARM_R) s.q[b] = g.q[b].slerp(s.q[b], arm) }
      for (const [b, q] of Object.entries(s.q)) get(b).quaternion.copy(q)
      get('hips').position.set(...hips0.map((v, k) => v + s.hip[k] * leg))
      // lưng gù, đầu ngẩng lại nhìn trước
      const h = o.hunch ?? 0
      get('spine').quaternion.premultiply(Q(h * 0.5)); get('chest').quaternion.premultiply(Q(h * 0.5)); get('neck').quaternion.premultiply(Q(-h * 0.5)); get('head').quaternion.premultiply(Q(-h * 0.8))
      get('head').scale.setScalar(o.head ?? 1)
      for (const b of ['handL', 'handR']) get(b).scale.setScalar(o.hands ?? 1)
    }
    // vải có quán tính: clip lặp thì chạy trước hai vòng cho khớp đầu cuối
    const laps = loop && (cape || cloth) ? 3 : 1
    let z = 0
    for (let lap = 0; lap < laps; lap++) for (let i = 0; i < n; i++) {
      if (lap && !i) { if (lap === laps - 1) frames.push(null); continue }
      for (let k = 1; k <= steps; k++) {
        pose(Math.max(0, i - 1 + k / steps) / (n - 1))
        z += (speed / FPS / steps)
        root.position.z = z
        root.updateMatrixWorld(true)
        cape?.step(sim / FPS / steps); cloth?.step(1 / FPS / steps)
      }
      if (lap < laps - 1) continue
      root.position.set(0, o.float ?? 0, 0)
      root.updateMatrixWorld(true)
      frames.push(list.map((b, j) => b.matrixWorld.clone().multiply(inverse[j])))
      hand.push(new THREE.Vector3().setFromMatrixPosition(get('handR').matrixWorld))
      root.position.set(0, 0, z)
    }
    if (loop) frames[0] = frames[frames.length - 1]
    // lúc tay vung nhanh nhất = khoảnh khắc trúng đòn
    let strike = 0, best = 0
    for (let i = 1; i < hand.length; i++) { const d = hand[i].distanceTo(hand[i - 1]); if (d > best) { best = d; strike = i / (n - 1) } }
    return { name, time, frames, strike }
  }
  const go = o.walk ?? 'walk', gait = L.clips[go]
  const out = [
    { ...clip('idle', o.stance === 'sword' ? 'idle_sword' : 'idle', { loop: true, arm: 0.1 }), strike: 0 },
    { ...clip('walk', go, { loop: true, speed: gait.speed * leg, arm: o.stance === 'staff' ? 0.15 : 0.6 }), strike: 0, stride: gait.speed * leg * gait.time },
    clip('attack', o.attack ?? (o.stance === 'staff' ? 'attack_staff' : o.stance === 'bare' ? 'attack_full' : 'attack_sword_full'), { time: o.attackTime ?? 0.7, arm: o.stance === 'staff' ? 0.15 : 1 }),
    { ...clip('death', 'death', { time: 1.1, arm: 1 }), strike: 0 },
  ]
  if (o.cast) out.push(clip('cast', 'idle_cast', { loop: true, arm: 0.1 }))
  return out
}
