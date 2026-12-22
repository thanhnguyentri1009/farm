import { LAND } from './config'
import type { Collider } from './colliders'
import type { Rect } from './placement'

// terrain.ts import file này nên không import ngược lại (tránh vòng lặp)
const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/*
 * Thị trấn nhỏ phía nam cổng nông trại: một con phố thẳng theo trục z, vỉa hè hai bên,
 * hai dãy nhà phố (mặt tiền quay ra đường), cổng chào ở đầu phố.
 * Chỉ là dữ liệu thuần: địa hình (san phẳng), cỏ, va chạm, vẽ và cửa hàng đều đọc từ đây.
 */

export const TOWN = {
  x: 0, // trục giữa phố
  z0: 23.5, // đầu phố (ngay sau cổng nông trại ở z = 20)
  z1: 60, // cuối phố: còn trong lưới địa hình chi tiết (±60 m)
  streetHalf: 4, // nửa bề rộng mặt đường
  walk: 3.5, // bề rộng vỉa hè mỗi bên
  lotW: 6, // mặt tiền mỗi căn (dọc theo z)
  lotD: 8, // chiều sâu căn nhà (theo x)
  ground: 0.05, // cao độ mặt đất đã san phẳng trong thị trấn
  archZ: 25, // cổng chào
}
/** Mép mặt tiền nhà phố (khoảng cách tới trục phố) */
export const FRONT_X = TOWN.streetHalf + TOWN.walk
/** Mép sau dãy nhà */
export const BACK_X = FRONT_X + TOWN.lotD

/** Cuối phố: quảng trường nhỏ có đài phun nước, khép lại bằng hàng rào cây */
export const FOUNTAIN = { x: TOWN.x, z: TOWN.z1 + 3.4, r: 2.1 }
export const PARK_Z1 = TOWN.z1 + 8 // hàng rào cây cuối công viên
export const HEDGE_X = BACK_X + 4.5 // hàng rào cây hai bên thị trấn (sau sân sau)

/** Cửa hàng bấm vào được trong thị trấn */
export type TownShopKind = 'produce' | 'bike' | 'fish'
/** Loại căn nhà phố: cửa hàng thật hoặc nhà trang trí */
export type LotKind = TownShopKind | 'bakery' | 'cafe' | 'post' | 'pharmacy' | 'hardware' | 'tailor' | 'flowers'

export type Lot = {
  kind: LotKind
  sign: string // chữ trên biển hiệu
  wall: string // màu sơn mặt tiền
  awning: string // màu sọc mái hiên
  floors: 2 | 3
  roof: 'flat' | 'tile'
  x: number // tâm căn nhà
  z: number
  rotY: number // mặt tiền (+z cục bộ) quay ra đường
}

const LOT_Z = [30, 36.5, 43, 49.5, 56] // tâm các căn dọc theo phố
type LotSpec = Pick<Lot, 'kind' | 'sign' | 'wall' | 'awning' | 'floors' | 'roof'>
const WEST: LotSpec[] = [
  { kind: 'produce', sign: 'SEASONAL PRODUCE', wall: '#f1d48e', awning: '#4f8a3c', floors: 2, roof: 'tile' },
  { kind: 'bakery', sign: 'BAKERY', wall: '#f3e6d3', awning: '#b5543a', floors: 2, roof: 'flat' },
  { kind: 'bike', sign: 'BICYCLES', wall: '#e9a07a', awning: '#2f5f9e', floors: 3, roof: 'flat' },
  { kind: 'cafe', sign: 'CAFÉ', wall: '#c9dcc0', awning: '#6b4a32', floors: 2, roof: 'tile' },
  { kind: 'post', sign: 'POST OFFICE', wall: '#f0c9c0', awning: '#c23b33', floors: 2, roof: 'flat' },
]
const EAST: LotSpec[] = [
  { kind: 'fish', sign: 'FISH SHOP', wall: '#a9cfe6', awning: '#2f6fb0', floors: 2, roof: 'flat' },
  { kind: 'pharmacy', sign: 'PHARMACY', wall: '#eef0ea', awning: '#3f9a6a', floors: 3, roof: 'flat' },
  { kind: 'hardware', sign: 'HARDWARE', wall: '#d9c6a3', awning: '#8a6a3a', floors: 2, roof: 'tile' },
  { kind: 'tailor', sign: 'TAILOR', wall: '#d6c3e0', awning: '#6a4c8a', floors: 2, roof: 'flat' },
  { kind: 'flowers', sign: 'FLOWERS', wall: '#f6d6dc', awning: '#d0628a', floors: 2, roof: 'tile' },
]
const LOT_CX = FRONT_X + TOWN.lotD / 2
export const LOTS: Lot[] = [
  ...WEST.map((s, i) => ({ ...s, x: TOWN.x - LOT_CX, z: LOT_Z[i], rotY: Math.PI / 2 })),
  ...EAST.map((s, i) => ({ ...s, x: TOWN.x + LOT_CX, z: LOT_Z[i], rotY: -Math.PI / 2 })),
]
export const lotOf = (kind: LotKind) => LOTS.find((l) => l.kind === kind)!

/** Đổi toạ độ cục bộ của căn nhà (x dọc mặt tiền, z hướng ra đường) ra toạ độ thế giới */
export function lotToWorld(lot: Lot, lx: number, lz: number) {
  const c = Math.cos(lot.rotY)
  const s = Math.sin(lot.rotY)
  return { x: lot.x + lx * c + lz * s, z: lot.z - lx * s + lz * c }
}

/** Sạp cá (FishShop) đứng trên vỉa hè trước căn bán cá, quay mặt ra đường */
export const FISH_STALL = (() => {
  const lot = lotOf('fish')
  const p = lotToWorld(lot, 0, TOWN.lotD / 2 + 1.35)
  return { x: p.x, z: p.z, rotY: lot.rotY }
})()

/** Khu trưng bày trước cửa (trên vỉa hè), sâu bao nhiêu mét tính từ mặt tiền */
export const DISPLAY_DEPTH = 1.5

/** Vùng đứng gần để mở cửa hàng: khu trưng bày trước mặt tiền (sạp cá thì là cả sạp) */
export const TOWN_SHOP_RECTS: Record<TownShopKind, Rect> = (() => {
  const front = (kind: TownShopKind, depth: number): Rect => {
    const lot = lotOf(kind)
    const c = lotToWorld(lot, 0, TOWN.lotD / 2 + depth / 2)
    return { cx: c.x, cz: c.z, hw: TOWN.lotW / 2 - 0.3, hd: depth / 2, rot: lot.rotY }
  }
  return { produce: front('produce', DISPLAY_DEPTH), bike: front('bike', DISPLAY_DEPTH), fish: front('fish', 2.7) }
})()

/** Cột đèn và cây xanh trên vỉa hè (sát mép đường) */
const CURB_X = TOWN.streetHalf + 0.55
export const LAMPS = [
  ...[27.5, 40, 52.5].flatMap((z) => [
    { x: TOWN.x - CURB_X, z },
    { x: TOWN.x + CURB_X, z: z + 0.5 },
  ]),
  // hai cột đèn bên đài phun nước
  { x: TOWN.x - 3.6, z: FOUNTAIN.z + 2.2 },
  { x: TOWN.x + 3.6, z: FOUNTAIN.z + 2.2 },
]
export const STREET_TREES = [33.5, 46.5, 59].flatMap((z) => [
  { x: TOWN.x - CURB_X, z },
  { x: TOWN.x + CURB_X, z: z - 0.4 },
])
/** Hai trụ cổng chào */
export const ARCH_PILLARS = [-1, 1].map((s) => ({ x: TOWN.x + s * (TOWN.streetHalf + 1.1), z: TOWN.archZ }))

/** Khối va chạm của cả thị trấn (toạ độ thế giới) */
export const TOWN_COLLIDERS: Collider[] = [
  ...LOTS.map((l): Collider => ({ kind: 'box', x: l.x, z: l.z, rotY: l.rotY, hw: TOWN.lotW / 2, hd: TOWN.lotD / 2 })),
  // khu trưng bày (sạp rau quả, xe đạp): không đi xuyên qua, đứng sát mép thì mở cửa hàng
  ...(['produce', 'bike'] as const).map((k): Collider => {
    const r = TOWN_SHOP_RECTS[k]
    return { kind: 'box', x: r.cx, z: r.cz, rotY: r.rot, hw: r.hw - 0.2, hd: r.hd - 0.35 }
  }),
  ...LAMPS.map((p): Collider => ({ kind: 'circle', x: p.x, z: p.z, r: 0.18 })),
  ...STREET_TREES.map((p): Collider => ({ kind: 'circle', x: p.x, z: p.z, r: 0.45 })),
  ...ARCH_PILLARS.map((p): Collider => ({ kind: 'box', x: p.x, z: p.z, rotY: 0, hw: 0.35, hd: 0.35 })),
  { kind: 'circle', x: FOUNTAIN.x, z: FOUNTAIN.z, r: FOUNTAIN.r + 0.1 },
  // hàng rào cây bao thị trấn: vào phố bằng lối từ cổng nông trại
  ...[1, -1].map((s): Collider => ({ kind: 'box', x: TOWN.x + s * HEDGE_X, z: (LAND.z1 + 0.6 + PARK_Z1) / 2, rotY: 0, hw: 0.55, hd: (PARK_Z1 - LAND.z1 - 0.6) / 2 + 0.5 })),
  { kind: 'box', x: TOWN.x, z: PARK_Z1, rotY: 0, hw: HEDGE_X + 0.5, hd: 0.55 },
  // ghế đá hai bên đài phun nước
  ...[1, -1].map((s): Collider => ({ kind: 'box', x: FOUNTAIN.x + s * 3.9, z: FOUNTAIN.z - 1, rotY: 0, hw: 0.3, hd: 1 })),
]

/** Vùng san phẳng (cả dãy nhà, chừa thêm sân sau) */
const FLAT = { x: HEDGE_X + 1, z0: TOWN.z0 - 0.5, z1: PARK_Z1 + 1, blend: 6 }

/** Mức san phẳng 0..1 tại (x, z): 1 = trong thị trấn, giảm dần ra ngoài */
export function townFlatness(x: number, z: number) {
  const ox = Math.abs(x - TOWN.x) - FLAT.x
  const oz = Math.max(FLAT.z0 - z, z - FLAT.z1)
  const out = Math.max(ox, oz)
  return 1 - smoothstep(0, FLAT.blend, out)
}

/** Điểm nằm trên mặt đường / vỉa hè / dưới nhà (không mọc cỏ) */
export function inTownPaved(x: number, z: number) {
  if (z < TOWN.z0 - 0.3 || z > TOWN.z1 + 0.3) return false
  return Math.abs(x - TOWN.x) < BACK_X + 0.2
}
