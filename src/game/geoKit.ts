import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/*
 * Gom nhiều khối hình (hộp, trụ, cầu…) thành vài BufferGeometry lớn, mỗi nhóm vật liệu một khối,
 * màu từng khối ghi vào màu đỉnh (vertex color). Nhờ vậy cả một dãy nhà chỉ tốn vài lệnh vẽ.
 * Dùng lúc dựng cảnh (một lần), không dùng trong vòng lặp vẽ.
 */

const KEEP = ['position', 'normal', 'uv']
const tmpColor = new THREE.Color()

/** Ma trận đặt khối: vị trí, góc xoay (Euler XYZ), tỉ lệ */
export function at(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz),
  )
}

const UP = new THREE.Vector3(0, 1, 0)
/** Ống trụ nối hai điểm a → b */
export function tubeBetween(a: THREE.Vector3Like, b: THREE.Vector3Like, r: number, seg = 8) {
  const va = new THREE.Vector3(a.x, a.y, a.z)
  const vb = new THREE.Vector3(b.x, b.y, b.z)
  const dir = vb.clone().sub(va)
  const g = new THREE.CylinderGeometry(r, r, dir.length(), seg, 1, true)
  const q = new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize())
  g.applyMatrix4(new THREE.Matrix4().compose(va.add(vb).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)))
  return g
}

/** Chuẩn hoá một khối: bỏ index, chỉ giữ vị trí / pháp tuyến / uv (+ màu), đặt vào chỗ bằng ma trận */
function prepare(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation | null, m?: THREE.Matrix4) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone()
  for (const name of Object.keys(g.attributes)) if (!KEEP.includes(name) && !(color === null && name === 'color')) g.deleteAttribute(name)
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2))
  if (color !== null) {
    tmpColor.set(color)
    const n = g.attributes.position.count
    const c = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) c.set([tmpColor.r, tmpColor.g, tmpColor.b], i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(c, 3))
  }
  g.clearGroups()
  if (m) g.applyMatrix4(m)
  return g
}

export class GeoKit<K extends string> {
  private parts = new Map<K, THREE.BufferGeometry[]>()

  /** Thêm khối vào nhóm `key`. `color` = null: giữ màu đỉnh sẵn có (khối đã gom từ trước) */
  add(key: K, geo: THREE.BufferGeometry, color: THREE.ColorRepresentation | null, m?: THREE.Matrix4) {
    let list = this.parts.get(key)
    if (!list) this.parts.set(key, (list = []))
    list.push(prepare(geo, color, m))
    return this
  }

  /** Gộp từng nhóm thành một BufferGeometry */
  build(): Partial<Record<K, THREE.BufferGeometry>> {
    const out: Partial<Record<K, THREE.BufferGeometry>> = {}
    for (const [key, list] of this.parts) {
      const g = mergeGeometries(list)
      list.forEach((x) => x.dispose())
      if (!g) continue
      g.computeBoundingSphere()
      out[key] = g
    }
    return out
  }
}
