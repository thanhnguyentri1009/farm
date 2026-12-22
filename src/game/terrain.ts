import { createNoise2D } from 'simplex-noise'
import { FENCE_PAD, FLAT_RADIUS, LAND, PLOT_COLS, PLOT_ROWS, SEED, TILE_SIZE } from './config'
import { RIVER, backPathDistance, carveRiver, riverDistance, westPathDistance } from './river'

/** Bộ sinh số ngẫu nhiên có seed để thế giới lần nào cũng giống nhau */
export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const noise      = createNoise2D(mulberry32(SEED))
const shoreNoise = createNoise2D(mulberry32(SEED + 1))
const dirtNoise  = createNoise2D(mulberry32(SEED + 2))

export const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Nửa kích thước khu hàng rào */
export const FENCE_HALF_W = (PLOT_COLS * TILE_SIZE) / 2 + FENCE_PAD
export const FENCE_HALF_D = (PLOT_ROWS * TILE_SIZE) / 2 + FENCE_PAD

/** Độ cao mặt đất tự nhiên tại (x, z), chưa san nền công trình */
function naturalHeight(x: number, z: number): number {
  const d = Math.hypot(x, z)

  // Đồng quê ngoại ô: gần như phẳng, chỉ gợn rất nhẹ ra phía ngoài (khu ruộng ở giữa phẳng hẳn)
  // Trong hàng rào nhà mình: san phẳng hết để đặt / dời công trình chỗ nào cũng sát đất
  const ox = Math.max(0, LAND.x0 - x, x - LAND.x1)
  const oz = Math.max(0, LAND.z0 - z, z - LAND.z1)
  const swell = smoothstep(FLAT_RADIUS, FLAT_RADIUS + 25, d) * smoothstep(0, 14, Math.hypot(ox, oz))
  let h = (noise(x * 0.012, z * 0.012) * 0.7 + shoreNoise(x * 0.05, z * 0.05) * 0.18 + 0.3) * swell
  // Mặt đất ngoài ruộng vẫn hơi gợn cho tự nhiên
  const inFence = Math.abs(x) < FENCE_HALF_W + 0.5 && Math.abs(z) < FENCE_HALF_D + 0.5
  if (!inFence) h += noise(x * 0.35, z * 0.35) * 0.025

  return h
}

/** Độ cao mặt đất tại toạ độ (x, z), đã khoét lòng sông. `coarse`: dùng cho lưới thưa ở xa */
export function getHeight(x: number, z: number, coarse = false): number {
  return carveRiver(x, z, naturalHeight(x, z), coarse)
}

/** Đường đất từ cổng hàng rào đi xuống bờ biển phía nam */
export function pathDistance(x: number, z: number): number {
  if (z < FENCE_HALF_D) return Infinity
  return Math.abs(x - pathCenter(z))
}

/** Tâm con đường đất tại toạ độ z (đường uốn nhẹ qua lại) */
export function pathCenter(z: number) {
  return Math.sin(z * 0.12) * 2.2 - Math.sin(FENCE_HALF_D * 0.12) * 2.2
}

/** Tỉ lệ pha trộn [cỏ, đất, cát] của mặt đất */
export function getGroundWeights(x: number, z: number, h: number): [number, number, number] {
  // Bờ sông: cát ướt sát mép nước
  const sand = 1 - smoothstep(RIVER.halfWidth + 0.4, RIVER.halfWidth + 2.2, riverDistance(x, z))

  // Mảng đất trống lốm đốm
  let dirt = smoothstep(0.7, 0.95, dirtNoise(x * 0.05, z * 0.05)) * 0.55
  // Đất mòn dọc lối đi
  dirt = Math.max(dirt, 1 - smoothstep(0.7, 1.4, pathDistance(x, z)))
  // Lối mòn từ cổng tây ra bến câu
  dirt = Math.max(dirt, 1 - smoothstep(0.5, 1.1, westPathDistance(x, z)))
  // Lối đi lát đá sau nhà ra bờ sông
  dirt = Math.max(dirt, 1 - smoothstep(0.55, 1.0, backPathDistance(x, z)))
  void h

  const grass = Math.max(0, 1 - dirt) * (1 - sand)
  dirt *= 1 - sand
  return [grass, dirt, sand]
}
