import * as THREE from 'three'

/**
 * Trích dáng đi từ hoạt ảnh motion-capture (rig Mixamo) thành các góc khớp đơn giản
 * để điều khiển nhân vật chibi dựng bằng khối: đùi, gối, cánh tay, khuỷu, độ nghiêng / vặn thân, nhún hông.
 * Góc theo quy ước của ChibiFarmer (xoay quanh trục x, âm = đưa ra trước).
 */
export type GaitPose = {
  legL: number
  legR: number
  kneeL: number
  kneeR: number
  armL: number
  armR: number
  elbowL: number
  elbowR: number
  lean: number
  twist: number
  hipY: number // độ nhún so với tư thế chữ T, tính theo tỉ lệ chiều dài chân (×chiều cao hông)
}
export const GAIT_KEYS = ['legL', 'legR', 'kneeL', 'kneeR', 'armL', 'armR', 'elbowL', 'elbowR', 'lean', 'twist', 'hipY'] as const

export type Gait = { duration: number; frames: GaitPose[] }

const SAMPLES = 48

export function extractGaits(root: THREE.Object3D, clips: THREE.AnimationClip[], restName = 'TPose') {
  const bone = (n: string) => root.getObjectByName(`mixamorig${n}`)!
  const pos = (n: string) => bone(n).getWorldPosition(new THREE.Vector3())
  const pose = (clip: THREE.AnimationClip, t: number) => {
    // mixer tạm, không gọi stop() (stop sẽ trả xương về tư thế gốc)
    const mixer = new THREE.AnimationMixer(root)
    mixer.clipAction(clip).play()
    mixer.setTime(t)
    root.updateMatrixWorld(true)
  }

  // Hệ trục nhân vật lấy từ tư thế chữ T: trái (+x của chibi), lên, trước
  const rest = clips.find((c) => c.name === restName)!
  pose(rest, 0)
  const up = pos('Head').sub(pos('Hips')).normalize()
  const left = pos('LeftArm').sub(pos('RightArm'))
  const fwd = new THREE.Vector3().crossVectors(left, up).normalize()
  left.crossVectors(up, fwd)
  const hipRest = pos('Hips').dot(up)
  const legLen = pos('LeftUpLeg').distanceTo(pos('LeftLeg')) + pos('LeftLeg').distanceTo(pos('LeftFoot'))

  // góc "ngả về trước" của đoạn a→b so với phương thẳng đứng hướng xuống
  const pitchDown = (a: string, b: string) => {
    const v = pos(b).sub(pos(a))
    return Math.atan2(v.dot(fwd), -v.dot(up))
  }

  const gaits: Record<string, Gait> = {}
  for (const clip of clips) {
    if (clip === rest) continue
    const frames: GaitPose[] = []
    for (let i = 0; i < SAMPLES; i++) {
      pose(clip, (i / SAMPLES) * clip.duration)
      const thighL = pitchDown('LeftUpLeg', 'LeftLeg')
      const thighR = pitchDown('RightUpLeg', 'RightLeg')
      const shinL = pitchDown('LeftLeg', 'LeftFoot')
      const shinR = pitchDown('RightLeg', 'RightFoot')
      const upperL = pitchDown('LeftArm', 'LeftForeArm')
      const upperR = pitchDown('RightArm', 'RightForeArm')
      const foreL = pitchDown('LeftForeArm', 'LeftHand')
      const foreR = pitchDown('RightForeArm', 'RightHand')
      const spine = pos('Spine2').sub(pos('Hips'))
      const shoulders = pos('LeftArm').sub(pos('RightArm'))
      frames.push({
        legL: -thighL,
        legR: -thighR,
        kneeL: thighL - shinL,
        kneeR: thighR - shinR,
        armL: -upperL,
        armR: -upperR,
        elbowL: upperL - foreL,
        elbowR: upperR - foreR,
        lean: Math.atan2(spine.dot(fwd), spine.dot(up)),
        twist: -Math.atan2(shoulders.dot(fwd), shoulders.dot(left)),
        hipY: (pos('Hips').dot(up) - hipRest) / legLen,
      })
    }
    gaits[clip.name] = { duration: clip.duration, frames }
  }
  return gaits
}

/** Tư thế tại pha `phase` (0..1, lặp vòng), nội suy giữa hai mẫu gần nhất */
export function sampleGait(g: Gait, phase: number, out: GaitPose): GaitPose {
  const f = (((phase % 1) + 1) % 1) * g.frames.length
  const i = Math.floor(f)
  const k = f - i
  const a = g.frames[i % g.frames.length]
  const b = g.frames[(i + 1) % g.frames.length]
  for (const key of GAIT_KEYS) out[key] = a[key] + (b[key] - a[key]) * k
  return out
}
