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
export type HerbNode = { key: string; x: number; z: number; herb: string }
export type Camp = { x: number; z: number; mobs: { id: string; elite: boolean }[] }
export type Spot = { id: string; x: number; z: number; label: string }
export type Outskirts = {
  city: CityId
  zone: number
  trees: { x: number; z: number; s: number }[]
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
  const trees: Outskirts['trees'] = []
  for (let i = 0; i < 170; i++) {
    const p = place(1.4, -116, -6, 5)
    if (p) trees.push({ ...p, s: 0.8 + r() * 0.7 })
  }
  // hàng cây dày quanh mép vùng chơi để che biên
  for (let x = OUT.x0; x <= OUT.x1; x += 4) {
    trees.push({ x: x + r() * 2, z: OUT.z0 + r() * 3, s: 1.2 + r() * 0.5 })
  }
  for (let z = OUT.z0; z < -6; z += 4) {
    trees.push({ x: OUT.x0 + r() * 3, z: z + r() * 2, s: 1.2 + r() * 0.5 }, { x: OUT.x1 - r() * 3, z: z + r() * 2, s: 1.2 + r() * 0.5 })
  }
  const out: Outskirts = { city, zone: c.index, trees, rocks, ores, herbs, camps, spots, landmark }
  cache.set(city, out)
  return out
}
