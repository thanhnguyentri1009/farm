import * as THREE from 'three'
import { mulberry32 } from './random'

const N = 256
const OCTAVES = [4, 8, 16, 32, 64]

/** Nhiễu mềm lặp liền mép (256², một kênh): mây, gió trên cỏ, vết bẩn trên tường. Dựng một lần lúc cần (~10 ms), không tải ảnh */
let tex: THREE.DataTexture | null = null
export function cloudNoise() {
  if (tex) return tex
  const sum = new Float32Array(N * N)
  OCTAVES.forEach((cells, o) => {
    const r = mulberry32(900 + o)
    const grid = Float32Array.from({ length: cells * cells }, () => r())
    const amp = 0.5 ** (o + 1)
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const u = (x / N) * cells, v = (y / N) * cells
        const i = Math.floor(u), j = Math.floor(v)
        const a = u - i, b = v - j
        const sa = a * a * (3 - 2 * a), sb = b * b * (3 - 2 * b)
        const g = (p: number, q: number) => grid[(q % cells) * cells + (p % cells)]
        sum[y * N + x] += amp * ((g(i, j) * (1 - sa) + g(i + 1, j) * sa) * (1 - sb) + (g(i, j + 1) * (1 - sa) + g(i + 1, j + 1) * sa) * sb)
      }
  })
  const data = Uint8Array.from(sum, (s) => Math.min(255, s * 263))
  tex = new THREE.DataTexture(data, N, N, THREE.RedFormat)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}
