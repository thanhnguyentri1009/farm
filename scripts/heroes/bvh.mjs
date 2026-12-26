import fs from 'node:fs'
import * as THREE from 'three'

/*
 * Đọc file BVH của CMU Motion Capture Database (người thật gắn điểm phản quang, 120 khung / giây).
 * Trả về vị trí khớp (m) và góc xoay thế giới của từng xương; tư thế gốc (mọi góc = 0) là đứng dang tay chữ T.
 */

/** Đơn vị của CMU → mét */
const UNIT = 0.0254 / 0.45
const AXIS = { X: new THREE.Vector3(1, 0, 0), Y: new THREE.Vector3(0, 1, 0), Z: new THREE.Vector3(0, 0, 1) }

export function readBvh(file) {
  const [head, motion] = fs.readFileSync(file, 'utf8').split('MOTION')
  const joints = []
  const stack = []
  let end = false
  for (const line of head.split('\n').map((l) => l.trim().split(/\s+/))) {
    if (line[0] === 'ROOT' || line[0] === 'JOINT') joints.push({ name: line[1], parent: stack.at(-1) ?? -1, offset: null, channels: [] })
    else if (line[0] === 'End') end = true
    else if (line[0] === '{') stack.push(end ? stack.at(-1) : joints.length - 1)
    else if (line[0] === '}') { stack.pop(); end = false }
    else if (line[0] === 'OFFSET' && !end) joints.at(-1).offset = new THREE.Vector3(...line.slice(1).map(Number)).multiplyScalar(UNIT)
    else if (line[0] === 'OFFSET') joints[stack.at(-1)].tip = new THREE.Vector3(...line.slice(1).map(Number)).multiplyScalar(UNIT)
    else if (line[0] === 'CHANNELS') joints.at(-1).channels = line.slice(2)
  }
  const rows = motion.trim().split('\n')
  const fps = Math.round(1 / Number(rows[1].split(':')[1]))
  // khung đầu là tư thế chữ T do người chuyển đổi chèn vào
  const data = rows.slice(3).map((r) => r.trim().split(/\s+/).map(Number))
  const q = new THREE.Quaternion()
  const frames = data.map((v) => {
    let c = 0
    const rot = [], pos = []
    joints.forEach((j, i) => {
      const local = new THREE.Quaternion()
      const at = j.offset.clone()
      for (const ch of j.channels) {
        const x = v[c++]
        if (ch.endsWith('position')) at[ch[0].toLowerCase()] += x * UNIT
        else local.multiply(q.setFromAxisAngle(AXIS[ch[0]], (x * Math.PI) / 180))
      }
      rot[i] = j.parent < 0 ? local : rot[j.parent].clone().multiply(local)
      pos[i] = j.parent < 0 ? at : at.applyQuaternion(rot[j.parent]).add(pos[j.parent])
    })
    return { rot, pos }
  })
  return { fps, joints, frames, index: Object.fromEntries(joints.map((j, i) => [j.name, i])) }
}
