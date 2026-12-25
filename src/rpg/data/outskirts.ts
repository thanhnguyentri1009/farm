import { between, rng, seedOf } from '../core/rng'
import { cityOf } from './cities'
import { zoneMonsters } from './monsters'
import type { OreId } from './items'
import type { CityId } from '../systems/state'

/*
 * Bố cục ngoại ô của mỗi thành phố, sinh theo hạt giống (giống nhau mỗi lần vào).
 * Toạ độ riêng của scene ngoại ô: cổng thành ở mép bắc (z = 0), vùng chơi trải về phía nam.
 */

export const OUT = { x0: -58, x1: 58, z0: -118, z1: 2 }
/** Đứng ở đây bấm E để về thị trấn */
export const OUT_GATE = { x: 0, z: -1.5 }
export const OUT_SPAWN = { x: 0, z: -5, facing: Math.PI }

export type OreNode = { key: string; x: number; z: number; ore: OreId }
export type HerbNode = { key: string; x: number; z: number; herb: string; /** cao độ mặt đất (thế giới lớn có đồi) */ y?: number }
export type Camp = { x: number; z: number; mobs: { id: string; elite: boolean }[] }
export type Spot = { id: string; x: number; z: number; label: string }
export type TreeKind = 'pine' | 'oak' | 'aspen'
/** h = chiều cao (m); s = bán kính tán / 1.5 (bản đồ vẽ tán bán kính s × 1.5); far = cây viền mép, vẽ chi tiết thấp */
export type ForestTree = { x: number; z: number; s: number; h: number; kind: TreeKind; far?: boolean }
export type Log = { x: number; z: number; r: number; len: number }
export type Outskirts = {
  city: CityId
  zone: number
  trees: ForestTree[]
  bushes: { x: number; z: number; s: number }[]
  /** khúc gỗ đổ (có va chạm) */
  logs: Log[]
  rocks: { x: number; z: number; s: number; r: number }[]
  ores: OreNode[]
  herbs: HerbNode[]
  camps: Camp[]
  spots: Spot[]
  /** điểm mốc: cối xay gió / lán gỗ / tháp đá… (chỉ trang trí) */
  landmark: { x: number; z: number }
}

/** Đường mòn từ cổng xuống phía nam: lượn nhẹ, cây cối tránh xa */
export const trailX = (z: number) => Math.sin(z * 0.045) * 9
const nearTrail = (x: number, z: number, w: number) => Math.abs(x - trailX(z)) < w && z < 1

/** Tỉ lệ thông / sồi / dương theo vùng (index thành phố): đồng cỏ nhiều cây lá rộng, núi nhiều thông. Sồi nặng nhất (~5k tam giác) nên giữ ít */
const FOREST_MIX: Record<number, [pine: number, oak: number, aspen: number]> = {
  1: [0.4, 0.18, 0.42],
  2: [0.62, 0.12, 0.26],
  3: [0.78, 0.04, 0.18],
  4: [0.34, 0.32, 0.34],
}
const TREE_SIZE: Record<TreeKind, { h: [number, number]; crown: number }> = {
  pine: { h: [11, 17], crown: 2.4 },
  oak: { h: [8.5, 12.5], crown: 3.4 },
  aspen: { h: [10, 15], crown: 2 },
}
/** Lưới rừng: mỗi ô tối đa một cây, lệch ngẫu nhiên trong ô (đều mà không thẳng hàng) */
const FOREST_GRID = 4.4
/** Đường mòn chừa trống mỗi bên (m) */
const TRAIL_CLEAR = 6

const HERBS = ['herb-moonleaf', 'herb-sunroot', 'herb-frostcap']
const SPOT_LABEL: Record<string, string> = {
  'lost-pack': 'Search the abandoned pack',
  scout: 'Check on the wounded scout',
  diary: 'Pick up the old diary',
  stele: 'Purify the cursed stele',
}
const CITY_SPOTS: Partial<Record<CityId, string[]>> = {
  deerbrook: ['lost-pack'],
  timberhold: ['scout'],
  ironpeak: ['diary'],
  mistmarsh: ['stele-1', 'stele-2', 'stele-3'],
}

const cache = new Map<CityId, Outskirts>()

export function outskirtsOf(city: CityId): Outskirts {
  const hit = cache.get(city)
  if (hit) return hit
  const c = cityOf(city)
  const r = rng(seedOf('outskirts', city))
  const taken: { x: number; z: number; r: number }[] = [{ x: 0, z: -4, r: 8 }]
  const free = (x: number, z: number, rad: number) => taken.every((t) => Math.hypot(t.x - x, t.z - z) > t.r + rad)
  const place = (rad: number, zMin: number, zMax: number, trailGap = 4) => {
    for (let i = 0; i < 200; i++) {
      const x = OUT.x0 + 6 + r() * (OUT.x1 - OUT.x0 - 12)
      const z = zMin + r() * (zMax - zMin)
      if (nearTrail(x, z, trailGap) || !free(x, z, rad)) continue
      taken.push({ x, z, r: rad })
      return { x, z }
    }
    return null
  }

  const landmark = place(7, -60, -30, 8) ?? { x: 24, z: -45 }
  // trại quái: càng xa cổng càng đông; trại xa nhất có 1 quái tinh anh
  const kinds = zoneMonsters(c.index)
  const camps: Camp[] = []
  for (let i = 0; i < 7; i++) {
    const zMax = -22 - i * 12
    const p = place(6, zMax - 10, zMax, 5)
    if (!p) continue
    const tier = Math.min(kinds.length - 1, Math.floor((i / 7) * kinds.length))
    const n = between(r, 2, 3)
    camps.push({ ...p, mobs: Array.from({ length: n }, (_, k) => ({ id: kinds[Math.max(0, tier - (k === 2 ? 1 : 0))], elite: i >= 5 && k === 0 })) })
  }
  const spots: Spot[] = (CITY_SPOTS[city] ?? []).map((id, i) => {
    const base = id.split('-')[0]
    // gói đồ thất lạc nằm cạnh cối xay gió (theo mô tả nhiệm vụ)
    const p = i === 0 && base === 'lost' ? { x: landmark.x + 4, z: landmark.z + 3 } : (place(2, -100, -30) ?? { x: -20, z: -60 - i * 10 })
    return { id, ...p, label: SPOT_LABEL[base === 'lost' ? 'lost-pack' : base] ?? 'Inspect' }
  })
  const ores: OreNode[] = []
  for (let i = 0; i < 12; i++) {
    const p = place(1.6, -105, -12)
    if (p) ores.push({ key: `${city}:ore:${i}`, ...p, ore: c.ores[i % c.ores.length] })
  }
  const herbs: HerbNode[] = []
  for (let i = 0; i < 12; i++) {
    const p = place(1, -105, -10)
    if (p) herbs.push({ key: `${city}:herb:${i}`, ...p, herb: HERBS[Math.min(2, Math.floor((c.index - 1) / 2) + (i % 2))] })
  }
  const rocks = Array.from({ length: 40 }, () => place(1.2, -115, -8, 3)).filter((p) => !!p).map((p) => ({ ...p!, s: 0.5 + r() * 1.1, r: r() * 6.28 }))
  // khúc gỗ đổ: đặt trước rừng để cây tránh ra
  const logs: Log[] = []
  for (let i = 0; i < 16; i++) {
    const p = place(2.4, -112, -12, 6)
    if (p) logs.push({ ...p, r: r() * Math.PI, len: 2.8 + r() * 2.4 })
  }

  const mix = FOREST_MIX[c.index] ?? FOREST_MIX[1]
  const ph = [r() * 6.28, r() * 6.28]
  const tree = (x: number, z: number, far = false): ForestTree => {
    // đám cây cùng loài: nhiễu thấp tần lệch lựa chọn để thông / sồi / dương mọc thành từng khoảnh
    const patch = Math.sin(x * 0.07 + ph[0]) * 0.6 + Math.sin(z * 0.055 + ph[1]) * 0.5 + Math.sin((x + z) * 0.12) * 0.25
    const u = Math.min(0.999, Math.max(0, 0.5 + patch * 0.32 + (r() - 0.5) * 0.4))
    const kind: TreeKind = u < mix[0] ? 'pine' : u < mix[0] + mix[1] ? 'oak' : 'aspen'
    const sz = TREE_SIZE[kind]
    const k = r()
    return { x, z, kind, h: (sz.h[0] + k * (sz.h[1] - sz.h[0])) * (far ? 1.12 : 1), s: (sz.crown * (0.85 + k * 0.3)) / 1.5, far }
  }
  const trees: ForestTree[] = []
  for (let gz = OUT.z0 + 4; gz < -8; gz += FOREST_GRID) {
    for (let gx = OUT.x0 + 4; gx < OUT.x1 - 4; gx += FOREST_GRID) {
      const x = gx + r() * FOREST_GRID * 0.85
      const z = gz + r() * FOREST_GRID * 0.85
      const dTrail = Math.abs(x - trailX(z))
      if (dTrail < TRAIL_CLEAR) continue
      // sát đường mòn thưa, vào sâu dày dần
      const dens = Math.min(0.92, 0.3 + (dTrail - TRAIL_CLEAR) * 0.055)
      if (r() > dens || !free(x, z, 1.8)) continue
      trees.push(tree(x, z))
    }
  }
  // hai hàng cây cao viền quanh mép vùng chơi để che biên
  const edge = (x: number, z: number) => {
    if (free(x, z, 1.8)) trees.push(tree(x, z, true)) // trại / mỏ sát mép vẫn giữ khoảng trống
  }
  for (const row of [0, 3.2]) {
    for (let x = OUT.x0; x <= OUT.x1; x += 4.2) edge(x + r() * 2, OUT.z0 + row + r() * 1.5)
    for (let z = OUT.z0 + 4; z < -6; z += 4.2) {
      edge(OUT.x0 + row + r() * 1.5, z + r() * 2)
      edge(OUT.x1 - row - r() * 1.5, z + r() * 2)
    }
  }
  // bụi cây: dày ở mép rừng dọc đường mòn và quanh các khoảng trống
  const bushes: Outskirts['bushes'] = []
  for (let i = 0; i < 420 && bushes.length < 90; i++) {
    const x = OUT.x0 + 5 + r() * (OUT.x1 - OUT.x0 - 10)
    const z = -112 + r() * 100
    const dTrail = Math.abs(x - trailX(z))
    if (dTrail < 3.6 || (dTrail > 12 && r() > 0.35) || !free(x, z, 1.1)) continue
    if (trees.some((t) => Math.abs(t.x - x) < 1.4 && Math.abs(t.z - z) < 1.4)) continue
    bushes.push({ x, z, s: 0.8 + r() * 0.6 })
  }
  const out: Outskirts = { city, zone: c.index, trees, bushes, logs, rocks, ores, herbs, camps, spots, landmark }
  cache.set(city, out)
  return out
}
