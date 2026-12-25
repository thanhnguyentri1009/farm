import type { CityId } from '../systems/state'

/*
 * Thế giới lớn liền mạch (~1.6 × 1.6 km): 5 thành phố, đường lớn nối giữa, địa hình đồi núi, vùng sinh thái.
 * Thuần dữ liệu + hàm hình học (không import store / three) để dùng chung cho nền, rừng, va chạm, bản đồ, test.
 * Ba thành xuất phát ngang hàng nằm ở rìa (đồng cỏ / rừng già / đầm lầy); hai thành cấp cao ở giữa (núi đá, núi lửa).
 * Toạ độ thế giới: x đông(+) / tây(−), z nam(+) / bắc(−). Đơn vị mét.
 */

export const WORLD_HALF = 800
/** Người chơi không đi quá vùng này (ngoài nữa là núi viền) */
export const WORLD_WALK = 730

export type Biome = 'meadow' | 'forest' | 'mountain' | 'marsh' | 'volcanic'
export const BIOMES: Biome[] = ['meadow', 'forest', 'mountain', 'marsh', 'volcanic']

export type CitySite = {
  id: CityId
  x: number
  z: number
  /** bán kính vùng thành (nền phẳng, không mọc cây) */
  r: number
  biome: Biome
  /** thành xuất phát (người mới chọn được) */
  start: boolean
  /** cao độ nền thành */
  y: number
}

export const CITY_SITES: CitySite[] = [
  { id: 'deerbrook', x: -500, z: 420, r: 70, biome: 'meadow', start: true, y: 2 },
  { id: 'timberhold', x: -470, z: -440, r: 70, biome: 'forest', start: true, y: 4 },
  { id: 'mistmarsh', x: 520, z: 430, r: 70, biome: 'marsh', start: true, y: 0.5 },
  { id: 'ironpeak', x: -40, z: -60, r: 75, biome: 'mountain', start: false, y: 14 },
  { id: 'emberkeep', x: 400, z: -360, r: 75, biome: 'volcanic', start: false, y: 10 },
]
export const siteOf = (id: CityId) => CITY_SITES.find((c) => c.id === id)!

/** Đường lớn giữa các thành (cặp id) */
const ROUTES: [CityId, CityId][] = [
  ['deerbrook', 'timberhold'],
  ['deerbrook', 'mistmarsh'],
  ['deerbrook', 'ironpeak'],
  ['timberhold', 'ironpeak'],
  ['mistmarsh', 'ironpeak'],
  ['mistmarsh', 'emberkeep'],
  ['ironpeak', 'emberkeep'],
  ['timberhold', 'emberkeep'],
]
export const ROAD_HALF = 2.6

// ─── nhiễu ───

/** Băm 2 số nguyên → [0, 1) (cố định, không cần bảng) */
function hash2(ix: number, iz: number, seed: number) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed, 2147483647)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Nhiễu giá trị (value noise) mượt, [0, 1) */
export function noise2(x: number, z: number, seed = 1) {
  const ix = Math.floor(x)
  const iz = Math.floor(z)
  const fx = x - ix
  const fz = z - iz
  const ux = fx * fx * (3 - 2 * fx)
  const uz = fz * fz * (3 - 2 * fz)
  const a = hash2(ix, iz, seed)
  const b = hash2(ix + 1, iz, seed)
  const c = hash2(ix, iz + 1, seed)
  const d = hash2(ix + 1, iz + 1, seed)
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz
}

/** Nhiễu nhiều tầng, [0, 1) */
function fbm(x: number, z: number, oct: number, seed: number) {
  let s = 0
  let amp = 0.5
  let norm = 0
  for (let i = 0; i < oct; i++) {
    s += noise2(x, z, seed + i * 17) * amp
    norm += amp
    amp *= 0.5
    x *= 2.03
    z *= 2.03
  }
  return s / norm
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// ─── đường ───

export type RoadSeg = { ax: number; az: number; bx: number; bz: number }

/** Đường lượn nhẹ: đoạn thẳng giữa hai thành + độ lệch hình sin (cố định theo cặp thành), lấy mẫu mỗi ~12 m */
function buildRoads(): { segs: RoadSeg[]; lines: { x: number; z: number }[][] } {
  const segs: RoadSeg[] = []
  const lines: { x: number; z: number }[][] = []
  ROUTES.forEach(([a, b], k) => {
    const A = siteOf(a)
    const B = siteOf(b)
    const dx = B.x - A.x
    const dz = B.z - A.z
    const len = Math.hypot(dx, dz)
    const nx = -dz / len
    const nz = dx / len
    const n = Math.ceil(len / 12)
    const amp = Math.min(60, len * 0.07)
    const pts: { x: number; z: number }[] = []
    for (let i = 0; i <= n; i++) {
      const t = i / n
      // hai đầu bám tâm thành, giữa đường lượn (2 sóng lệch pha theo tuyến)
      const off = Math.sin(t * Math.PI) * (Math.sin(t * Math.PI * 2 + k * 1.7) * amp + Math.sin(t * Math.PI * 5 + k) * amp * 0.25)
      pts.push({ x: A.x + dx * t + nx * off, z: A.z + dz * t + nz * off })
    }
    for (let i = 0; i < pts.length - 1; i++) segs.push({ ax: pts[i].x, az: pts[i].z, bx: pts[i + 1].x, bz: pts[i + 1].z })
    lines.push(pts)
  })
  return { segs, lines }
}

const ROADS = buildRoads()
export const ROAD_LINES = ROADS.lines

/** Lưới băm các đoạn đường (ô 64 m) để hỏi khoảng cách nhanh */
const RCELL = 64
const roadGrid = new Map<string, RoadSeg[]>()
for (const s of ROADS.segs) {
  const x0 = Math.floor((Math.min(s.ax, s.bx) - 40) / RCELL)
  const x1 = Math.floor((Math.max(s.ax, s.bx) + 40) / RCELL)
  const z0 = Math.floor((Math.min(s.az, s.bz) - 40) / RCELL)
  const z1 = Math.floor((Math.max(s.az, s.bz) + 40) / RCELL)
  for (let ix = x0; ix <= x1; ix++)
    for (let iz = z0; iz <= z1; iz++) {
      const k = `${ix},${iz}`
      const list = roadGrid.get(k)
      if (list) list.push(s)
      else roadGrid.set(k, [s])
    }
}

/** Khoảng cách tới tim đường gần nhất (tối đa ~40 m; xa hơn trả về 99) */
export function roadDist(x: number, z: number) {
  const list = roadGrid.get(`${Math.floor(x / RCELL)},${Math.floor(z / RCELL)}`)
  if (!list) return 99
  let best = 99
  for (const s of list) {
    const vx = s.bx - s.ax
    const vz = s.bz - s.az
    const t = Math.max(0, Math.min(1, ((x - s.ax) * vx + (z - s.az) * vz) / (vx * vx + vz * vz)))
    const d = Math.hypot(x - s.ax - vx * t, z - s.az - vz * t)
    if (d < best) best = d
  }
  return best
}

// ─── vùng sinh thái ───

/** Thành gần nhất (khoảng cách bị nhiễu bóp méo để ranh giới vùng không thẳng) */
function warped(x: number, z: number) {
  return [x + (noise2(x / 140, z / 140, 7) - 0.5) * 160, z + (noise2(x / 140, z / 140, 9) - 0.5) * 160] as const
}

/**
 * Trọng số 5 vùng sinh thái tại (x, z) theo thứ tự BIOMES (tổng = 1), chuyển mượt ở ranh giới.
 * Ghi vào `out` (không cấp phát) rồi trả về chính nó.
 */
export function biomeWeights(x: number, z: number, out: number[] = [0, 0, 0, 0, 0]) {
  const [wx, wz] = warped(x, z)
  out.fill(0)
  let sum = 0
  for (const c of CITY_SITES) {
    const d = Math.hypot(wx - c.x, wz - c.z)
    // "softmin" theo khoảng cách: ranh giới chuyển dần trong ~60 m
    const w = Math.exp(-d / 60)
    out[BIOMES.indexOf(c.biome)] += w
    sum += w
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum || 1
  return out
}

const tmpW = [0, 0, 0, 0, 0]
export function biomeAt(x: number, z: number): Biome {
  biomeWeights(x, z, tmpW)
  let best = 0
  for (let i = 1; i < tmpW.length; i++) if (tmpW[i] > tmpW[best]) best = i
  return BIOMES[best]
}

// ─── địa hình ───

/** Độ cao vùng núi (0..1): quanh Ironpeak + dãy nối sang Emberkeep + núi viền thế giới */
function mountainMask(x: number, z: number) {
  const ip = siteOf('ironpeak')
  const ek = siteOf('emberkeep')
  const dIp = Math.hypot(x - ip.x, z - ip.z)
  const dEk = Math.hypot(x - ek.x, z - ek.z)
  // dãy núi giữa hai thành cấp cao (vòng ngoài thành, không đè lên thành)
  const ring = smooth(60, 120, dIp) * (1 - smooth(170, 330, dIp)) + smooth(60, 120, dEk) * (1 - smooth(140, 280, dEk)) * 0.8
  const edge = smooth(WORLD_WALK - 60, WORLD_WALK + 30, Math.max(Math.abs(x), Math.abs(z)))
  return Math.min(1, ring * 0.85 + edge)
}

/**
 * Cao độ mặt đất tại (x, z): đồi thoải + núi (quanh thành cấp cao, viền thế giới) + trũng đầm lầy;
 * phẳng trong thành, đường lớn chỉ theo phần đồi thấp tần (không gồ ghề).
 */
export function heightAt(x: number, z: number) {
  const low = (fbm(x / 260, z / 260, 2, 3) - 0.5) * 18
  const hills = (fbm(x / 70, z / 70, 3, 5) - 0.5) * 7
  const m = mountainMask(x, z)
  // núi: nhiễu gờ (1 − |2n − 1|) cho sống núi, cao tới ~38 m
  const ridge = 1 - Math.abs(2 * fbm(x / 90, z / 90, 4, 11) - 1)
  const mount = m * (ridge * ridge * 38 + 6)
  const w = biomeWeights(x, z, tmpW)
  const marsh = w[3] * 3.5
  let h = low + hills * (1 - w[3] * 0.7) + mount - marsh
  // đường: bỏ phần đồi nhỏ, giữ dốc thoải theo phần thấp tần
  const rd = roadDist(x, z)
  if (rd < 14) {
    const k = 1 - smooth(ROAD_HALF + 1, 14, rd)
    h += (low + mount * 0.5 - marsh - h) * k
  }
  // thành: nền phẳng hình vuông (tường thành vuông theo trục) ở cao độ cố định, mép dốc dần trong 40 m
  for (const c of CITY_SITES) {
    const d = Math.max(Math.abs(x - c.x), Math.abs(z - c.z))
    if (d < c.r + 40) {
      const k = 1 - smooth(c.r, c.r + 40, d)
      h += (c.y - h) * k
    }
  }
  return h
}

/** Độ dốc (độ lớn gradient) tại điểm, dùng để tô đá vùng dốc */
export function slopeAt(x: number, z: number, e = 1.5) {
  const dx = heightAt(x + e, z) - heightAt(x - e, z)
  const dz = heightAt(x, z + e) - heightAt(x, z - e)
  return Math.hypot(dx, dz) / (2 * e)
}

/** Thành mà điểm này thuộc vùng ảnh hưởng (gần nhất), cùng khoảng cách */
export function nearestCity(x: number, z: number) {
  let best = CITY_SITES[0]
  let bd = Infinity
  for (const c of CITY_SITES) {
    const d = Math.hypot(x - c.x, z - c.z)
    if (d < bd) {
      bd = d
      best = c
    }
  }
  return { site: best, dist: bd }
}

/** Điểm xuất phát khi vào thẳng thế giới (bản dev): trên đường từ Deerbrook đi Timberhold, ngay ngoài vùng thành */
export const WORLD_SPAWN = (() => {
  const d = siteOf('deerbrook')
  const line = ROAD_LINES[0]
  const p = line.find((q) => Math.hypot(q.x - d.x, q.z - d.z) > d.r + 25) ?? line[1]
  return { x: p.x, z: p.z, facing: Math.atan2(line[line.length - 1].x - p.x, line[line.length - 1].z - p.z) }
})()
