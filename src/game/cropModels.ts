import * as THREE from 'three'
import type { CropId } from './crops'
import { SOIL_ROWS, soilShape } from './soil'
import { mulberry32 } from './terrain'

/*
 * Mô hình cây trồng 3D dựng bằng code: lá là dải cong (có gân, màu chuyển từ gốc ra ngọn),
 * bông lúa xếp hạt, lá cà rốt kép, bắp cải cuộn nhiều lớp lá.
 * Mỗi ô đất ghép thành MỘT hình (tô màu theo đỉnh) để nhẹ máy; tiến độ lớn chia thành STAGES bậc, mỗi bậc dựng một lần rồi dùng lại.
 */

export const STAGES = 8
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

function wheatPlant(b: Builder, at: THREE.Vector3, g: number, rnd: () => number) {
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

function carrotPlant(b: Builder, at: THREE.Vector3, g: number, rnd: () => number) {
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

function cabbagePlant(b: Builder, at: THREE.Vector3, g: number, rnd: () => number) {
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

// ---------- Ghép cả ô ----------

type Spot = { x: number; z: number }
const LAYOUT: Record<CropId, Spot[]> = {
  wheat: SOIL_ROWS.flatMap((z) => [-0.32, -0.16, 0, 0.16, 0.32].map((x) => ({ x, z }))),
  carrot: SOIL_ROWS.flatMap((z) => [-0.28, -0.09, 0.09, 0.28].map((x) => ({ x, z }))),
  cabbage: [-0.22, 0.22].flatMap((z) => [-0.22, 0.22].map((x) => ({ x, z }))),
}
const PLANT = { wheat: wheatPlant, carrot: carrotPlant, cabbage: cabbagePlant }

const cache = new Map<string, THREE.BufferGeometry>()

/** Hình cả ô cây ở bậc lớn `stage` (0..STAGES, STAGES = chín) trên mô đất kiểu `variant` */
export function cropGeometry(crop: CropId, stage: number, variant: number) {
  const key = `${crop}:${stage}:${variant}`
  let g = cache.get(key)
  if (!g) {
    const b = new Builder()
    const rnd = mulberry32(1000 + variant * 31 + crop.length * 7)
    const grow = stage / STAGES
    for (const s of LAYOUT[crop]) {
      const x = s.x + (rnd() - 0.5) * 0.04
      const z = s.z + (rnd() - 0.5) * 0.03
      const at = new V(x, soilShape(x, z, variant).h - 0.008, z)
      // mỗi cây lớn hơi khác nhau một chút
      PLANT[crop](b, at, clamp01(grow * (0.92 + rnd() * 0.16)), rnd)
    }
    g = b.build()
    cache.set(key, g)
  }
  return g
}

/** Bậc lớn từ tiến độ 0..1 */
export const stageOf = (g: number) => (g >= 1 ? STAGES : Math.min(STAGES - 1, Math.floor(g * STAGES)))

/** Vật liệu chung: hai mặt, màu theo đỉnh, lá đung đưa nhẹ theo gió (càng cao càng lắc) */
export const windTime = { value: 0 }
export const cropMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.72 })
cropMaterial.onBeforeCompile = (shader) => {
  shader.uniforms.uTime = windTime
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float uTime;')
    .replace(
      '#include <begin_vertex>',
      /* glsl */ `#include <begin_vertex>
      {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float k = max(0.0, position.y - 0.12);
        float w = sin(uTime * 1.8 + wp.x * 1.3 + wp.z * 0.9) + 0.4 * sin(uTime * 3.1 + wp.x * 3.0);
        transformed.x += w * k * 0.12;
        transformed.z += w * k * 0.06;
      }`,
    )
}
