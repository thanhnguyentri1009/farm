import { BIOMES, ROAD_HALF, biomeWeights, heightAt, roadDist } from '../../data/world'
import { trailDist } from '../../data/dungeons/forest'
import type { GrassSample } from './GrassField'

/** Độ rậm và độ khô của cỏ theo vùng (thứ tự BIOMES: đồng cỏ, rừng, núi, đầm lầy, núi lửa) */
const LUSH: Record<(typeof BIOMES)[number], [number, number]> = { meadow: [1, 0.05], forest: [0.62, 0.05], mountain: [0.5, 0.35], marsh: [0.85, 0.4], volcanic: [0.22, 0.9] }
const TABLE = BIOMES.map((b) => LUSH[b])
const w = [0, 0, 0, 0, 0]

export const worldGrass: GrassSample = (x, z, out) => {
  biomeWeights(x, z, w)
  let lush = 0
  let dry = 0
  for (let i = 0; i < 5; i++) {
    lush += w[i] * TABLE[i][0]
    dry += w[i] * TABLE[i][1]
  }
  out[0] = heightAt(x, z)
  const way = Math.min(roadDist(x, z) - ROAD_HALF, trailDist(x, z) - ROAD_HALF + 1.1)
  out[1] = lush * Math.min(1, Math.max(0, (way + 0.2) / 1.6))
  out[2] = dry
}
