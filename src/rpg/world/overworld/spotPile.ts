import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** Đống hàng đánh dấu điểm nhiệm vụ: thùng gỗ nẹp viền, thùng nhỏ, hai bao tải; một hình duy nhất, màu nằm ở đỉnh */
export function spotPile() {
  const parts: THREE.BufferGeometry[] = []
  const put = (g: THREE.BufferGeometry, color: string, x: number, y: number, z: number, rot: number) => {
    const n = g.getAttribute('position').count
    const c = new THREE.Color(color)
    const col = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) c.toArray(col, i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    parts.push(g.rotateY(rot).translate(x, y, z))
  }
  const crate = (s: number, x: number, y: number, z: number, rot: number) => {
    put(new THREE.BoxGeometry(s * 0.93, s * 0.93, s * 0.93), '#8a6440', x, y + s / 2, z, rot)
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        const e = (s - 0.07) / 2
        // nẹp dọc bốn góc, nẹp ngang trên dưới: nhô ra khỏi thân thùng
        put(new THREE.BoxGeometry(0.07, s, 0.07).translate(a * e, 0, b * e), '#5c4128', x, y + s / 2, z, rot)
        put(new THREE.BoxGeometry(s, 0.07, 0.07).translate(0, a * e, b * e), '#6b4c30', x, y + s / 2, z, rot)
        put(new THREE.BoxGeometry(0.07, 0.07, s).translate(a * e, b * e, 0), '#6b4c30', x, y + s / 2, z, rot)
      }
  }
  const sack = (x: number, z: number, s: number, rot: number) =>
    put(new THREE.LatheGeometry([[0, 0], [0.24, 0.01], [0.3, 0.14], [0.27, 0.36], [0.15, 0.52], [0.06, 0.57], [0.11, 0.66], [0, 0.63]].map(([r, h]) => new THREE.Vector2(r * s, h * s)), 10), '#b39a6c', x, 0, z, rot)
  crate(0.62, 0, 0, 0, 0.3)
  crate(0.4, 0.04, 0.62, -0.02, 0.9)
  sack(0.52, 0.22, 0.85, 0)
  sack(-0.42, 0.36, 0.7, 1)
  const out = mergeGeometries(parts)!
  parts.forEach((g) => g.dispose())
  return out
}
