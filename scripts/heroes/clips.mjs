import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { gaitClip } from './gait.mjs'

/*
 * Chuyển hoạt ảnh Universal Animation Library 1 + 2 (Quaternius, CC0) sang bộ xương của game, ghi ra clips.bin.
 * Xương game ở tư thế gốc (tay buông) có mọi góc = 0, nên mỗi khung chỉ cần góc xoay so với tư thế đó:
 *   thế giới(t) = [xoay từ tư thế gắn da của UAL tới khung t] · [xoay từ tay buông tới tư thế gắn da của UAL]
 * Đi, chạy bộ, chạy nhanh lấy từ người thật quay ở CMU (gait.mjs).
 * Chạy: HERO_SRC=… node scripts/heroes/clips.mjs
 */
const SRC = process.env.HERO_SRC
const OUT = process.env.HERO_OUT ?? fileURLToPath(new URL('../../public/assets/models/heroes', import.meta.url))
const FPS = 30
/** Chiều dài chân (m) của nhân vật người chơi, để đổi tốc độ m/s ra chiều dài chân / giây */
const LEG_M = 0.92

/** clip game ← clip UAL; from/to: đoạn lấy (giây), time: thời lượng sau khi co giãn, mix/k: trộn với clip khác, look: ngẩng đầu (radian),
 * cut: bỏ bấy nhiêu khung lấy đà (đòn của người chơi trúng ngay khi bấm; quái vẫn dùng bản đủ `<tên>_full`), stretch: giãn phần còn lại */
const MAP = [
  ['idle', 1, 'Idle_Loop', { look: 0.16 }],
  ['idle_sword', 1, 'Sword_Idle', { mix: 'Idle_Loop', k: 0.5, lean: 0.1, look: 0.3 }],
  ['idle_guard', 2, 'Idle_Shield_Loop', {}],
  ['roll', 1, 'Roll', { from: 0.05, to: 1.1, time: 0.55 }],
  ['attack', 1, 'Punch_Cross', { from: 0.05, to: 0.75, time: 0.45, cut: 1 }],
  ['attack_sword', 2, 'Sword_Regular_A', { time: 0.36, cut: 4, stretch: 1.25 }],
  ['attack_staff', 1, 'Spell_Simple_Shoot', { time: 0.5 }],
  ['idle_cast', 1, 'Spell_Simple_Idle_Loop', {}],
  ['hit', 1, 'Hit_Chest', {}],
  ['death', 1, 'Death01', { time: 1.9 }],
  ['interact', 1, 'Interact', { from: 0.2, to: 1.7, time: 0.9 }],
  ['mine', 2, 'TreeChopping_Loop', {}],
]

/** Di chuyển: bản quay CMU, khung một chu kỳ (120 khung / giây), tốc độ cần (m/s) và thời lượng một chu kỳ (giây) */
const GAITS = [
  ['walk', { file: '39_01', from: 140, to: 264, goal: 1.6, time: 1.04 }],
  ['jog', { file: '35_25', from: 14, to: 99, goal: 3.25, time: 0.73 }],
  ['run', { file: '09_07', from: 9, to: 98, goal: 6.5, time: 0.6, amp: 1.12, lean: 0.06, arms: 1.25 }],
  // đi bộ mặc định của người chơi và dân làng
  ['stroll', { file: '104_02', from: 210, to: 359, goal: 1.05, time: 1.22 }],
]
const GAIT_FPS = 48

const BONES = { hips: 'pelvis', spine: 'spine_01', chest: 'spine_03', neck: 'neck_01', head: 'Head' }
const PARENT = { hips: null, spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck' }
for (const [s, u] of [['L', 'l'], ['R', 'r']]) {
  Object.assign(BONES, { [`shoulder${s}`]: `clavicle_${u}`, [`upperArm${s}`]: `upperarm_${u}`, [`foreArm${s}`]: `lowerarm_${u}`, [`hand${s}`]: `hand_${u}`, [`thigh${s}`]: `thigh_${u}`, [`shin${s}`]: `calf_${u}`, [`foot${s}`]: `foot_${u}`, [`toe${s}`]: `ball_${u}` })
  Object.assign(PARENT, { [`shoulder${s}`]: 'chest', [`upperArm${s}`]: `shoulder${s}`, [`foreArm${s}`]: `upperArm${s}`, [`hand${s}`]: `foreArm${s}`, [`thigh${s}`]: 'hips', [`shin${s}`]: `thigh${s}`, [`foot${s}`]: `shin${s}`, [`toe${s}`]: `foot${s}` })
}
const NAMES = Object.keys(BONES)
const V = (x, y, z) => new THREE.Vector3(x, y, z)

const load = async (n) => {
  const dir = path.join(SRC, `x_ual${n}`)
  const f = fs.readdirSync(dir, { recursive: true }).find((x) => String(x).endsWith(`UAL${n}_Standard.glb`))
  const b = fs.readFileSync(path.join(dir, String(f)))
  return new Promise((ok, no) => new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '', ok, no))
}

/** Tư thế gắn da của UAL → bảng xoay A (từ tay buông của game) */
function bindFrames(g) {
  g.scene.updateMatrixWorld(true)
  const at = (n) => g.scene.getObjectByName(n).getWorldPosition(V())
  const B = {}, A = {}
  for (const b of NAMES) { B[b] = g.scene.getObjectByName(BONES[b]).getWorldQuaternion(new THREE.Quaternion()); A[b] = new THREE.Quaternion() }
  const frame = (x, y) => { const z = x.clone().cross(y).normalize(); const yy = z.clone().cross(x).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x.clone().normalize(), yy, z)) }
  for (const [s, u, sx] of [['L', 'l', 1], ['R', 'r', -1]]) {
    const arm = (a, b, d) => new THREE.Quaternion().setFromUnitVectors(V(d[0] * sx, d[1], d[2]).normalize(), at(b).sub(at(a)).normalize())
    // khớp với hướng chi ở pose.mjs
    A[`shoulder${s}`] = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), sx * 0.2)
    A[`upperArm${s}`] = arm(`upperarm_${u}`, `lowerarm_${u}`, [0.12, -1, -0.05])
    A[`foreArm${s}`] = arm(`lowerarm_${u}`, `hand_${u}`, [0.06, -1, 0.1])
    A[`thigh${s}`] = arm(`thigh_${u}`, `calf_${u}`, [0.02, -1, 0.012])
    A[`shin${s}`] = arm(`calf_${u}`, `foot_${u}`, [0.012, -1, -0.045])
    // bàn tay: khung (hướng ngón, hướng ngón trỏ→út)
    const dir = at(`middle_01_${u}`).sub(at(`hand_${u}`)).normalize(), across = at(`pinky_01_${u}`).sub(at(`index_01_${u}`)).normalize()
    const mineDir = V(0.03 * sx, -1, 0.06).normalize(), palm = V(-sx, 0, -0.25).normalize()
    const mineAcross = mineDir.clone().cross(palm).multiplyScalar(-sx).normalize()
    if (mineAcross.z > 0) mineAcross.negate() // ngón trỏ ở phía trước, ngón út phía sau
    A[`hand${s}`] = frame(dir, across).multiply(frame(mineDir, mineAcross).invert())
  }
  return { B, A, hip: at('pelvis'), leg: at('thigh_l').y - at('foot_l').y, ankle: at('foot_l').y }
}

const lib = { 1: await load(1), 2: await load(2) }

/** Lấy mẫu một clip UAL thành góc cục bộ của xương game + độ dời hông (theo chiều dài chân) */
function sample(g, src, count, o) {
  g.scene.traverse((x) => { if (!x.isBone) return; x.userData.rest ??= [x.position.clone(), x.quaternion.clone()]; x.position.copy(x.userData.rest[0]); x.quaternion.copy(x.userData.rest[1]) })
  const { B, A, hip, leg } = (g.bind ??= bindFrames(g))
  const clip = g.animations.find((c) => c.name === src)
  const mixer = new THREE.AnimationMixer(g.scene)
  const act = mixer.clipAction(clip).setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; act.play()
  const from = o.from ?? 0, to = Math.min(clip.duration, o.to ?? clip.duration)
  const out = []
  for (let i = 0; i < count; i++) {
    mixer.setTime(Math.min(to - 1e-4, from + ((to - from) * i) / (count - 1)))
    g.scene.updateMatrixWorld(true)
    const W = {}
    for (const b of NAMES) W[b] = g.scene.getObjectByName(BONES[b]).getWorldQuaternion(new THREE.Quaternion()).multiply(B[b].clone().invert()).multiply(A[b])
    const p = g.scene.getObjectByName('pelvis').getWorldPosition(V())
    out.push({ q: NAMES.map((b) => (PARENT[b] ? W[PARENT[b]].clone().invert().multiply(W[b]) : W[b].clone())), hip: p.sub(hip).divideScalar(leg) })
  }
  mixer.stopAllAction()
  return out
}

/** Lưng, cổ giữ theo clip chậm hơn; `lean` (radian) dựng thân trên thẳng lại cho khỏi chúi, đầu vẫn nhìn trước */
const UPRIGHT = new Set(['spine', 'chest', 'neck', 'head'])
function straighten(q, a) {
  const turn = (b, x) => q[NAMES.indexOf(b)].premultiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), x))
  turn('spine', -a)
  turn('head', a * 0.6)
}

const header = { bones: NAMES, clips: {} }
const data = []
/** Ghi các khung vào vùng dữ liệu, trả về vị trí bắt đầu */
function write(frames) {
  const at = data.length
  let prev = null
  for (const f of frames) {
    f.q.forEach((q, k) => { if (prev && prev[k].dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); for (const x of q.toArray()) data.push(Math.round(x * 32767)) })
    prev = f.q
    for (const x of f.hip.toArray()) data.push(Math.round(x * 8191))
  }
  return at
}
for (const [name, n, src, o] of MAP) {
  const g = lib[n]
  const clip = g.animations.find((c) => c.name === src)
  const time = o.time ?? Math.min(clip.duration, o.to ?? clip.duration) - (o.from ?? 0)
  const count = Math.max(2, Math.round(time * FPS) + 1)
  const a = sample(g, src, count, o)
  if (o.mix) {
    const b = sample(g, o.mix, count, o)
    a.forEach((f, i) => { f.q.forEach((q, k) => q.slerp(b[i].q[k], UPRIGHT.has(NAMES[k]) ? 0 : o.k)); if (o.lean) straighten(f.q, o.lean); f.hip.lerp(b[i].hip, o.k) })
  }
  // clip gốc nhìn xuống đất: ngẩng đầu lên nhìn thẳng
  if (o.look) for (const f of a) f.q[NAMES.indexOf('head')].premultiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -o.look))
  const at = write(a)
  if (o.cut) {
    // hai mục cùng trỏ vào một đoạn dữ liệu nên file không nặng thêm
    header.clips[`${name}_full`] = { at, frames: count, time }
    const left = count - o.cut
    header.clips[name] = { at: at + o.cut * (NAMES.length * 4 + 3), frames: left, time: +(((left - 1) / (count - 1)) * time * (o.stretch ?? 1)).toFixed(3) }
  } else header.clips[name] = { at, frames: count, time }
  console.log(name.padEnd(13), src.padEnd(24), time.toFixed(2), 's')
}
for (const [name, o] of GAITS) {
  const count = Math.round(o.time * GAIT_FPS) + 1
  const g = gaitClip(path.join(SRC, 'cmu_bvh'), NAMES, PARENT, { ...o, goal: o.goal / LEG_M }, count)
  header.clips[name] = { at: write(g.frames), frames: count, time: o.time, speed: +(o.goal / LEG_M).toFixed(4) }
  console.log(name.padEnd(13), `CMU ${o.file}`.padEnd(24), o.time.toFixed(2), 's', `${o.goal} m/s;`, g.note)
}
const j = Buffer.from(JSON.stringify(header))
const pad = Buffer.alloc((4 - ((4 + j.length) % 4)) % 4, 32)
const len = Buffer.alloc(4); len.writeUInt32LE(j.length + pad.length)
fs.writeFileSync(path.join(OUT, 'clips.bin'), Buffer.concat([len, j, pad, Buffer.from(Int16Array.from(data).buffer)]))
console.log('clips.bin', Math.round((data.length * 2) / 1024), 'KB')
