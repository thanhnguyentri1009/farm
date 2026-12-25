import * as THREE from 'three'

/*
 * Bộ xương nhân vật tự dựng. Toạ độ tư thế gốc tính bằng mét (chân chạm y = 0), mặt nhìn +z,
 * tay phải ở phía −x. Mọi xương có góc xoay gốc = 0 (trừ handslot) nên animation viết thẳng bằng góc Euler theo trục thế giới.
 * Tên xương không có dấu chấm: PropertyBinding của three coi dấu chấm là phân cách thuộc tính.
 */

export type Side = 'L' | 'R'
export type BoneName =
  | 'root' | 'hips' | 'spine' | 'chest' | 'neck' | 'head' | 'cape' | 'cape2' | 'cape3'
  | `shoulder${Side}` | `upperArm${Side}` | `foreArm${Side}` | `hand${Side}` | `handslot${Side}`
  | `thigh${Side}` | `shin${Side}` | `foot${Side}` | `toe${Side}`

type BoneSpec = { name: BoneName; parent: BoneName | null; at: [number, number, number]; rot?: [number, number, number] }

/** Vị trí khớp ở tư thế gốc (phía trái +x; phía phải lấy đối xứng) */
export const JOINT = {
  hips: [0, 0.98, 0],
  spine: [0, 1.08, 0],
  chest: [0, 1.24, -0.005],
  neck: [0, 1.44, -0.01],
  head: [0, 1.5, 0],
  cape: [0, 1.4, -0.13],
  cape2: [0, 1.08, -0.165],
  cape3: [0, 0.8, -0.19],
  shoulder: [0.05, 1.4, -0.01],
  upperArm: [0.175, 1.385, -0.01],
  foreArm: [0.205, 1.115, -0.025],
  hand: [0.22, 0.875, 0.005],
  handslot: [0.222, 0.805, 0.025],
  thigh: [0.092, 0.95, 0],
  shin: [0.098, 0.52, 0.01],
  foot: [0.1, 0.09, -0.015],
  toe: [0.1, 0.022, 0.11],
} as const satisfies Record<string, readonly [number, number, number]>

export const side = (p: readonly [number, number, number], s: Side): [number, number, number] => [s === 'L' ? p[0] : -p[0], p[1], p[2]]

/*
 * Tỉ lệ chibi: dựng hình ở tỉ lệ người thường (JOINT, body.ts…) rồi nắn lại một lần ở cuối:
 * chân ngắn đi, thân ngắn một chút, đầu (cả tóc, mặt, mũ) phóng to quanh gáy.
 * Khớp xương nắn bằng cùng phép nên da và xương luôn khớp nhau.
 */
export const CHIBI = { legs: 0.8, torso: 0.88, head: 1.28 }
const HIP_Y = 0.98
const NECK: readonly [number, number, number] = [0, 1.44, -0.01]

/** Độ cao mới của một điểm thuộc thân (không phải đầu) */
const bodyY = (y: number) =>
  y <= HIP_Y ? y * CHIBI.legs : HIP_Y * CHIBI.legs + (y - HIP_Y) * CHIBI.torso
const NECK_Y = bodyY(NECK[1])

/** Hệ số co dọc tại độ cao y (để sửa pháp tuyến) */
export const bodyScaleY = (y: number) => (y <= HIP_Y ? CHIBI.legs : CHIBI.torso)

/** Nắn một điểm; `head` = mức thuộc về đầu 0..1 (trọng số da của xương head) */
export function chibi(p: readonly [number, number, number], head = 0): [number, number, number] {
  const by = bodyY(p[1])
  if (head <= 0) return [p[0], by, p[2]]
  const H = CHIBI.head
  const hx = NECK[0] + (p[0] - NECK[0]) * H
  const hy = NECK_Y + (p[1] - NECK[1]) * H
  const hz = NECK[2] + (p[2] - NECK[2]) * H
  return [p[0] + (hx - p[0]) * head, by + (hy - by) * head, p[2] + (hz - p[2]) * head]
}

/** Vị trí khớp sau khi nắn chibi (xương thật dùng cái này) */
export const RIG_JOINT = Object.fromEntries(
  Object.entries(JOINT).map(([k, v]) => [k, chibi(v, k === 'head' ? 1 : 0)]),
) as Record<keyof typeof JOINT, [number, number, number]>

function specs(): BoneSpec[] {
  const out: BoneSpec[] = [
    { name: 'root', parent: null, at: [0, 0, 0] },
    { name: 'hips', parent: 'root', at: [...RIG_JOINT.hips] },
    { name: 'spine', parent: 'hips', at: [...RIG_JOINT.spine] },
    { name: 'chest', parent: 'spine', at: [...RIG_JOINT.chest] },
    { name: 'neck', parent: 'chest', at: [...RIG_JOINT.neck] },
    { name: 'head', parent: 'neck', at: [...RIG_JOINT.head] },
    { name: 'cape', parent: 'chest', at: [...RIG_JOINT.cape] },
    { name: 'cape2', parent: 'cape', at: [...RIG_JOINT.cape2] },
    { name: 'cape3', parent: 'cape2', at: [...RIG_JOINT.cape3] },
  ]
  for (const s of ['L', 'R'] as const) {
    out.push(
      { name: `shoulder${s}`, parent: 'chest', at: side(RIG_JOINT.shoulder, s) },
      { name: `upperArm${s}`, parent: `shoulder${s}`, at: side(RIG_JOINT.upperArm, s) },
      { name: `foreArm${s}`, parent: `upperArm${s}`, at: side(RIG_JOINT.foreArm, s) },
      { name: `hand${s}`, parent: `foreArm${s}`, at: side(RIG_JOINT.hand, s) },
      // chỗ cầm đồ: trục dài của món (+Y) chĩa ra trước (+z) khi tay buông thẳng, giống quy ước của đồ cầm tay cũ
      { name: `handslot${s}`, parent: `hand${s}`, at: side(RIG_JOINT.handslot, s), rot: [Math.PI / 2, 0, 0] },
      { name: `thigh${s}`, parent: 'hips', at: side(RIG_JOINT.thigh, s) },
      { name: `shin${s}`, parent: `thigh${s}`, at: side(RIG_JOINT.shin, s) },
      { name: `foot${s}`, parent: `shin${s}`, at: side(RIG_JOINT.foot, s) },
      { name: `toe${s}`, parent: `foot${s}`, at: side(RIG_JOINT.toe, s) },
    )
  }
  return out
}

export const BONE_SPECS = specs()
export const BONE_INDEX = Object.fromEntries(BONE_SPECS.map((b, i) => [b.name, i])) as Record<BoneName, number>
export const BONE_NAMES = BONE_SPECS.map((b) => b.name)

/** Tạo một bộ xương mới ở tư thế gốc (mỗi nhân vật một bộ; geometry dùng chung) */
export function makeBones(): THREE.Bone[] {
  const bones = BONE_SPECS.map((s) => {
    const b = new THREE.Bone()
    b.name = s.name
    return b
  })
  BONE_SPECS.forEach((s, i) => {
    const b = bones[i]
    const parentAt = s.parent ? BONE_SPECS[BONE_INDEX[s.parent]].at : [0, 0, 0]
    b.position.set(s.at[0] - parentAt[0], s.at[1] - parentAt[1], s.at[2] - parentAt[2])
    if (s.rot) b.rotation.set(...s.rot)
    if (s.parent) bones[BONE_INDEX[s.parent]].add(b)
  })
  return bones
}
