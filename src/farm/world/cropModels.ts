import * as THREE from 'three'
import type { CropId } from '../data/crops'
import { SOIL_ROWS, soilShape } from './soil'
import { mulberry32 } from '../../shared/engine/random'

/*
 * Mô hình cây trồng 3D dựng bằng code: lá là dải cong (có gân, màu chuyển từ gốc ra ngọn),
 * bông lúa xếp hạt, lá cà rốt kép, bắp cải cuộn nhiều lớp lá; cà chua leo cọc, bắp, bí ngô,
 * dâu tây, việt quất và cây ăn trái (táo, cam, đào, xoài) có hoa rồi quả theo từng lứa.
 * Mỗi ô đất ghép thành MỘT hình (tô màu theo đỉnh) để nhẹ máy; tiến độ lớn chia thành STAGES bậc, mỗi bậc dựng một lần rồi dùng lại.
 */

export const STAGES = 8

/** Vị trí của một trái cây để thay bằng model GLB (toạ độ cục bộ trong ô đất). */
export type FruitSpot = { x: number; y: number; z: number; scale: number; rotY: number }

const V = THREE.Vector3
const C = (hex: string) => new THREE.Color(hex).convertSRGBToLinear()
const ease = (t: number) => t * t * (3 - 2 * t)
const clamp01 = (t: number) => Math.min(1, Math.max(0, t))
const mix = (a: THREE.Color, b: THREE.Color, t: number) => a.clone().lerp(b, clamp01(t))

/** Gom tam giác (vị trí, pháp tuyến, màu) rồi xuất một BufferGeometry */
class Builder {
  pos: number[] = []
  nor: number[] = []
  col: number[] = []

  private tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, ca: THREE.Color, cb: THREE.Color, cc: THREE.Color) {
    const n = new V().subVectors(b, a).cross(new V().subVectors(c, a)).normalize()
    for (const [p, col] of [
      [a, ca],
      [b, cb],
      [c, cc],
    ] as const) {
      this.pos.push(p.x, p.y, p.z)
      this.nor.push(n.x, n.y, n.z)
      this.col.push(col.r, col.g, col.b)
    }
  }

  /** Tấm lưới (u: ngang, v: dọc) từ hàm vị trí và hàm màu */
  sheet(nu: number, nv: number, at: (u: number, v: number) => THREE.Vector3, color: (u: number, v: number) => THREE.Color) {
    const P: THREE.Vector3[][] = []
    const K: THREE.Color[][] = []
    for (let j = 0; j <= nv; j++) {
      P.push([])
      K.push([])
      for (let i = 0; i <= nu; i++) {
        const u = (i / nu) * 2 - 1
        const v = j / nv
        P[j].push(at(u, v))
        K[j].push(color(u, v))
      }
    }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        this.tri(P[j][i], P[j][i + 1], P[j + 1][i + 1], K[j][i], K[j][i + 1], K[j + 1][i + 1])
        this.tri(P[j][i], P[j + 1][i + 1], P[j + 1][i], K[j][i], K[j + 1][i + 1], K[j + 1][i])
      }
  }

  /** Thêm một hình có sẵn (đã đặt vị trí bằng ma trận) với một màu */
  geo(g: THREE.BufferGeometry, m: THREE.Matrix4, color: THREE.Color | ((p: THREE.Vector3) => THREE.Color)) {
    const ng = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(m)
    const p = ng.attributes.position
    const n = ng.attributes.normal
    const v = new V()
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i)
      const c = typeof color === 'function' ? color(v) : color
      this.pos.push(v.x, v.y, v.z)
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i))
      this.col.push(c.r, c.g, c.b)
    }
  }

  build() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.computeBoundingSphere()
    return g
  }
}

const mat4 = (p: THREE.Vector3, q = new THREE.Quaternion(), s = new V(1, 1, 1)) => new THREE.Matrix4().compose(p, q, s)
const quatToward = (dir: THREE.Vector3) => new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), dir.clone().normalize())

/**
 * Lá dạng dải: mọc từ `base` theo hướng ngang `dir` (góc `a`), vươn lên `rise` rồi rủ xuống `droop`.
 * Bề rộng thuôn hai đầu, hơi lòng máng; màu gân giữa sáng hơn mép.
 */
function bladeLeaf(
  b: Builder,
  base: THREE.Vector3,
  a: number,
  len: number,
  width: number,
  rise: number,
  droop: number,
  c0: THREE.Color,
  c1: THREE.Color,
  twist = 0,
  segs = 5,
) {
  const dir = new V(Math.sin(a), 0, Math.cos(a))
  const side = new V(Math.cos(a), 0, -Math.sin(a))
  const mid = mix(c0, c1, 0.5).offsetHSL(0, -0.05, 0.06)
  b.sheet(
    2,
    segs,
    (u, v) => {
      const out = len * v
      const y = rise * Math.sin(v * Math.PI * 0.55) - droop * v * v
      const w = width * Math.sin(Math.min(1, v * 1.15 + 0.08) * Math.PI) * (1 - v * 0.35)
      const tw = twist * v
      return new V()
        .copy(base)
        .addScaledVector(dir, out)
        .addScaledVector(side, u * w * Math.cos(tw))
        .add(new V(0, y + Math.abs(u) * w * 0.35 + u * w * Math.sin(tw), 0))
    },
    (u, v) => (Math.abs(u) < 0.34 ? mid : mix(c0, c1, v)),
  )
}

/** Thân cây mảnh: lăng trụ 4 mặt dọc theo đường cong */
function stalk(b: Builder, pts: THREE.Vector3[], r0: number, r1: number, c0: THREE.Color, c1: THREE.Color) {
  const n = pts.length - 1
  b.sheet(
    3,
    n,
    (u, v) => {
      const k = Math.min(n - 1, Math.floor(v * n))
      const t = v * n - k
      const p = new V().lerpVectors(pts[k], pts[k + 1], t)
      const ang = ((u + 1) / 2) * Math.PI * 2
      const r = r0 + (r1 - r0) * v
      return p.add(new V(Math.cos(ang) * r, 0, Math.sin(ang) * r))
    },
    (_, v) => mix(c0, c1, v),
  )
}

const GRAIN = new THREE.OctahedronGeometry(1, 0)
const BALL = new THREE.IcosahedronGeometry(1, 1) // 80 tam giác

// ---------- Lúa mì ----------
const W = {
  sprout: C('#79c94a'),
  leafDark: C('#3f8a2c'),
  leafLight: C('#86c257'),
  stem: C('#6faa3c'),
  stemRipe: C('#d9b45a'),
  leafRipe: C('#c9a54e'),
  leafRipeTip: C('#e6cf86'),
  ear: C('#9fc25a'),
  earRipe: C('#e8b84a'),
  earRipeLight: C('#f6d77c'),
}

function wheatPlant(b: Builder, at: THREE.Vector3, g: number, rnd: () => number, _f: number | null, _fruits: FruitSpot[] | null) {
  const e = ease(g)
  const ripe = clamp01((g - 0.7) / 0.3)
  const head = clamp01((g - 0.45) / 0.4)
  const H = 0.07 + 0.55 * e
  const stalks = g < 0.2 ? 2 : 3
  for (let k = 0; k < stalks; k++) {
    const a = rnd() * Math.PI * 2
    const lean = 0.05 + rnd() * 0.12
    const h = H * (0.85 + rnd() * 0.2)
    const dir = new V(Math.sin(a), 0, Math.cos(a))
    const pts = [0, 0.25, 0.5, 0.75, 1].map((t) => new V().copy(at).addScaledVector(dir, lean * h * t * t).add(new V(0, h * t, 0)))
    const stemC = mix(W.stem, W.stemRipe, ripe)
    if (g >= 0.15) stalk(b, pts, 0.0045, 0.0028, mix(W.stem, W.stemRipe, ripe * 0.8), stemC)
    // lá dài cong rủ ra hai bên thân
    const leaves = g < 0.15 ? 3 : 2
    for (let l = 0; l < leaves; l++) {
      const la = a + (l % 2 ? Math.PI : 0) + (rnd() - 0.5) * 0.9
      const base = g < 0.15 ? at : new V().lerpVectors(pts[0], pts[2], 0.25 + l * 0.35)
      const len = (g < 0.15 ? 0.06 + 0.12 * g * 6 : 0.12 + 0.16 * e) * (0.8 + rnd() * 0.4)
      const c0 = g < 0.15 ? W.sprout : mix(W.leafDark, W.leafRipe, ripe)
      const c1 = g < 0.15 ? W.leafLight : mix(W.leafLight, W.leafRipeTip, ripe)
      bladeLeaf(b, base, la, len * 0.55, 0.012 + 0.005 * e, len * (g < 0.15 ? 1.1 : 0.55), len * 0.45, c0, c1, (rnd() - 0.5) * 1.5)
    }
    // bông lúa: hạt xếp hai hàng xen kẽ, có râu
    if (head > 0) {
      const top = pts[4]
      const tdir = new V().subVectors(pts[4], pts[3]).normalize()
      const bend = new V().copy(tdir).addScaledVector(dir, 0.35 * ripe).normalize() // chín thì bông hơi gục
      const n = 8
      const earLen = 0.085 * (0.5 + 0.5 * head)
      for (let j = 0; j < n; j++) {
        const t = j / (n - 1)
        const p = new V().copy(top).addScaledVector(bend, earLen * t)
        const sideA = a + (j % 2 ? 0.9 : -0.9)
        const off = new V(Math.sin(sideA), 0, Math.cos(sideA)).multiplyScalar(0.0055 * (1 - t * 0.4))
        p.add(off)
        const s = 0.0068 * (1 - t * 0.35) * (0.6 + 0.4 * head)
        const col = mix(W.ear, j % 3 ? W.earRipe : W.earRipeLight, ripe)
        b.geo(GRAIN, mat4(p, quatToward(new V().copy(bend).add(off.clone().multiplyScalar(40))), new V(s, s * 1.9, s)), col)
        // râu lúa: sợi mảnh vươn lên
        if (j % 3 === 0) {
          const aw = new V().copy(bend).add(off.clone().multiplyScalar(25)).normalize()
          const end = new V().copy(p).addScaledVector(aw, 0.035 * head)
          stalk(b, [p, end], 0.0009, 0.0003, col, mix(W.ear, W.earRipeLight, ripe))
        }
      }
    }
  }
}

// ---------- Cà rốt ----------
const K = {
  stem: C('#5a9a35'),
  leaf: C('#3d8a2a'),
  leafLight: C('#6fbb45'),
  sprout: C('#7dcc4f'),
  root: C('#ef7a1a'),
  rootDark: C('#c95a10'),
  rootTop: C('#a8c25a'),
}

function carrotPlant(b: Builder, at: THREE.Vector3, g: number, rnd: () => number, _f: number | null, _fruits: FruitSpot[] | null) {
  const e = ease(g)
  const fronds = g < 0.15 ? 3 : 5 + Math.floor(rnd() * 2)
  const L = 0.06 + 0.24 * e
  for (let f = 0; f < fronds; f++) {
    const a = (f / fronds) * Math.PI * 2 + rnd() * 0.6
    const dir = new V(Math.sin(a), 0, Math.cos(a))
    const side = new V(Math.cos(a), 0, -Math.sin(a))
    const lean = 0.25 + rnd() * 0.35
    const len = L * (0.75 + rnd() * 0.4)
    // cuống lá cong
    const pts = [0, 0.25, 0.5, 0.75, 1].map((t) =>
      new V()
        .copy(at)
        .addScaledVector(dir, len * lean * t * (0.6 + t * 0.6))
        .add(new V(0, len * (t - lean * 0.35 * t * t), 0)),
    )
    stalk(b, pts, 0.0028, 0.0012, K.stem, K.leafLight)
    // lá chét li ti hai bên, nhỏ dần về ngọn
    const pairs = g < 0.15 ? 2 : 4
    for (let j = 0; j < pairs; j++) {
      const t = 0.35 + (j / pairs) * 0.65
      const k = Math.min(3, Math.floor(t * 4))
      const p = new V().lerpVectors(pts[k], pts[k + 1], t * 4 - k)
      const size = (0.03 + 0.03 * e) * (1 - t * 0.5)
      for (const s of [-1, 1]) {
        const la = Math.atan2(dir.x + side.x * s * 1.4, dir.z + side.z * s * 1.4)
        bladeLeaf(b, p, la, size, size * 0.42, size * 0.5, size * 0.2, K.leaf, K.leafLight, s * 0.6, 2)
      }
    }
    // chùm lá ở ngọn
    bladeLeaf(b, pts[4], a, (0.025 + 0.02 * e) * 0.8, 0.012, 0.015, 0.005, K.leaf, K.leafLight, 0, 2)
  }
  // đầu củ nhô lên khỏi đất, to dần khi gần chín
  const root = clamp01((g - 0.4) / 0.6)
  if (root > 0) {
    const r = 0.012 + 0.022 * root
    const prof = [
      [0, -0.06],
      [r * 0.55, -0.05],
      [r * 0.9, -0.02],
      [r, 0.005],
      [r * 0.85, 0.018],
      [r * 0.4, 0.026],
      [0, 0.028],
    ].map(([x, y]) => new THREE.Vector2(x, y))
    const lathe = new THREE.LatheGeometry(prof, 12)
    lathe.computeVertexNormals()
    b.geo(lathe, mat4(new V().copy(at).add(new V(0, 0.005 * root, 0))), (p) => {
      const y = p.y - at.y
      // vòng ngấn trên củ + phần vai xanh
      const ring = Math.sin(y * 260) > 0.75 ? 0.75 : 1
      return y > 0.02 ? K.rootTop : mix(K.rootDark, K.root, 0.6 + 0.4 * Math.min(1, (y + 0.06) / 0.06)).multiplyScalar(ring)
    })
  }
}

// ---------- Bắp cải ----------
const B = {
  outer: C('#4f8f48'),
  outerEdge: C('#3b7a3a'),
  outerBlue: C('#6a9e7c'),
  vein: C('#cfe5b8'),
  head: C('#b8dc8f'),
  headLight: C('#e2f2c4'),
  sprout: C('#82cc56'),
}

/** Lá bắp cải: rộng, cong lòng chảo, mép gợn, gân trắng toả ra */
function cabbageLeaf(b: Builder, at: THREE.Vector3, a: number, len: number, wid: number, lift: number, rnd: () => number) {
  const dir = new V(Math.sin(a), 0, Math.cos(a))
  const side = new V(Math.cos(a), 0, -Math.sin(a))
  const ph = rnd() * 6
  b.sheet(
    4,
    5,
    (u, v) => {
      const w = wid * Math.sin(Math.min(1, v * 0.9 + 0.12) * Math.PI) ** 0.7
      const ruffle = Math.sin(u * 7 + ph) * 0.006 * v
      return new V()
        .copy(at)
        .addScaledVector(dir, len * v)
        .addScaledVector(side, u * w)
        .add(new V(0, lift * Math.sin(v * Math.PI * 0.6) + (u * u * w * 0.55 + v * v * len * 0.25) * (0.6 + lift * 3) + ruffle, 0))
    },
    (u, v) => {
      const vein = Math.abs(u) < 0.12 || Math.abs(Math.sin((u * 2.5 - v * 1.2) * Math.PI)) < 0.12
      if (vein && v < 0.85) return mix(B.vein, B.outer, v * 0.6)
      return mix(mix(B.outer, B.outerBlue, 0.3 + 0.3 * Math.sin(ph)), B.outerEdge, Math.abs(u) * v)
    },
  )
}

function cabbagePlant(b: Builder, at: THREE.Vector3, g: number, rnd: () => number, _f: number | null, _fruits: FruitSpot[] | null) {
  const e = ease(g)
  const outer = g < 0.15 ? 3 : 7
  for (let i = 0; i < outer; i++) {
    const a = (i / outer) * Math.PI * 2 + rnd() * 0.4
    const len = (0.05 + 0.15 * e) * (0.85 + rnd() * 0.3)
    cabbageLeaf(b, at, a, len, len * 0.55, g < 0.15 ? 0.03 : 0.02 + 0.03 * e, rnd)
  }
  // bắp: lõi tròn + nhiều lớp lá ôm lấy
  const headG = clamp01((g - 0.3) / 0.7)
  if (headG > 0) {
    const R = 0.025 + 0.075 * ease(headG)
    const c = new V().copy(at).add(new V(0, R * 0.85, 0))
    b.geo(BALL, mat4(c, new THREE.Quaternion(), new V(R, R * 0.92, R)), (p) => mix(B.head, B.headLight, (p.y - c.y) / R))
    const wraps = 5
    for (let i = 0; i < wraps; i++) {
      const az = (i / wraps) * Math.PI * 2 + rnd()
      const span = 0.75 + rnd() * 0.3
      const rr = R * (1.03 + (i % 2) * 0.04)
      b.sheet(
        4,
        4,
        (u, v) => {
          const phi = az + u * span
          const theta = Math.PI * (0.92 - v * (0.62 + (i % 2) * 0.1)) // từ dưới đáy lên gần đỉnh
          const flare = 1 + v * v * 0.12
          return new V(Math.sin(theta) * Math.cos(phi) * rr * flare, -Math.cos(theta) * rr * 0.92, Math.sin(theta) * Math.sin(phi) * rr * flare).add(c)
        },
        (u, v) => (Math.abs(u) < 0.15 && v < 0.8 ? B.headLight : mix(B.head, mix(B.outer, B.head, 0.5), Math.abs(u) * 0.5 + (1 - v) * 0.3)),
      )
    }
  }
}

// ---------- Hàm dựng dùng chung cho cây mới ----------

const BALL2 = new THREE.IcosahedronGeometry(1, 2)
const PETAL = new THREE.SphereGeometry(1, 6, 4)

/** Cành / thân tròn thuôn từ `from` tới `to` */
function limb(b: Builder, from: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number, c0: THREE.Color, c1 = c0, sides = 7) {
  const dir = new V().subVectors(to, from)
  const len = dir.length()
  if (len < 1e-4) return
  const g = new THREE.CylinderGeometry(r1, r0, len, sides, 1, true)
  const mid = new V().addVectors(from, to).multiplyScalar(0.5)
  b.geo(g, mat4(mid, quatToward(dir)), (p) => mix(c0, c1, new V().subVectors(p, from).dot(dir) / (len * len)))
}

/** Lá bản rộng mọc từ `base` theo hướng `dir`, hơi lòng máng và rủ ở ngọn */
function broadLeaf(b: Builder, base: THREE.Vector3, dir: THREE.Vector3, len: number, wid: number, c0: THREE.Color, c1: THREE.Color, droop = 0.25) {
  const d = dir.clone().normalize()
  const up = Math.abs(d.y) > 0.95 ? new V(1, 0, 0) : new V(0, 1, 0)
  const side = new V().crossVectors(d, up).normalize()
  const nrm = new V().crossVectors(side, d).normalize()
  const vein = mix(c0, c1, 0.5).offsetHSL(0, -0.05, 0.08)
  b.sheet(
    2,
    4,
    (u, v) => {
      const w = wid * Math.sin(Math.min(1, v * 0.95 + 0.05) * Math.PI) ** 0.8
      return new V()
        .copy(base)
        .addScaledVector(d, len * v)
        .addScaledVector(side, u * w)
        .addScaledVector(nrm, u * u * w * 0.35 - v * v * len * droop)
    },
    (u, v) => (Math.abs(u) < 0.2 ? vein : mix(c0, c1, v * 0.7 + Math.abs(u) * 0.3)),
  )
}

/** Quả tròn: sáng dần lên phía trên; `sy` > 1 thì dài ra */
function fruitBall(b: Builder, p: THREE.Vector3, r: number, col: THREE.Color, light: THREE.Color, sy = 1, geo = BALL) {
  b.geo(geo, mat4(p, new THREE.Quaternion(), new V(r, r * sy, r)), (q) => mix(col, light, ((q.y - p.y) / (r * sy)) * 0.5 + 0.25))
}

/** Hoa nhỏ 5 cánh nhìn lên trời */
function blossom(b: Builder, p: THREE.Vector3, r: number, petal: THREE.Color, heart: THREE.Color) {
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2
    b.geo(PETAL, mat4(new V(p.x + Math.cos(a) * r * 0.6, p.y, p.z + Math.sin(a) * r * 0.6), new THREE.Quaternion(), new V(r * 0.55, r * 0.18, r * 0.55)), petal)
  }
  b.geo(PETAL, mat4(new V(p.x, p.y + r * 0.08, p.z), new THREE.Quaternion(), new V(r * 0.3, r * 0.2, r * 0.3)), heart)
}

/** Khối tán lá: cầu méo gồ ghề (mặt phẳng từng mảng kiểu low-poly), màu sẫm dưới sáng trên */
function foliage(b: Builder, c: THREE.Vector3, r: THREE.Vector3, c0: THREE.Color, c1: THREE.Color, seed: number) {
  const g = BALL2.clone()
  const pos = g.attributes.position as THREE.BufferAttribute
  const p = new V()
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i)
    const n = Math.sin(p.x * 5.1 + seed) * Math.sin(p.y * 6.3 + seed * 1.7) * Math.sin(p.z * 5.7 + seed * 0.6)
    p.multiplyScalar(1 + 0.14 * n)
    pos.setXYZ(i, p.x, p.y, p.z)
  }
  g.computeVertexNormals()
  b.geo(g, mat4(c, new THREE.Quaternion().setFromAxisAngle(new V(0, 1, 0), seed), r), (q) => {
    const k = (q.y - c.y) / r.y
    const j = Math.sin(q.x * 37 + q.z * 23 + q.y * 11) * 0.12
    return mix(c0, c1, k * 0.5 + 0.45 + j)
  })
}

/** Hướng ngang ngẫu nhiên kèm độ ngóc lên `y` */
const randDir = (rnd: () => number, y: number) => {
  const a = rnd() * Math.PI * 2
  return new V(Math.sin(a), y, Math.cos(a)).normalize()
}

// ---------- Cà chua: dây leo quấn cọc tre, chùm quả xanh → đỏ ----------
const T = {
  stake: C('#a07b4f'),
  stakeTop: C('#c7a57a'),
  stem: C('#4f8a2f'),
  stemTop: C('#7cbf4c'),
  leaf: C('#3d7f2c'),
  leafLight: C('#73b44a'),
  green: C('#7fbb4b'),
  red: C('#de2f1d'),
  redLight: C('#ff7a55'),
}

function tomatoPlant(b: Builder, at: THREE.Vector3, g: number, rnd: () => number, _f: number | null, fruits: FruitSpot[] | null) {
  const e = ease(g)
  const H = 0.08 + 0.72 * e
  if (g > 0.15) limb(b, new V(at.x + 0.05, at.y - 0.05, at.z), new V(at.x + 0.05, at.y + 0.85, at.z), 0.011, 0.009, T.stake, T.stakeTop, 5)
  const ph = rnd() * 6
  const nodes = 6
  const pts = Array.from({ length: nodes + 1 }, (_, k) => {
    const t = k / nodes
    return new V(at.x + 0.035 * Math.sin(t * 9 + ph) * Math.min(1, t * 3), at.y + H * t, at.z + 0.03 * Math.cos(t * 7 + ph) * t)
  })
  stalk(b, pts, 0.008, 0.004, T.stem, T.stemTop)
  for (let k = 1; k <= nodes; k++) {
    const n = pts[k]
    for (let l = 0; l < 2; l++) {
      const d = randDir(rnd, 0.25 + rnd() * 0.3)
      const len = (0.05 + 0.08 * e) * (1 - k / (nodes * 2.2))
      broadLeaf(b, n, d, len, len * 0.45, T.leaf, T.leafLight, 0.3)
    }
  }
  const fr = clamp01((g - 0.45) / 0.55)
  if (fr > 0) {
    const ripe = clamp01((g - 0.78) / 0.22)
    for (let k = 1; k <= 3; k++) {
      const n = pts[k + 1]
      for (let j = 0; j < 3; j++) {
        const d = randDir(rnd, 0)
        const r = (0.014 + 0.02 * ease(fr)) * (0.85 + rnd() * 0.3)
        const p = new V().copy(n).addScaledVector(d, 0.045 + r).add(new V(0, -r * 1.2, 0))
        const col = mix(T.green, T.red, ripe * (0.85 + rnd() * 0.3))
        if (fruits) {
          // Model treo trên cành; đỉnh trái gần nhánh (p.y), bán kính trái ≈ r
          fruits.push({ x: p.x, y: p.y - r * 2, z: p.z, scale: r * 2.4, rotY: k * 1.3 + j * 0.9 })
        } else {
          fruitBall(b, p, r, col, mix(T.green, T.redLight, ripe), 0.88)
          b.geo(PETAL, mat4(new V(p.x, p.y + r * 0.86, p.z), new THREE.Quaternion(), new V(r * 0.5, r * 0.12, r * 0.5)), T.stem)
        }
      }
    }
  }
}

// ---------- Bắp (ngô): thân cao, lá dài rủ, trái bắp bọc vỏ, cờ bắp trên ngọn ----------
const Z = {
  stem: C('#5e9a36'),
  stemTop: C('#8cc15a'),
  leaf: C('#3f8a2e'),
  leafLight: C('#8fca5c'),
  leafRipe: C('#b7a649'),
  husk: C('#7fb550'),
  huskRipe: C('#c9c27a'),
  kernel: C('#f4cf45'),
  silk: C('#9a5a2a'),
  tassel: C('#d9c27a'),
}

function cornPlant(b: Builder, at: THREE.Vector3, g: number, rnd: () => number, _f: number | null, fruits: FruitSpot[] | null) {
  const e = ease(g)
  const ripe = clamp01((g - 0.8) / 0.2)
  const H = 0.08 + 1.25 * e
  const lean = new V((rnd() - 0.5) * 0.06, 0, (rnd() - 0.5) * 0.06)
  const pts = [0, 0.25, 0.5, 0.75, 1].map((t) => new V().copy(at).addScaledVector(lean, t * t).add(new V(0, H * t, 0)))
  if (g > 0.12) stalk(b, pts, 0.014, 0.007, Z.stem, Z.stemTop)
  const leaves = g < 0.12 ? 3 : 7
  for (let l = 0; l < leaves; l++) {
    const t = g < 0.12 ? 0 : 0.12 + (l / leaves) * 0.8
    const k = Math.min(3, Math.floor(t * 4))
    const base = new V().lerpVectors(pts[k], pts[k + 1], t * 4 - k)
    const a = l * Math.PI * 0.95 + rnd() * 0.5
    const len = (0.12 + 0.3 * e) * (1 - t * 0.45)
    bladeLeaf(b, base, a, len * 0.8, 0.02 + 0.014 * e, len * 0.45, len * 0.5, mix(Z.leaf, Z.leafRipe, ripe * 0.6), mix(Z.leafLight, Z.leafRipe, ripe), (rnd() - 0.5) * 1.2, 6)
  }
  const cob = clamp01((g - 0.5) / 0.5)
  if (cob > 0) {
    const a = rnd() * Math.PI * 2
    const base = new V().lerpVectors(pts[2], pts[3], 0.2)
    const dir = new V(Math.sin(a) * 0.45, 1, Math.cos(a) * 0.45).normalize()
    const L = 0.05 + 0.08 * ease(cob)
    const c = new V().copy(base).addScaledVector(dir, L * 0.75).addScaledVector(new V(Math.sin(a), 0, Math.cos(a)), 0.02)
    const q = quatToward(dir)
    if (fruits) {
      // Bắp dựng cạnh thân, tâm ở c, chiều dài ~L
      fruits.push({ x: c.x, y: c.y - L * 0.4, z: c.z, scale: L * 1.6, rotY: a })
      // Giữ nguyên số lần gọi rnd() để không lệch RNG stream
      for (let s = 0; s < 4; s++) randDir(rnd, -0.3)
    } else {
      b.geo(BALL, mat4(c, q, new V(L * 0.3, L, L * 0.3)), (p) => mix(mix(Z.husk, Z.huskRipe, ripe), Z.kernel, clamp01((new V().subVectors(p, c).dot(dir) / L - 0.55) * 3) * ripe))
      const tip = new V().copy(c).addScaledVector(dir, L)
      for (let s = 0; s < 4; s++) limb(b, tip, new V().copy(tip).addScaledVector(randDir(rnd, -0.3), 0.03 * cob), 0.002, 0.001, Z.silk, Z.silk, 3)
    }
  }
  const tas = clamp01((g - 0.6) / 0.4)
  if (tas > 0) {
    const top = pts[4]
    for (let s = 0; s < 5; s++) {
      const d = randDir(rnd, 1.2 - s * 0.15)
      limb(b, top, new V().copy(top).addScaledVector(d, 0.1 * tas).add(new V(0, -0.02 * s * tas, 0)), 0.003, 0.0015, Z.tassel, Z.tassel, 3)
    }
  }
}

// ---------- Bí ngô: dây bò, lá to, quả có múi xanh → cam ----------
const P = {
  vine: C('#5a8f34'),
  leaf: C('#3c7a2c'),
  leafLight: C('#7fb555'),
  green: C('#5d8c3a'),
  orange: C('#e8781b'),
  orangeLight: C('#ffad4a'),
  stem: C('#6b5a2a'),
}

/** Quả bí: cầu dẹt có 8 múi, lõm ở cuống */
const PUMPKIN = (() => {
  const g = new THREE.SphereGeometry(1, 32, 18)
  const pos = g.attributes.position as THREE.BufferAttribute
  const p = new V()
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i)
    const phi = Math.atan2(p.z, p.x)
    const rib = 0.9 + 0.1 * Math.abs(Math.cos(phi * 4))
    const pole = 1 - 0.22 * Math.exp(-(((1 - Math.abs(p.y)) / 0.12) ** 2))
    pos.setXYZ(i, p.x * rib, p.y * 0.72 * pole, p.z * rib)
  }
  g.computeVertexNormals()
  return g
})()

function pumpkinPlant(b: Builder, at: THREE.Vector3, g: number, rnd: () => number, _f: number | null, fruits: FruitSpot[] | null) {
  const e = ease(g)
  const ph = rnd() * 6
  const vine = Array.from({ length: 7 }, (_, k) => {
    const t = k / 6
    const a = ph + t * 3.6
    return new V(at.x + Math.cos(a) * 0.32 * t * e, at.y + 0.01, at.z + Math.sin(a) * 0.32 * t * e)
  })
  if (g > 0.1) stalk(b, vine, 0.008, 0.005, P.vine, P.vine)
  const leaves = g < 0.12 ? 2 : 7
  for (let l = 0; l < leaves; l++) {
    const n = g < 0.12 ? at : vine[1 + (l % 6)]
    const len = (0.05 + 0.15 * e) * (0.8 + rnd() * 0.4)
    const d = randDir(rnd, 0.9 + rnd() * 0.6)
    const stem = new V().copy(n).addScaledVector(d, len * 0.5)
    limb(b, n, stem, 0.004, 0.003, P.vine, P.vine, 4)
    broadLeaf(b, stem, new V(d.x, 0.15, d.z), len, len * 0.8, P.leaf, P.leafLight, 0.15)
  }
  const fr = clamp01((g - 0.3) / 0.7)
  if (fr > 0) {
    const R = 0.035 + 0.15 * ease(fr)
    const ripe = clamp01((g - 0.6) / 0.4)
    const c = new V(at.x - 0.05, at.y + R * 0.66, at.z + 0.04)
    if (fruits) {
      // Bí ngồi trên đất; GLB có đáy ở y=0 nên đặt spot.y = at.y (bí trên mặt đất)
      fruits.push({ x: c.x, y: at.y, z: c.z, scale: R * 2.0, rotY: ph })
    } else {
      b.geo(PUMPKIN, mat4(c, new THREE.Quaternion().setFromAxisAngle(new V(0, 1, 0), ph), new V(R, R, R)), (p) => {
        const phi = Math.atan2(p.z - c.z, p.x - c.x)
        const groove = 1 - 0.18 * Math.exp(-((Math.abs(Math.cos(phi * 4 - ph * 4)) / 0.25) ** 2))
        return mix(P.green, mix(P.orange, P.orangeLight, (p.y - c.y) / R + 0.3), ripe).multiplyScalar(groove)
      })
      limb(b, new V(c.x, c.y + R * 0.6, c.z), new V(c.x + 0.02, c.y + R * 0.72 + 0.04, c.z), 0.012 * (0.5 + fr), 0.008, P.stem, P.vine, 6)
    }
  }
}

// ---------- Dâu tây: khóm lá 3 chét, hoa trắng → quả xanh trắng → đỏ ----------
const S = {
  stem: C('#5f9a3a'),
  leaf: C('#2f7a2c'),
  leafLight: C('#6cb04a'),
  white: C('#f7f7ef'),
  heart: C('#f2c531'),
  unripe: C('#dfe9b8'),
  red: C('#d9152a'),
  redLight: C('#ff5a5a'),
}

function strawberryPlant(b: Builder, at: THREE.Vector3, g: number, rnd: () => number, f: number | null, fruits: FruitSpot[] | null) {
  const e = ease(g)
  const leaves = g < 0.2 ? 3 : 6
  for (let l = 0; l < leaves; l++) {
    const d = randDir(rnd, 1.1 + rnd() * 0.5)
    const len = (0.04 + 0.08 * e) * (0.8 + rnd() * 0.4)
    const tip = new V().copy(at).addScaledVector(d, len)
    limb(b, at, tip, 0.003, 0.002, S.stem, S.stem, 4)
    for (let k = -1; k <= 1; k++) {
      const a = Math.atan2(d.x, d.z) + k * 0.9
      broadLeaf(b, tip, new V(Math.sin(a), 0.35, Math.cos(a)), 0.03 + 0.025 * e, 0.016 + 0.012 * e, S.leaf, S.leafLight, 0.2)
    }
  }
  if (f === null) return
  for (let k = 0; k < 3; k++) {
    const d = randDir(rnd, 0)
    const p = new V().copy(at).addScaledVector(d, 0.07 + rnd() * 0.03)
    if (f < 0.25) {
      blossom(b, p.add(new V(0, 0.05, 0)), 0.016, S.white, S.heart)
      continue
    }
    const k2 = ease((f - 0.25) / 0.75)
    const r = 0.009 + 0.014 * k2
    if (fruits) {
      // Dâu đặt trên đất; scale ≈ chiều cao trái (= r * 2.5)
      fruits.push({ x: p.x, y: at.y, z: p.z, scale: r * 2.6, rotY: k * 2.1 })
    } else {
      p.y += r * 1.1
      const col = mix(S.unripe, S.red, clamp01((f - 0.5) / 0.5))
      b.geo(BALL, mat4(p, new THREE.Quaternion(), new V(r, r * 1.25, r)), (q) => mix(col, S.unripe, clamp01((q.y - p.y) / r - 0.4)).lerp(S.redLight, 0.1))
      b.geo(PETAL, mat4(new V(p.x, p.y + r * 1.15, p.z), new THREE.Quaternion(), new V(r * 0.8, r * 0.15, r * 0.8)), S.stem)
    }
  }
}

// ---------- Việt quất: bụi cành mảnh, tán nhiều khối nhỏ, chùm quả xanh → tím → xanh lam ----------
const U = {
  wood: C('#7a4b34'),
  leaf: C('#2f6b3a'),
  leafLight: C('#6aa35a'),
  flower: C('#f6eef0'),
  green: C('#a9c97a'),
  purple: C('#9a4f7a'),
  blue: C('#33478f'),
  bloom: C('#6f80b8'),
}

function blueberryPlant(b: Builder, at: THREE.Vector3, g: number, rnd: () => number, f: number | null, _fruits: FruitSpot[] | null) {
  const s = 0.2 + 0.8 * ease(g)
  const H = 0.78 * s
  const clumps: { c: THREE.Vector3; r: THREE.Vector3 }[] = []
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + rnd() * 0.5
    const rad = k === 0 ? 0 : 0.17 * s
    const c = new V(at.x + Math.sin(a) * rad, at.y + H * (k === 0 ? 0.85 : 0.5 + rnd() * 0.25), at.z + Math.cos(a) * rad)
    const rr = 0.13 * s * (0.85 + rnd() * 0.3)
    clumps.push({ c, r: new V(rr, rr * 0.85, rr) })
    limb(b, at, new V().lerpVectors(at, c, 0.8), 0.012 * s, 0.006 * s, U.wood, U.wood, 5)
  }
  clumps.forEach(({ c, r }, k) => foliage(b, c, r, U.leaf, U.leafLight, k * 1.7 + 3))
  if (f === null) return
  for (let k = 0; k < 9; k++) {
    const { c, r } = clumps[1 + (k % 6)]
    const d = randDir(rnd, -0.2 + rnd() * 0.6)
    const base = new V(c.x + d.x * r.x * 0.95, c.y + d.y * r.y * 0.95, c.z + d.z * r.z * 0.95)
    for (let j = 0; j < 3; j++) {
      const p = new V().copy(base).add(new V((rnd() - 0.5) * 0.03, -j * 0.012, (rnd() - 0.5) * 0.03))
      if (f < 0.25) {
        b.geo(PETAL, mat4(p, new THREE.Quaternion(), new V(0.009, 0.013, 0.009)), U.flower)
        continue
      }
      const r2 = 0.007 + 0.009 * ease((f - 0.25) / 0.75)
      const t = clamp01((f - 0.45) / 0.55)
      const col = t < 0.5 ? mix(U.green, U.purple, t * 2) : mix(U.purple, U.blue, t * 2 - 1)
      fruitBall(b, p, r2, col, mix(col, U.bloom, 0.6))
    }
  }
}

// ---------- Cây ăn trái: thân gỗ, cành toả, tán lá riêng lẻ, hoa rồi quả ----------
type TreeStyle = {
  bark: THREE.Color
  barkLight: THREE.Color
  leaf: THREE.Color
  leafLight: THREE.Color
  blossom: THREE.Color
  unripe: THREE.Color
  ripe: THREE.Color
  ripeLight: THREE.Color
  r: number       // bán kính quả
  sy: number      // độ dài quả
  crown: number   // độ cao tán
  fruits: number
  leafLen: number    // chiều dài lá
  leafWid: number    // chiều rộng lá (táo tròn, đào/xoài hẹp)
  leafDroop: number  // độ rủ lá
  leafDensity: number
  fruitMinY: number  // góc y thấp nhất khi đặt quả
  fruitMaxY: number
}

const TREES: Record<'apple' | 'orange' | 'peach' | 'mango', TreeStyle> = {
  apple: {
    bark: C('#6b4a33'), barkLight: C('#8a6648'), leaf: C('#3d7a32'), leafLight: C('#86bd55'),
    blossom: C('#fbe9ee'), unripe: C('#9cc25a'), ripe: C('#cf2a26'), ripeLight: C('#ff6a48'),
    r: 0.05, sy: 0.92, crown: 0.9, fruits: 14,
    leafLen: 0.065, leafWid: 0.036, leafDroop: 0.3, leafDensity: 20,
    fruitMinY: -0.6, fruitMaxY: 0.1,
  },
  orange: {
    bark: C('#5e4a36'), barkLight: C('#7d6750'), leaf: C('#245e2a'), leafLight: C('#5f9a45'),
    blossom: C('#fffdf4'), unripe: C('#6d9a3a'), ripe: C('#f28518'), ripeLight: C('#ffb347'),
    r: 0.048, sy: 1, crown: 1, fruits: 16,
    leafLen: 0.08, leafWid: 0.028, leafDroop: 0.18, leafDensity: 24,
    fruitMinY: -0.65, fruitMaxY: 0.0,
  },
  peach: {
    bark: C('#5a3b2c'), barkLight: C('#7c5540'), leaf: C('#4f8a3a'), leafLight: C('#9cc865'),
    blossom: C('#f7a8c4'), unripe: C('#b9c96a'), ripe: C('#f59a6a'), ripeLight: C('#e2484a'),
    r: 0.05, sy: 1, crown: 0.85, fruits: 13,
    // lá đào hẹp dài, rủ nhẹ — đặc trưng
    leafLen: 0.11, leafWid: 0.021, leafDroop: 0.38, leafDensity: 22,
    fruitMinY: -0.45, fruitMaxY: 0.3,
  },
  mango: {
    bark: C('#5c4433'), barkLight: C('#7a5d46'), leaf: C('#1f5a2c'), leafLight: C('#4f8f42'),
    blossom: C('#f3e7b0'), unripe: C('#6c9c3c'), ripe: C('#f2b52e'), ripeLight: C('#f06a2a'),
    r: 0.042, sy: 1.45, crown: 1.2, fruits: 12,
    // lá xoài to dài, cứng hơn, màu xanh thẫm
    leafLen: 0.13, leafWid: 0.036, leafDroop: 0.22, leafDensity: 26,
    fruitMinY: -0.75, fruitMaxY: -0.05,
  },
}

/** Tán lá gồm nhiều lá riêng lẻ dùng broadLeaf(), đặt ngẫu nhiên trong hình cầu `rv` */
function leafCluster(b: Builder, c: THREE.Vector3, rv: THREE.Vector3, st: TreeStyle, seed: number) {
  let s = (Math.round(seed * 9999) | 1) >>> 0
  const rng = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 }
  for (let i = 0; i < st.leafDensity; i++) {
    const theta = rng() * Math.PI * 2
    const phi = Math.acos(2 * rng() - 1)
    const rad = 0.35 + rng() * 0.65
    const p = new V(
      c.x + rv.x * rad * Math.sin(phi) * Math.cos(theta),
      c.y + rv.y * rad * Math.cos(phi),
      c.z + rv.z * rad * Math.sin(phi) * Math.sin(theta),
    )
    const dir = new V().subVectors(p, c)
    dir.y += 0.4 + rng() * 0.3
    dir.x += (rng() - 0.5) * 0.55
    dir.z += (rng() - 0.5) * 0.55
    dir.normalize()
    broadLeaf(b, p, dir, st.leafLen * (0.75 + rng() * 0.5), st.leafWid * (0.8 + rng() * 0.4), st.leaf, st.leafLight, st.leafDroop * (0.7 + rng() * 0.6))
  }
}

function fruitTree(st: TreeStyle) {
  return (b: Builder, at: THREE.Vector3, g: number, rnd: () => number, f: number | null, fruits: FruitSpot[] | null) => {
    const s = 0.15 + 0.85 * ease(g)
    const H = 1.4 * s
    const R = 0.3 * s
    const top = new V(at.x + (rnd() - 0.5) * 0.04 * s, at.y + H * 0.36, at.z + (rnd() - 0.5) * 0.04 * s)
    limb(b, new V(at.x, at.y - 0.05, at.z), top, 0.075 * s, 0.055 * s, st.bark, st.barkLight, 8)
    const crownY = at.y + H * 0.66
    const clumps: { c: THREE.Vector3; r: THREE.Vector3 }[] = []
    const n = 7
    for (let k = 0; k < n; k++) {
      const a = (k / (n - 1)) * Math.PI * 2 + rnd() * 0.5
      const rad = k === 0 ? 0 : R * (0.7 + rnd() * 0.25)
      const c = new V(at.x + Math.sin(a) * rad, crownY + (k === 0 ? R * 0.7 * st.crown : (rnd() - 0.45) * R * 0.8 * st.crown), at.z + Math.cos(a) * rad)
      const rr = R * (0.66 + rnd() * 0.18)
      clumps.push({ c, r: new V(rr, rr * 0.85 * st.crown, rr) })
      limb(b, top, new V().lerpVectors(top, c, 0.75), 0.035 * s, 0.014 * s, st.bark, st.barkLight, 6)
    }
    clumps.forEach(({ c, r }, k) => leafCluster(b, c, r, st, k * 2.3 + 1))
    if (f === null) return
    for (let k = 0; k < st.fruits; k++) {
      const { c, r } = clumps[1 + (k % (n - 1))]
      const d = randDir(rnd, st.fruitMinY + rnd() * (st.fruitMaxY - st.fruitMinY))
      const surf = new V(c.x + d.x * r.x * 0.92, c.y + d.y * r.y * 0.92, c.z + d.z * r.z * 0.92)
      if (f < 0.2) {
        blossom(b, surf.add(new V(0, 0.01, 0)), 0.03, st.blossom, mix(st.blossom, C('#f2c531'), 0.7))
        continue
      }
      const fr = st.r * (0.35 + 0.65 * ease((f - 0.2) / 0.8)) * (0.9 + rnd() * 0.2)
      const ripe = clamp01((f - 0.55) / 0.45) * (0.85 + rnd() * 0.15)
      const p = new V(surf.x, surf.y - fr * st.sy * 0.9, surf.z)
      if (fruits) {
        // Trái treo trên cành: đỉnh trái gần surf, GLB có đáy ở y=0 → spot.y = đáy trái
        fruits.push({ x: surf.x, y: surf.y - fr * 2.2, z: surf.z, scale: fr * 2.2, rotY: k * 0.63 })
      } else {
        const col = mix(st.unripe, st.ripe, ripe)
        const hi = mix(st.unripe, st.ripeLight, ripe)
        // đào / táo / xoài: má ửng một bên; cam: sáng đều
        b.geo(BALL, mat4(p, new THREE.Quaternion(), new V(fr, fr * st.sy, fr)), (q) => {
          const side = (q.x - p.x) * d.x + (q.z - p.z) * d.z
          return mix(col, hi, clamp01(side / fr) * 0.7 + clamp01((q.y - p.y) / (fr * st.sy)) * 0.2)
        })
        limb(b, new V(p.x, p.y + fr * st.sy * 0.9, p.z), new V(surf.x, surf.y + 0.015, surf.z), 0.0035, 0.003, st.bark, st.bark, 3)
      }
    }
  }
}

// ---------- Ghép cả ô ----------

type Spot = { x: number; z: number }
type PlantFn = (b: Builder, at: THREE.Vector3, g: number, rnd: () => number, f: number | null, fruits: FruitSpot[] | null) => void

/**
 * Cây nào sẽ dùng model GLB thay cho trái procedural.
 * Nếu true: cropGeometry() truyền mảng fruits cho plant function, bỏ qua vẽ trái.
 */
const HAS_GLB_FRUITS: Partial<Record<CropId, boolean>> = {
  tomato: true,
  corn: true,
  pumpkin: true,
  strawberry: true,
  apple: true,
  orange: true,
  peach: true,
  mango: true,
}
const CENTER: Spot[] = [{ x: 0, z: 0 }]
const LAYOUT: Record<CropId, Spot[]> = {
  wheat: SOIL_ROWS.flatMap((z) => [-0.32, -0.16, 0, 0.16, 0.32].map((x) => ({ x, z }))),
  carrot: SOIL_ROWS.flatMap((z) => [-0.28, -0.09, 0.09, 0.28].map((x) => ({ x, z }))),
  cabbage: [-0.22, 0.22].flatMap((z) => [-0.22, 0.22].map((x) => ({ x, z }))),
  tomato: [-0.22, 0.22].flatMap((z) => [-0.22, 0.22].map((x) => ({ x, z }))),
  corn: [-0.2, 0.2].flatMap((z) => [-0.3, 0, 0.3].map((x) => ({ x, z }))),
  pumpkin: CENTER,
  strawberry: [-0.22, 0.22].flatMap((z) => [-0.28, 0, 0.28].map((x) => ({ x, z }))),
  blueberry: CENTER,
  apple: CENTER,
  orange: CENTER,
  peach: CENTER,
  mango: CENTER,
}
const PLANT: Record<CropId, PlantFn> = {
  wheat: wheatPlant,
  carrot: carrotPlant,
  cabbage: cabbagePlant,
  tomato: tomatoPlant,
  corn: cornPlant,
  pumpkin: pumpkinPlant,
  strawberry: strawberryPlant,
  blueberry: blueberryPlant,
  apple: fruitTree(TREES.apple),
  orange: fruitTree(TREES.orange),
  peach: fruitTree(TREES.peach),
  mango: fruitTree(TREES.mango),
}

type CropBuild = { geometry: THREE.BufferGeometry; fruits: FruitSpot[] }
const cache = new Map<string, CropBuild>()

/**
 * Hình cả ô cây ở bậc lớn `stage` (0..STAGES, STAGES = lớn hẳn) trên mô đất kiểu `variant`.
 * `fruitStage`: bậc chín của lứa quả (cây lâu năm), null = chưa ra quả.
 * Trả về `{ geometry, fruits }`: fruits là mảng vị trí để render GLB thay trái procedural (nếu crop có map GLB).
 */
export function cropGeometry(crop: CropId, stage: number, variant: number, fruitStage: number | null = null): CropBuild {
  const key = `${crop}:${stage}:${variant}:${fruitStage}`
  let cached = cache.get(key)
  if (!cached) {
    const b = new Builder()
    const fruits: FruitSpot[] = []
    const useGlb = !!HAS_GLB_FRUITS[crop]
    const rnd = mulberry32(1000 + variant * 31 + crop.length * 7 + crop.charCodeAt(0))
    const grow = stage / STAGES
    const perennial = LAYOUT[crop] === CENTER || crop === 'strawberry'
    const fruit = fruitStage === null ? null : fruitStage / STAGES
    for (const s of LAYOUT[crop]) {
      const x = s.x + (rnd() - 0.5) * 0.04
      const z = s.z + (rnd() - 0.5) * 0.03
      const at = new V(x, soilShape(x, z, variant).h - 0.008, z)
      // mỗi cây lớn hơi khác nhau một chút (cây lâu năm đã lớn thì giữ nguyên cỡ)
      PLANT[crop](b, at, perennial && grow >= 1 ? 1 : clamp01(grow * (0.92 + rnd() * 0.16)), rnd, fruit, useGlb ? fruits : null)
    }
    const g = b.build()
    g.computeBoundingBox()
    cached = { geometry: g, fruits }
    cache.set(key, cached)
  }
  return cached
}

/** Bậc lớn từ tiến độ 0..1 */
export const stageOf = (g: number) => (g >= 1 ? STAGES : Math.min(STAGES - 1, Math.floor(g * STAGES)))

/** Vật liệu chung: hai mặt, màu theo đỉnh, lá đung đưa theo gió (càng cao càng lắc) */
export const windTime = { value: 0 }
function windMaterial(start: number, amount: number) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.72 })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windTime
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float k = max(0.0, position.y - ${start.toFixed(3)});
          float w = sin(uTime * 1.8 + wp.x * 1.3 + wp.z * 0.9) + 0.4 * sin(uTime * 3.1 + wp.x * 3.0);
          transformed.x += w * k * ${amount.toFixed(3)};
          transformed.z += w * k * ${(amount / 2).toFixed(3)};
        }`,
      )
  }
  m.customProgramCacheKey = () => `wind-${start}-${amount}`
  return m
}
export const cropMaterial = windMaterial(0.12, 0.12)
/** Cây ăn trái cao: chỉ tán lá lắc nhẹ */
export const treeMaterial = windMaterial(0.5, 0.035)
