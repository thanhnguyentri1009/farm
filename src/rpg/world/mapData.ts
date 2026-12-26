import { GUILD, guildWorld } from '../../shared/guild/layout'
import { cityOf } from '../data/cities'
import { questDef } from '../data/quests'
import { COURT_TREES, DUNGEON_GATE, FOUNTAIN, GATE_Z, INN_HOUSE, LOT, LOTS, MARKET_RECT, NPCS, PLAZA_RECT, SERVICES, STORAGE_HOUSE, STREET, STREET_RECT, WALL_TREES, WALLS_RECT, lotPlacement, type Rect } from '../data/town'
import { useRpg } from '../systems/rpgStore'

/*
 * Lớp bản đồ cho bản đồ nhỏ / lớn. Mỗi scene đặt nhà cung cấp của mình (setMapProvider) khi mount.
 * Chỉ là dữ liệu theo toạ độ thế giới; cách vẽ nằm ở ui/mapDraw.ts.
 */

/** ground = nền phẳng, building = mái nhà, room = phòng hầm ngục, unknown = phòng chưa khám phá */
export type MapRect = Rect & { color: string; kind: 'ground' | 'building' | 'room' | 'unknown' }
export type MapPlace = {
  x: number
  z: number
  icon: string
  label?: string
  color: string
  /** nhãn đặt bên trái (-1) / phải (1) bản đồ; bỏ trống = dưới biểu tượng */
  side?: -1 | 1
  /** toạ độ x của mép mà nhãn bên cạnh phải nằm ngoài */
  edgeX?: number
  /** nơi quan trọng (thành phố): tên chữ hoa lớn hơn */
  major?: boolean
  /** biểu tượng nhỏ, không có nền tròn (quặng, thảo dược) */
  small?: boolean
  /** chỉ vẽ khi tỉ lệ (px / m) ≥ minScale / < maxScale (bản đồ lớn: zoom gần mới hiện chi tiết) */
  minScale?: number
  maxScale?: number
}
/** Kiểu cây vẽ trên bản đồ (nhìn từ trên xuống) */
export type TreeIcon = 'broad' | 'pine' | 'aspen' | 'dead'
export type MapTree = { x: number; z: number; r: number; kind?: TreeIcon }
export type MapLayer = {
  title: string
  subtitle: string
  theme: 'land' | 'cave'
  rects: MapRect[]
  paths: { pts: { x: number; z: number }[]; width: number; color: string }[]
  trees: MapTree[]
  /** rừng sinh theo vùng đang xem (bản đồ thế giới): cây trong khung (x0..x1, z0..z1), mỗi cây đại diện ô `step` m */
  forest?: (x0: number, x1: number, z0: number, z1: number, step: number) => MapTree[]
  /** nền địa hình vẽ sẵn, phủ kín khung cx ± w/2, cz ± h/2; `ms` = thời gian cho phép tính thêm chi tiết */
  terrain?: (ms: number) => HTMLCanvasElement
  /** tường bao, chừa cổng ở cạnh nam */
  wall?: { rect: Rect; gateX: number; gateHalf: number }
  water?: { x: number; z: number; r: number }
  places: MapPlace[]
  /** mục tiêu nhiệm vụ: dấu ! (đang làm) hoặc ? (trả nhiệm vụ) */
  marks: { x: number; z: number; text: '!' | '?' }[]
  legend: { icon: string; label: string; color?: string }[]
  cx: number
  cz: number
  w: number
  h: number
}

const box = (cx: number, cz: number, hw: number, hd: number, color: string): MapRect => ({ x0: cx - hw, x1: cx + hw, z0: cz - hd, z1: cz + hd, color, kind: 'building' })

// ─── Thị trấn: phần tĩnh dựng một lần ───

const g0 = guildWorld(-GUILD.hx, -GUILD.hz)
const g1 = guildWorld(14, GUILD.hz)
const HALL: Rect = { x0: Math.min(g0.x, g1.x), x1: Math.max(g0.x, g1.x), z0: Math.min(g0.z, g1.z), z1: Math.max(g0.z, g1.z) }
const HALL_AT = { x: (HALL.x0 + HALL.x1) / 2, z: (HALL.z0 + HALL.z1) / 2 }

const TOWN_RECTS: MapRect[] = [
  { ...WALLS_RECT, color: '#a3a873', kind: 'ground' },
  { ...MARKET_RECT, color: '#cdbb93', kind: 'ground' },
  { ...STREET_RECT, color: '#b39f78', kind: 'ground' },
  { x0: STREET.cx - 13, x1: STREET.cx + 13, z0: GATE_Z, z1: GATE_Z + 4, color: '#b39f78', kind: 'ground' },
  { ...PLAZA_RECT, color: '#d6c49c', kind: 'ground' },
  { ...HALL, color: '#4d6c84', kind: 'building' },
  ...LOTS.map((l) => {
    const p = lotPlacement(l)
    return box(p.x, p.z, LOT.d / 2, LOT.w / 2, SERVICES[l.service].color)
  }),
  box(STORAGE_HOUSE.x, STORAGE_HOUSE.z, STORAGE_HOUSE.d / 2, STORAGE_HOUSE.w / 2, SERVICES.storage.color),
  box(INN_HOUSE.x, INN_HOUSE.z, INN_HOUSE.d / 2, INN_HOUSE.w / 2, SERVICES.inn.color),
]

/** Bản đồ nhìn từ trên với bắc (+z) ở trên thì +x nằm bên TRÁI */
const sideOf = (x: number): Pick<MapPlace, 'side' | 'edgeX'> => (x < STREET.cx ? { side: 1, edgeX: WALLS_RECT.x0 } : { side: -1, edgeX: WALLS_RECT.x1 })

const shop = (id: keyof typeof SERVICES, x: number, z: number): MapPlace => ({ x, z, icon: SERVICES[id].icon, label: SERVICES[id].name, color: SERVICES[id].color, ...sideOf(x) })
const COACH = NPCS.find((n) => n.id === 'coach')!
const TOWN_PLACES: MapPlace[] = [
  { ...HALL_AT, icon: '🏰', label: "Adventurers' Guild", color: '#2f4858' },
  ...LOTS.map((l) => {
    const p = lotPlacement(l)
    return shop(l.service, p.x, p.z)
  }),
  shop('storage', STORAGE_HOUSE.x, STORAGE_HOUSE.z),
  shop('inn', INN_HOUSE.x, INN_HOUSE.z),
  shop('coach', COACH.x, COACH.z),
  { x: DUNGEON_GATE.x, z: DUNGEON_GATE.z, icon: '💀', label: 'Dungeon', color: '#5a3a6e', ...sideOf(DUNGEON_GATE.x) },
  { x: STREET.cx, z: GATE_Z, icon: '🚪', label: 'South Gate', color: '#8a5a34' },
]
const TOWN_TREES = [...COURT_TREES, ...WALL_TREES].map(([x, z]) => ({ x, z, r: 1.9 }))

/** Nhiệm vụ nói chuyện / giao đồ: chấm người cần gặp; xong rồi: chấm hội mạo hiểm */
function townMarks(): MapLayer['marks'] {
  const marks: MapLayer['marks'] = []
  for (const p of useRpg.getState().game.quests.active) {
    if (p.status === 'ready') {
      if (!marks.some((m) => m.text === '?')) marks.push({ ...HALL_AT, text: '?' })
      continue
    }
    for (const id of questDef(p.id)?.npcs ?? []) {
      const n = (p.seen ?? []).includes(id) ? undefined : NPCS.find((k) => k.id === id)
      if (n) marks.push({ x: n.x, z: n.z, text: '!' })
    }
  }
  return marks
}

/** Bản đồ thị trấn (bố cục giống nhau ở mọi thành phố) */
export function townLayer(): MapLayer {
  const c = cityOf(useRpg.getState().game.city)
  return {
    title: c.name,
    subtitle: c.theme,
    theme: 'land',
    rects: TOWN_RECTS,
    paths: [],
    trees: TOWN_TREES,
    wall: { rect: WALLS_RECT, gateX: STREET.cx, gateHalf: 3.2 },
    water: FOUNTAIN,
    places: TOWN_PLACES,
    marks: townMarks(),
    legend: TOWN_PLACES.map((p) => ({ icon: p.icon, label: p.label ?? '' })),
    cx: (WALLS_RECT.x0 + WALLS_RECT.x1) / 2,
    cz: (WALLS_RECT.z0 + WALLS_RECT.z1) / 2,
    w: WALLS_RECT.x1 - WALLS_RECT.x0 + 8,
    h: WALLS_RECT.z1 - WALLS_RECT.z0 + 12,
  }
}

let provider: () => MapLayer = townLayer
export const setMapProvider = (p: () => MapLayer) => {
  provider = p
}
export const mapLayers = () => provider()
