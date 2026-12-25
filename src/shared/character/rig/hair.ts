import * as THREE from 'three'
import { Builder, blob, clamp01, smooth, tube, type Ring, type Surface, type V3, type WeightFn } from './geo'
import { HEAD_C, HEAD_R, headPoint } from './body'
import type { Look } from './looks'

/*
 * Tóc: một lớp "mũ tóc" ôm sọ theo đường chân tóc + các lọn dẹt (bezier, thon dần về ngọn, màu chân → ngọn).
 * Lọn nào lẹm vào đầu thì được đẩy ra ngoài, nên khai báo lọn chỉ cần điểm đầu, điểm cuối và độ phồng.
 */

/** Tóc dài: phần dưới cổ bám theo ngực để không xuyên lưng khi cúi */
const hairW: WeightFn = (_x, y) => {
  if (y > 1.5) return [['head', 1]]
  const k = smooth(clamp01((1.5 - y) / 0.22))
  return [['head', 1 - k], ['chest', k]]
}

const tmp = new THREE.Vector3()

/** Đẩy điểm ra ngoài đầu (ellipsoid nở `grow` lần) */
function pushOut(p: THREE.Vector3, grow: number) {
  tmp.set((p.x - HEAD_C[0]) / HEAD_R[0], (p.y - HEAD_C[1]) / HEAD_R[1], ((p.z - HEAD_C[2]) / HEAD_R[2]) * (p.z < HEAD_C[2] ? 1 / 1.07 : 1))
  const l = tmp.length()
  if (l >= grow || l < 1e-6) return
  const k = grow / l
  p.set(HEAD_C[0] + (p.x - HEAD_C[0]) * k, HEAD_C[1] + (p.y - HEAD_C[1]) * k, HEAD_C[2] + (p.z - HEAD_C[2]) * k)
}

/** Hướng đơn vị từ góc: yaw (0 = trước mặt, + = sang trái nhân vật), pitch (0 = ngang, 90 = đỉnh đầu), độ */
function dirAt(yaw: number, pitch: number): V3 {
  const y = (yaw * Math.PI) / 180
  const p = (pitch * Math.PI) / 180
  return [Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)]
}

type Lock = { from: [yaw: number, pitch: number]; to: V3; bulge?: number; w?: number; h?: number }

function lock(b: Builder, look: Look, l: Lock) {
  const d = dirAt(...l.from)
  const S = new THREE.Vector3(...headPoint(d[0], d[1], d[2], 0.006))
  const E = new THREE.Vector3(...l.to)
  const mid = S.clone().add(E).multiplyScalar(0.5)
  const C = mid.clone().add(mid.clone().sub(new THREE.Vector3(...HEAD_C)).normalize().multiplyScalar(l.bulge ?? 0.05))
  const n = 7
  const w0 = l.w ?? 0.045
  const h0 = l.h ?? 0.014
  const rings: (Ring & { t: number })[] = []
  const p = new THREE.Vector3()
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const a = (1 - t) * (1 - t)
    const bb = 2 * (1 - t) * t
    const c = t * t
    p.set(S.x * a + C.x * bb + E.x * c, S.y * a + C.y * bb + E.y * c, S.z * a + C.z * bb + E.z * c)
    pushOut(p, 1.06 + 0.04 * Math.sin(Math.PI * t))
    rings.push({ p: [p.x, p.y, p.z], rx: w0 * (1 - t ** 1.7) + 0.003, rz: h0 * (1 - 0.6 * t) + 0.002, t })
  }
  const { geo, cols } = tube(rings, 6, { ref: d, capStart: true, capEnd: true })
  const root = new THREE.Color(look.hair.color)
  const tip = new THREE.Color(look.hair.tip)
  const c = new THREE.Color()
  b.add(
    geo,
    (i) => {
      const t = rings[Math.min(rings.length - 1, Math.floor(i / cols))].t
      c.copy(root).lerp(tip, t * t)
      return { color: `#${c.getHexString()}`, rough: 0.5 }
    },
    hairW,
  )
}

/**
 * Lọn tự do theo bezier bậc ba (điểm đầu tuỳ ý, không cần nằm trên da đầu): đuôi ngựa, mai dài.
 * Tiết diện dẹt w × h, thon nhọn về ngọn; `ref` = hướng mặt phẳng của lọn
 */
function strand(b: Builder, look: Look, P: [V3, V3, V3, V3], w: number, h: number, ref: V3, push = 1.04) {
  const n = 12
  const rings: (Ring & { t: number })[] = []
  const p = new THREE.Vector3()
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const k = [(1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t * t, t ** 3]
    p.set(0, 0, 0)
    for (let j = 0; j < 4; j++) p.add(tmp.set(...P[j]).multiplyScalar(k[j]))
    pushOut(p, push)
    // phồng nhẹ ở 1/3 đầu rồi thon nhọn
    const body = Math.sin(Math.PI * Math.min(1, 0.35 + t * 0.75)) * (1 - t ** 3)
    rings.push({ p: [p.x, p.y, p.z], rx: w * (0.55 + 0.45 * body) * (1 - t ** 2.2) + 0.002, rz: h * (0.6 + 0.4 * body) * (1 - t ** 1.5) + 0.0015, t })
  }
  const { geo, cols } = tube(rings, 6, { ref, capStart: true, capEnd: true })
  const root = new THREE.Color(look.hair.color)
  const tip = new THREE.Color(look.hair.tip)
  const c = new THREE.Color()
  b.add(
    geo,
    (i) => {
      const t = rings[Math.min(rings.length - 1, Math.floor(i / cols))].t
      c.copy(root).lerp(tip, t * t)
      return { color: `#${c.getHexString()}`, rough: 0.5 }
    },
    hairW,
  )
}

/** Đuôi ngựa buộc cao (mũ tóc đã phủ sọ): chun buộc, chùm lọn vểnh ra sau rồi rủ xuống */
function ponytail(b: Builder, look: Look) {
  const tie: V3 = [0, 1.715, -0.135]
  // sau đầu: vài lọn mỏng vuốt lên chỗ buộc + tóc con lòa xòa ở gáy, để mũ tóc không trơn như mũ bảo hiểm
  for (const u of [-0.6, -0.2, 0.2, 0.6]) {
    lock(b, look, { from: [180 + u * 70, -25], to: [tie[0] + u * 0.03, tie[1] - 0.01, tie[2] - 0.035], bulge: 0.012, w: 0.05, h: 0.01 })
    lock(b, look, { from: [180 + u * 80, -30], to: [u * 0.09, 1.46, -0.105 + Math.abs(u) * 0.03], bulge: 0.008, w: 0.035, h: 0.01 })
  }
  // chun buộc: vòng dẹt + nơ nhỏ màu viền
  const band: Surface = { color: look.pal.trim, rough: 0.45 }
  b.add(blob((dx, dy, dz) => [tie[0] + dx * 0.034, tie[1] + dy * 0.034, tie[2] - 0.012 + dz * 0.022], 12, 8).geo, band, 'head')
  for (const sx of [1, -1])
    b.add(blob((dx, dy, dz) => [tie[0] + sx * 0.04 + dx * 0.028, tie[1] + 0.012 + dy * 0.016, tie[2] - 0.03 + dz * 0.01], 10, 6).geo, band, 'head')
  // đuôi: một khối chính dày + vài lọn phụ ôm sát, cong nhẹ ra sau rồi rủ xuống; ngọn gần nhau nên nhìn thành một chùm
  const tails: [ox: number, end: V3, w: number, h: number][] = [
    [0, [0.005, 1.31, -0.235], 0.07, 0.05],
    [0.015, [0.035, 1.35, -0.225], 0.05, 0.035],
    [-0.015, [-0.03, 1.34, -0.23], 0.05, 0.035],
    [0, [0.0, 1.39, -0.25], 0.045, 0.03],
  ]
  for (const [ox, end, w, h] of tails) {
    const s0: V3 = [tie[0] + ox, tie[1] + 0.004, tie[2] - 0.025]
    strand(b, look, [s0, [ox * 1.5, 1.74, -0.225], [end[0], 1.55, end[2] - 0.035], end], w, h, [1, 0, 0], 1.0)
  }
}

/** Mái lệch kiểu anime: lọn nhọn rủ chéo qua trán, rẽ ngôi một bên; hai lọn mai dài ôm má */
function sweptBangs(b: Builder, look: Look) {
  const list: [yaw: number, pitch: number, end: V3, w: number][] = [
    [-14, 72, [-0.07, 1.6, 0.128], 0.07],
    [10, 74, [-0.005, 1.59, 0.136], 0.075],
    [32, 68, [0.06, 1.6, 0.122], 0.068],
    [-38, 60, [-0.112, 1.57, 0.088], 0.058],
    [55, 56, [0.114, 1.565, 0.082], 0.055],
  ]
  for (const [yaw, pitch, to, w] of list) lock(b, look, { from: [yaw, pitch], to, bulge: 0.03, w, h: 0.014 })
  // mai dài trước tai, cong nhẹ vào trong ở ngọn
  for (const sx of [1, -1]) {
    const S = headPoint(sx * 0.8, 0.45, 0.35, 0.008)
    strand(b, look, [S, [sx * 0.138, 1.6, 0.06], [sx * 0.13, 1.5, 0.06], [sx * 0.108, 1.43, 0.07]], 0.032, 0.012, [sx, 0, 0.3])
  }
}

/**
 * Mũ tóc ôm sọ, mép chạy đúng theo đường chân tóc (lưới dựng từ đỉnh xuống tới đường đó, không cắt ô nên không răng cưa).
 * `front` = chân tóc trán, `nape` = sau gáy (theo dy của hướng đơn vị)
 */
function cap(b: Builder, look: Look, front = 0.4, nape = -0.55) {
  const s: Surface = { color: look.hair.color, rough: 0.55 }
  const W = 36
  const H = 12
  const pos: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= W; i++) {
    const th = (i / W) * Math.PI * 2
    const f = Math.max(0, Math.cos(th))
    // trán cao ở giữa, thái dương thấp dần về sau gáy
    const line = nape + (front - nape) * f ** 1.3
    const phiEnd = Math.acos(Math.max(-0.98, Math.min(0.98, line)))
    for (let j = 0; j <= H; j++) {
      const t = j / H
      const phi = phiEnd * t
      const dx = Math.sin(phi) * Math.sin(th)
      const dy = Math.cos(phi)
      const dz = Math.sin(phi) * Math.cos(th)
      // sát mép thì ôm da hơn để không lộ bậc dày
      const p = headPoint(dx, dy, dz, 0.012 - 0.008 * t ** 4)
      pos.push(p[0], p[1], p[2])
    }
  }
  const row = H + 1
  for (let i = 0; i < W; i++)
    for (let j = 0; j < H; j++) {
      const a = i * row + j
      const c = (i + 1) * row + j
      idx.push(a, a + 1, c, c, a + 1, c + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  b.add(g, s, 'head')
}

/** Mái trước: lọn từ đỉnh đầu rủ xuống trán, xoè theo chiều ngang */
function bangs(b: Builder, look: Look, swept: number, len: number) {
  const n = 7
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1) - 0.5 // −0.5 … 0.5 (trái màn hình → phải)
    const yaw = u * 95 + swept * 10
    const endX = HEAD_C[0] + Math.sin((yaw * Math.PI) / 180) * 0.12 + swept * 0.03
    lock(b, look, {
      from: [yaw * 0.6, 62 - Math.abs(u) * 18],
      to: [endX, 1.66 - len - Math.abs(u) * 0.05, HEAD_C[2] + 0.13 - Math.abs(u) * 0.06],
      bulge: 0.035,
      w: 0.05,
      h: 0.014,
    })
  }
}

/** Tóc mai hai bên má */
function sides(b: Builder, look: Look, endY: number) {
  for (const sx of [1, -1]) {
    lock(b, look, { from: [sx * 62, 30], to: [sx * 0.118, endY, 0.06], bulge: 0.02, w: 0.04, h: 0.014 })
    lock(b, look, { from: [sx * 88, 25], to: [sx * 0.13, endY + 0.04, -0.0], bulge: 0.02, w: 0.045, h: 0.015 })
  }
}

/** Mảng tóc sau lưng (tóc dài / bob) */
function back(b: Builder, look: Look, endY: number, spread: number) {
  const n = 7
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1) - 0.5
    const yaw = 180 + u * 150
    lock(b, look, {
      from: [yaw, 35 - Math.abs(u) * 20],
      to: [u * spread, endY + Math.abs(u) * 0.06, HEAD_C[2] - 0.13 - (endY < 1.4 ? 0.02 : 0) + Math.abs(u) * 0.05],
      bulge: 0.04,
      w: 0.07,
      h: 0.018,
    })
  }
}

/** Lọn ngắn vểnh trên đỉnh / sau gáy cho tóc ngắn có độ phồng */
function tufts(b: Builder, look: Look, swept: boolean) {
  const list: [number, number, V3][] = [
    [150, 50, [0.05, 1.71, -0.17]],
    [-150, 50, [-0.05, 1.71, -0.17]],
    [180, 30, [0, 1.6, -0.18]],
    [120, 20, [0.11, 1.56, -0.12]],
    [-120, 20, [-0.11, 1.56, -0.12]],
    [0, 85, swept ? [0.02, 1.8, -0.1] : [0.03, 1.8, -0.04]],
    [40, 70, [0.11, 1.75, -0.06]],
    [-40, 70, [-0.11, 1.75, -0.06]],
  ]
  for (const [yaw, pitch, to] of list) lock(b, look, { from: [yaw, pitch], to, bulge: 0.025, w: 0.05, h: 0.016 })
}

export function buildHair(b: Builder, look: Look) {
  const style = look.hair.style
  if (style === 'none') return
  // đội mũ sắt: chỉ còn chút tóc lộ dưới mũ (mũ đã che sọ)
  if (look.head === 'helmet') {
    cap(b, look, 0.3, -0.6)
    return
  }
  switch (style) {
    case 'short':
      cap(b, look, 0.42, -0.55)
      bangs(b, look, 0, 0.0)
      tufts(b, look, false)
      break
    case 'swept':
      cap(b, look, 0.45, -0.55)
      bangs(b, look, 1, 0.02)
      tufts(b, look, true)
      break
    case 'ponytail':
      cap(b, look, 0.4, -0.5)
      sweptBangs(b, look)
      ponytail(b, look)
      break
    case 'long':
      cap(b, look, 0.4, -0.45)
      bangs(b, look, 0, 0.05)
      sides(b, look, 1.3)
      back(b, look, 1.08, 0.3)
      break
    case 'bob':
      cap(b, look, 0.4, -0.5)
      bangs(b, look, 0.2, 0.04)
      sides(b, look, 1.52)
      back(b, look, 1.5, 0.26)
      break
  }
}
