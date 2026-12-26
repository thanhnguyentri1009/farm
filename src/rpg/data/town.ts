import type { LookId } from '../../shared/character/rig/looks'
import { ADVENTURERS_GUILD as G } from '../../shared/engine/config'
import { GUILD } from '../../shared/guild/layout'

/*
 * Bố cục thị trấn Deerbrook (Lộc Khê), thành phố đầu tiên. Dữ liệu thuần: hình khối, va chạm, NPC đều đọc từ đây.
 * Toạ độ thế giới (m). Hội mạo hiểm giữ nguyên chỗ cũ, mặt tiền quay -z; thị trấn trải về phía -z:
 *   Hội → sân hội → quảng trường (đài nước) → đường chợ 55 m → cổng thành (+ cổng hầm ngục, trạm xe)
 */

export type Rect = { x0: number; x1: number; z0: number; z1: number }

/** Cửa chính của hội (mép ngoài thềm) */
export const GUILD_DOOR = { x: G.x, z: G.z - GUILD.hz - 1.4 }

export const PLAZA = { cx: G.x, cz: 27.5, half: 12 }
export const PLAZA_RECT: Rect = { x0: PLAZA.cx - PLAZA.half, x1: PLAZA.cx + PLAZA.half, z0: PLAZA.cz - PLAZA.half, z1: PLAZA.cz + PLAZA.half }
export const FOUNTAIN = { x: PLAZA.cx, z: PLAZA.cz, r: 3 }
/** Đường chợ rộng 7 m, dài 55 m, chạy từ mép nam quảng trường */
export const STREET = { cx: G.x, half: 3.5, z1: PLAZA_RECT.z0, z0: PLAZA_RECT.z0 - 55 }
export const STREET_RECT: Rect = { x0: STREET.cx - STREET.half, x1: STREET.cx + STREET.half, z0: STREET.z0, z1: STREET.z1 }
export const GATE_Z = STREET.z0 - 1.5
/** Tường bao thị trấn (tâm tường); cổng thành nằm trên cạnh nam */
export const WALLS_RECT: Rect = { x0: 12, x1: 61, z0: GATE_Z, z1: 67 }
export const TOWN_WALL_T = 1
/** Mặt đất người chơi đứng (thị trấn phẳng) */
export const GROUND_Y = 0
/** Sàn tầng 1 của hội (sân thấp hơn sàn 0.45 m, có 3 bậc thềm) */
export const GUILD_FLOOR = GROUND_Y - GUILD.ground

export type ServiceId = 'weapons' | 'smith' | 'armor' | 'potion' | 'general' | 'magic' | 'buyer' | 'consign' | 'storage' | 'inn' | 'coach'

export type Service = {
  id: ServiceId
  name: string
  icon: string
  color: string // màu phụ: mái hiên, biển hiệu, khung UI
  keeper: string
  greeting: string[]
}

export const SERVICES: Record<ServiceId, Service> = {
  weapons: { id: 'weapons', name: 'Weapon Shop', icon: '⚔️', color: '#7B2D26', keeper: 'Garrick Steelhand',
    greeting: ['Swords, bows, staves — a weapon for every hand.', 'Pick the one your training calls for. A warrior with a staff is a sorry sight.'] },
  smith: { id: 'smith', name: 'Blacksmith', icon: '⚒️', color: '#B5482A', keeper: 'Brann the Smith',
    greeting: ['Mind the sparks, friend.', 'Bring me ore and I will smelt it, forge it or upgrade your gear. Weapons are sold at the Weapon Shop down the row.'] },
  armor: { id: 'armor', name: 'Armorer', icon: '🛡️', color: '#4D6F8A', keeper: 'Helga Ironside',
    greeting: ['Looking for something sturdier than that tunic?', 'Helmets, mail and boots. You can try anything on before you buy.'] },
  potion: { id: 'potion', name: 'Apothecary', icon: '⚗️', color: '#4F8A4C', keeper: 'Old Mirela',
    greeting: ['Health tonics, mana draughts, antidotes…', 'Never walk out of the gate without a few red bottles, dear.'] },
  general: { id: 'general', name: 'General Store', icon: '🎒', color: '#A8752D', keeper: 'Tobin Pack',
    greeting: ['Pickaxes, torches, return scrolls, rations!', 'Tell me what job you took and I will tell you what to pack.'] },
  magic: { id: 'magic', name: 'Arcane Shop', icon: '🔮', color: '#73549C', keeper: 'Sefa the Seer',
    greeting: ['The stars told me you would come.', 'Staves, gems and scrolls. I can also set gems into your gear, or reset your training.'] },
  buyer: { id: 'buyer', name: 'Trading Post', icon: '⚖️', color: '#3C8580', keeper: 'Marta Scales',
    greeting: ['Ore, herbs, monster parts — I buy it all.', 'Prices change every morning, so check the board before you sell.'] },
  consign: { id: 'consign', name: 'Consignment House', icon: '🏷️', color: '#8B3448', keeper: 'Lucan Vey',
    greeting: ['Rare finds from adventurers all over the realm.', 'Leave your own gear with me and I will sell it for a small fee.'] },
  storage: { id: 'storage', name: 'Storage', icon: '📦', color: '#5C6B73', keeper: 'Keeper Oswin',
    greeting: ['Your vault is safe with us.', 'Anything you leave here is shared with every branch in the realm.'] },
  inn: { id: 'inn', name: 'Sleepy Stag Inn', icon: '🛏️', color: '#B06A52', keeper: 'Nella Hearth',
    greeting: ['Welcome to the Sleepy Stag!', 'A warm bed restores you fully, and our stew keeps you going on the road.'] },
  coach: { id: 'coach', name: 'Coach Station', icon: '🐎', color: '#35668F', keeper: 'Coachman Rolf',
    greeting: ['Where to, adventurer?', 'Only the Deerbrook route runs for now. The roads to the other cities open as your guild rank grows.'] },
}

/** Sạp chợ: mặt tiền quay ra đường; side -1 = dãy tây (mặt quay +x), 1 = dãy đông */
export type Lot = { service: ServiceId; side: -1 | 1; z: number }
export const LOT = { w: 9, d: 6 } // mặt tiền dọc z, chiều sâu theo x
export const LOTS: Lot[] = [
  { service: 'smith', side: -1, z: 9.5 },
  { service: 'potion', side: -1, z: -1.5 },
  { service: 'magic', side: -1, z: -12.5 },
  { service: 'armor', side: 1, z: 9.5 },
  { service: 'general', side: 1, z: -1.5 },
  { service: 'buyer', side: 1, z: -12.5 },
  { service: 'consign', side: 1, z: -23.5 },
  // tiệm vũ khí tổng hợp (kiếm, cung, gậy): lô trống cuối dãy tây, đối diện nhà ký gửi
  { service: 'weapons', side: -1, z: -23.5 },
]
/** Mép trong của tường thành tây / đông: sạp áp lưng vào đây */
const WALL_IN = { west: WALLS_RECT.x0 + TOWN_WALL_T / 2, east: WALLS_RECT.x1 - TOWN_WALL_T / 2 }
/** Khu chợ lát đá giữa hai dãy sạp (từ mặt tiền sạp tây tới mặt tiền sạp đông) */
export const MARKET_RECT: Rect = { x0: WALL_IN.west + LOT.d, x1: WALL_IN.east - LOT.d, z0: STREET.z0, z1: STREET.z1 }
/** Tâm sạp (thế giới) và góc quay: lưng sát tường thành, mặt tiền +z cục bộ quay vào chợ */
export function lotPlacement(l: Lot) {
  const x = l.side < 0 ? WALL_IN.west + LOT.d / 2 : WALL_IN.east - LOT.d / 2
  return { x, z: l.z, rotY: l.side < 0 ? Math.PI / 2 : -Math.PI / 2 }
}

/** Kho đồ (tây quảng trường) và quán trọ (đông quảng trường): mặt tiền quay vào quảng trường */
export const STORAGE_HOUSE = { x: PLAZA_RECT.x0 - 4.5, z: PLAZA.cz, rotY: Math.PI / 2, w: 9, d: 7 }
export const INN_HOUSE = { x: PLAZA_RECT.x1 + 5, z: PLAZA.cz, rotY: -Math.PI / 2, w: 11, d: 8 }
/** Cây bóng mát giữa sân chợ; cây dọc tường thành và các khoảng trống sau sạp */
export const COURT_TREES: [number, number][] = [9.5, -1.5, -12.5].flatMap((z) => [-1, 1].map((s): [number, number] => [STREET.cx + s * 10, z]))
export const WALL_TREES: [number, number][] = [
  [15, 60], [15, 50], [15, 40], [15, -31], // [15, -22] bỏ: nằm trong tiệm vũ khí
  [58, 60], [58, 50], [58, 40], [58, -31],
  [20, 14], [53, 15], [49, 64], [18, 64],
]
/** Cổng hầm ngục (tây cổng thành) và trạm xe (đông cổng thành) */
export const DUNGEON_GATE = { x: STREET.cx - 13, z: GATE_Z + 6, rotY: 0 }
export const COACH_STATION = { x: STREET.cx + 13, z: GATE_Z + 4.5, rotY: 0 }

// ─── NPC ────────────────────────────────────────────────────────────────────

/** NPC đứng yên có thể nói chuyện; (x, z) = chỗ NPC đứng, `talk` = điểm người chơi đứng để bấm E */
export type Npc = {
  id: string
  name: string
  role: string
  x: number
  z: number
  rotY: number // hướng mặt (0 = nhìn +z)
  talk: { x: number; z: number }
  lines: string[]
  /** ngoại hình nhân vật */
  model: LookId
  service?: ServiceId
}

const local = (p: { x: number; z: number; rotY: number }, lx: number, lz: number) => ({
  x: p.x + lx * Math.cos(p.rotY) + lz * Math.sin(p.rotY),
  z: p.z - lx * Math.sin(p.rotY) + lz * Math.cos(p.rotY),
})

const MODELS: Record<ServiceId, LookId> = {
  weapons: 'guard',
  smith: 'smith',
  armor: 'armorer',
  potion: 'elder',
  general: 'merchant',
  magic: 'scholar',
  buyer: 'matron',
  consign: 'merchant',
  storage: 'smith',
  inn: 'villager',
  coach: 'traveler',
}

function keeperOf(id: ServiceId, p: { x: number; z: number; rotY: number }, behind: number, front: number): Npc {
  const s = SERVICES[id]
  const at = local(p, 0, behind)
  return { id, name: s.keeper, role: s.name, ...at, rotY: p.rotY, talk: local(p, 0, front), lines: s.greeting, model: MODELS[id], service: id }
}

export const NPCS: Npc[] = [
  ...LOTS.map((l) => keeperOf(l.service, lotPlacement(l), 1.2, 3.4)),
  keeperOf('storage', STORAGE_HOUSE, STORAGE_HOUSE.d / 2 + 0.6, STORAGE_HOUSE.d / 2 + 2.6),
  keeperOf('inn', INN_HOUSE, INN_HOUSE.d / 2 + 0.9, INN_HOUSE.d / 2 + 2.9),
  keeperOf('coach', COACH_STATION, 2.2, 3.6),
  { id: 'gate-guard', name: 'Sergeant Hale', role: 'Gate Guard', x: STREET.cx + 2.4, z: GATE_Z + 2.5, rotY: 0,
    talk: { x: STREET.cx + 2.4, z: GATE_Z + 4.3 }, model: 'guard',
    lines: ['Halt. The outskirts are crawling with slimes this season.', 'The gate opens once the guild clears you for field work. Check with the receptionist.'] },
  { id: 'dungeon-guard', name: 'Warden Ysolde', role: 'Dungeon Warden', x: DUNGEON_GATE.x + 2.4, z: DUNGEON_GATE.z + 2.4, rotY: 0,
    talk: { x: DUNGEON_GATE.x + 2.4, z: DUNGEON_GATE.z + 4.2 }, model: 'armorer',
    lines: ['This arch opens on the dungeon road out of town.', 'Follow the painted posts: one blue stripe for the first dungeon, two red stripes for the second.', 'Pack potions and a Return Scroll. Every floor keeps a chest you can open only once.'] },
]

// ─── Dân thường đi theo tuyến định sẵn ─────────────────────────────────────

/** Tuyến khép kín (thế giới); đi ở mép đường / quanh quảng trường, không đứng chắn quầy */
const sx = STREET.cx
export const CITIZEN_ROUTES: { x: number; z: number }[][] = [
  // vòng quanh đài nước
  Array.from({ length: 12 }, (_, i) => ({ x: FOUNTAIN.x + Math.cos((i / 12) * Math.PI * 2) * 5.2, z: FOUNTAIN.z + Math.sin((i / 12) * Math.PI * 2) * 5.2 })),
  // dọc đường chợ, hai làn
  [{ x: sx - 1.6, z: STREET.z1 - 1 }, { x: sx - 1.6, z: STREET.z0 + 4 }, { x: sx + 1.6, z: STREET.z0 + 4 }, { x: sx + 1.6, z: STREET.z1 - 1 }],
  // dạo trước hai dãy sạp
  [
    { x: MARKET_RECT.x0 + 1.6, z: STREET.z1 - 1 },
    { x: MARKET_RECT.x0 + 1.6, z: STREET.z0 + 10 },
    { x: MARKET_RECT.x1 - 1.6, z: STREET.z0 + 10 },
    { x: MARKET_RECT.x1 - 1.6, z: STREET.z1 - 1 },
  ],
  // quanh mép quảng trường
  [
    { x: PLAZA_RECT.x0 + 2, z: PLAZA_RECT.z0 + 2 },
    { x: PLAZA_RECT.x1 - 2, z: PLAZA_RECT.z0 + 2 },
    { x: PLAZA_RECT.x1 - 2, z: PLAZA_RECT.z1 - 2 },
    { x: PLAZA_RECT.x0 + 2, z: PLAZA_RECT.z1 - 2 },
  ],
  // quảng trường → sân hội
  [{ x: sx - 4, z: PLAZA.cz + 6 }, { x: sx - 2.5, z: GUILD_DOOR.z - 3 }, { x: sx + 2.5, z: GUILD_DOOR.z - 3 }, { x: sx + 4, z: PLAZA.cz + 6 }],
]
/** Mỗi dân: tuyến nào, xuất phát ở đâu trên tuyến (0..1), tốc độ, màu áo / tóc */
export const CITIZENS = [
  [0, 0.0], [0, 0.33], [0, 0.66], [1, 0.0], [1, 0.4], [1, 0.75], [2, 0.0], [2, 0.2], [2, 0.45], [2, 0.7], [3, 0.1], [3, 0.6], [4, 0.0], [4, 0.5], [2, 0.9],
].map(([route, start], i) => ({
  route,
  start,
  speed: 0.9 + ((i * 37) % 10) / 25,
  shirt: ['#7a4a3a', '#3d5a7a', '#5b6e3a', '#8a6d2c', '#6a4c8a', '#a0522d', '#2f6f6a'][i % 7],
  hair: ['#2a1a10', '#6b3f22', '#c9a24a', '#1c1c2a', '#8a4a2a'][i % 5],
}))

/** Ngoại hình dân thường, lần lượt theo thứ tự trong CITIZENS (thợ rèn, bà lão để riêng cho chủ tiệm, không thì gặp người sinh đôi) */
export const CITIZEN_MODELS: LookId[] = ['villager', 'villager2', 'matron', 'traveler', 'merchant', 'scholar']

export const CITIZEN_LINES = [
  'Lovely day for the market, isn’t it?',
  'They say the Deepwood Dungeon glows at night.',
  'Brann’s blades are the best in Deerbrook.',
  'Have you seen the new notices at the guild?',
  'My cousin went to Timberhold and never came back. Well, he writes.',
  'Mind your coin purse near the fountain.',
]
