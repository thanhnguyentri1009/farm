import path from 'node:path'
import * as THREE from 'three'
import { readBvh } from './bvh.mjs'

/*
 * Dáng đi, chạy bộ, chạy nhanh lấy từ người thật (CMU Motion Capture Database) rồi ép vào đúng tốc độ của game:
 *  1. cắt một chu kỳ (chân trái chạm đất → chạm lại), khép vòng, trộn với bản lật gương lệch nửa nhịp cho hai bên đều nhau;
 *  2. đổi nhịp: chạy nhanh hơn bản quay thì rút ngắn lúc chân chạm đất và kéo dài lúc bay (người thật cũng tăng tốc như vậy);
 *  3. khoá bàn chân: lúc chạm đất mũi chân lùi đều đúng bằng tốc độ chạy, rồi giải lại đùi và gối theo bàn chân đó.
 * Tay, vai, lưng giữ nguyên như bản quay. Đơn vị dài: chiều dài chân (hông → cổ chân = 1).
 */

const V = (x, y, z) => new THREE.Vector3(x, y, z)
const Q = () => new THREE.Quaternion()
const X = V(1, 0, 0)
const Y = V(0, 1, 0)
/** Chân của warrior.glb theo tỉ lệ trên */
const THIGH = 0.498
const SHIN = 0.502
const BALL = V(0, -0.087, 0.163)
const HEEL = V(0, -0.087, -0.05)
/** Khớp háng trái so với tâm hông */
const JOINT = V(0.118, -0.004, -0.005)
/** Khớp hông cao bao nhiêu khi đứng thẳng */
const STAND = 1.087
/** Hướng chi ở tư thế gốc của game (tay buông), khớp với bindFrames trong clips.mjs */
const DOWN = { upperArm: [0.12, -1, -0.05], foreArm: [0.06, -1, 0.1], hand: [0.03, -1, 0.06], thigh: [0.02, -1, 0.012], shin: [0.012, -1, -0.045] }
const SRC = { hips: 'Hips', spine: 'LowerBack', chest: 'Spine1', neck: 'Neck', head: 'Head' }
const NEXT = { upperArm: 'ForeArm', foreArm: 'Hand', thigh: 'Leg', shin: 'Foot' }
const SIDE = { shoulder: 'Shoulder', upperArm: 'Arm', foreArm: 'ForeArm', hand: 'Hand', thigh: 'UpLeg', shin: 'Leg', foot: 'Foot', toe: 'ToeBase' }

/** Số mẫu trong một chu kỳ lúc tính (xuất ra lấy mẫu lại) */
const N = 96
const wrap = (i) => ((i % N) + N) % N
const mirror = (q) => new THREE.Quaternion(q.x, -q.y, -q.z, q.w)
const other = (n) => (n.endsWith('L') ? `${n.slice(0, -1)}R` : n.endsWith('R') ? `${n.slice(0, -1)}L` : n)
const pitch = (q) => { const u = V(0, 0, 1).applyQuaternion(q); return Math.atan2(-u.y, Math.hypot(u.x, u.z)) }
const spin = (a) => Q().setFromAxisAngle(X, a)

/** Đọc một chu kỳ của bản quay thành góc thế giới theo tên xương của game + vị trí hông, cổ chân */
function capture(file, from, to, names) {
  const m = readBvh(file)
  const at = (n) => m.index[n]
  const J = m.joints
  const legLen = J[at('LeftLeg')].offset.length() + J[at('LeftFoot')].offset.length()
  const A = {}
  for (const n of Object.keys(SRC)) A[n] = Q()
  for (const [s, side, sx] of [['L', 'Left', 1], ['R', 'Right', -1]]) {
    for (const b of Object.keys(SIDE)) {
      A[b + s] = Q()
      const d = DOWN[b]
      if (!d) continue
      // bàn tay thẳng theo cẳng tay
      const child = J[at(side + (NEXT[b] ?? 'Hand'))].offset.clone().normalize()
      A[b + s].setFromUnitVectors(V(d[0] * sx, d[1], d[2]).normalize(), child)
    }
    // bản quay ghi xương đòn lúc dang tay; hạ vai xuống cho khỏi so vai khi tay buông
    A[`shoulder${s}`].setFromAxisAngle(V(0, 0, 1), sx * -0.06)
  }
  const src = (n) => SRC[n] ?? (n.endsWith('L') ? 'Left' : 'Right') + SIDE[n.slice(0, -1)]
  const p0 = m.frames[from].pos[0], p1 = m.frames[to].pos[0]
  const turn = Q().setFromAxisAngle(Y, -Math.atan2(p1.x - p0.x, p1.z - p0.z))
  const frames = []
  for (let i = 0; i <= N; i++) {
    const t = from + ((to - from) * i) / N
    const a = m.frames[Math.floor(t)], b = m.frames[Math.min(m.frames.length - 1, Math.floor(t) + 1)], k = t % 1
    const pos = (n) => a.pos[at(n)].clone().lerp(b.pos[at(n)], k).sub(p0).applyQuaternion(turn).divideScalar(legLen)
    const W = Object.fromEntries(names.map((n) => [n, turn.clone().multiply(a.rot[at(src(n))].clone().slerp(b.rot[at(src(n))], k)).multiply(A[n])]))
    frames.push({ W, hip: pos('Hips'), joint: { L: pos('LeftUpLeg'), R: pos('RightUpLeg') }, ankle: { L: pos('LeftFoot'), R: pos('RightFoot') } })
  }
  const run = frames[N].hip.z - frames[0].hip.z
  // hệ toạ độ máy chạy bộ: bỏ phần tiến đều, phần nhấp nhô quanh đó giữ lại
  frames.forEach((f, i) => { for (const p of [f.hip, f.joint.L, f.joint.R, f.ankle.L, f.ankle.R]) p.z -= (run * i) / N })
  return { frames, speed: (run * m.fps) / (to - from), time: (to - from) / m.fps }
}

/** Khép vòng (chia đều sai lệch đầu / cuối) rồi trộn với bản lật gương lệch nửa chu kỳ */
function loop(cap, names, parent, even) {
  const F = cap.frames
  const local = F.map((f) => Object.fromEntries(names.map((n) => [n, parent[n] ? f.W[parent[n]].clone().invert().multiply(f.W[n]) : f.W[n].clone()])))
  const fix = Object.fromEntries(names.map((n) => [n, local[N][n].clone().invert().multiply(local[0][n])]))
  const points = (f) => ({ hip: f.hip, L: f.ankle.L.clone().sub(f.joint.L), R: f.ankle.R.clone().sub(f.joint.R) })
  const P = F.map(points)
  const out = []
  for (let i = 0; i < N; i++) {
    const k = i / N - 0.5
    const part = (n) => { const r = Q().slerp(fix[n], Math.abs(k)); return k < 0 ? r.invert() : r }
    const q = Object.fromEntries(names.map((n) => [n, local[i][n].clone().multiply(part(n))]))
    const p = Object.fromEntries(Object.entries(P[i]).map(([key, v]) => [key, v.clone().addScaledVector(P[N][key].clone().sub(P[0][key]), -k)]))
    out.push({ q, p })
  }
  const mean = out.reduce((s, f) => s + f.p.hip.x, 0) / N
  for (const f of out) f.p.hip.x -= mean
  return out.map((f, i) => {
    const g = out[wrap(i + N / 2)]
    const q = Object.fromEntries(names.map((n) => [n, f.q[n].clone().slerp(mirror(g.q[other(n)]), even)]))
    const flip = (v) => V(-v.x, v.y, v.z)
    return { q, p: { hip: f.p.hip.clone().lerp(flip(g.p.hip), even), L: f.p.L.clone().lerp(flip(g.p.R), even), R: f.p.R.clone().lerp(flip(g.p.L), even) } }
  })
}

const worldOf = (q, n, parent) => (parent[n] ? worldOf(q, parent[n], parent).multiply(q[n]) : q[n].clone())
/** Nội suy vòng tròn: giá trị `f(i)` tại chỉ số thực */
const lerpAt = (list, t, mix) => { const i = Math.floor(t); return mix(list[wrap(i)], list[wrap(i + 1)], t - i) }

/**
 * o: { file, from, to: khung một chu kỳ; goal: tốc độ cần (chiều dài chân / giây); time: thời lượng một chu kỳ;
 *      amp: nhân sải chân; even: mức cân hai bên (0.5 = đều hẳn); lean: cúi thêm (radian); arms: nhân độ vung tay; bob: nhân độ nhún; gaze: đầu cúi bao nhiêu }
 */
export function gaitClip(dir, names, parent, o, count) {
  const cap = capture(path.join(dir, `${o.file}.bvh`), o.from, o.to, names)
  const cyc = loop(cap, names, parent, o.even ?? 0.5)
  // ─── bàn chân: chỉnh góc cho lúc trụ thẳng dưới người thì bàn chân phẳng ───
  const foot = { L: [], R: [] }
  for (const s of ['L', 'R']) {
    const W = cyc.map((f) => worldOf(f.q, `foot${s}`, parent))
    const planted = cyc.map((f, i) => i).filter((i) => Math.abs(cyc[i].p[s].z) < 0.12 && cyc[wrap(i + 1)].p[s].z < cyc[i].p[s].z)
    const flat = planted.reduce((a, i) => a + pitch(W[i]), 0) / planted.length
    foot[s] = W.map((q) => spin(-flat).multiply(q))
  }
  const low = (i, s) => Math.min(...[BALL, HEEL].map((v) => v.clone().applyQuaternion(foot[s][i]).y)) + cyc[i].p[s].y
  // ─── chạm đất: bàn chân thấp gần nhất so với nền và đang lùi ───
  const hipY = cyc.map((f) => f.p.hip.y)
  const sole = { L: cyc.map((_, i) => hipY[i] + low(i, 'L')), R: cyc.map((_, i) => hipY[i] + low(i, 'R')) }
  const ground = Math.min(...sole.L, ...sole.R)
  const back = (i, s) => (cyc[wrap(i - 1)].p[s].z - cyc[wrap(i + 1)].p[s].z) * (N / 2 / cap.time)
  const down = (i, s) => sole[s][wrap(i)] - ground < (o.touch ?? 0.05) && back(i, s) > cap.speed * 0.45
  let on = cyc.findIndex((_, i) => down(i, 'L') && !down(i - 1, 'L') && down(i + 3, 'L'))
  let off = on
  while (down(off + 1, 'L') && off - on < N) off++
  const share = (off - on) / N
  // ─── đổi nhịp thời gian ───
  const amp = o.amp ?? 1
  const ball = (i, s, k = amp) => cyc[wrap(i)].p[s].z * k + BALL.clone().applyQuaternion(foot[s][wrap(i)]).z
  const travel = ball(on, 'L') - ball(off, 'L')
  const contact = Math.min(0.9, travel / o.goal / o.time)
  /** pha mới (0 = trái chạm đất) → chỉ số mẫu gốc: chạy thì co pha chạm đất; đi thì (hai chân cùng chạm) giữ đều */
  const warp = (u) => {
    if (share >= 0.5) return on + u * N
    const h = u % 0.5, base = u >= 0.5 ? N / 2 : 0
    // chỗ nối cong mềm để tay và thân không khựng
    const line = h < contact ? (h / contact) * share : share + ((h - contact) / (0.5 - contact)) * (0.5 - share)
    return on + base + line * N
  }
  const span = share >= 0.5 ? share : contact
  const out = Array.from({ length: N }, (_, i) => {
    const t = warp(i / N)
    const q = Object.fromEntries(names.map((n) => [n, lerpAt(cyc, t, (a, b, k) => a.q[n].clone().slerp(b.q[n], k))]))
    const vec = (key) => lerpAt(cyc, t, (a, b, k) => a.p[key].clone().lerp(b.p[key], k))
    const f = Object.fromEntries(['L', 'R'].map((s) => [s, lerpAt(foot[s], t, (a, b, k) => a.clone().slerp(b, k))]))
    return { q, hip: vec('hip'), L: vec('L'), R: vec('R'), f }
  })
  // ─── thân: cúi thêm, đầu nhìn thẳng ───
  const avg = (n) => out.reduce((s, f) => s + pitch(worldOf(f.q, n, parent)), 0) / N
  if (o.lean) for (const f of out) { f.q.hips.premultiply(spin(o.lean * 0.4)); f.q.spine.premultiply(spin(o.lean * 0.6)) }
  if (o.arms) for (const s of ['L', 'R']) {
    const n = `upperArm${s}`
    const m = out[0].q[n].clone()
    out.forEach((f, i) => m.slerp(f.q[n], 1 / (i + 1)))
    for (const f of out) f.q[n] = m.clone().multiply(Q().slerp(m.clone().invert().multiply(f.q[n]), o.arms))
  }
  const look = (o.gaze ?? 0) - avg('head')
  for (const f of out) { f.q.neck.premultiply(spin(look * 0.4)); f.q.head.premultiply(spin(look * 0.6)) }
  // ─── hông: cao độ thật của bản quay, đất = lòng bàn chân lúc trụ ───
  const bob = o.bob ?? 1
  const meanY = out.reduce((s, f) => s + f.hip.y, 0) / N
  const step = Math.round(span * N)
  for (const s of ['L', 'R']) for (const f of out) f[s].z *= amp
  const rise = out.map((f) => meanY + (f.hip.y - meanY) * bob - ground - (o.sink ?? 0))
  // hông xoay và nhấp nhô thì khớp háng dời theo: phải tính vào, không thì khoá chân xong bàn chân vẫn trôi
  for (const f of out) f.j = Object.fromEntries(['L', 'R'].map((s) => {
    const rest = V(s === 'L' ? JOINT.x : -JOINT.x, JOINT.y, JOINT.z)
    const d = rest.clone().applyQuaternion(f.q.hips).sub(rest)
    d.z += f.hip.z
    return [s, d]
  }))
  // ─── khoá bàn chân trong pha chạm đất, sai lệch trả dần trong pha đưa chân ───
  let slip = 0
  for (const [s, first] of [['L', 0], ['R', N / 2]]) {
    const z = (i) => { const f = out[wrap(i)]; return f.j[s].z + f[s].z + BALL.clone().applyQuaternion(f.f[s]).z }
    const mid = first + step / 2
    const center = z(Math.round(mid))
    const err = Array(N).fill(0)
    for (let i = 0; i <= step; i++) { const want = center - ((first + i - Math.round(mid)) / N) * o.time * o.goal; err[wrap(first + i)] = want - z(first + i); slip = Math.max(slip, Math.abs(err[wrap(first + i)])) }
    const a = err[wrap(first + step)], b = err[first]
    for (let i = 1; i < N - step; i++) { const k = i / (N - step), e = k * k * (3 - 2 * k); err[wrap(first + step + i)] = a + (b - a) * e }
    out.forEach((f, i) => (f[s].z += err[i]))
  }
  let stretch = 0
  out.forEach((f, i) => {
    for (const s of ['L', 'R']) {
      const inStep = wrap(i - (s === 'L' ? 0 : N / 2)) <= step
      const sole2 = Math.min(...[BALL, HEEL].map((v) => v.clone().applyQuaternion(f.f[s]).y))
      const y = rise[i] + f.j[s].y + f[s].y + sole2
      // đang trụ thì lòng bàn chân nằm đúng mặt đất; đang đưa chân thì chỉ không được lún
      f[s].y -= inStep ? y : Math.min(0, y)
      const L = f[s].length()
      const max = 0.995
      if (L > max) {
        // với không tới: nhón gót (cổ chân lên cao) thay vì kéo chân dài ra
        stretch = Math.max(stretch, L - max)
        f[s].multiplyScalar(max / L)
      }
    }
    const hips = f.q.hips
    for (const s of ['L', 'R']) {
      const thigh = worldOf(f.q, `thigh${s}`, parent), shin = worldOf(f.q, `shin${s}`, parent)
      const u = V(0, -1, 0).applyQuaternion(thigh)
      const d = f[s].clone(), len = d.length(), n = d.clone().divideScalar(len)
      const x = (THIGH * THIGH - SHIN * SHIN + len * len) / (2 * len)
      const h = Math.sqrt(Math.max(0, THIGH * THIGH - x * x))
      const front = V(0, 0, 1).applyQuaternion(thigh)
      const pole = u.addScaledVector(front, 0.6)
      pole.addScaledVector(n, -pole.dot(n)).normalize()
      const knee = n.clone().multiplyScalar(x).addScaledVector(pole, h)
      const aim = (q, dir) => Q().setFromUnitVectors(V(0, -1, 0).applyQuaternion(q), dir.clone().normalize()).multiply(q)
      const T = aim(thigh, knee), S = aim(shin, d.clone().sub(knee))
      f.q[`thigh${s}`] = hips.clone().invert().multiply(T)
      f.q[`shin${s}`] = T.clone().invert().multiply(S)
      f.q[`foot${s}`] = S.clone().invert().multiply(f.f[s])
    }
    f.off = V(f.hip.x, rise[i] - STAND, f.hip.z)
  })
  const mz = out.reduce((s, f) => s + f.off.z, 0) / N
  const frames = Array.from({ length: count }, (_, i) => {
    const t = (i / (count - 1)) * N
    return { q: names.map((n) => lerpAt(out, t, (a, b, k) => a.q[n].clone().slerp(b.q[n], k))), hip: lerpAt(out, t, (a, b, k) => a.off.clone().lerp(b.off, k)).sub(V(0, 0, mz)) }
  })
  return { frames, note: `quay ${cap.speed.toFixed(2)}/s ${cap.time.toFixed(2)}s, chạm đất ${(share * 100).toFixed(0)}% → ${(span * 100).toFixed(0)}%, sửa trượt ${slip.toFixed(3)}, thiếu tầm ${stretch.toFixed(3)}, hông ${(Math.min(...rise)).toFixed(2)}..${Math.max(...rise).toFixed(2)}` }
}
