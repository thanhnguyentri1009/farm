import { ADVENTURERS_GUILD as G } from '../engine/config'
import { localToWorld, type Collider } from '../engine/colliders'

/*
 * Hội Mạo Hiểm Giả: dữ liệu thuần (không JSX, không import terrain để tránh vòng lặp).
 * Toạ độ cục bộ: gốc ở tâm nhà chính trên mặt sàn tầng 1, +z là mặt tiền (cửa chính), +x là phía tháp chuông.
 * Tường, sàn, va chạm, camera và hình khối đều đọc từ đây nên luôn khớp nhau.
 */

export const GUILD = {
  hx: 10, // nhà chính x[-10, 10]
  hz: 7, // z[-7, 7]
  ground: -0.45, // mặt sân ngoài (3 bậc thềm lên cửa)
  floor2: 4.5,
  slab: 0.3,
  eave: 8,
  ridge: 15,
  ext: 0.4, // tường ngoài
  int: 0.2, // tường trong
  overhang: 0.8,
  tower: { x0: 10, x1: 14, z0: -7, z1: -3, top: 17, spire: 22, bell: 12.5 },
  door: { w: 2.4, h: 3 },
  stair: { x0: 2, x1: 8.72, z0: 5.3, z1: 6.6, rise: 0.18, run: 0.28, treads: 24 },
  landingX1: 9.6,
  atrium: { x0: -5, x1: 5, z0: -2, z1: 4 },
  chimneyZ: 1.5,
}
/** Mặt trong tường ngoài */
export const IX = GUILD.hx - GUILD.ext
export const IZ = GUILD.hz - GUILD.ext
const T = GUILD.tower

export type Rect = { x0: number; x1: number; z0: number; z1: number }
const inRect = (r: Rect, x: number, z: number) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1

// ─── Đổi toạ độ ─────────────────────────────────────────────────────────────

const COS = Math.cos(G.rotY)
const SIN = Math.sin(G.rotY)
/** Thế giới → cục bộ (ghi vào `out` để không cấp phát mỗi khung hình) */
export function guildLocal(x: number, z: number, out: { x: number; z: number }) {
  const dx = x - G.x
  const dz = z - G.z
  out.x = dx * COS - dz * SIN
  out.z = dx * SIN + dz * COS
  return out
}
export const guildWorld = (lx: number, lz: number) => localToWorld(G, lx, lz)

/** Vùng san phẳng quanh hội (cục bộ): nhà + tháp + sân trước */
export const GUILD_PAD: Rect = { x0: -12, x1: 15.5, z0: -8.5, z1: 15.5 }
const PAD_BLEND = 5
const tmp = { x: 0, z: 0 }
/** 1 = nền phẳng của hội, giảm dần ra ngoài */
export function guildFlatness(x: number, z: number) {
  const l = guildLocal(x, z, tmp)
  const o = Math.max(GUILD_PAD.x0 - l.x, l.x - GUILD_PAD.x1, GUILD_PAD.z0 - l.z, l.z - GUILD_PAD.z1)
  if (o <= 0) return 1
  const t = Math.min(1, o / PAD_BLEND)
  return 1 - t * t * (3 - 2 * t)
}
/** Khoảng cách (m) từ điểm thế giới tới khối nhà + tháp; âm = bên trong */
export function guildDistance(x: number, z: number) {
  const l = guildLocal(x, z, tmp)
  return Math.max(-GUILD.hx - l.x, l.x - T.x1, -GUILD.hz - l.z, l.z - GUILD.hz)
}

// ─── Tường có lỗ cửa thật ───────────────────────────────────────────────────

export type WallMat = 'stone' | 'plaster'
/** Lỗ trên tường: tâm `c` dọc theo tường, rộng `w`, từ y0 đến y1; door = lỗ cửa đi (không có kính) */
export type Hole = { c: number; w: number; y0: number; y1: number; door?: boolean }
/** Tường thẳng: axis 'x' = chạy dọc trục x tại z = at; axis 'z' = dọc trục z tại x = at */
export type Wall = { axis: 'x' | 'z'; at: number; from: number; to: number; y0: number; y1: number; t: number; mat: WallMat; holes: Hole[]; outside?: 1 | -1 }
/** Khối hộp thẳng trục (cục bộ) */
export type Box = { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }

const F1 = { y0: 1.0, y1: 2.6 } // cửa sổ tầng 1
const F2 = { y0: 5.4, y1: 7.0 } // cửa sổ tầng 2
const win1 = (c: number, w = 1.2): Hole => ({ c, w, ...F1 })
const win2 = (c: number, w = 1.1): Hole => ({ c, w, ...F2 })
const door1 = (c: number, w = 1): Hole => ({ c, w, y0: 0, y1: 2.2, door: true })
const door2 = (c: number, w = 1): Hole => ({ c, w, y0: GUILD.floor2, y1: GUILD.floor2 + 2.2, door: true })
const bell = (c: number): Hole => ({ c, w: 2.2, y0: 13.3, y1: 16.3, door: true })

const E = GUILD.ext
const I = GUILD.int
const H1 = GUILD.floor2 - GUILD.slab // trần tầng 1
const ROOM_W = (IZ + 4) / 3 // ba phòng nghỉ chia đều từ tường z = -4 tới tường ngoài
/** Tâm z ba phòng nghỉ tầng 2 */
export const GUEST_Z = [-4 + ROOM_W * 0.5, -4 + ROOM_W * 1.5, -4 + ROOM_W * 2.5]
export const GUEST_SPLIT = [-4 + ROOM_W, -4 + ROOM_W * 2]

export const WALLS: Wall[] = [
  // ── Tầng 1: đá ──
  { axis: 'x', at: GUILD.hz - E / 2, from: -GUILD.hx, to: GUILD.hx, y0: GUILD.ground, y1: GUILD.floor2, t: E, mat: 'stone', outside: 1,
    holes: [{ c: 0, w: GUILD.door.w, y0: 0, y1: GUILD.door.h, door: true }, win1(-7.6), win1(-4.6), win1(-2.4, 1)] },
  { axis: 'x', at: -GUILD.hz + E / 2, from: -GUILD.hx, to: GUILD.hx, y0: GUILD.ground, y1: GUILD.floor2, t: E, mat: 'stone', outside: -1,
    holes: [win1(-6), win1(-2), win1(2), win1(7)] },
  { axis: 'z', at: -GUILD.hx + E / 2, from: -IZ, to: IZ, y0: GUILD.ground, y1: GUILD.floor2, t: E, mat: 'stone', outside: -1,
    holes: [win1(-5.5), win1(-0.6, 1), win1(4.4)] },
  { axis: 'z', at: GUILD.hx - E / 2, from: -IZ, to: IZ, y0: GUILD.ground, y1: GUILD.floor2, t: E, mat: 'stone', outside: 1,
    holes: [door1(-5.5), win1(-1, 1)] },
  // ── Tầng 2: vữa + khung gỗ ──
  { axis: 'x', at: GUILD.hz - E / 2, from: -GUILD.hx, to: GUILD.hx, y0: GUILD.floor2, y1: GUILD.eave, t: E, mat: 'plaster', outside: 1,
    holes: [win2(-8.25), win2(-4.6), win2(4.6), win2(7.6)] },
  { axis: 'x', at: -GUILD.hz + E / 2, from: -GUILD.hx, to: GUILD.hx, y0: GUILD.floor2, y1: GUILD.eave, t: E, mat: 'plaster', outside: -1,
    holes: [win2(-6.5), win2(0.5), win2(7)] },
  { axis: 'z', at: -GUILD.hx + E / 2, from: -IZ, to: IZ, y0: GUILD.floor2, y1: GUILD.eave, t: E, mat: 'plaster', outside: -1,
    holes: [win2(-5.5), win2(GUEST_Z[0], 0.9), win2(GUEST_Z[2], 0.9)] },
  { axis: 'z', at: GUILD.hx - E / 2, from: -IZ, to: IZ, y0: GUILD.floor2, y1: GUILD.eave, t: E, mat: 'plaster', outside: 1,
    holes: [door2(-5.5), win2(-1.3), win2(3.4)] },
  // ── Tường trong tầng 1 ──
  { axis: 'x', at: -4, from: -IX, to: IX, y0: 0, y1: H1, t: I, mat: 'plaster', holes: [door1(-9.05), door1(0)] },
  { axis: 'z', at: -4, from: -IZ, to: -4 - I / 2, y0: 0, y1: H1, t: I, mat: 'plaster', holes: [] },
  { axis: 'z', at: 4, from: -IZ, to: -4 - I / 2, y0: 0, y1: H1, t: I, mat: 'plaster', holes: [door1(-5.5)] },
  { axis: 'z', at: -4, from: -4 + I / 2, to: -2.6, y0: 0, y1: H1, t: I, mat: 'plaster', holes: [] },
  // ── Tường trong tầng 2 (cao tới chân mái, phía trên để lộ vì kèo) ──
  { axis: 'x', at: -4, from: -IX, to: IX, y0: GUILD.floor2, y1: GUILD.eave, t: I, mat: 'plaster', holes: [door2(-4.5), door2(0.5), door2(7)] },
  { axis: 'z', at: -3, from: -IZ, to: -4 - I / 2, y0: GUILD.floor2, y1: GUILD.eave, t: I, mat: 'plaster', holes: [] },
  { axis: 'z', at: 4, from: -IZ, to: -4 - I / 2, y0: GUILD.floor2, y1: GUILD.eave, t: I, mat: 'plaster', holes: [] },
  { axis: 'z', at: -6.5, from: -4 + I / 2, to: IZ, y0: GUILD.floor2, y1: GUILD.eave, t: I, mat: 'plaster', holes: GUEST_Z.map((z) => door2(z)) },
  ...GUEST_SPLIT.map((z): Wall => ({ axis: 'x', at: z, from: -IX, to: -6.5 - I / 2, y0: GUILD.floor2, y1: GUILD.eave, t: I, mat: 'plaster', holes: [] })),
  // ── Tháp chuông: đá suốt chiều cao, tầng chuông mở bốn phía ──
  { axis: 'x', at: T.z0 + E / 2, from: T.x0, to: T.x1, y0: GUILD.ground, y1: T.top, t: E, mat: 'stone', outside: -1, holes: [bell(12)] },
  { axis: 'x', at: T.z1 - E / 2, from: T.x0, to: T.x1, y0: GUILD.ground, y1: T.top, t: E, mat: 'stone', outside: 1,
    holes: [{ c: 12, w: 0.8, y0: 1.2, y1: 2.6 }, { c: 12, w: 0.8, y0: 5.6, y1: 7 }, { c: 12, w: 0.6, y0: 9.4, y1: 10.6 }, bell(12)] },
  { axis: 'z', at: T.x1 - E / 2, from: T.z0 + E, to: T.z1 - E, y0: GUILD.ground, y1: T.top, t: E, mat: 'stone', outside: 1,
    holes: [{ c: -5, w: 0.8, y0: 1.2, y1: 2.6 }, { c: -5, w: 0.8, y0: 5.6, y1: 7 }, bell(-5)] },
  { axis: 'z', at: T.x0 + E / 2, from: T.z0 + E, to: T.z1 - E, y0: GUILD.ground, y1: T.top, t: E, mat: 'stone',
    holes: [door1(-5.5), door2(-5.5), bell(-5)] },
]

/** Chia tường thành các khối quanh lỗ (lỗ thật, không vẽ đè cửa lên tường đặc); lỗ chồng cột vẫn đúng */
export function wallBoxes(w: Wall): Box[] {
  const out: Box[] = []
  const push = (a: number, b: number, y0: number, y1: number) => {
    if (y1 - y0 < 1e-3) return
    out.push(
      w.axis === 'x'
        ? { x0: a, x1: b, y0, y1, z0: w.at - w.t / 2, z1: w.at + w.t / 2 }
        : { x0: w.at - w.t / 2, x1: w.at + w.t / 2, y0, y1, z0: a, z1: b },
    )
  }
  // mốc dọc tường = mép các lỗ; giữa hai mốc liền nhau các lỗ phủ lên là như nhau
  const cuts = [...new Set([w.from, w.to, ...w.holes.flatMap((h) => [h.c - h.w / 2, h.c + h.w / 2])])]
    .filter((v) => v >= w.from && v <= w.to)
    .sort((a, b) => a - b)
  for (let i = 0; i + 1 < cuts.length; i++) {
    const a = cuts[i]
    const b = cuts[i + 1]
    if (b - a < 1e-3) continue
    const m = (a + b) / 2
    const hs = w.holes.filter((h) => Math.abs(m - h.c) < h.w / 2).sort((p, q) => p.y0 - q.y0)
    let y = w.y0
    for (const h of hs) {
      push(a, b, y, Math.max(y, h.y0))
      y = Math.max(y, h.y1)
    }
    push(a, b, y, w.y1)
  }
  return out
}

export const WALL_BOXES: Box[] = WALLS.flatMap(wallBoxes)

// ─── Sàn ─────────────────────────────────────────────────────────────────────

const S = GUILD.stair
export const STAIR_RECT: Rect = { x0: S.x0, x1: S.x1, z0: S.z0, z1: S.z1 }
const ATRIUM: Rect = GUILD.atrium
/** Ô sàn tầng 2 (trừ ô thông tầng và ô cầu thang) */
export const UPPER_SLABS: Rect[] = [
  { x0: -IX, x1: IX, z0: -IZ, z1: ATRIUM.z0 },
  { x0: -IX, x1: ATRIUM.x0, z0: ATRIUM.z0, z1: ATRIUM.z1 },
  { x0: ATRIUM.x1, x1: IX, z0: ATRIUM.z0, z1: ATRIUM.z1 },
  { x0: -IX, x1: IX, z0: ATRIUM.z1, z1: S.z0 },
  { x0: -IX, x1: S.x0, z0: S.z0, z1: IZ },
  { x0: S.x1, x1: IX, z0: S.z0, z1: IZ },
  // ngưỡng cửa sang tháp + sàn tháp
  { x0: IX, x1: T.x0 + E, z0: -6, z1: -5 },
  { x0: T.x0 + E, x1: T.x1 - E, z0: T.z0 + E, z1: T.z1 - E },
]
/** Lỗ thang leo trên sàn tầng chuông */
export const LADDER_HOLE: Rect = { x0: 12.8, x1: T.x1 - E, z0: T.z0 + E, z1: -5.8 }
export const BELL_SLABS: Rect[] = [
  { x0: T.x0 + E, x1: LADDER_HOLE.x0, z0: T.z0 + E, z1: T.z1 - E },
  { x0: LADDER_HOLE.x0, x1: T.x1 - E, z0: LADDER_HOLE.z1, z1: T.z1 - E },
]
const MAIN_IN: Rect = { x0: -GUILD.hx + 0.2, x1: GUILD.hx, z0: -GUILD.hz + 0.2, z1: GUILD.hz - 0.2 }
const TOWER_IN: Rect = { x0: IX, x1: T.x1 - 0.2, z0: T.z0 + 0.2, z1: T.z1 - 0.2 }
const DOORSTEP: Rect = { x0: -GUILD.door.w / 2, x1: GUILD.door.w / 2, z0: GUILD.hz - 0.2, z1: GUILD.hz + 0.05 }
/** Ba bậc thềm trước cửa: z bắt đầu của từng bậc (cao 0, -0.15, -0.30), sau đó là mặt sân */
export const STEPS = { hw: 2, z: [GUILD.hz, GUILD.hz + 0.5, GUILD.hz + 0.95, GUILD.hz + 1.4] }

const hasUpper = (x: number, z: number) => UPPER_SLABS.some((r) => inRect(r, x, z))

/**
 * Mặt sàn dưới chân (cục bộ) tại (x, z) khi chân đang ở độ cao `y`; null = ngoài nhà (dùng địa hình).
 * Cầu thang là một mặt dốc ẩn để đi mượt; lên tầng trên chỉ qua cầu thang (lan can chặn ô trống).
 */
export function guildFloorY(x: number, z: number, y: number): number | null {
  if (inRect(STAIR_RECT, x, z)) return Math.min(1, Math.max(0, (x - S.x0) / (S.x1 - S.x0))) * GUILD.floor2
  const tower = inRect(TOWER_IN, x, z)
  if (tower || inRect(MAIN_IN, x, z) || inRect(DOORSTEP, x, z)) {
    if (tower && y > 9) return T.bell
    if (y > 2.2 && hasUpper(x, z)) return GUILD.floor2
    return 0
  }
  if (Math.abs(x) <= STEPS.hw && z >= STEPS.z[0] && z < STEPS.z[3]) {
    for (let i = 1; i < 4; i++) if (z < STEPS.z[i]) return -0.15 * (i - 1)
  }
  return null
}

// ─── Đồ nội thất chặn đường (cục bộ, theo tầng) ─────────────────────────────

/** Hộp chặn đường không thuộc tường: quầy, bàn, lan can… (đi kèm khoảng cao để chỉ chặn đúng tầng) */
export const FURNITURE_BLOCKS: Box[] = []
const block = (x0: number, x1: number, z0: number, z1: number, y0 = 0, y1 = 1.1) => FURNITURE_BLOCKS.push({ x0, x1, z0, z1, y0, y1 })
const U = GUILD.floor2
// lan can quanh ô thông tầng
block(ATRIUM.x0, ATRIUM.x1, ATRIUM.z0 - 0.06, ATRIUM.z0 + 0.06, U, U + 1.1)
block(ATRIUM.x0, ATRIUM.x1, ATRIUM.z1 - 0.06, ATRIUM.z1 + 0.06, U, U + 1.1)
block(ATRIUM.x0 - 0.06, ATRIUM.x0 + 0.06, ATRIUM.z0, ATRIUM.z1, U, U + 1.1)
block(ATRIUM.x1 - 0.06, ATRIUM.x1 + 0.06, ATRIUM.z0, ATRIUM.z1, U, U + 1.1)
// cầu thang: tay vịn phía sảnh suốt chiều dài (mọi độ cao), dưới chiếu tới chỉ chặn tầng 1; lan can cạnh tây chỉ ở tầng 2
block(S.x0, S.x1, S.z0 - 0.06, S.z0 + 0.06, 0, U + 1.1)
block(S.x1, IX, S.z0 - 0.06, S.z0 + 0.06, 0, 3)
block(S.x0 - 0.06, S.x0 + 0.06, S.z0, S.z1, U, U + 1.1)
// quầy tiếp tân, quầy bar
block(-3, 3, -2.6, -1.8)
block(-8.7, -5, -2.6, -2)

// ─── Va chạm ─────────────────────────────────────────────────────────────────

/** Khối va chạm (toạ độ thế giới) cho tường + đồ cố định; `baseY` = cao độ thế giới của sàn tầng 1 */
export function guildColliders(baseY: number, extra: Box[] = []): Collider[] {
  // tường giữa hai tầng (trên lanh tô, dưới bệ cửa sổ tầng trên) không ai chạm tới được: bỏ cho nhẹ vòng lặp
  const reach = (b: Box) => !((b.y0 >= 1.7 && b.y1 <= GUILD.floor2 + 0.05) || (b.y0 >= 6.2 && b.y1 <= T.bell + 0.05) || b.y0 >= T.bell + 1.7)
  const toCollider = (b: Box): Collider => {
    const c = guildWorld((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2)
    return { kind: 'box', x: c.x, z: c.z, rotY: G.rotY, hw: (b.x1 - b.x0) / 2, hd: (b.z1 - b.z0) / 2, y0: baseY + b.y0, y1: baseY + b.y1 }
  }
  return [...WALL_BOXES, ...FURNITURE_BLOCKS, ...extra].filter(reach).map(toCollider)
}

// ─── Camera không xuyên tường ────────────────────────────────────────────────

const ROOF_IN = 0.35 // mặt dưới mái
/** Điểm (cục bộ) bị chặn: trong tường, trong sàn tầng 2, trên mái, dưới sàn */
function blocked(x: number, y: number, z: number) {
  const inMain = Math.abs(x) < GUILD.hx && Math.abs(z) < GUILD.hz
  const inTower = x >= T.x0 && x <= T.x1 && z >= T.z0 && z <= T.z1
  if (!inMain && !inTower) return false
  if (inMain && y > GUILD.ridge - Math.abs(z) - ROOF_IN) return true
  if (inTower && y > T.top - 0.3) return true
  if (y < 0.15) return true
  if (y > H1 - 0.05 && y < GUILD.floor2 + 0.05 && hasUpper(x, z)) return true
  if (inTower && y > T.bell - 0.35 && y < T.bell + 0.05 && BELL_SLABS.some((r) => inRect(r, x, z))) return true
  for (const b of WALL_BOXES) {
    if (x > b.x0 - 0.12 && x < b.x1 + 0.12 && z > b.z0 - 0.12 && z < b.z1 + 0.12 && y > b.y0 && y < b.y1) return true
  }
  return false
}

const CAM_STEPS = 18
const camA = { x: 0, z: 0 }
const camB = { x: 0, z: 0 }
/**
 * Kéo camera lại gần nếu đường từ nhân vật tới camera đi xuyên tường / sàn / mái của hội.
 * Toạ độ thế giới; `baseY` = cao độ sàn tầng 1. Sửa trực tiếp `want`.
 */
export function clampGuildCamera(look: { x: number; y: number; z: number }, want: { x: number; y: number; z: number }, baseY: number) {
  const a = guildLocal(look.x, look.z, camA)
  const b = guildLocal(want.x, want.z, camB)
  const ay = look.y - baseY
  const by = want.y - baseY
  // nhân vật ở ngoài nhà: chỉ cần chặn khi camera chui vào trong
  if (!blocked(b.x, by, b.z) && guildDistance(look.x, look.z) > 0) return
  let free = 0
  for (let i = 1; i <= CAM_STEPS; i++) {
    const t = i / CAM_STEPS
    if (blocked(a.x + (b.x - a.x) * t, ay + (by - ay) * t, a.z + (b.z - a.z) * t)) break
    free = t
  }
  const k = Math.max(0.08, free - 0.5 / CAM_STEPS)
  if (k >= 1) return
  want.x = look.x + (want.x - look.x) * k
  want.y = look.y + (want.y - look.y) * k
  want.z = look.z + (want.z - look.z) * k
}

// ─── Điểm tương tác (cục bộ) ─────────────────────────────────────────────────

export type GuildSpot = 'guild-board' | 'guild-desk' | 'guild-ladder'
type Spot = { kind: GuildSpot; rect: Rect; y0: number; y1: number }
export const GUILD_SPOTS: Spot[] = [
  { kind: 'guild-board', rect: { x0: 8.1, x1: IX, z0: 0, z1: 5 }, y0: -0.5, y1: 1 },
  { kind: 'guild-desk', rect: { x0: -3, x1: 3, z0: -1.8, z1: -0.7 }, y0: -0.5, y1: 1 },
  { kind: 'guild-ladder', rect: { x0: 12.1, x1: 13.6, z0: -6.6, z1: -5.2 }, y0: 3.5, y1: 6 },
  { kind: 'guild-ladder', rect: { x0: 11.6, x1: 13.6, z0: -6.6, z1: -5.4 }, y0: 11, y1: 14 },
]
export function guildSpotAt(x: number, y: number, z: number): GuildSpot | null {
  for (const s of GUILD_SPOTS) if (y >= s.y0 && y <= s.y1 && inRect(s.rect, x, z)) return s.kind
  return null
}
/** Chỗ đứng sau khi leo thang: tầng 2 của tháp / tầng chuông (cục bộ) */
export const LADDER_STOPS = {
  up: { x: 12.3, z: -6.15, y: T.bell, facing: 0 },
  down: { x: 12.0, z: -6.1, y: GUILD.floor2, facing: 0 },
}
/** Điểm đến (thế giới) khi leo thang lên / xuống; `floorY` = cao độ sàn tầng 1 */
export function ladderTarget(up: boolean, floorY: number) {
  const stop = up ? LADDER_STOPS.up : LADDER_STOPS.down
  const p = guildWorld(stop.x, stop.z)
  return { x: p.x, z: p.z, y: floorY + stop.y, facing: G.rotY + stop.facing }
}
