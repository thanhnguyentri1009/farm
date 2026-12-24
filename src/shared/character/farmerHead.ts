import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * Đầu nhân vật nặn bằng code: khối elip được đẩy lõm / lồi theo các "cục" Gauss
 * để có hốc mắt, cung mày, gò má, sống mũi, cánh mũi, môi, cằm và quai hàm;
 * màu da tô theo đỉnh (môi, má, đầu mũi, quầng mắt) để mặt có khối thay vì phẳng.
 */

/** Bán kính elip gốc của đầu (x, y, z) */
const R = { x: 0.26, y: 0.247, z: 0.247 }

/** Vị trí mắt trên mặt (tọa độ trong nhóm đầu) */
export const EYE = { x: 0.088, y: -0.018, radius: 0.043 }

const gauss = (x: number, y: number, cx: number, cy: number, sx: number, sy: number) =>
  Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2)
const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Độ lồi (+) / lõm (−) của bề mặt tại điểm (x, y) phía trước mặt; |x| đối xứng hai bên */
function relief(x: number, y: number) {
  const ax = Math.abs(x)
  // đường khép môi hơi cong lên ở khóe → nụ cười nhẹ
  const lipLine = y - (-0.116 + 5 * x * x)
  const mouthW = Math.exp(-((x / 0.04) ** 4))
  return (
    -0.02 * gauss(ax, y, EYE.x, EYE.y - 0.002, 0.048, 0.036) + // hốc mắt
    0.007 * gauss(ax, y, 0.092, 0.045, 0.06, 0.016) + // cung mày
    0.012 * gauss(ax, y, 0.135, -0.078, 0.05, 0.04) + // gò má
    0.006 * gauss(ax, y, 0.07, -0.1, 0.04, 0.03) + // má bầu
    0.011 * gauss(x, y, 0, -0.025, 0.013, 0.04) + // sống mũi
    0.034 * gauss(x, y, 0, -0.07, 0.021, 0.019) + // đầu mũi
    0.013 * gauss(ax, y, 0.023, -0.079, 0.013, 0.011) + // cánh mũi
    -0.004 * gauss(ax, y, 0.033, -0.07, 0.008, 0.02) + // rãnh cạnh cánh mũi
    0.004 * gauss(x, y, 0, -0.098, 0.006, 0.008) + // nhân trung
    0.009 * gauss(x, lipLine, 0, 0.008, 0.038, 0.008) + // môi trên
    0.011 * gauss(x, lipLine, 0, -0.012, 0.032, 0.009) + // môi dưới
    -0.006 * Math.exp(-((lipLine / 0.0045) ** 2)) * mouthW + // khe miệng
    -0.006 * gauss(x, y, 0, -0.148, 0.028, 0.01) + // rãnh dưới môi
    0.016 * gauss(x, y, 0, -0.185, 0.045, 0.03) // cằm
  )
}

/** Mức tô màu (0..1) cho môi, má, mũi, quầng mắt */
function tint(x: number, y: number) {
  const ax = Math.abs(x)
  const lipLine = y - (-0.116 + 5 * x * x)
  return {
    lip: Math.min(1, 1.6 * gauss(x, lipLine, 0, -0.002, 0.036, 0.014)) * Math.exp(-((x / 0.045) ** 6)),
    mouth: Math.exp(-((lipLine / 0.0035) ** 2)) * Math.exp(-((x / 0.036) ** 4)),
    blush: gauss(ax, y, 0.14, -0.09, 0.045, 0.035),
    nose: gauss(x, y, 0, -0.07, 0.02, 0.02),
    socket: gauss(ax, y, EYE.x + 0.01, EYE.y, 0.055, 0.045),
  }
}

const SKIN = new THREE.Color('#f6c6a4')
const LIP = new THREE.Color('#c9746c')
const MOUTH = new THREE.Color('#7a3a33')
const BLUSH = new THREE.Color('#f29a88')
const SOCKET = new THREE.Color('#d9a08a')

/** Điểm trên khối đầu gốc (chưa nặn mặt) theo hướng đơn vị `n`: elip + quai hàm thon xuống cằm */
export function headBase(n: THREE.Vector3, out = new THREE.Vector3()) {
  const y = n.y * R.y
  const taper = smooth(-0.04, -0.23, y)
  return out.set(n.x * R.x * (1 - 0.13 * taper), y, n.z * R.z * (1 - (n.z < 0 ? 0.04 * taper : 0)))
}

function buildHead() {
  let g: THREE.BufferGeometry = new THREE.SphereGeometry(1, 192, 144)
  g.deleteAttribute('uv')
  g.deleteAttribute('normal')
  g = mergeVertices(g) // gộp đường nối để pháp tuyến mượt, không lộ vết
  const pos = g.attributes.position as THREE.BufferAttribute
  const colors = new Float32Array(pos.count * 3)
  const n = new THREE.Vector3()
  const base = new THREE.Vector3()
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    n.fromBufferAttribute(pos, i)
    const { x, y, z } = headBase(n, base)
    const front = smooth(0.25, 0.7, n.z)
    const d = relief(x, y) * front
    const len = Math.hypot(x, y, z)
    pos.setXYZ(i, x + (x / len) * d, y + (y / len) * d, z + (z / len) * d)

    const t = tint(x, y)
    c.copy(SKIN)
      .lerp(SOCKET, 0.35 * t.socket * front)
      .lerp(BLUSH, 0.4 * t.blush * front)
      .lerp(BLUSH, 0.3 * t.nose * front)
      .lerp(LIP, 0.85 * t.lip * front)
      .lerp(MOUTH, 0.7 * t.mouth * front)
    c.toArray(colors, i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}

export const headGeometry = buildHead()

// Bắn tia từ phía trước vào mặt để đặt chi tiết (mắt, mày, lỗ mũi) đúng trên bề mặt
const headProbe = new THREE.Mesh(headGeometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
const ray = new THREE.Raycaster()
/** Điểm trên bề mặt mặt tại (x, y), đẩy ra theo pháp tuyến một khoảng `lift` */
export function onFace(x: number, y: number, lift = 0): THREE.Vector3 {
  ray.set(new THREE.Vector3(x, y, 1), new THREE.Vector3(0, 0, -1))
  const hit = ray.intersectObject(headProbe)[0]
  if (!hit) return new THREE.Vector3(x, y, 0.2)
  return hit.point.clone().addScaledVector(hit.face!.normal, lift)
}

/**
 * Ống cong thuôn dần theo `width(u)` (u: 0 → 1 dọc đường cong) và ép dẹt theo hướng tỏa ra từ tâm đầu
 * (`flatten` = 0 tròn, 1 dẹt hẳn): dùng cho lông mày và các lọn tóc.
 */
export function taperedTube(points: THREE.Vector3[], radius: number, width: (u: number) => number, flatten: number) {
  const curve = new THREE.CatmullRomCurve3(points)
  const segs = 24
  const radial = 8
  const g = new THREE.TubeGeometry(curve, segs, radius, radial, false)
  const pos = g.attributes.position as THREE.BufferAttribute
  const p = new THREE.Vector3()
  const out = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    const u = Math.floor(i / (radial + 1)) / segs
    const center = curve.getPointAt(Math.min(1, u))
    out.copy(center).normalize()
    p.fromBufferAttribute(pos, i).sub(center)
    p.addScaledVector(out, -p.dot(out) * flatten).multiplyScalar(width(u))
    pos.setXYZ(i, center.x + p.x, center.y + p.y, center.z + p.z)
  }
  g.computeVertexNormals()
  return g
}

/** Lông mày: dày ở đầu mày trong, mảnh dần ra đuôi */
export function browGeometry(side: 1 | -1) {
  const pts = [
    [0.04, 0.038],
    [0.07, 0.054],
    [0.105, 0.058],
    [0.142, 0.044],
  ].map(([x, y]) => onFace(x * side, y, 0.003))
  return taperedTube(pts, 0.009, (u) => 1.15 - 0.75 * u, 0.6)
}

/** Texture mắt kiểu chibi: tròng to sẫm gần kín mắt, đáy tròng sáng ấm, đồng tử lớn; chiếu thẳng từ trước */
function eyeTexture() {
  const s = 256
  const cv = document.createElement('canvas')
  cv.width = cv.height = s
  const g = cv.getContext('2d')!
  const m = s / 2
  g.fillStyle = '#fbf8f4'
  g.fillRect(0, 0, s, s)
  const iris = s * 0.4
  // tròng: tối ở trên, sáng dần xuống đáy (như ánh sáng hắt lên trong mắt hoạt hình)
  const ir = g.createLinearGradient(0, m - iris, 0, m + iris)
  ir.addColorStop(0, '#1c0e07')
  ir.addColorStop(0.55, '#4a2511')
  ir.addColorStop(1, '#a86a33')
  g.fillStyle = ir
  g.beginPath()
  g.arc(m, m, iris, 0, Math.PI * 2)
  g.fill()
  // viền tròng mềm
  g.strokeStyle = 'rgba(15,7,3,0.7)'
  g.lineWidth = iris * 0.08
  g.beginPath()
  g.arc(m, m, iris * 0.96, 0, Math.PI * 2)
  g.stroke()
  // đồng tử
  const pu = g.createRadialGradient(m, m, 0, m, m, iris * 0.5)
  pu.addColorStop(0, '#060302')
  pu.addColorStop(0.85, '#0d0603')
  pu.addColorStop(1, 'rgba(13,6,3,0)')
  g.fillStyle = pu
  g.beginPath()
  g.arc(m, m - iris * 0.05, iris * 0.5, 0, Math.PI * 2)
  g.fill()
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** Nhãn cầu với UV chiếu phẳng từ phía trước để mống mắt nằm giữa, nhìn về +z */
export function eyeballGeometry(r: number) {
  const g = new THREE.SphereGeometry(r, 32, 24)
  const pos = g.attributes.position as THREE.BufferAttribute
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) uv.setXY(i, 0.5 + pos.getX(i) / (2 * r), 0.5 + pos.getY(i) / (2 * r))
  return g
}

export const faceMaterials = {
  skin: new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.55,
    sheen: 0.6,
    sheenColor: new THREE.Color('#ff8f70'),
    sheenRoughness: 0.5,
  }),
  lid: new THREE.MeshPhysicalMaterial({
    color: '#efb898',
    roughness: 0.5,
    sheen: 0.6,
    sheenColor: new THREE.Color('#ff8f70'),
    side: THREE.DoubleSide,
  }),
  eye: new THREE.MeshPhysicalMaterial({ map: eyeTexture(), roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 }),
  sparkle: new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }),
  lash: new THREE.MeshStandardMaterial({ color: '#2a170d', roughness: 0.6 }),
  brow: new THREE.MeshStandardMaterial({ color: '#5a321b', roughness: 0.85 }),
  nostril: new THREE.MeshStandardMaterial({ color: '#3e1c14', roughness: 1 }),
  ear: new THREE.MeshPhysicalMaterial({
    color: '#f3bc9b',
    roughness: 0.55,
    sheen: 0.6,
    sheenColor: new THREE.Color('#ff8f70'),
  }),
  earInner: new THREE.MeshStandardMaterial({ color: '#d99079', roughness: 0.7 }),
}
