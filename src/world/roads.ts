import * as THREE from 'three'
import { FIELD_HALF_D, naturalHeight } from './heightfield'

/**
 * Mạng lưới đường. Dữ liệu này dùng chung cho: vẽ đường, làm phẳng địa hình,
 * đặt nhà / cột điện, và sau này làm đường đua xe.
 */
export type RoadKind = 'asphalt' | 'gravel'
export type Road = {
  id: string
  kind: RoadKind
  width: number
  markings: boolean
  points: [number, number][] // điểm điều khiển (x, z), đường cong đi qua các điểm này
}

export const MAIN_ROAD_Z = 34

export const ROADS: Road[] = [
  {
    id: 'main',
    kind: 'asphalt',
    width: 7.5,
    markings: true,
    points: [
      [-260, 40], [-190, 30], [-120, 32], [-50, MAIN_ROAD_Z], [0, MAIN_ROAD_Z], [50, MAIN_ROAD_Z],
      [110, 36], [170, 36], [260, 30],
    ],
  },
  {
    id: 'town',
    kind: 'asphalt',
    width: 6.5,
    markings: true,
    points: [[70, MAIN_ROAD_Z], [70, -20], [74, -70], [86, -120], [95, -170], [100, -260]],
  },
  {
    id: 'farm-drive',
    kind: 'gravel',
    width: 3,
    markings: false,
    points: [[0, FIELD_HALF_D + 0.3], [0, (FIELD_HALF_D + MAIN_ROAD_Z) / 2], [0, MAIN_ROAD_Z - 3.5]],
  },
]

export type RoadSample = {
  x: number
  z: number
  y: number // cao độ mặt đường
  tx: number // hướng đi (đơn vị)
  tz: number
  s: number // quãng đường tính từ đầu tuyến (m)
}

const STEP = 1 // mỗi mét lấy một mẫu

function sampleRoad(road: Road): RoadSample[] {
  const curve = new THREE.CatmullRomCurve3(
    road.points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'centripetal',
  )
  const length = curve.getLength()
  const n = Math.max(2, Math.ceil(length / STEP))
  const pts = curve.getSpacedPoints(n)
  const samples: RoadSample[] = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(pts.length - 1, i + 1)]
    const tx = b.x - a.x
    const tz = b.z - a.z
    const l = Math.hypot(tx, tz) || 1
    return { x: p.x, z: p.z, y: naturalHeight(p.x, p.z), tx: tx / l, tz: tz / l, s: (i * length) / n }
  })
  // Làm mượt cao độ dọc tuyến để mặt đường không gợn sóng
  const win = 12
  const ys = samples.map((_, i) => {
    let sum = 0
    let c = 0
    for (let j = Math.max(0, i - win); j <= Math.min(samples.length - 1, i + win); j++) {
      sum += samples[j].y
      c++
    }
    return sum / c
  })
  samples.forEach((s, i) => (s.y = ys[i]))
  return samples
}

export const ROAD_SAMPLES: Map<string, RoadSample[]> = new Map(ROADS.map((r) => [r.id, sampleRoad(r)]))

// Nối đường nhánh và đường vào trang trại vào cao độ của đường chính tại chỗ giao nhau
for (const id of ['town', 'farm-drive']) {
  const s = ROAD_SAMPLES.get(id)!
  const end = id === 'town' ? s[0] : s[s.length - 1]
  const main = ROAD_SAMPLES.get('main')!
  let best = main[0]
  for (const m of main) if (Math.hypot(m.x - end.x, m.z - end.z) < Math.hypot(best.x - end.x, best.z - end.z)) best = m
  const dy = best.y - end.y
  const L = 30
  s.forEach((p) => {
    const d = id === 'town' ? p.s : s[s.length - 1].s - p.s
    if (d < L) p.y += dy * (1 - d / L)
  })
}

// Đường vào ruộng: bắt đầu ngang mặt ruộng (y = 0), dốc đều lên tới mặt đường chính
{
  const s = ROAD_SAMPLES.get('farm-drive')!
  const endY = s[s.length - 1].y
  const len = s[s.length - 1].s || 1
  s.forEach((p) => (p.y = (endY * p.s) / len))
}

// ---- Truy vấn khoảng cách tới đường nhanh bằng lưới băm ----
const CELL = 16
type Entry = { road: Road; samples: RoadSample[]; i: number }
const grid = new Map<string, Entry[]>()
for (const road of ROADS) {
  const samples = ROAD_SAMPLES.get(road.id)!
  samples.forEach((p, i) => {
    const key = `${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)}`
    let list = grid.get(key)
    if (!list) grid.set(key, (list = []))
    list.push({ road, samples, i })
  })
}

export type RoadHit = { road: Road; dist: number; y: number; sample: RoadSample }

/** Đường gần nhất trong bán kính ~16m (null nếu không có) */
export function nearestRoad(x: number, z: number): RoadHit | null {
  const cx = Math.floor(x / CELL)
  const cz = Math.floor(z / CELL)
  let best: RoadHit | null = null
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      const list = grid.get(`${cx + i},${cz + j}`)
      if (!list) continue
      for (const { road, samples, i: k } of list) {
        if (k >= samples.length - 1) continue
        const a = samples[k]
        const b = samples[k + 1]
        // khoảng cách tới đoạn thẳng a-b
        const abx = b.x - a.x
        const abz = b.z - a.z
        const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / (abx * abx + abz * abz || 1)))
        const px = a.x + abx * t
        const pz = a.z + abz * t
        const dist = Math.hypot(x - px, z - pz) - road.width / 2 // < 0 là đang ở trên mặt đường
        if (!best || dist < best.dist) best = { road, dist, y: a.y + (b.y - a.y) * t, sample: a }
      }
    }
  }
  return best
}
