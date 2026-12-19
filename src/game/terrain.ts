import { createNoise2D } from 'simplex-noise'
import { SEED } from './config'
import { FIELD_HALF_D, FIELD_HALF_W, mulberry32, naturalHeight, smoothstep } from '../world/heightfield'
import { nearestRoad } from '../world/roads'

export { FIELD_HALF_D, FIELD_HALF_W, mulberry32, smoothstep }

const dirtNoise = createNoise2D(mulberry32(SEED + 2))

/** Độ cao mặt đất tại (x, z): địa hình tự nhiên, được san phẳng dưới và quanh mặt đường */
export function getHeight(x: number, z: number): number {
  // Khu ruộng luôn phẳng
  if (Math.abs(x) <= FIELD_HALF_W && Math.abs(z) <= FIELD_HALF_D) return 0
  const h = naturalHeight(x, z)
  const road = nearestRoad(x, z)
  if (!road) return h
  // Trên mặt đường: thấp hơn mặt đường một chút; ra ngoài thì thoải dần về địa hình tự nhiên
  const k = 1 - smoothstep(0.4, 7, road.dist)
  return h + (road.y - 0.06 - h) * k
}

/** Khoảng cách tới mép đường gần nhất (âm = đang ở trên đường, Infinity = xa đường) */
export function roadDistance(x: number, z: number): number {
  return nearestRoad(x, z)?.dist ?? Infinity
}

/** Tỉ lệ pha trộn [cỏ, đất, sỏi] của mặt đất */
export function getGroundWeights(x: number, z: number): [number, number, number] {
  // Mảng đất trống lốm đốm
  let dirt = smoothstep(0.6, 0.9, dirtNoise(x * 0.04, z * 0.04)) * 0.7
  // Viền đất quanh khu ruộng
  const dx = Math.abs(x) - FIELD_HALF_W
  const dz = Math.abs(z) - FIELD_HALF_D
  const rectDist = Math.abs(Math.max(dx, dz))
  dirt = Math.max(dirt, (1 - smoothstep(0.1, 1.3, rectDist)) * 0.7)
  // Trong khu ruộng: toàn đất
  if (dx < 0 && dz < 0) dirt = 1

  // Lề sỏi hai bên đường
  const road = nearestRoad(x, z)
  let gravel = 0
  if (road) {
    gravel = 1 - smoothstep(0.6, 1.6, road.dist)
    dirt = Math.max(dirt, (1 - smoothstep(1.2, 3, road.dist)) * 0.5)
  }

  const grass = Math.max(0, 1 - dirt) * (1 - gravel)
  dirt *= 1 - gravel
  return [grass, dirt, gravel]
}
