import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mulberry32 } from '../../shared/engine/random'

/**
 * Một phiến lá thật: viền thon hai đầu, lòng lá hơi khum, ngọn rủ xuống.
 * Lá nằm theo trục +y (gốc ở 0), mặt lá hướng +z; "rủ" là cong về phía +z.
 */
function leafGeometry(len: number, w: number, droop: number, cup: number) {
  const s = new THREE.Shape()
  s.moveTo(0, 0)
  s.quadraticCurveTo(w * 1.3, len * 0.38, 0, len)
  s.quadraticCurveTo(-w * 1.3, len * 0.38, 0, 0)
  const g = new THREE.ShapeGeometry(s, 6)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const t = p.getY(i) / len
    p.setZ(i, droop * t * t * len - cup * Math.abs(x))
  }
  g.deleteAttribute('uv')
  g.computeVertexNormals()
  return g
}

function paint(g: THREE.BufferGeometry, color: (t: number) => THREE.Color, len: number) {
  const p = g.attributes.position as THREE.BufferAttribute
  const c = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const col = color(Math.max(0, p.getY(i)) / len)
    c.set([col.r, col.g, col.b], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3))
  return g
}

/** Đặt lá mọc từ gốc ra ngoài theo hướng `azimuth`, nghiêng lên một góc `elev` */
function place(g: THREE.BufferGeometry, azimuth: number, elev: number, at: THREE.Vector3) {
  const m = new THREE.Matrix4()
    .makeTranslation(at.x, at.y, at.z)
    .multiply(new THREE.Matrix4().makeRotationY(azimuth))
    .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2 - elev))
  // sau khi xoay, phía +z của lá (hướng rủ) chỉ xuống đất
  g.applyMatrix4(m)
  return g
}

const GREEN_DARK = new THREE.Color('#1f3d14')
const GREEN = new THREE.Color('#3f7a28')
const GREEN_TIP = new THREE.Color('#7fae44')

/** Cây lá trong chậu: một bụi lá dài toả tròn, lá trong đứng thẳng, lá ngoài rủ xuống */
export function leafyPlant(seed: number, size = 1) {
  const rand = mulberry32(seed)
  const parts: THREE.BufferGeometry[] = []
  const n = 18
  for (let i = 0; i < n; i++) {
    const outer = i / n
    const len = (0.22 + rand() * 0.14) * size
    const g = leafGeometry(len, (0.035 + rand() * 0.015) * size, 0.4 + outer * 0.6, 0.35)
    const tint = 0.85 + rand() * 0.3
    paint(g, (t) => new THREE.Color().lerpColors(GREEN_DARK, t < 0.5 ? GREEN : GREEN_TIP, t < 0.5 ? t * 2 : (t - 0.5) * 2).multiplyScalar(tint), len)
    place(g, i * 2.4 + rand() * 0.4, 1.35 - outer * 0.9 + (rand() - 0.5) * 0.2, new THREE.Vector3((rand() - 0.5) * 0.04, 0, (rand() - 0.5) * 0.04))
    parts.push(g)
  }
  const out = mergeGeometries(parts)!
  parts.forEach((g) => g.dispose())
  return out
}

/** Một khóm hoa phong lữ: lá tròn sát gốc, vài cuống mang chùm hoa nhỏ */
export function geranium(seed: number, color: THREE.ColorRepresentation) {
  const rand = mulberry32(seed)
  const leaves: THREE.BufferGeometry[] = []
  const blooms: THREE.BufferGeometry[] = []
  const flower = new THREE.Color(color)
  for (let i = 0; i < 7; i++) {
    const len = 0.06 + rand() * 0.03
    const g = leafGeometry(len, len * 0.75, 0.3, 0.2)
    const tint = 0.8 + rand() * 0.3
    paint(g, (t) => new THREE.Color().lerpColors(GREEN_DARK, GREEN, Math.min(1, t * 1.6)).multiplyScalar(tint), len)
    place(g, i * 0.9 + rand() * 0.5, 0.35 + rand() * 0.5, new THREE.Vector3(0, 0.01 + rand() * 0.03, 0))
    leaves.push(g)
  }
  const heads = 2 + Math.floor(rand() * 2)
  for (let h = 0; h < heads; h++) {
    const a = rand() * Math.PI * 2
    const r = rand() * 0.04
    const top = new THREE.Vector3(Math.cos(a) * r, 0.11 + rand() * 0.08, Math.sin(a) * r)
    // cuống hoa
    const stem = new THREE.CylinderGeometry(0.003, 0.004, top.y, 4, 1, true)
    stem.deleteAttribute('uv')
    stem.translate(0, top.y / 2, 0)
    stem.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, top.x / top.y, 0, top.z / top.y, 0))
    paint(stem, () => GREEN, 1)
    leaves.push(stem)
    // chùm hoa: nhiều bông nhỏ xếp thành nửa quả cầu
    for (let f = 0; f < 11; f++) {
      const u = rand() * Math.PI * 2
      const v = rand() * 1.2
      const b = new THREE.IcosahedronGeometry(0.011 + rand() * 0.005, 0)
      b.deleteAttribute('uv')
      b.scale(1, 0.6, 1)
      b.translate(top.x + Math.cos(u) * Math.sin(v) * 0.03, top.y + Math.cos(v) * 0.02, top.z + Math.sin(u) * Math.sin(v) * 0.03)
      const k = 0.8 + rand() * 0.35
      paint(b, () => flower.clone().multiplyScalar(k), 1)
      blooms.push(b)
    }
  }
  const out = {
    leaves: mergeGeometries(leaves.map((g) => (g.index ? g.toNonIndexed() : g)))!,
    blooms: mergeGeometries(blooms.map((g) => (g.index ? g.toNonIndexed() : g)))!,
  }
  return out
}

export const plantMaterials = {
  leaf: new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6 }),
  bloom: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }),
}
