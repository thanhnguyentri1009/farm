import * as THREE from 'three'

/*
 * Đưa thân MakeHuman (tay dang chữ A) về bộ xương của game (tay buông thẳng, mọi góc gốc = 0).
 * Lưới vẫn giữ ở tư thế chữ A; phép nắn nằm trong ma trận nghịch đảo của từng xương nên da chỉ bị nội suy một lần.
 * Riêng ngón tay (game không có xương ngón) và độ xoắn cẳng tay được nướng thẳng vào lưới.
 */

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const about = (q, c) => new THREE.Matrix4().makeTranslation(c).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(c.clone().negate()))

/** Xương MakeHuman → xương game */
export function gameBone(b) {
  const s = b.endsWith('.L') ? 'L' : b.endsWith('.R') ? 'R' : ''
  const n = b.replace(/\.[LR]$/, '')
  if (/^(root|spine05|pelvis)$/.test(n)) return 'hips'
  if (/^spine0[34]$/.test(n)) return 'spine'
  if (/^(spine0[12]|breast)$/.test(n)) return 'chest'
  if (/^neck/.test(n)) return 'neck'
  if (/^(clavicle|shoulder01)$/.test(n)) return `shoulder${s}`
  if (/^upperarm/.test(n)) return `upperArm${s}`
  if (/^lowerarm/.test(n)) return `foreArm${s}`
  if (/^(wrist|metacarpal|finger)/.test(n)) return `hand${s}`
  if (/^upperleg/.test(n)) return `thigh${s}`
  if (/^lowerleg/.test(n)) return `shin${s}`
  if (n === 'foot') return `foot${s}`
  if (/^toe/.test(n)) return `toe${s}`
  if (n === 'orbicularis03') return 'lid'
  return 'head'
}

/** Ma trận nướng cho từng xương ngón / cổ tay / cẳng tay (theo tư thế chữ A) */
function bakeMatrices(h, curl) {
  const M = {}
  const hand = {}
  for (const s of ['L', 'R']) {
    const wrist = h.head(`wrist.${s}`)
    const elbow = h.head(`lowerarm01.${s}`)
    const mid = h.head(`finger3-1.${s}`)
    const idx = h.head(`finger2-1.${s}`)
    const pin = h.head(`finger5-1.${s}`)
    const dir = mid.clone().sub(wrist).normalize()
    // pháp tuyến lòng bàn tay (hướng ra khỏi lòng bàn tay)
    const palm = idx.clone().sub(pin).cross(dir).normalize().multiplyScalar(s === 'L' ? 1 : -1)
    // xoắn cẳng tay để khi tay buông thẳng, lòng bàn tay úp vào đùi
    const arm = wrist.clone().sub(elbow).normalize()
    const down = V(0, -1, 0)
    const toDown = new THREE.Quaternion().setFromUnitVectors(arm, down)
    const p = palm.clone().applyQuaternion(toDown).setY(0).normalize()
    const want = V(s === 'L' ? -1 : 1, 0, -0.25).normalize()
    let twist = Math.atan2(p.clone().cross(want).y, p.dot(want))
    const tw = (k) => about(new THREE.Quaternion().setFromAxisAngle(arm, -twist * k), wrist)
    M[`lowerarm01.${s}`] = tw(0.2)
    M[`lowerarm02.${s}`] = tw(0.65)
    M[`wrist.${s}`] = tw(1)
    for (let f = 1; f <= 5; f++) {
      if (f < 5) M[`metacarpal${f}.${s}`] = tw(1)
      let acc = tw(1)
      for (let j = 1; j <= 3; j++) {
        const b = `finger${f}-${j}.${s}`
        const fd = h.tail(b).clone().sub(h.head(b)).normalize()
        const axis = fd.clone().cross(palm).normalize()
        const deg = f === 1 ? [18, 28, 30][j - 1] : [62, 72, 48][j - 1]
        const local = about(new THREE.Quaternion().setFromAxisAngle(axis, (deg * curl * Math.PI) / 180), h.head(b))
        acc = acc.clone().multiply(local)
        M[b] = acc
      }
    }
    // tâm nắm tay: giữa lòng bàn tay và đốt giữa ngón giữa sau khi co
    const grip = h.head(`finger3-2.${s}`).clone().applyMatrix4(M[`finger3-1.${s}`])
      .add(h.tail(`finger3-3.${s}`).clone().applyMatrix4(M[`finger3-3.${s}`]))
      .add(mid.clone().applyMatrix4(tw(1))).divideScalar(3)
    hand[s] = { grip, twist }
  }
  return { M, hand }
}

export function poseHuman(h, curl = 1) {
  const { M, hand } = bakeMatrices(h, curl)
  const bake = (part) => {
    const p = V(), q = V(), o = V()
    part.v = part.v.map((x, i) => {
      const w = part.w[i]
      if (!Object.keys(w).some((b) => M[b])) return x
      p.set(...x); o.set(0, 0, 0)
      let sum = 0
      for (const [b, k] of Object.entries(w)) { q.copy(p); if (M[b]) q.applyMatrix4(M[b]); o.addScaledVector(q, k); sum += k }
      return o.divideScalar(sum || 1).toArray()
    })
    return part
  }
  // ─── khớp ở tư thế gốc của game ───
  const J = { root: V(), hips: h.head('spine05').clone().lerp(h.head('upperleg01.L').clone().setX(0), 0.5), spine: h.head('spine04').clone(), chest: h.head('spine02').clone(), neck: h.head('neck01').clone(), head: h.head('head').clone() }
  for (const k of ['hips', 'spine', 'chest', 'neck', 'head']) J[k].x = 0
  const eye = h.head('eye.L').clone()
  J.lid = V(0, eye.y, eye.z)
  // Pose[b]: phép dời cứng chữ A → tư thế gốc của game
  const P = Object.fromEntries(['root', 'hips', 'spine', 'chest', 'neck', 'head', 'lid'].map((b) => [b, new THREE.Matrix4()]))
  for (const s of ['L', 'R']) {
    const sx = s === 'L' ? 1 : -1
    const chain = (names, src, dirs, from = src[0]) => {
      let at = from.clone()
      for (let i = 0; i < names.length; i++) {
        J[names[i]] = at.clone()
        const a = src[i], b = src[i + 1]
        const len = a.distanceTo(b)
        const d = dirs[i] ? V(dirs[i][0] * sx, dirs[i][1], dirs[i][2]).normalize() : null
        const q = d ? new THREE.Quaternion().setFromUnitVectors(b.clone().sub(a).normalize(), d) : new THREE.Quaternion()
        P[names[i]] = new THREE.Matrix4().makeTranslation(at).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(a.clone().negate()))
        at = d ? at.clone().addScaledVector(d, len) : at.clone().add(b).sub(a)
      }
      return at
    }
    J[`shoulder${s}`] = h.head(`clavicle.${s}`).clone()
    // vai hạ xuống khi buông tay (không hạ thì vai phồng ngang như độn)
    const drop = about(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -sx * 0.2), J[`shoulder${s}`])
    P[`shoulder${s}`] = drop
    const mid = h.head(`finger3-1.${s}`)
    chain([`upperArm${s}`, `foreArm${s}`, `hand${s}`], [h.head(`upperarm01.${s}`), h.head(`lowerarm01.${s}`), h.head(`wrist.${s}`), mid], [[0.12, -1, -0.05], [0.06, -1, 0.1], [0.03, -1, 0.06]], h.head(`upperarm01.${s}`).clone().applyMatrix4(drop))
    J[`handslot${s}`] = hand[s].grip.clone().applyMatrix4(P[`hand${s}`])
    const footAt = h.head(`foot.${s}`)
    chain([`thigh${s}`, `shin${s}`, `foot${s}`, `toe${s}`], [h.head(`upperleg01.${s}`), h.head(`lowerleg01.${s}`), footAt, h.head(`toe2-1.${s}`), h.tail(`toe2-1.${s}`)], [[0.02, -1, 0.012], [0.012, -1, -0.045], null, null])
  }
  return { bake, joints: J, pose: P }
}

/** Trọng số MakeHuman → tối đa 4 xương game, chuẩn hoá */
export function gameWeights(w) {
  const m = {}
  for (const [b, k] of Object.entries(w)) { const g = gameBone(b); m[g] = (m[g] ?? 0) + k }
  return top4(m)
}
export function top4(m) {
  const l = Object.entries(m).filter((e) => e[1] > 1e-3).sort((a, b) => b[1] - a[1]).slice(0, 4)
  const s = l.reduce((a, e) => a + e[1], 0) || 1
  return l.length ? l.map(([b, k]) => [b, k / s]) : [['hips', 1]]
}
