import { createNoise2D } from 'simplex-noise'
import { FIELD_PAD, FOOTHILLS_START, MOUNTAIN_START, PLOT_COLS, PLOT_ROWS, SEED, TILE_SIZE } from '../game/config'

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

export const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

const noise = createNoise2D(mulberry32(SEED))
const hillNoise = createNoise2D(mulberry32(SEED + 1))
const ridgeNoise = createNoise2D(mulberry32(SEED + 5))

/** Nửa kích thước khu ruộng (kể cả viền đất) */
export const FIELD_HALF_W = (PLOT_COLS * TILE_SIZE) / 2 + FIELD_PAD
export const FIELD_HALF_D = (PLOT_ROWS * TILE_SIZE) / 2 + FIELD_PAD

/** Khoảng cách từ (x, z) tới mép khu ruộng (0 nếu ở trong) */
export function fieldDistance(x: number, z: number) {
  const dx = Math.max(0, Math.abs(x) - FIELD_HALF_W)
  const dz = Math.max(0, Math.abs(z) - FIELD_HALF_D)
  return Math.hypot(dx, dz)
}

/** Núi kiểu sống lưng (ridged noise) cho đỉnh nhọn, khe sâu */
function ridged(x: number, z: number) {
  let sum = 0
  let amp = 1
  let f = 0.0015
  for (let o = 0; o < 4; o++) {
    const n = 1 - Math.abs(ridgeNoise(x * f + o * 17.3, z * f - o * 9.1))
    sum += n * n * amp
    amp *= 0.42
    f *= 2.1
  }
  return sum // ~0..1.9
}

/** Độ cao tự nhiên (chưa tính đường): thung lũng thoải, đồi chân núi, dãy núi bao quanh */
export function naturalHeight(x: number, z: number): number {
  const d = Math.hypot(x, z)
  let h = noise(x * 0.012, z * 0.012) * 1.6 + noise(x * 0.04, z * 0.04) * 0.35 + noise(x * 0.2, z * 0.2) * 0.04

  // Đồi chân núi
  h += smoothstep(FOOTHILLS_START, MOUNTAIN_START + 40, d) * (8 + hillNoise(x * 0.006, z * 0.006) * 7)

  // Dãy núi: cao không đều theo hướng để có đỉnh cao, đỉnh thấp
  const m = smoothstep(MOUNTAIN_START - 20, MOUNTAIN_START + 320, d)
  if (m > 0) {
    const a = Math.atan2(z, x)
    const variation = 0.65 + 0.35 * hillNoise(Math.cos(a) * 1.3, Math.sin(a) * 1.3)
    h += m * (ridged(x, z) * 210 + 40) * variation + smoothstep(MOUNTAIN_START + 200, 1500, d) * 160
  }

  // Khu ruộng phẳng ở y = 0, thoải dần ra ngoài
  return h * smoothstep(0.5, 22, fieldDistance(x, z))
}
