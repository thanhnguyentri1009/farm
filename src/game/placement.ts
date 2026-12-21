import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { cloudStorage } from './cloudSave'
import { BARN, FISH_SHOP, HOUSE, LAND, MARKET, SHOP, TILE_SIZE } from './config'
import { WEST_GATES } from './river'
import { GATE_X } from './fence'
import { tileCenter, useFarm } from './store'
import type { AnimalKind } from './animals'

/*
 * Vị trí các công trình (cửa hàng, nhà ở, nhà kho) và chế độ xây dựng để dời chúng.
 * Vị trí đang dùng nằm trong `live` (đổi mỗi khung hình khi đang khiêng, không qua React);
 * store chỉ cập nhật khi đặt xuống, và được lưu lại giữa các lần chơi.
 */

/** Công trình cố định (luôn có 1 cái) */
export type FixedId = 'shop' | 'house' | 'barn' | 'market' | 'fish'
/** Mã công trình: công trình cố định, hoặc chuồng mua thêm ('pen-1', 'pen-2'…) */
export type BuildingId = string
export type Placement = { x: number; z: number; rotY: number }

/**
 * Kích thước từng công trình trong hệ toạ độ của nó.
 * `area`: ôm sát khối va chạm (kể cả đồ đạc quanh nó), dùng để kiểm tra chỗ đặt nên đặt được sát nhau;
 * `floor`: phần nền nhà, chỗ cỏ không mọc.
 */
type Box = { w: number; d: number; x?: number; z: number }
export type BuildingDef = { name: string; area: Box; floor: Box }
export const BUILDINGS: Record<FixedId, BuildingDef> = {
  shop: { name: 'Shop', area: { w: 4.5, d: 2.5, x: 0.02, z: 0.28 }, floor: { w: 3.2, d: 1.9, z: -0.05 } },
  house: { name: 'House', area: { w: 7.7, d: 6.95, x: -0.14, z: -0.03 }, floor: { w: HOUSE.width, d: HOUSE.length, z: 0 } },
  market: { name: 'Livestock market', area: { w: 4.3, d: 2.45, x: 0.14, z: 0.25 }, floor: { w: 3.2, d: 1.9, z: -0.05 } },
  fish: { name: 'Fish shop', area: { w: 4.3, d: 2.45, x: 0.1, z: 0.25 }, floor: { w: 3.2, d: 1.9, z: -0.05 } },
  barn: { name: 'Barn', area: { w: 9.15, d: 8.3, x: 0.4, z: 0.44 }, floor: { w: BARN.width + 0.4, d: BARN.length + 0.4, z: 0 } },
}
export const BUILDING_IDS = Object.keys(BUILDINGS) as FixedId[]

/** Chuồng cho từng loại vật nuôi: hàng rào gỗ, cổng ở giữa mặt trước (+z); `roam`: vùng con vật đi lại bên trong */
export type PenDef = BuildingDef & {
  price: number
  capacity: number
  w: number
  d: number
  roam: { x0: number; x1: number; z0: number; z1: number }
}
const pen = (name: string, price: number, capacity: number, w: number, d: number, roam: PenDef['roam']): PenDef => ({
  name,
  price,
  capacity,
  w,
  d,
  roam,
  area: { w: w + 0.1, d: d + 0.1, z: 0 },
  floor: { w, d, z: 0 },
})
export const PENS: Record<AnimalKind, PenDef> = {
  chicken: pen('Chicken pen', 60, 6, 4.4, 3.6, { x0: -1.85, x1: 1.85, z0: -0.45, z1: 1.45 }),
  sheep: pen('Sheep pen', 150, 4, 5.6, 4.6, { x0: -2.4, x1: 2.4, z0: -1.35, z1: 1.9 }),
  cow: pen('Cow pen', 250, 3, 7.6, 6.0, { x0: -3.2, x1: 3.2, z0: -1.95, z1: 2.55 }),
}

const DEFAULTS: Record<FixedId, Placement> = {
  shop: { x: SHOP.x, z: SHOP.z, rotY: SHOP.rotY },
  house: { x: HOUSE.x, z: HOUSE.z, rotY: HOUSE.rotY },
  barn: { x: BARN.x, z: BARN.z, rotY: BARN.rotY },
  market: { ...MARKET },
  fish: { ...FISH_SHOP },
}

/** Vị trí hiện tại của từng công trình, đọc trong vòng lặp vẽ */
export const live: Record<BuildingId, Placement> = Object.fromEntries(BUILDING_IDS.map((id) => [id, { ...DEFAULTS[id] }]))

type PlacementStore = {
  placements: Record<BuildingId, Placement>
  pens: Record<BuildingId, AnimalKind> // chuồng đã mua: mã → loại vật nuôi
  nextPenId: number
  target: BuildingId | null // công trình đang đứng gần (có thể nhấc lên)
  carrying: BuildingId | null
  carryFrom: Placement | null // chỗ cũ, để huỷ thì trả về
  valid: boolean // chỗ đang định đặt có hợp lệ không
  setTarget: (id: BuildingId | null) => void
  pickUp: () => void
  drop: () => boolean
  cancel: () => void
  rotate: () => void
  setValid: (v: boolean) => void
  /** Dựng chuồng mới ở chỗ trống gần chợ; trả về mã chuồng, hoặc null nếu hết chỗ */
  addPen: (kind: AnimalKind) => BuildingId | null
  removePen: (id: BuildingId) => void
}

/** Thông tin công trình theo mã (cố định hoặc chuồng) */
export function defOf(id: BuildingId): BuildingDef {
  return BUILDINGS[id as FixedId] ?? PENS[usePlacement.getState().pens[id]]
}
/** Tất cả công trình đang có */
export function allIds(): BuildingId[] {
  return [...BUILDING_IDS, ...Object.keys(usePlacement.getState().pens)]
}

export const usePlacement = create<PlacementStore>()(
  persist(
    (set, get) => ({
      placements: { ...DEFAULTS },
      pens: {},
      nextPenId: 1,
      target: null,
      carrying: null,
      carryFrom: null,
      valid: true,

      setTarget: (target) => set({ target }),
      pickUp: () => {
        const { target, carrying } = get()
        if (!target || carrying) return
        set({ carrying: target, carryFrom: { ...live[target] }, valid: true })
      },
      drop: () => {
        const { carrying, valid, placements } = get()
        if (!carrying || !valid) return false
        set({ carrying: null, carryFrom: null, placements: { ...placements, [carrying]: { ...live[carrying] } } })
        return true
      },
      cancel: () => {
        const { carrying, carryFrom } = get()
        if (carrying && carryFrom) Object.assign(live[carrying], carryFrom)
        set({ carrying: null, carryFrom: null })
      },
      rotate: () => {
        const { carrying } = get()
        if (carrying) live[carrying].rotY = (live[carrying].rotY + Math.PI / 2) % (Math.PI * 2)
      },
      setValid: (valid) => set({ valid }),

      addPen: (kind) => {
        const s = get()
        const id = `pen-${s.nextPenId}`
        const spot = findSpot(id, PENS[kind])
        if (!spot) return null
        live[id] = { ...spot }
        set({ pens: { ...s.pens, [id]: kind }, nextPenId: s.nextPenId + 1, placements: { ...s.placements, [id]: spot } })
        return id
      },
      removePen: (id) => {
        const s = get()
        const pens = { ...s.pens }
        const placements = { ...s.placements }
        delete pens[id]
        delete placements[id]
        set({ pens, placements, target: s.target === id ? null : s.target })
        delete live[id]
      },
    }),
    {
      name: 'farm-buildings-v1',
      // bản lưu của tài khoản trên Supabase (cloudSave.ts)
      storage: createJSONStorage(() => cloudStorage),
      partialize: (s) => ({ placements: s.placements, pens: s.pens, nextPenId: s.nextPenId }),
      // bản lưu cũ chưa có công trình mới (chợ gia súc) → giữ vị trí mặc định cho nó
      merge: (saved, cur) => {
        const sv = (saved ?? {}) as Partial<PlacementStore>
        return { ...cur, ...sv, placements: { ...cur.placements, ...(sv.placements ?? {}) } }
      },
      onRehydrateStorage: () => (s) => {
        if (s) syncLive(s.placements)
      },
    },
  ),
)
function syncLive(placements: Record<BuildingId, Placement>) {
  for (const [id, p] of Object.entries(placements)) live[id] = { ...(live[id] ?? p), ...p }
}
// store có thể đã nạp xong từ localStorage trước khi gắn onRehydrate
syncLive(usePlacement.getState().placements)

/** Tìm chỗ trống cho chuồng mới: toả dần ra từ trước mặt chợ */
function findSpot(id: BuildingId, def: BuildingDef): Placement | null {
  const m = live.market
  const cx = m.x + Math.sin(m.rotY) * 5
  const cz = m.z + Math.cos(m.rotY) * 5
  for (let r = 0; r < 40; r += 1) {
    const n = Math.max(1, Math.round(r * 2))
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2
      const p = { x: Math.round((cx + Math.sin(a) * r) * 2) / 2, z: Math.round((cz + Math.cos(a) * r) * 2) / 2, rotY: 0 }
      if (canPlace(id, p, def)) return p
    }
  }
  return null
}

// ---------- geometry helpers ----------

export type Rect = { cx: number; cz: number; hw: number; hd: number; rot: number }

/** Hình chữ nhật (toạ độ thế giới) của một công trình đặt tại p */
export function areaRect(id: BuildingId, p: Placement, kind: 'area' | 'floor' = 'area', def = defOf(id)): Rect {
  const b = def[kind]
  const c = Math.cos(p.rotY)
  const s = Math.sin(p.rotY)
  const bx = b.x ?? 0
  return { cx: p.x + bx * c + b.z * s, cz: p.z - bx * s + b.z * c, hw: b.w / 2, hd: b.d / 2, rot: p.rotY }
}

function corners(r: Rect) {
  const c = Math.cos(r.rot)
  const s = Math.sin(r.rot)
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([a, b]) => [r.cx + a * r.hw * c + b * r.hd * s, r.cz - a * r.hw * s + b * r.hd * c] as const)
}

/** Khoảng cách từ điểm (x, z) tới hình chữ nhật xoay (0 nếu ở trong) */
export function distToRect(x: number, z: number, r: Rect) {
  const c = Math.cos(r.rot)
  const s = Math.sin(r.rot)
  const dx = x - r.cx
  const dz = z - r.cz
  const lx = dx * c - dz * s
  const lz = dx * s + dz * c
  return Math.hypot(Math.max(0, Math.abs(lx) - r.hw), Math.max(0, Math.abs(lz) - r.hd))
}

/** Hai hình chữ nhật xoay có chồng lên nhau không (định lý trục tách) */
function overlap(a: Rect, b: Rect) {
  const ca = corners(a)
  const cb = corners(b)
  for (const r of [a, b]) {
    const axes = [
      [Math.cos(r.rot), -Math.sin(r.rot)],
      [Math.sin(r.rot), Math.cos(r.rot)],
    ]
    for (const [ax, az] of axes) {
      const pa = ca.map(([x, z]) => x * ax + z * az)
      const pb = cb.map(([x, z]) => x * ax + z * az)
      // chạm sát nhau vẫn được
      if (Math.max(...pa) <= Math.min(...pb) + 0.01 || Math.max(...pb) <= Math.min(...pa) + 0.01) return false
    }
  }
  return true
}

/** Có đặt được công trình `id` tại p không: nằm trong hàng rào, không đè ruộng, cổng hay công trình khác */
export function canPlace(id: BuildingId, p: Placement, def = defOf(id)) {
  const r = areaRect(id, p, 'area', def)
  for (const [x, z] of corners(r)) {
    if (x < LAND.x0 + 0.6 || x > LAND.x1 - 0.6 || z < LAND.z0 + 0.6 || z > LAND.z1 - 0.6) return false
  }
  // không đè lên ô đất đã đặt
  const plots = useFarm.getState().plots
  for (let i = 0; i < plots.length; i++) {
    if (!plots[i]) continue
    const [x, z] = tileCenter(i)
    if (overlap(r, { cx: x, cz: z, hw: TILE_SIZE / 2, hd: TILE_SIZE / 2, rot: 0 })) return false
  }
  if (overlap(r, { cx: GATE_X, cz: LAND.z1 - 2, hw: 2.5, hd: 2.5, rot: 0 })) return false
  // chừa lối vào các cổng phía tây (ra bến câu, ra bờ sông sau nhà)
  for (const g of WEST_GATES) if (overlap(r, { cx: LAND.x0 + 1.2, cz: g.z, hw: 1.2, hd: g.width / 2 + 0.3, rot: 0 })) return false
  for (const other of allIds()) {
    if (other !== id && overlap(r, areaRect(other, live[other]))) return false
  }
  return true
}

/** Đặt công trình đang khiêng; chỗ không hợp lệ thì báo */
export function dropOrWarn() {
  if (!usePlacement.getState().drop()) useFarm.getState().notify("Can't place it here — keep it inside the fence, off your soil and away from other buildings")
}
