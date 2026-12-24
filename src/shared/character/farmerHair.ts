import * as THREE from 'three'
import { headBase, taperedTube } from './farmerHead'

/**
 * Tóc nhân vật: một lớp "mũ tóc" ôm theo đầu (ngoài đường chân tóc thì lặn xuống dưới da
 * nên mép tóc tự khớp với trán, thái dương, quanh tai), cộng thêm các lọn tóc thuôn nhọn
 * làm mái lệch, tóc mai và đuôi tóc gáy.
 */

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** Đường chân tóc: độ cao (y chuẩn hóa −1..1) theo góc phương vị |az| (0 = trước mặt, π = sau gáy) */
const HAIRLINE: [number, number][] = [
  [0, 0.42], // giữa trán
  [0.55, 0.38],
  [0.95, 0.26], // thái dương
  [1.12, 0.0],
  [1.24, -0.12], // tóc mai trước tai
  [1.36, 0.06],
  [1.45, 0.22], // vòng qua trên tai
  [1.8, 0.24],
  [2.0, -0.1], // sau tai
  [2.4, -0.5],
  [Math.PI, -0.6], // gáy
]
function hairline(az: number) {
  const a = Math.abs(az)
  for (let i = 1; i < HAIRLINE.length; i++) {
    const [a1, y1] = HAIRLINE[i]
    if (a <= a1) {
      const [a0, y0] = HAIRLINE[i - 1]
      return y0 + ((y1 - y0) * (a - a0)) / (a1 - a0)
    }
  }
  return HAIRLINE[HAIRLINE.length - 1][1]
}

function buildCap() {
  const g = new THREE.SphereGeometry(1, 120, 80)
  const pos = g.attributes.position as THREE.BufferAttribute
  const n = new THREE.Vector3()
  const p = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    n.fromBufferAttribute(pos, i)
    const az = Math.atan2(n.x, n.z)
    const mask = smooth(-0.03, 0.05, n.y - hairline(az))
    // dày hơn ở đỉnh và sau đầu (phồng tóc), có rãnh theo từng mảng tóc
    // (mỏng dần ở phần nằm trong mũ để không đâm xuyên dải băng mũ)
    const volume = (0.015 + 0.01 * smooth(0.5, 2.6, Math.abs(az))) * (1 - 0.6 * smooth(0.3, 0.6, n.y))
    const groove = 0.0022 * Math.sin(az * 34 + n.y * 6) * (1 - n.y * n.y)
    const h = mask * (volume + groove) - (1 - mask) * 0.02
    headBase(n, p).addScaledVector(n, h)
    pos.setXYZ(i, p.x, p.y, p.z)
  }
  g.computeVertexNormals()
  return g
}

/** Điểm trên đầu theo góc phương vị `az`, độ cao chuẩn hóa `ny`, nhô ra `lift` */
function at(az: number, ny: number, lift: number) {
  const hr = Math.sqrt(1 - ny * ny)
  const n = new THREE.Vector3(Math.sin(az) * hr, ny, Math.cos(az) * hr)
  return headBase(n).addScaledVector(n, lift)
}

/** Lọn tóc: gốc nằm trong lớp tóc, phồng ra ở giữa rồi thuôn nhọn ở ngọn */
function lock(path: [number, number, number][], radius: number) {
  return taperedTube(
    path.map(([az, ny, lift]) => at(az, ny, lift)),
    radius,
    (u) => Math.max(0.04, Math.sin(Math.min(1, u * 3) * (Math.PI / 2)) * (1 - u) ** 0.7),
    0.55,
  )
}

// Mái lệch sang trái nhân vật (+x): các lọn chải từ đỉnh xuống trán rồi hất ngang
const FRINGE: [number, number, number][][] = [
  [[-0.62, 0.72, 0.016], [-0.5, 0.5, 0.026], [-0.36, 0.34, 0.016], [-0.24, 0.27, 0.007]],
  [[-0.42, 0.76, 0.016], [-0.28, 0.52, 0.03], [-0.1, 0.36, 0.018], [0.04, 0.28, 0.008]],
  [[-0.22, 0.78, 0.016], [-0.06, 0.53, 0.032], [0.14, 0.37, 0.019], [0.3, 0.3, 0.008]],
  [[-0.02, 0.78, 0.016], [0.16, 0.54, 0.032], [0.38, 0.38, 0.019], [0.56, 0.31, 0.008]],
  [[0.2, 0.77, 0.016], [0.4, 0.54, 0.03], [0.62, 0.38, 0.018], [0.8, 0.28, 0.008]],
  [[0.42, 0.74, 0.016], [0.62, 0.52, 0.027], [0.82, 0.34, 0.016], [0.98, 0.2, 0.008]],
  [[-0.8, 0.7, 0.016], [-0.82, 0.5, 0.024], [-0.88, 0.32, 0.015], [-0.95, 0.18, 0.007]],
  [[0.05, 0.8, 0.02], [0.1, 0.58, 0.04], [0.24, 0.45, 0.028], [0.36, 0.4, 0.014]], // lọn phồng phía trên
]
// Tóc mai trước tai và vài lọn đuôi tóc ở gáy
const SIDE: [number, number, number][][] = [1, -1].flatMap((s) => [
  [[1.1 * s, 0.32, 0.02], [1.16 * s, 0.12, 0.022], [1.22 * s, -0.06, 0.014], [1.25 * s, -0.16, 0.007]],
  [[2.1 * s, 0.1, 0.024], [2.25 * s, -0.15, 0.028], [2.4 * s, -0.42, 0.02], [2.45 * s, -0.58, 0.01]],
  [[2.6 * s, 0.0, 0.026], [2.7 * s, -0.28, 0.03], [2.78 * s, -0.55, 0.022], [2.82 * s, -0.7, 0.01]],
])
const NAPE: [number, number, number][][] = [
  [[Math.PI, 0.0, 0.026], [Math.PI, -0.3, 0.03], [3.1, -0.58, 0.022], [3.05, -0.74, 0.01]],
]

export const hairCapGeometry = buildCap()
export const hairLockGeometries = [
  ...FRINGE.map((p) => lock(p, 0.03)),
  ...SIDE.map((p) => lock(p, 0.026)),
  ...NAPE.map((p) => lock(p, 0.028)),
]

/** Texture sợi tóc: nhiều sợi sáng tối chạy song song; `alongX` = sợi chạy theo trục u */
function strandTexture(alongX: boolean, repeatU: number, repeatV: number) {
  const s = 256
  const cv = document.createElement('canvas')
  cv.width = cv.height = s
  const g = cv.getContext('2d')!
  g.fillStyle = '#5e3219'
  g.fillRect(0, 0, s, s)
  for (let i = 0; i < 600; i++) {
    const a = Math.random() * s
    const light = Math.random() < 0.4
    g.strokeStyle = light ? `rgba(196,128,74,${0.12 + Math.random() * 0.2})` : `rgba(38,16,6,${0.12 + Math.random() * 0.22})`
    g.lineWidth = 0.6 + Math.random() * 1.4
    g.beginPath()
    if (alongX) {
      g.moveTo(0, a)
      g.lineTo(s, a + (Math.random() - 0.5) * 4)
    } else {
      g.moveTo(a, 0)
      g.lineTo(a + (Math.random() - 0.5) * 4, s)
    }
    g.stroke()
  }
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(repeatU, repeatV)
  t.anisotropy = 8
  return t
}

// Mũ tóc: u quanh đầu, v từ đỉnh xuống → sợi dọc. Lọn tóc (TubeGeometry): u dọc lọn → sợi theo u.
const capTex = strandTexture(false, 6, 1)
const lockTex = strandTexture(true, 1, 1)

const hairParams: THREE.MeshPhysicalMaterialParameters = {
  roughness: 0.42,
  sheen: 1,
  sheenColor: new THREE.Color('#e0a070'),
  sheenRoughness: 0.35,
}
export const hairMaterials = {
  cap: new THREE.MeshPhysicalMaterial({ ...hairParams, map: capTex }),
  lock: new THREE.MeshPhysicalMaterial({ ...hairParams, map: lockTex }),
}
