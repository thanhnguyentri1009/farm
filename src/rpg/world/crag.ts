import * as THREE from 'three'
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { rng } from '../core/rng'
import { noise } from '../systems/dungeons/floorShape'
import { boxUv } from './dungeons/caveModels'

/** Đá tự nhiên ngoài trời: vách đá, tảng lẻ, mỏ quặng */

/** Tảng vách đá bán kính ~1: nhiều mặt gãy phẳng, bậc nứt ngang, cạnh sắc */
export function crag(seed: number, detail = 3) {
  const src = new THREE.IcosahedronGeometry(1, detail)
  src.deleteAttribute('uv')
  src.deleteAttribute('normal')
  const g = mergeVertices(src, 1e-4)
  const p = g.getAttribute('position')
  const r = rng(seed * 977 + 5)
  const cuts = Array.from({ length: 13 }, () => {
    const y = r() * 1.7 - 0.85
    const a = r() * 6.28
    const k = Math.sqrt(1 - y * y)
    return { x: Math.cos(a) * k, y, z: Math.sin(a) * k, d: 0.62 + r() * 0.2 }
  })
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    let k = 1 + noise(x * 1.4 + seed * 3.1, z * 1.4 + y * 1.9) * 0.4
    for (const c of cuts) {
      const d = (x * c.x + y * c.y + z * c.z) * k
      if (d > c.d) k *= c.d / d
    }
    // thớ đá xếp lớp ngang
    k *= 1 + (((y * 4.3 + seed) % 1) + 1) % 1 * 0.07
    p.setXYZ(i, x * k, y * k, z * k)
  }
  return toCreasedNormals(g, 0.55)
}
/** Tảng đá lẻ ngoài đồng (320 tam giác), đáy vùi xuống đất */
export const fieldRock = (seed: number) => boxUv(crag(seed, 2).scale(0.62, 0.46, 0.62), 1.1)

/** Mỏ quặng: tảng đá sẫm với chùm tinh thể lục giác sáng; màu khoáng nhân vào theo từng mỏ (instanceColor) */
export function oreRock() {
  const tone = (g: THREE.BufferGeometry, k: number) => {
    const n = g.getAttribute('position').count
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(k), 3))
    return g
  }
  const parts = [tone(boxUv(crag(4, 2).scale(0.72, 0.6, 0.68), 1.1), 0.42)]
  const r = rng(12)
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + r()
    const lean = 0.25 + r() * 0.55
    const h = 0.32 + r() * 0.34
    const w = 0.07 + r() * 0.05
    const c = mergeGeometries([new THREE.CylinderGeometry(w * 0.85, w, h, 6, 1, true).translate(0, h / 2, 0), new THREE.ConeGeometry(w * 0.85, w * 1.7, 6, 1, true).translate(0, h + w * 0.85, 0)])!
      .toNonIndexed()
      .rotateX(lean)
      .rotateY(a)
      .translate(Math.sin(a) * 0.3, 0.22, Math.cos(a) * 0.3)
    c.computeVertexNormals()
    parts.push(tone(c, 1.9))
  }
  return mergeGeometries(parts)!
}
