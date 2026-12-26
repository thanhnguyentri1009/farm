import { WORLD_WALK, biomeWeights, heightAt } from '../../data/world'
import { treeDensity } from './cells'

/*
 * Nền bản đồ thế giới: màu theo vùng đất, đổ bóng sườn núi, đường đồng mức mờ, rừng sẫm dần.
 * Nướng một lần ra canvas: bản thô có ngay, bản nét tính dần vài mili giây mỗi lần bản đồ vẽ lại để không khựng khung hình.
 */

const COARSE = 88
const FINE = 400
/** Màu giấy tô theo thứ tự BIOMES: đồng cỏ, rừng, núi, đầm lầy, núi lửa */
const TONE = [
  [181, 184, 124],
  [146, 162, 106],
  [184, 174, 152],
  [134, 148, 116],
  [160, 134, 114],
]
const FOREST = [84, 104, 62]

type Bake = { n: number; g: CanvasRenderingContext2D; row: number; heights: Float32Array }
const w5 = [0, 0, 0, 0, 0]

/** Bắc ở trên và +x ở bên trái, cùng chiều với bản đồ */
const worldAt = (i: number, n: number) => WORLD_WALK - ((i + 0.5) / n) * WORLD_WALK * 2

function start(n: number): Bake {
  const c = document.createElement('canvas')
  c.width = c.height = n
  return { n, g: c.getContext('2d')!, row: 0, heights: new Float32Array(n + 1) }
}

function bakeRow(b: Bake) {
  const { n, g, row, heights } = b
  const img = g.createImageData(n, 1)
  const cell = (WORLD_WALK * 2) / n
  const z = worldAt(row, n)
  if (row === 0) for (let i = 0; i <= n; i++) heights[i] = heightAt(worldAt(i, n), z + cell)
  let left = heightAt(worldAt(-1, n), z)
  for (let i = 0; i < n; i++) {
    const x = worldAt(i, n)
    const y = heightAt(x, z)
    const up = heights[i]
    heights[i] = y
    // nắng từ tây bắc của bản đồ: sườn quay về đó sáng, sườn khuất tối
    const slope = (y - left + (y - up)) / cell
    left = y
    const shade = 1 + Math.max(-0.42, Math.min(0.3, slope * 0.75))
    const w = biomeWeights(x, z, w5)
    const wood = Math.min(1, treeDensity(x, z, w) * 1.5) * 0.55
    // nét đồng mức mỗi 6 m
    const near = Math.abs(((y / 6) % 1) - 0.5)
    const line = near > 0.47 && Math.abs(slope) > 0.04 ? 0.9 : 1
    for (let k = 0; k < 3; k++) {
      let v = 0
      for (let t = 0; t < 5; t++) v += w[t] * TONE[t][k]
      img.data[i * 4 + k] = (v + (FOREST[k] - v) * wood) * shade * line
    }
    img.data[i * 4 + 3] = 255
  }
  g.putImageData(img, 0, row)
  b.row++
}

let coarse: Bake | null = null
let fine: Bake | null = null

/** Canvas nền phủ đúng [-WORLD_WALK, WORLD_WALK]²; `ms` = thời gian được dùng để nướng tiếp bản nét */
export function mapTerrain(ms: number): HTMLCanvasElement {
  if (!coarse) {
    coarse = start(COARSE)
    while (coarse.row < COARSE) bakeRow(coarse)
    fine = start(FINE)
  }
  const f = fine!
  const until = performance.now() + ms
  while (f.row < FINE && performance.now() < until) bakeRow(f)
  return f.row < FINE ? coarse.g.canvas : f.g.canvas
}
