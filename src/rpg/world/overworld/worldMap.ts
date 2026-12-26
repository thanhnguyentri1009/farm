import { cityOf } from '../../data/cities'
import { MONSTERS } from '../../data/monsters'
import { BIOMES, CITY_SITES, ROAD_LINES, WORLD_WALK, biomeWeights, noise2 } from '../../data/world'
import { WORLD_CAMPS } from '../../data/worldSpawns'
import type { MapLayer, MapPlace, MapTree, TreeIcon } from '../mapData'
import { treeDensity } from './cells'
import { mapTerrain } from './mapTerrain'
import { WOODS_PATHS, WOODS_PLACES } from './woodsQuery'

/*
 * Lớp bản đồ của thế giới lớn: nền, rừng (sinh theo khung đang xem, cache theo khối), đường lớn,
 * 5 thành phố, trại quái (zoom xa: chấm nhỏ; zoom gần: biểu tượng + tên + cấp).
 * Quái lang thang không hiện trên bản đồ (gặp bất ngờ).
 */

/** Màu viền trại theo bậc nguy hiểm */
const TIER_COLOR = ['', '#6a9a3a', '#c9a227', '#d0742a', '#b8402a', '#7a1f1f']
/** Zoom gần hơn tỉ lệ này (px / m) thì trại hiện đầy đủ */
const CAMP_DETAIL = 1.15

const hash = (ix: number, iz: number, s: number) => {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(s, 982451653)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

const w5 = [0, 0, 0, 0, 0]
const CHUNK = 16
const cache = new Map<string, MapTree[]>()

/** Một khối CHUNK × CHUNK ô lưới `step` m: mỗi ô tối đa một biểu tượng cây theo mật độ rừng thật */
function chunk(step: number, ci: number, cj: number): MapTree[] {
  const key = `${step}:${ci},${cj}`
  const hit = cache.get(key)
  if (hit) return hit
  const out: MapTree[] = []
  for (let a = 0; a < CHUNK; a++)
    for (let b = 0; b < CHUNK; b++) {
      const ix = ci * CHUNK + a
      const iz = cj * CHUNK + b
      const x = (ix + 0.15 + hash(ix, iz, step) * 0.7) * step
      const z = (iz + 0.15 + hash(iz, ix, step + 1) * 0.7) * step
      // cây nằm trọn trong đất liền của bản đồ, không tràn ra viền
      if (Math.abs(x) > WORLD_WALK - step * 0.7 || Math.abs(z) > WORLD_WALK - step * 0.7) continue
      const w = biomeWeights(x, z, w5)
      const dens = treeDensity(x, z, w)
      const h = hash(ix, iz, step + 7)
      if (h > dens * 1.08) continue
      let best = 0
      for (let i = 1; i < 5; i++) if (w[i] > w[best]) best = i
      const biome = BIOMES[best]
      const u = noise2(x / 30, z / 30, 33)
      const kind: TreeIcon = biome === 'volcanic' ? (u < 0.5 ? 'dead' : 'pine') : biome === 'mountain' ? 'pine' : u < 0.42 ? 'pine' : u < 0.62 ? 'broad' : 'aspen'
      out.push({ x, z, r: Math.max(2.4, step * 0.62) * (0.85 + hash(ix, iz, 3) * 0.3), kind })
    }
  // giới hạn bộ nhớ: bỏ bớt khối cũ
  if (cache.size > 900) cache.delete(cache.keys().next().value!)
  cache.set(key, out)
  return out
}

const visible: MapTree[] = []
function worldForest(x0: number, x1: number, z0: number, z1: number, step: number): MapTree[] {
  visible.length = 0
  const span = CHUNK * step
  for (let ci = Math.floor(x0 / span); ci <= Math.floor(x1 / span); ci++)
    for (let cj = Math.floor(z0 / span); cj <= Math.floor(z1 / span); cj++) for (const t of chunk(step, ci, cj)) visible.push(t)
  return visible
}

const CAMP_PLACES: MapPlace[] = WORLD_CAMPS.flatMap((c) => {
  const m = MONSTERS[c.mobs[0].id]
  const elite = c.mobs.some((b) => b.elite)
  const color = TIER_COLOR[c.tier]
  return [
    { x: c.x, z: c.z, icon: '', color, small: true, maxScale: CAMP_DETAIL },
    { x: c.x, z: c.z, icon: elite ? '👹' : '⚔️', label: `${m.name} Lv ${m.level}`, color, minScale: CAMP_DETAIL },
  ]
})

/** Lớp bản đồ của thế giới lớn: nền, rừng, đường lớn, thành phố, trại quái */
export function worldMapLayer(): MapLayer {
  const W = WORLD_WALK * 2
  return {
    title: 'The Five Realms',
    subtitle: 'Starting cities on the coasts, high-tier cities in the mountains',
    theme: 'land',
    rects: [],
    terrain: mapTerrain,
    paths: [
      ...ROAD_LINES.map((pts) => ({ pts, width: 7, color: '#7d6440' })),
      ...ROAD_LINES.map((pts) => ({ pts, width: 5, color: '#d9c496' })),
      ...WOODS_PATHS,
    ],
    trees: [],
    forest: worldForest,
    places: [
      // thứ tự = quyền ưu tiên giữ nhãn khi hai tên đè nhau: thành phố, hầm ngục, rồi mới tới trại quái
      ...CITY_SITES.map((c) => {
        const city = cityOf(c.id)
        return { x: c.x, z: c.z, icon: c.start ? '🏰' : '⛰️', label: `${city.name}${c.start ? '' : ` (Lv ${city.levels[0]}+)`}`, color: city.palette.awning, major: true }
      }),
      ...WOODS_PLACES,
      ...CAMP_PLACES,
    ],
    marks: [],
    legend: [
      { icon: '🏰', label: 'Starting city' },
      { icon: '⛰️', label: 'High-tier city' },
      { icon: '🕳️', label: 'Dungeon entrance' },
      { icon: '🏕️', label: 'Safe camp' },
      { icon: '⚔️', label: 'Monster camp' },
      { icon: '👹', label: 'Elite camp' },
      { icon: '', label: 'Easy area', color: TIER_COLOR[1] },
      { icon: '', label: 'Medium', color: TIER_COLOR[2] },
      { icon: '', label: 'Hard', color: TIER_COLOR[3] },
      { icon: '', label: 'Very hard', color: TIER_COLOR[4] },
      { icon: '', label: 'Deadly', color: TIER_COLOR[5] },
      { icon: '⚠️', label: 'Wandering monsters roam freely, even strong ones in easy areas' },
    ],
    cx: 0,
    cz: 0,
    w: W,
    h: W,
  }
}
