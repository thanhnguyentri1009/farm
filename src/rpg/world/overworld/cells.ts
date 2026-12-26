import type { Collider } from '../../../shared/engine/colliders'
import { rng, seedOf } from '../../core/rng'
import { BIOMES, CITY_SITES, biomeWeights, heightAt, noise2, roadDist, slopeAt, type Biome } from '../../data/world'
import { FIELD_CLEAR } from '../../data/cityFields'
import { FOREST_CLEAR, trailDist, woodAt } from '../../data/dungeons/forest'

/*
 * Nội dung một ô 32 m của thế giới lớn (cây, bụi, đá, dương xỉ / cỏ cao, va chạm): sinh theo seed của ô khi ô
 * lần đầu được cần tới, rồi giữ trong cache. Thuần dữ liệu (không three) để test được và rẻ.
 */

export const CELL = 32
export type TreeKind = 'pine' | 'oak' | 'aspen'
export type PartKey = `${TreeKind | 'bush'}:${'near' | 'far'}`
/** y = cao độ gốc; tint = chỉ số vùng (màu lá) */
export type Plant = { x: number; y: number; z: number; h: number; rot: number; sy: number; tint: number }
export type Rock = { x: number; y: number; z: number; s: number; r: number }
export type CellData = {
  key: string
  ix: number
  iz: number
  parts: [PartKey, Plant[]][]
  rocks: Rock[]
  ferns: Plant[]
  grass: Plant[]
  colliders: Collider[]
}

/** Mật độ cây theo vùng; tỉ lệ thông / sồi / dương theo vùng (sồi nặng nhất nên giữ ít) */
const DENSITY: Record<Biome, number> = { meadow: 0.14, forest: 0.82, mountain: 0.36, marsh: 0.34, volcanic: 0.05 }
const MIX: Record<Biome, [number, number, number]> = {
  meadow: [0.28, 0.22, 0.5],
  forest: [0.55, 0.14, 0.31],
  mountain: [0.86, 0.02, 0.12],
  marsh: [0.3, 0.38, 0.32],
  volcanic: [0.92, 0, 0.08],
}
const UNDER: Record<Biome, number> = { meadow: 34, forest: 70, mountain: 10, marsh: 52, volcanic: 4 }
const ROCKS: Record<Biome, number> = { meadow: 1, forest: 1.5, mountain: 6, marsh: 1, volcanic: 5 }
const TREE_SIZE: Record<TreeKind, { h: [number, number] }> = {
  pine: { h: [11, 17] },
  oak: { h: [8.5, 12.5] },
  aspen: { h: [10, 15] },
}
const GRID = 4.4
/** Mật độ tối đa trong rừng hầm ngục */
const WOOD_MAX = 0.3

const w5 = [0, 0, 0, 0, 0]
const dominant = (w: number[]) => {
  let b = 0
  for (let i = 1; i < w.length; i++) if (w[i] > w[b]) b = i
  return b
}

/** Khoảng trống quanh thành (thành dựng ở giai đoạn sau) */
function cityGap(x: number, z: number) {
  let d = Infinity
  // khoảng cách kiểu hình vuông: khớp nền phẳng và tường thành vuông
  for (const c of CITY_SITES) d = Math.min(d, Math.max(Math.abs(x - c.x), Math.abs(z - c.z)) - c.r)
  return d
}

/** Lưới băm các điểm cần chừa trống (mỏ, thảo dược, điểm nhiệm vụ, cối xay gió quanh thành) */
const CLEAR_CELL = 16
const clearGrid = new Map<string, typeof FIELD_CLEAR>()
for (const p of [...FIELD_CLEAR, ...FOREST_CLEAR])
  for (let ix = Math.floor((p.x - p.r) / CLEAR_CELL); ix <= Math.floor((p.x + p.r) / CLEAR_CELL); ix++)
    for (let iz = Math.floor((p.z - p.r) / CLEAR_CELL); iz <= Math.floor((p.z + p.r) / CLEAR_CELL); iz++) {
      const k = `${ix},${iz}`
      const list = clearGrid.get(k)
      if (list) list.push(p)
      else clearGrid.set(k, [p])
    }
const keptClear = (x: number, z: number) => clearGrid.get(`${Math.floor(x / CLEAR_CELL)},${Math.floor(z / CLEAR_CELL)}`)?.some((p) => Math.hypot(p.x - x, p.z - z) < p.r) ?? false

/**
 * Mật độ cây 0..1 tại điểm: theo vùng sinh thái, nhiễu khoảnh rừng (đồng cỏ có lùm cây, rừng có trảng trống),
 * thưa dần ra đường lớn, không mọc trong thành / sườn quá dốc. Nền cũng dùng hàm này để tô đất dưới tán.
 */
export function treeDensity(x: number, z: number, w = biomeWeights(x, z, w5)) {
  let base = 0
  for (let i = 0; i < 5; i++) base += w[i] * DENSITY[BIOMES[i]]
  // rừng hầm ngục: dày hơn đồng cỏ, nhưng thưa hơn rừng rậm vì chỗ này còn vẽ thêm trại, cửa hầm và nhiều quái
  base += woodAt(x, z) * (base > WOOD_MAX ? WOOD_MAX - base : 0.13)
  const clump = noise2(x / 46, z / 46, 21)
  const d = base * (0.35 + 1.3 * Math.max(0, clump - 0.2))
  const road = Math.min(1, Math.max(0, (roadDist(x, z) - 6) / 8))
  const city = Math.min(1, Math.max(0, (cityGap(x, z) - 15) / 25))
  if (keptClear(x, z)) return 0
  const trail = Math.min(1, Math.max(0, (trailDist(x, z) - 3) / 3))
  return Math.min(0.95, d * road * city * trail)
}

const cache = new Map<string, CellData>()
export const cellKey = (ix: number, iz: number) => `${ix},${iz}`

export function cellData(ix: number, iz: number): CellData {
  const key = cellKey(ix, iz)
  const hit = cache.get(key)
  if (hit) return hit
  const r = rng(seedOf('world-cell', ix, iz))
  const x0 = ix * CELL
  const z0 = iz * CELL
  const parts = new Map<PartKey, Plant[]>()
  const colliders: Collider[] = []
  const taken: { x: number; z: number }[] = []
  const add = (k: PartKey, p: Plant) => {
    let list = parts.get(k)
    if (!list) parts.set(k, (list = []))
    list.push(p)
  }

  for (let gz = z0; gz < z0 + CELL; gz += GRID)
    for (let gx = x0; gx < x0 + CELL; gx += GRID) {
      const x = gx + r() * GRID * 0.85
      const z = gz + r() * GRID * 0.85
      const w = biomeWeights(x, z, w5)
      const dens = treeDensity(x, z, w)
      if (r() > dens) continue
      if (slopeAt(x, z) > 0.85) continue
      const b = dominant(w)
      const mix = MIX[BIOMES[b]]
      // cùng loài mọc thành khoảnh: nhiễu thấp tần lệch lựa chọn
      const u = Math.min(0.999, Math.max(0, 0.5 + (noise2(x / 30, z / 30, 33) - 0.5) * 0.7 + (r() - 0.5) * 0.45))
      const kind: TreeKind = u < mix[0] ? 'pine' : u < mix[0] + mix[1] ? 'oak' : 'aspen'
      const sz = TREE_SIZE[kind].h
      const h = sz[0] + r() * (sz[1] - sz[0])
      add(`${kind}:near`, { x, y: heightAt(x, z), z, h, rot: r() * Math.PI * 2, sy: 0.92 + r() * 0.16, tint: b })
      colliders.push({ kind: 'circle', x, z, r: kind === 'oak' ? 0.6 : 0.45 })
      taken.push({ x, z })
    }

  const wc = biomeWeights(x0 + CELL / 2, z0 + CELL / 2, w5)
  const biome = BIOMES[dominant(wc)]
  const free = (x: number, z: number, d: number) => roadDist(x, z) > 3.2 && trailDist(x, z) > 2.2 && !keptClear(x, z) && cityGap(x, z) > 8 && taken.every((t) => Math.abs(t.x - x) > d || Math.abs(t.z - z) > d)

  // bụi cây: quanh mép rừng (mật độ vừa phải), không trên đường
  const bushN = Math.round(4 + treeDensity(x0 + 16, z0 + 16) * 8)
  for (let i = 0; i < bushN; i++) {
    const x = x0 + r() * CELL
    const z = z0 + r() * CELL
    const dens = treeDensity(x, z)
    if (dens < 0.08 || dens > 0.75 || !free(x, z, 1.4)) continue
    add('bush:near', { x, y: heightAt(x, z), z, h: 1.3 * (0.8 + r() * 0.6), rot: r() * 6.28, sy: 1, tint: dominant(biomeWeights(x, z, w5)) })
  }

  // đá: nhiều ở núi / núi lửa, lớn thì có va chạm
  const rocks: Rock[] = []
  const nRock = Math.floor(ROCKS[biome] + r() * 1.5)
  for (let i = 0; i < nRock; i++) {
    const x = x0 + r() * CELL
    const z = z0 + r() * CELL
    if (!free(x, z, 1.5)) continue
    const s = 0.5 + r() * (biome === 'mountain' || biome === 'volcanic' ? 1.8 : 1.1)
    rocks.push({ x, y: heightAt(x, z) + 0.15 * s, z, s, r: r() * 6.28 })
    if (s > 0.8) colliders.push({ kind: 'circle', x, z, r: 0.5 * s })
  }

  // dương xỉ (dưới tán) / cỏ cao (chỗ trống)
  const ferns: Plant[] = []
  const grass: Plant[] = []
  const nUnder = UNDER[biome]
  for (let i = 0; i < nUnder; i++) {
    const x = x0 + r() * CELL
    const z = z0 + r() * CELL
    if (roadDist(x, z) < 2.6 || trailDist(x, z) < 1.8 || cityGap(x, z) < 4) continue
    const fern = r() < 0.15 + treeDensity(x, z) * 0.8
    const s = fern ? 0.75 + r() * 0.7 : 0.7 + r() * 0.6
    ;(fern ? ferns : grass).push({ x, y: heightAt(x, z), z, h: s, rot: r() * Math.PI, sy: 0.85 + r() * 0.3, tint: 0 })
  }

  const data: CellData = { key, ix, iz, parts: [...parts], rocks, ferns, grass, colliders }
  cache.set(key, data)
  return data
}
