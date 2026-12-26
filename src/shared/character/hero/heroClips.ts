import * as THREE from 'three'
import { rigClips, type RigShape } from '../rig/clips'

/*
 * Hoạt ảnh của 7 class: động tác chuyên nghiệp (clips.bin, xuất bằng scripts/heroes/clips.mjs: đi và chạy từ người thật quay ở CMU, còn lại từ Universal Animation Library)
 * đè lên bộ clip tự viết (bắn cung, reo mừng… giải IK theo đúng tầm vóc người thật).
 * Mỗi clip lưu góc xoay cục bộ từng xương + độ dời hông tính theo chiều dài chân nên dùng chung cho mọi vóc người.
 */

type ClipHead = { at: number; frames: number; time: number; speed?: number }
export type HeroMoves = { bones: string[]; clips: Record<string, ClipHead>; data: Int16Array }

let moves: Promise<HeroMoves> | null = null
export function loadHeroClips(url: string): Promise<HeroMoves> {
  return (moves ??= fetch(url).then(async (r) => {
    if (!r.ok) throw new Error(`${url}: ${r.status}`)
    return readHeroClips(await r.arrayBuffer())
  }).catch((e: unknown) => {
    moves = null
    throw e
  }))
}

export function readHeroClips(buf: ArrayBuffer): HeroMoves {
  const n = new DataView(buf).getUint32(0, true)
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as Omit<HeroMoves, 'data'>
  return { ...head, data: new Int16Array(buf, 4 + n) }
}

type Frames = { times: Float32Array; quat: Map<string, Float32Array>; hips: Float32Array }

function unpack(m: HeroMoves, name: string, shape: RigShape, leg: number): Frames {
  const { at, frames, time } = m.clips[name]
  const stride = m.bones.length * 4 + 3
  const times = Float32Array.from({ length: frames }, (_, i) => (i / (frames - 1)) * time)
  const quat = new Map(m.bones.map((b, k) => {
    const v = new Float32Array(frames * 4)
    for (let i = 0; i < frames; i++) for (let c = 0; c < 4; c++) v[i * 4 + c] = m.data[at + i * stride + k * 4 + c] / 32767
    return [b, v] as const
  }))
  const hips = new Float32Array(frames * 3)
  for (let i = 0; i < frames; i++) for (let c = 0; c < 3; c++) hips[i * 3 + c] = shape.hips[c] + (m.data[at + i * stride + m.bones.length * 4 + c] / 8191) * leg
  return { times, quat, hips }
}

const toClip = (name: string, f: Frames) =>
  new THREE.AnimationClip(name, f.times[f.times.length - 1], [
    ...[...f.quat].map(([b, v]) => new THREE.QuaternionKeyframeTrack(`${b}.quaternion`, f.times, v)),
    new THREE.VectorKeyframeTrack('hips.position', f.times, f.hips),
  ])

const qa = new THREE.Quaternion()
const qb = new THREE.Quaternion()

/** Đứng cầm đồ: tay cầm giữ thế của `pose` (khung đầu), chỉ còn động nhẹ `keep` phần */
function carry(f: Frames, pose: THREE.AnimationClip, bones: string[], keep: number): Frames {
  const quat = new Map(f.quat)
  for (const b of bones) {
    const src = f.quat.get(b)
    const track = pose.tracks.find((t) => t.name === `${b}.quaternion`)
    if (!src || !track) continue
    qb.fromArray(track.values, 0)
    const v = new Float32Array(src.length)
    for (let i = 0; i < src.length; i += 4) qa.copy(qb).slerp(qb.clone().fromArray(src, i), keep).toArray(v, i)
    quat.set(b, v)
  }
  return { ...f, quat }
}

/**
 * Chạy khi mặc áo dài: sải chân ngắn lại (đùi không nâng ngang hông, vải mới che được).
 * Hông dời theo đúng độ lệch của bàn chân thấp nhất nên chân vẫn chạm đất như clip gốc.
 */
function shorten(f: Frames, shape: RigShape): Frames {
  const bones = shape.make()
  const find = (n: string) => bones.find((b) => b.name === n)!
  const legs = ['hips', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'].map(find)
  const feet = [find('footL'), find('footR')]
  const lowest = (quat: Map<string, Float32Array>, i: number) => {
    for (const b of legs) b.quaternion.fromArray(quat.get(b.name)!, i * 4)
    bones[0].updateMatrixWorld(true)
    return Math.min(...feet.map((b) => b.matrixWorld.elements[13]))
  }
  const quat = new Map(f.quat)
  for (const [b, keep] of [['thighL', 0.62], ['thighR', 0.62], ['shinL', 0.6], ['shinR', 0.6]] as const) {
    const v = new Float32Array(f.quat.get(b)!)
    for (let i = 0; i < v.length; i += 4) qa.identity().slerp(qb.fromArray(v, i), keep).toArray(v, i)
    quat.set(b, v)
  }
  const hips = new Float32Array(f.hips)
  for (let i = 0; i < f.times.length; i++) hips[i * 3 + 1] += lowest(f.quat, i) - lowest(quat, i)
  return { ...f, quat, hips }
}

type Vec3 = [number, number, number]
/**
 * Một cánh tay cầm đồ lúc di chuyển. flex: độ gập khuỷu trung bình; swing: phần giữ lại của nhịp vung tay thật (đồ nặng thì vung ít);
 * dir: hướng trục món đồ (lưỡi kiếm, thân gậy, thân cung) so với người; loose: phần để món đồ lắc theo cẳng tay; out: khuỷu dang thêm, turn: cẳng tay xoay ra ngoài (độ)
 */
type Arm = { flex: number; swing: number; dir: Vec3; loose: number; out?: number; turn?: number }
type Carry = { R: Arm; L?: Arm }
const SWORD_UP: Arm = { flex: 82, swing: 0.75, dir: [-0.12, 0.8, 0.6], loose: 0.35 }
const SWORD_LOW: Arm = { flex: 30, swing: 0.75, dir: [-0.1, -0.35, 1], loose: 0.4 }
/** Đi bộ (walk) thì tay buông gần thẳng; chạy (fast) thì gập khuỷu */
const CARRY: Record<string, { walk: Carry; fast: Carry }> = {
  sword: {
    // tay trái mang khiên: giữ khiên cách thân, vung ít
    walk: { R: SWORD_LOW, L: { flex: 72, swing: 0.4, dir: [0.1, 0.75, 0.6], loose: 0.3, out: 10, turn: 14 } },
    fast: { R: SWORD_UP, L: { flex: 96, swing: 0.35, dir: [0.1, 0.9, 0.35], loose: 0.2, out: 20, turn: 30 } },
  },
  dagger: {
    walk: { R: SWORD_LOW, L: { ...SWORD_LOW, dir: [0.1, -0.35, 1] } },
    fast: { R: SWORD_UP, L: { ...SWORD_UP, dir: [0.12, 0.8, 0.6] } },
  },
  staff: {
    walk: { R: { flex: 72, swing: 0.35, dir: [-0.05, 1, 0.12], loose: 0.1, out: 8, turn: 8 } },
    fast: { R: { flex: 70, swing: 0.45, dir: [-0.12, 0.93, 0.36], loose: 0.12, out: 16, turn: 16 } },
  },
  bow: {
    walk: { R: { flex: 25, swing: 0.7, dir: [0.22, 0.1, 1], loose: 0.2, out: 9, turn: 8 } },
    fast: { R: { flex: 62, swing: 0.7, dir: [0.22, 0.3, 1], loose: 0.3, out: 9, turn: 12 } },
  },
  pick: {
    walk: { R: { flex: 30, swing: 0.6, dir: [0, 0.1, 1], loose: 0.4 } },
    fast: { R: { flex: 70, swing: 0.6, dir: [-0.1, 0.7, 0.7], loose: 0.3 } },
  },
}
const DEG = Math.PI / 180
/** Cổ tay người bẻ được khoảng này */
const WRIST = 65 * DEG
const AXIS_X = new THREE.Vector3(1, 0, 0)
const AXIS_Y = new THREE.Vector3(0, 1, 0)
const AXIS_Z = new THREE.Vector3(0, 0, 1)

/** Tay vẫn vung theo người thật quanh tư thế cầm đồ; cổ tay tự bù để món đồ không quật lung tung */
function armed(f: Frames, c: Carry): Frames {
  const quat = new Map(f.quat)
  const n = f.times.length
  const read = (b: string, i: number) => new THREE.Quaternion().fromArray(quat.get(b)!, i * 4)
  const mean = (b: string) => {
    const m = read(b, 0)
    for (let i = 1; i < n; i++) m.slerp(read(b, i), 1 / (i + 1))
    return m
  }
  for (const s of ['L', 'R'] as const) {
    const arm = c[s]
    if (!arm) continue
    const [upper, fore, hand] = [`upperArm${s}`, `foreArm${s}`, `hand${s}`]
    const um = mean(upper)
    const fm = mean(fore)
    const about = (m: THREE.Quaternion, q: THREE.Quaternion) => qa.identity().slerp(qb.copy(m).invert().multiply(q), arm.swing)
    const bent = new THREE.Quaternion().setFromAxisAngle(AXIS_X, -arm.flex * DEG)
    const open = new THREE.Quaternion().setFromAxisAngle(AXIS_Z, (s === 'L' ? 1 : -1) * (arm.out ?? 0) * DEG)
    // trục dọc cánh tay: xoay ngoài làm cẳng tay hướng ra trước thay vì chéo qua bụng
    const turn = new THREE.Quaternion().setFromAxisAngle(AXIS_Y, (s === 'L' ? 1 : -1) * (arm.turn ?? 0) * DEG)
    const u = new Float32Array(n * 4)
    const e = new Float32Array(n * 4)
    const h = new Float32Array(n * 4)
    const dir = new THREE.Vector3(...arm.dir).normalize()
    for (let i = 0; i < n; i++) {
      const up = open.clone().multiply(um).multiply(about(um, read(upper, i))).multiply(turn)
      const el = bent.clone().multiply(about(fm, read(fore, i)))
      up.toArray(u, i * 4)
      el.toArray(e, i * 4)
      const chain = read('hips', i).multiply(read('spine', i)).multiply(read('chest', i)).multiply(read(`shoulder${s}`, i)).multiply(up).multiply(el)
      const aim = AXIS_Z.clone().applyQuaternion(chain).multiplyScalar(arm.loose).addScaledVector(dir, 1 - arm.loose).normalize()
      const wrist = new THREE.Quaternion().setFromUnitVectors(AXIS_Z, aim.applyQuaternion(chain.invert()))
      const bend = 2 * Math.acos(Math.min(1, Math.abs(wrist.w)))
      if (bend > WRIST) wrist.copy(new THREE.Quaternion().slerp(wrist, WRIST / bend))
      wrist.toArray(h, i * 4)
    }
    quat.set(upper, u).set(fore, e).set(hand, h)
  }
  return { ...f, quat }
}

const ARM_R = ['upperArmR', 'foreArmR', 'handR']
const ARM_L = ['upperArmL', 'foreArmL', 'handL']

export function heroClips(m: HeroMoves, shape: RigShape, leg: number, kind: { robe: boolean }): Map<string, THREE.AnimationClip> {
  const out = new Map(rigClips(shape))
  const put = (name: string, f: Frames) => out.set(name, toClip(name, f))
  const get = (name: string) => unpack(m, name, shape, leg)
  for (const n of ['idle', 'idle_sword', 'roll', 'attack', 'attack_sword', 'hit', 'death', 'interact', 'mine']) put(n, get(n))
  // gậy, cung, cúp, khiên: thân và chân lấy dáng đứng thật, cánh tay cầm đồ lấy từ thế tự viết
  const idle = get('idle')
  const own = rigClips(shape)
  put('idle_staff', carry(idle, own.get('idle_staff')!, ARM_R, 0.15))
  // niệm phép bằng tay trái, tay phải giữ gậy / sách dựng đứng
  put('attack_staff', carry(get('attack_staff'), own.get('idle_staff')!, ARM_R, 0.15))
  put('idle_bow', carry(idle, own.get('idle_bow')!, ARM_R, 0.3))
  put('idle_pick', carry(idle, own.get('idle_pick')!, ARM_R, 0.3))
  put('idle_guard', carry(get('idle_sword'), own.get('idle_guard')!, ARM_L, 0))
  for (const g of ['walk', 'jog', 'run'] as const) {
    const f = kind.robe && g !== 'walk' ? shorten(get(g), shape) : get(g === 'walk' ? 'stroll' : g)
    const pace = g === 'walk' ? 'walk' : 'fast'
    put(g, f)
    for (const style of Object.keys(CARRY)) put(`${g}_${style}`, armed(f, CARRY[style][pace]))
    // giơ khiên: tay trái giữ nguyên thế đỡ
    put(`${g}_guard`, carry(armed(f, { R: CARRY.sword[pace].R }), own.get('idle_guard')!, ARM_L, 0))
  }
  return out
}
