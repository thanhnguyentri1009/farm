import * as THREE from 'three'
import { BONE_INDEX, JOINT, RIG_JOINT, chibi, makeBones, type BoneName } from './skeleton'

/*
 * Animation tự viết: mỗi clip là một hàm thời gian → tư thế (góc Euler độ cho từng xương + độ dời hông),
 * lấy mẫu 30 khung / giây thành QuaternionKeyframeTrack. Xương có góc gốc = 0 nên góc ở đây là góc theo trục thế giới:
 *  - x: tay / chân (chĩa xuống) dương = vung ra SAU; thân / đầu dương = cúi tới trước
 *  - y: dương = xoay sang TRÁI nhân vật
 *  - z: tay trái dương = dang ra ngoài; tay phải âm = dang ra ngoài
 * Chu kỳ đi / chạy khớp CLIP_SPEED (2.2 / 5 m/s) để chân không trượt. Áo choàng không có khoá: capeSim.ts mô phỏng vật lý.
 */

export type Euler3 = [number, number, number]
export type Pose = Partial<Record<BoneName, Euler3>> & { hipsPos?: Euler3 }

/** Vóc người mà clip được viết cho: mỗi vóc có bộ clip riêng vì vị trí hông và điểm IK của tay khác nhau */
export type RigShape = { hips: readonly number[]; shoulderY: number; make: () => THREE.Bone[] }
const CHIBI_SHAPE: RigShape = { hips: RIG_JOINT.hips, shoulderY: RIG_JOINT.upperArm[1], make: makeBones }
/** Vóc đang dựng (chỉ đổi bên trong `rigClips`, chạy đồng bộ) */
let shape = CHIBI_SHAPE
let ikBones = makeBones()
/** Điểm IK viết theo tỉ lệ gốc → vóc đang dựng (`head` = mức gắn với đầu, chỉ vóc chibi cần) */
const place = (p: Euler3, head = 0): Euler3 => {
  if (shape === CHIBI_SHAPE) return chibi(p, head)
  const k = shape.shoulderY / JOINT.upperArm[1]
  return [p[0] * k, p[1] * k, p[2] * k]
}

const FPS = 30
const D = Math.PI / 180

/** Tay / chân trái → phải: đảo y, z */
const mir = (e: Euler3): Euler3 => [e[0], -e[1], -e[2]]

/** Lật gương cả tư thế qua mặt phẳng giữa người: đổi xương trái ↔ phải, đảo góc quay quanh Y / Z */
function mirrorPose(p: Pose): Pose {
  const out: Pose = {}
  for (const [k, e] of Object.entries(p) as [keyof Pose, Euler3][]) {
    if (k === 'hipsPos') out.hipsPos = [-e[0], e[1], e[2]]
    else out[(k.endsWith('L') ? `${k.slice(0, -1)}R` : k.endsWith('R') ? `${k.slice(0, -1)}L` : k) as BoneName] = mir(e)
  }
  return out
}

/** Gộp tư thế (cộng góc) */
function add(...ps: Pose[]): Pose {
  const out: Pose = {}
  for (const p of ps)
    for (const [k, v] of Object.entries(p) as [keyof Pose, Euler3][]) {
      const o = out[k] ?? [0, 0, 0]
      out[k] = [o[0] + v[0], o[1] + v[1], o[2] + v[2]]
    }
  return out
}

/** Nội suy Catmull-Rom qua các khoá (mượt hơn tuyến tính, không cần chỉnh tay đường cong) */
function keyed(list: [number, Pose][], loop = false): (t: number) => Pose {
  const keys = new Set<keyof Pose>()
  for (const [, p] of list) for (const k of Object.keys(p)) keys.add(k as keyof Pose)
  const get = (i: number, k: keyof Pose): Euler3 => {
    const n = list.length
    const j = loop ? (i + n) % n : Math.min(n - 1, Math.max(0, i))
    return list[j][1][k] ?? [0, 0, 0]
  }
  return (t) => {
    let i = 0
    while (i < list.length - 2 && t > list[i + 1][0]) i++
    const t0 = list[i][0]
    const t1 = list[i + 1][0]
    const u = Math.min(1, Math.max(0, (t - t0) / (t1 - t0 || 1)))
    const out: Pose = {}
    for (const k of keys) {
      const p0 = get(i - 1, k)
      const p1 = get(i, k)
      const p2 = get(i + 1, k)
      const p3 = get(i + 2, k)
      const v: Euler3 = [0, 0, 0]
      for (let c = 0; c < 3; c++) {
        const a = p1[c]
        const b = p2[c]
        const m0 = (b - p0[c]) * 0.5
        const m1 = (p3[c] - a) * 0.5
        const u2 = u * u
        const u3 = u2 * u
        v[c] = (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * b + (u3 - u2) * m1
      }
      out[k] = v
    }
    return out
  }
}

const qa = new THREE.Quaternion()
const ea = new THREE.Euler()

/** Lấy mẫu hàm tư thế thành clip */
export function makeClip(name: string, duration: number, f: (t: number) => Pose): THREE.AnimationClip {
  const n = Math.max(2, Math.round(duration * FPS) + 1)
  const times: number[] = []
  const frames: Pose[] = []
  const bones = new Set<BoneName>()
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * duration
    times.push(t)
    const p = f(t)
    frames.push(p)
    for (const k of Object.keys(p)) if (k !== 'hipsPos') bones.add(k as BoneName)
  }
  const tracks: THREE.KeyframeTrack[] = []
  for (const b of bones) {
    const v: number[] = []
    for (const p of frames) {
      const e = p[b] ?? [0, 0, 0]
      ea.set(e[0] * D, e[1] * D, e[2] * D, 'YXZ')
      qa.setFromEuler(ea)
      v.push(qa.x, qa.y, qa.z, qa.w)
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${b}.quaternion`, times, v))
  }
  if (frames.some((p) => p.hipsPos)) {
    const v: number[] = []
    for (const p of frames) {
      const o = p.hipsPos ?? [0, 0, 0]
      v.push(shape.hips[0] + o[0], shape.hips[1] + o[1], shape.hips[2] + o[2])
    }
    tracks.push(new THREE.VectorKeyframeTrack('hips.position', times, v))
  }
  return new THREE.AnimationClip(name, duration, tracks)
}

// ─── IK hai đốt cho tay: tư thế cần tay chạm đúng chỗ (kéo cung, cầm gậy) thì giải thay vì đoán góc ───

const vS = new THREE.Vector3()
const vE = new THREE.Vector3()
const vW = new THREE.Vector3()
const vT = new THREE.Vector3()
const qP = new THREE.Quaternion()
const qL = new THREE.Quaternion()
const eOut = new THREE.Euler()

/** Đặt thân theo tư thế (chỉ hông / sống / ngực / vai) rồi cập nhật ma trận */
function poseTorso(p: Pose) {
  for (const b of ikBones) b.quaternion.identity()
  ikBones[BONE_INDEX.hips].position.set(shape.hips[0], shape.hips[1], shape.hips[2])
  if (p.hipsPos) ikBones[BONE_INDEX.hips].position.add(new THREE.Vector3(...p.hipsPos))
  for (const k of ['hips', 'spine', 'chest', 'shoulderL', 'shoulderR'] as const) {
    const e = p[k]
    if (e) ikBones[BONE_INDEX[k]].quaternion.setFromEuler(new THREE.Euler(e[0] * D, e[1] * D, e[2] * D, 'YXZ'))
  }
  ikBones[0].updateMatrixWorld(true)
}

const toEuler = (q: THREE.Quaternion): Euler3 => {
  eOut.setFromQuaternion(q, 'YXZ')
  return [eOut.x / D, eOut.y / D, eOut.z / D]
}

/**
 * Góc vai + khuỷu để cổ tay tới `target` (toạ độ nhân vật) khi thân ở tư thế `torso`; `pole` = hướng khuỷu chĩa ra.
 * Trả về phần tư thế của tay đó (cộng được với tư thế thân)
 */
function reach(torso: Pose, side: 'L' | 'R', target: Euler3, pole: Euler3, handUp?: Euler3): Pose {
  poseTorso(torso)
  const up = ikBones[BONE_INDEX[`upperArm${side}`]]
  const fo = ikBones[BONE_INDEX[`foreArm${side}`]]
  const ha = ikBones[BONE_INDEX[`hand${side}`]]
  up.getWorldPosition(vS)
  const a = fo.position.length()
  const b = ha.position.length()
  vT.set(...target)
  const n = vT.clone().sub(vS)
  const d = Math.min(a + b - 1e-3, Math.max(Math.abs(a - b) + 1e-3, n.length()))
  n.normalize()
  const x = (a * a - b * b + d * d) / (2 * d)
  const h = Math.sqrt(Math.max(0, a * a - x * x))
  const pl = new THREE.Vector3(...pole)
  const m = pl.sub(n.clone().multiplyScalar(pl.dot(n))).normalize()
  vE.copy(vS).addScaledVector(n, x).addScaledVector(m, h)
  // vai: quay hướng gốc (vai → khuỷu) sang hướng cần, tính trong khung của xương cha
  up.parent!.getWorldQuaternion(qP)
  const want = vE.clone().sub(vS).normalize().applyQuaternion(qP.clone().invert())
  qL.setFromUnitVectors(fo.position.clone().normalize(), want)
  up.quaternion.copy(qL)
  up.updateMatrixWorld(true)
  const upperE = toEuler(qL)
  // khuỷu
  fo.getWorldPosition(vE)
  up.getWorldQuaternion(qP)
  vW.copy(vT).sub(vE).normalize().applyQuaternion(qP.invert())
  qL.setFromUnitVectors(ha.position.clone().normalize(), vW)
  const out: Pose = { [`upperArm${side}`]: upperE, [`foreArm${side}`]: toEuler(qL) }
  if (handUp) {
    // cổ tay: xoay để trục dài của món cầm (+Y của handslot, = +Z của bàn tay) chĩa theo handUp (vd cung dựng đứng)
    fo.quaternion.copy(qL)
    fo.updateMatrixWorld(true)
    fo.getWorldQuaternion(qP)
    const want = new THREE.Vector3(...handUp).normalize().applyQuaternion(qP.invert())
    out[`hand${side}`] = toEuler(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), want))
  }
  return out
}

// ─── tư thế nền ───

/** Đứng thả lỏng: tay hơi dang, khuỷu hơi gập */
const REST: Pose = {
  upperArmL: [2, 0, 7],
  upperArmR: mir([2, 0, 7]),
  foreArmL: [-12, 0, 0],
  foreArmR: [-12, 0, 0],
  handL: [0, 0, -4],
  handR: mir([0, 0, -4]),
  thighL: [0, 0, 1.5],
  thighR: mir([0, 0, 1.5]),
}

/** Điểm IK tay cầm khiên (toạ độ tỉ lệ gốc), hướng khuỷu, hướng trục khiên, xoay cổ tay thêm */
const GUARD_IK = { at: [0.14, 1.22, 0.34] as Euler3, pole: [1, -0.8, -0.2] as Euler3, up: [1, 0, 0] as Euler3, twist: -90 }

/** Thêm vào tư thế nền theo vũ khí đang cầm */
const STYLE: Record<string, Pose> = {
  sword: { upperArmR: [-8, 0, -6], foreArmR: [-24, 0, 0], handR: [42, 0, 0], upperArmL: [-14, 0, 8], foreArmL: [-48, -10, 0] },
  staff: { upperArmR: [-8, 0, -12], foreArmR: [-74, -6, 0], handR: [0, 0, -10] },
  // cung cầm tay phải (tay trái kéo dây)
  bow: { foreArmR: [-14, 0, 0] },
  pick: { foreArmR: [-30, 0, 0] },
}

/** Giơ khiên đỡ đòn (Hộ vệ): tay phải giữ chùy thủ thế như kiếm, tay trái đưa khiên chắn trước ngực (IK, giải lại theo từng vóc) */
const guardPose = (): Pose => ({ upperArmR: [-8, 0, -6], foreArmR: [-24, 0, 0], handR: [42, 0, 0], ...shieldArm() })

/** Tay trái cầm khiên chắn trước ngực: giải IK, trả về độ lệch so với REST (STYLE cộng vào REST) */
function shieldArm(): Pose {
  const arm = reach({}, 'L', place([GUARD_IK.at[0], GUARD_IK.at[1], GUARD_IK.at[2]]), GUARD_IK.pole, GUARD_IK.up)
  const out: Pose = {}
  for (const [k, e] of Object.entries(arm) as [BoneName, Euler3][]) {
    const r = REST[k] ?? [0, 0, 0]
    out[k] = [e[0] - r[0], e[1] - r[1], e[2] - r[2]]
  }
  // xoay quanh trục khiên (trục Z của bàn tay) cho mặt khiên hướng ra trước
  if (GUARD_IK.twist) out.handL = [out.handL?.[0] ?? 0, out.handL?.[1] ?? 0, (out.handL?.[2] ?? 0) + GUARD_IK.twist]
  return out
}

export const STYLE_FALLBACK: Record<string, string> = { guard: 'sword', dagger: 'sword' }

// ─── vòng lặp di chuyển ───

function idle(style?: string) {
  const T = 3.2
  const base = add(REST, style ? STYLE[style] ?? {} : {})
  return makeClip(style ? `idle_${style}` : 'idle', T, (t) => {
    const s = Math.sin((2 * Math.PI * t) / T)
    const c = Math.cos((2 * Math.PI * t) / T)
    return add(base, {
      chest: [-1.6 * s, 0, 0],
      spine: [0.6 * s, 0, 0],
      neck: [0.8 * s, 0, 0],
      head: [0, 3 * c, 0],
      hips: [0, 0, 1.6 * c],
      thighL: [0, 0, -1.6 * c],
      thighR: [0, 0, -1.6 * c],
      upperArmL: [0, 0, 1.2 * s],
      upperArmR: [0, 0, -1.2 * s],
      hipsPos: [0, -0.008 + 0.004 * s, 0],
    })
  })
}

/** Một chân trong chu kỳ đi / chạy; φ: pha của chân đó (sin φ > 0 = đang ở phía trước) */
function leg(phi: number, swing: number, knee: number, bias: number) {
  const thigh = -swing * Math.sin(phi) + bias
  const swingPhase = Math.max(0, Math.cos(phi)) // chân đang đưa lên trước: gối gập nhiều nhất giữa pha
  const shin = 6 + knee * swingPhase ** 1.4 + 8 * Math.max(0, -Math.sin(phi)) * (1 - swingPhase)
  const toeOff = Math.max(0, Math.sin(phi - Math.PI * 1.25)) // vừa đạp đi: mũi chân duỗi
  const foot = -(thigh + shin) * 0.85 + 22 * toeOff + 10 * swingPhase
  return { thigh, shin, foot }
}

/** Đi / chạy khi cầm vũ khí: tay cầm giữ tư thế thủ (vung nhẹ), tay kia vung bình thường */
function holdArms(p: Pose, style: string | undefined, k: number): Pose {
  if (!style) return p
  const st = STYLE[style] ?? {}
  const out: Pose = { ...p }
  for (const [bone, e] of Object.entries(st) as [BoneName, Euler3][]) {
    const swing = p[bone] ?? [0, 0, 0]
    const rest = REST[bone] ?? [0, 0, 0]
    out[bone] = [rest[0] + e[0] + (swing[0] - rest[0]) * k, rest[1] + e[1], rest[2] + e[2]]
  }
  return out
}

function walk(style?: string) {
  const T = 0.68
  return makeClip(style ? `walk_${style}` : 'walk', T, (t) => {
    const phi = (2 * Math.PI * t) / T
    const L = leg(phi, 24, 42, 0)
    const R = leg(phi + Math.PI, 24, 42, 0)
    const s = Math.sin(phi)
    return holdArms(add(REST, {
      thighL: [L.thigh, 0, 0],
      shinL: [L.shin, 0, 0],
      footL: [L.foot, 0, 0],
      thighR: [R.thigh, 0, 0],
      shinR: [R.shin, 0, 0],
      footR: [R.foot, 0, 0],
      hips: [2, -5 * s, 0],
      spine: [2, 0, 0],
      chest: [0, 7 * s, 0],
      head: [-2, -2 * s, 0],
      upperArmL: [18 * s, 0, 2],
      upperArmR: [-18 * s, 0, -2],
      foreArmL: [-10 - 14 * Math.max(0, -s), 0, 0],
      foreArmR: [-10 - 14 * Math.max(0, s), 0, 0],
      hipsPos: [0, -0.012 - 0.05 * s * s, 0],
    }), style, 0.2)
  })
}

function run(style?: string) {
  const T = 0.6
  return makeClip(style ? `run_${style}` : 'run', T, (t) => {
    const phi = (2 * Math.PI * t) / T
    const L = leg(phi, 40, 88, -8)
    const R = leg(phi + Math.PI, 40, 88, -8)
    const s = Math.sin(phi)
    return holdArms(add({
      thighL: [L.thigh, 0, 1],
      shinL: [L.shin, 0, 0],
      footL: [L.foot, 0, 0],
      thighR: [R.thigh, 0, -1],
      shinR: [R.shin, 0, 0],
      footR: [R.foot, 0, 0],
      hips: [4, -8 * s, 0],
      spine: [9, 0, 0],
      chest: [4, 11 * s, 0],
      neck: [-4, 0, 0],
      head: [-8, -4 * s, 0],
      upperArmL: [42 * s, 0, 10],
      upperArmR: [-42 * s, 0, -10],
      foreArmL: [-78 - 12 * Math.max(0, -s), 0, 0],
      foreArmR: [-78 - 12 * Math.max(0, s), 0, 0],
      handL: [0, 0, -8],
      handR: [0, 0, 8],
      hipsPos: [0, -0.075 + 0.04 * Math.cos(2 * phi), 0],
    }), style, 0.15)
  })
}

// ─── động tác một lần ───

function roll() {
  const tuck: Pose = { spine: [30, 0, 0], chest: [25, 0, 0], head: [25, 0, 0], thighL: [-95, 0, 6], thighR: [-95, 0, -6], shinL: [115, 0, 0], shinR: [115, 0, 0], footL: [-20, 0, 0], footR: [-20, 0, 0], upperArmL: [-55, 0, 12], upperArmR: [-55, 0, -12], foreArmL: [-100, 0, 0], foreArmR: [-100, 0, 0] }
  return makeClip('roll', 0.55, keyed([
    [0, add(REST, {})],
    [0.08, add(tuck, { hips: [20, 0, 0], hipsPos: [0, -0.3, 0.05] })],
    [0.2, add(tuck, { hips: [140, 0, 0], hipsPos: [0, -0.52, 0.1] })],
    [0.32, add(tuck, { hips: [250, 0, 0], hipsPos: [0, -0.5, 0.1] })],
    [0.44, add(tuck, { hips: [345, 0, 0], hipsPos: [0, -0.25, 0.05] })],
    [0.55, add(REST, { hips: [360, 0, 0] })],
  ]))
}

function attackSword() {
  const base = add(REST, STYLE.sword)
  return makeClip('attack_sword', 0.5, keyed([
    [0, base],
    [0.14, add(base, { chest: [-6, -32, 0], spine: [0, -14, 0], upperArmR: [-15, 0, -88], foreArmR: [-50, 0, 0], handR: [18, 0, 0], upperArmL: [-20, 0, 10], hipsPos: [0, -0.02, 0] })],
    [0.28, add(base, { chest: [10, 36, 0], spine: [6, 16, 0], upperArmR: [-62, 0, -10], foreArmR: [22, 0, 0], handR: [-30, 0, 0], upperArmL: [10, 0, 14], thighL: [-24, 0, 0], shinL: [26, 0, 0], footL: [-4, 0, 0], thighR: [16, 0, 0], shinR: [8, 0, 0], hipsPos: [0, -0.05, 0.03] })],
    [0.5, base],
  ]))
}

/**
 * Bắn cung: xoay người cho vai trái hướng mục tiêu (+z), tay trái duỗi cầm cung, tay phải với lấy dây
 * rồi kéo về sát má (neo), giữ một nhịp, buông: tay phải bật ra sau. Vị trí tay giải bằng IK.
 * Cửa sổ "đang kéo dây" (hiện mũi tên, dây cong) = BOW_DRAW giây trong clip.
 */
export const BOW_DRAW = { from: 0.1, release: 0.42, hold: 0.32 }
function attackBow() {
  const base = add(REST, STYLE.bow)
  const torso: Pose = { hips: [0, -18, 0], spine: [0, -12, 0], chest: [-4, -22, 0] }
  // các điểm IK viết theo tỉ lệ gốc rồi nắn theo vóc người như xương
  const bowHand: Euler3 = place([0.13, 1.4, 0.6])
  // cung dựng đứng, hơi nghiêng đầu cung về phía ngoài như cung thủ thật
  const left = reach(torso, 'L', bowHand, [0.4, -1, 0], [0.12, 1, 0])
  const head: Pose = { neck: [0, 22, 0], head: [-2, 26, -4] }
  const legs: Pose = { thighL: [-6, 0, 4], thighR: [6, 0, -6], footL: [6, 0, 0] }
  const nock = add(REST, torso, head, legs, left, reach(torso, 'R', place([0.1, 1.38, 0.38]), [-0.6, -0.6, -0.3]))
  const anchor = add(REST, torso, head, legs, left, reach(torso, 'R', place([-0.035, 1.47, 0.04], 1), [-1, 0.15, -0.5]), { handR: [0, 0, 10] })
  const loose = add(REST, torso, head, legs, left, reach(torso, 'R', place([-0.2, 1.5, -0.1], 1), [-1, 0.3, -0.3]), { handR: [0, 0, -15] })
  // tư thế viết cho cung tay trái rồi lật gương: cung ở tay phải, tay trái kéo dây
  const M = mirrorPose
  return makeClip('attack_bow', 0.62, keyed([
    [0, base],
    [BOW_DRAW.from, M(nock)],
    [0.3, M(anchor)],
    [BOW_DRAW.release, M(add(anchor, { chest: [0, -1, 0] }))],
    [0.48, M(loose)],
    [0.62, base],
  ]))
}

function attackStaff() {
  const base = add(REST, STYLE.staff)
  return makeClip('attack_staff', 0.6, keyed([
    [0, base],
    [0.2, add(REST, { chest: [-10, -8, 0], upperArmR: [-150, 0, -10], foreArmR: [-20, 0, 0], upperArmL: [-40, 0, 20], foreArmL: [-30, 0, 0], hipsPos: [0, 0.01, 0] })],
    [0.36, add(REST, { chest: [12, 8, 0], spine: [6, 0, 0], upperArmR: [-82, 0, -6], foreArmR: [-4, 0, 0], upperArmL: [-70, 0, 12], foreArmL: [-10, 0, 0], thighL: [-18, 0, 0], shinL: [22, 0, 0], thighR: [12, 0, 0], hipsPos: [0, -0.04, 0.03] })],
    [0.6, base],
  ]))
}

function attackFist() {
  return makeClip('attack', 0.4, keyed([
    [0, REST],
    [0.1, add(REST, { chest: [0, -22, 0], upperArmR: [-40, 0, -14], foreArmR: [-115, 0, 0], upperArmL: [-40, 0, 10], foreArmL: [-110, 0, 0] })],
    [0.2, add(REST, { chest: [6, 24, 0], spine: [0, 8, 0], upperArmR: [-88, 0, -4], foreArmR: [-6, 0, 0], upperArmL: [-30, 0, 10], foreArmL: [-115, 0, 0], thighL: [-12, 0, 0], shinL: [14, 0, 0], hipsPos: [0, -0.02, 0.02] })],
    [0.4, REST],
  ]))
}

/** Bổ cúp: giơ qua đầu rồi bổ xuống, cúi người */
function pickSwing(name: string, T: number) {
  const base = add(REST, STYLE.pick)
  return makeClip(name, T, keyed([
    [0, base],
    [T * 0.42, add(REST, { chest: [-12, -6, 0], upperArmR: [-160, 0, -8], foreArmR: [-40, 0, 0], upperArmL: [-60, 0, 10], foreArmL: [-60, 0, 0], hipsPos: [0, 0.01, 0] })],
    [T * 0.66, add(REST, { chest: [26, 4, 0], spine: [12, 0, 0], head: [10, 0, 0], upperArmR: [-46, 0, -6], foreArmR: [-10, 0, 0], upperArmL: [-40, 0, 8], foreArmL: [-50, 0, 0], thighL: [-20, 0, 0], shinL: [30, 0, 0], thighR: [-10, 0, 0], shinR: [24, 0, 0], footL: [-10, 0, 0], footR: [-14, 0, 0], hipsPos: [0, -0.07, 0] })],
    [T, base],
  ]))
}

function hit() {
  return makeClip('hit', 0.36, keyed([
    [0, REST],
    [0.08, add(REST, { chest: [-16, 6, 0], spine: [-8, 0, 0], head: [-16, -8, 0], upperArmL: [-10, 0, 25], upperArmR: [-10, 0, -25], hipsPos: [0, -0.025, -0.03] })],
    [0.36, REST],
  ]))
}

function death() {
  const ground: Pose = { hips: [-88, 0, 0], spine: [-4, 0, 0], chest: [4, 0, 0], head: [-14, 18, 0], thighL: [-12, 0, 10], thighR: [-4, 0, -6], shinL: [14, 0, 0], shinR: [8, 0, 0], footL: [20, 0, 0], footR: [24, 0, 0], upperArmL: [-20, 0, 70], upperArmR: [-10, 0, -55], foreArmL: [-30, 0, 0], foreArmR: [-15, 0, 0], hipsPos: [0, 0.14 - shape.hips[1], -0.28] }
  return makeClip('death', 1.3, keyed([
    [0, REST],
    [0.22, add(REST, { chest: [-18, 10, 0], head: [-24, 0, 0], thighL: [-10, 0, 0], shinL: [24, 0, 0], shinR: [18, 0, 0], upperArmL: [-30, 0, 30], upperArmR: [-20, 0, -30], hipsPos: [0, -0.06, -0.04] })],
    [0.6, add({ hips: [-55, 0, 0], chest: [-12, 0, 0], head: [-20, 0, 0], thighL: [-50, 0, 6], thighR: [-30, 0, -6], shinL: [70, 0, 0], shinR: [50, 0, 0], upperArmL: [-60, 0, 60], upperArmR: [-50, 0, -50], foreArmL: [-40, 0, 0], foreArmR: [-40, 0, 0], hipsPos: [0, -0.48, -0.14] })],
    [0.9, ground],
    [1.0, add(ground, { hipsPos: [0, 0.02, 0] })],
    [1.3, ground],
  ]))
}

function interact() {
  return makeClip('interact', 0.8, keyed([
    [0, REST],
    [0.3, add(REST, { chest: [14, 0, 0], head: [14, 0, 0], upperArmR: [-68, 0, -4], foreArmR: [-18, 0, 0], handR: [-10, 0, 0] })],
    [0.55, add(REST, { chest: [14, 0, 0], head: [12, 0, 0], upperArmR: [-64, 0, -4], foreArmR: [-26, 0, 0], handR: [10, 0, 0] })],
    [0.8, REST],
  ]))
}

function cheer() {
  const up: Pose = { upperArmL: [-14, 0, 152], upperArmR: [-14, 0, -152], foreArmL: [-18, 0, 0], foreArmR: [-18, 0, 0], chest: [-8, 0, 0], head: [-14, 0, 0] }
  return makeClip('cheer', 1.0, keyed([
    [0, REST],
    [0.2, add(up, { thighL: [-14, 0, 0], thighR: [-14, 0, 0], shinL: [28, 0, 0], shinR: [28, 0, 0], hipsPos: [0, -0.06, 0] })],
    [0.38, add(up, { hipsPos: [0, 0.1, 0] })],
    [0.56, add(up, { thighL: [-10, 0, 0], thighR: [-10, 0, 0], shinL: [20, 0, 0], shinR: [20, 0, 0], hipsPos: [0, -0.04, 0] })],
    [0.78, add(up, { upperArmL: [0, 0, -12], upperArmR: [0, 0, 12] })],
    [1.0, REST],
  ]))
}

const sets = new Map<RigShape, Map<string, THREE.AnimationClip>>()

/** Mọi clip của một vóc người (tạo một lần, dùng chung mọi nhân vật cùng vóc) */
export function rigClips(of: RigShape = CHIBI_SHAPE): Map<string, THREE.AnimationClip> {
  let all = sets.get(of)
  if (all) return all
  shape = of
  ikBones = of.make()
  STYLE.guard = guardPose()
  const list = [
    idle(), idle('sword'), idle('staff'), idle('bow'), idle('pick'), idle('guard'),
    walk(), run(), roll(),
    ...(['sword', 'staff', 'bow', 'pick', 'guard'] as const).flatMap((st) => [walk(st), run(st)]),
    attackFist(), attackSword(), attackBow(), attackStaff(), pickSwing('attack_pick', 0.6), pickSwing('mine', 0.9),
    hit(), death(), interact(), cheer(),
  ]
  all = new Map(list.map((c) => [c.name, c]))
  // nhân vật tự dựng chỉ có đi và chạy
  all.set('jog', all.get('run')!)
  sets.set(of, all)
  shape = CHIBI_SHAPE
  return all
}
