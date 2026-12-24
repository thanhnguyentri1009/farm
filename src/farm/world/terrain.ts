import { createNoise2D } from 'simplex-noise'
import { mulberry32 } from '../../shared/engine/random'
import { CAVE_ENTRANCE, FENCE_PAD, FLAT_RADIUS, LAND, PLAY_RADIUS, PLOT_COLS, PLOT_ROWS, SEED, TILE_SIZE } from '../../shared/engine/config'
import { RIVER, backPathDistance, carveRiver, riverDistance, westPathDistance } from './river'
import { TOWN, inTownPaved, townFlatness } from './town'
import { ISLAND, beachAmount, shapeIsland } from './island'
import { GUILD, guildFlatness, guildWorld } from '../../shared/guild/layout'

const noise      = createNoise2D(mulberry32(SEED))
const shoreNoise = createNoise2D(mulberry32(SEED + 1))
const dirtNoise  = createNoise2D(mulberry32(SEED + 2))

export const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Nửa kích thước khu hàng rào */
export const FENCE_HALF_W = (PLOT_COLS * TILE_SIZE) / 2 + FENCE_PAD
export const FENCE_HALF_D = (PLOT_ROWS * TILE_SIZE) / 2 + FENCE_PAD

/*
 * Dãy núi vòng: một dải liên tục bao quanh thung lũng, không phải từng núi riêng lẻ.
 * Độ cao phụ thuộc vào khoảng cách đến elip ISLAND:
 *   d < 0.80 → trong thung lũng, bằng phẳng
 *   d ≈ 1.20 → đỉnh dãy (chiều cao biến thiên theo góc → tạo đỉnh và đèo tự nhiên)
 *   d > 1.65 → thoải xuống phía sau núi
 * Núi phía đông (sau cửa hang) giữ nguyên hình dạng riêng, cao nhất.
 */
function mountainHeight(x: number, z: number): number {
  const dx = x - ISLAND.cx
  const dz = z - ISLAND.cz
  const d  = Math.hypot(dx / ISLAND.rx, dz / ISLAND.rz)

  // Dải núi vòng: lên từ d=0.80 → đỉnh d=1.20 → xuống d=1.65
  const inner = smoothstep(0.80, 1.20, d)
  const outer = 1 - smoothstep(1.20, 1.65, d)
  const ridge = Math.min(inner, outer)
  if (ridge <= 0) return 0

  // Biến thiên dọc vành: sin nhiều tần số → đỉnh và đèo xen kẽ
  const angle = Math.atan2(dz / ISLAND.rz, dx / ISLAND.rx)
  const vary =
    0.55
    + Math.sin(angle * 2.0 + 0.60) * 0.22
    + Math.sin(angle * 3.5 + 2.10) * 0.14
    + Math.sin(angle * 5.1 + 0.80) * 0.09
  // vary ≈ 0.30 … 1.00 → tạo đèo thấp và đỉnh cao xen nhau

  return 28 * vary * ridge * ridge
}

/*
 * Vách đứng ngay sau dãy núi: địa hình sụp xuống nhanh để không thấy mặt phẳng bên ngoài.
 * Bắt đầu ngay từ điểm núi bắt đầu thoải xuống (d≈1.30) để lưng núi không lộ ra ngoài.
 */
function cliffDrop(x: number, z: number): number {
  const d = Math.hypot((x - ISLAND.cx) / ISLAND.rx, (z - ISLAND.cz) / ISLAND.rz)
  if (d < 1.30) return 0
  return -smoothstep(1.30, 1.75, d) * 25
}

/** Độ cao mặt đất tự nhiên tại (x, z), chưa san nền hội mạo hiểm */
function baseHeight(x: number, z: number): number {
  const d = Math.hypot(x, z)

  // Vùng ruộng + sân nhà san phẳng; ra ngoài hàng rào dần dần có gợn đồi nhẹ
  const ox = Math.max(0, LAND.x0 - x, x - LAND.x1)
  const oz = Math.max(0, LAND.z0 - z, z - LAND.z1)
  const swell = smoothstep(FLAT_RADIUS, FLAT_RADIUS + 25, d) * smoothstep(0, 14, Math.hypot(ox, oz))
  let h = (noise(x * 0.012, z * 0.012) * 0.7 + shoreNoise(x * 0.05, z * 0.05) * 0.18 + 0.3) * swell
  // Gợn nhỏ ngoài hàng rào cho tự nhiên
  const inFence = Math.abs(x) < FENCE_HALF_W + 0.5 && Math.abs(z) < FENCE_HALF_D + 0.5
  if (!inFence) h += noise(x * 0.35, z * 0.35) * 0.025

  // Núi vòng + vách phía sau núi
  h += mountainHeight(x, z)
  h += cliffDrop(x, z)

  // Thị trấn: san phẳng
  const flat = townFlatness(x, z)
  return flat > 0 ? h + (TOWN.ground - h) * flat : h
}

/** Mặt sân hội mạo hiểm = độ cao tự nhiên ngay trước thềm cửa (tính một lần) */
const GUILD_PAD_Y = (() => {
  const p = guildWorld(0, GUILD.hz + 3)
  return baseHeight(p.x, p.z)
})()
/** Cao độ thế giới của sàn tầng 1 trong hội (sân thấp hơn 0.45 m, 3 bậc thềm) */
export const GUILD_FLOOR_Y = GUILD_PAD_Y - GUILD.ground

function naturalHeight(x: number, z: number): number {
  const h = baseHeight(x, z)
  const flat = guildFlatness(x, z)
  return flat > 0 ? h + (GUILD_PAD_Y - h) * flat : h
}

/** Độ cao mặt đất tại toạ độ (x, z), đã khoét lòng sông */
export function getHeight(x: number, z: number): number {
  return shapeIsland(x, z, carveRiver(x, z, naturalHeight(x, z)))
}

/** Đường đất từ cổng hàng rào đi xuống thị trấn phía nam */
export function pathDistance(x: number, z: number): number {
  if (z < FENCE_HALF_D || z > TOWN.z0 + 1) return Infinity
  return Math.abs(x - pathCenter(z))
}

/** Tâm con đường đất tại toạ độ z */
export function pathCenter(z: number) {
  return Math.sin(z * 0.12) * 2.2 - Math.sin(FENCE_HALF_D * 0.12) * 2.2
}

/** Ngoài vùng có ngọn cỏ 3D: 0 → 1, mặt đất tô thành cỏ ngoại ô */
export function lawnAmount(x: number, z: number) {
  return smoothstep(PLAY_RADIUS - 12, PLAY_RADIUS - 2, Math.hypot(x, z))
}

/** Lối mòn từ hàng rào đông nông trại ra cửa hang + nhánh dọc khu chợ */
function cavePathDistance(x: number, z: number): number {
  // Đoạn chính: hàng rào đông → cửa hang
  if (x >= LAND.x1 - 1 && x <= CAVE_ENTRANCE.x + 0.5) {
    const t = Math.max(0, Math.min(1, (x - LAND.x1) / (CAVE_ENTRANCE.x - LAND.x1)))
    const pz = CAVE_ENTRANCE.z + Math.sin(t * Math.PI) * 1.8
    return Math.abs(z - pz)
  }
  // Nhánh phụ dọc x≈36: từ cave path xuống tới sân trước hội mạo hiểm
  const MARKET_X = 36
  if (x >= MARKET_X - 0.8 && x <= MARKET_X + 0.8 && z >= CAVE_ENTRANCE.z && z <= 42) {
    return Math.abs(x - MARKET_X)
  }
  return Infinity
}

/** Tỉ lệ pha trộn [cỏ, đất, cát] của mặt đất */
export function getGroundWeights(x: number, z: number, h: number): [number, number, number] {
  // Bờ sông: cát ướt sát mép nước; beachAmount = 0 (không còn bãi biển)
  const sand = Math.max(1 - smoothstep(RIVER.halfWidth + 0.4, RIVER.halfWidth + 2.2, riverDistance(x, z)), beachAmount(x, z))

  // Đất trống lốm đốm (ít dần ra xa vùng chơi)
  let dirt = smoothstep(0.7, 0.95, dirtNoise(x * 0.05, z * 0.05)) * 0.55 * (1 - lawnAmount(x, z) * 0.85)
  // Lối đất chính: cổng nam → thị trấn
  dirt = Math.max(dirt, 1 - smoothstep(0.7, 1.4, pathDistance(x, z)))
  // Lối mòn cổng tây → bến câu
  dirt = Math.max(dirt, 1 - smoothstep(0.5, 1.1, westPathDistance(x, z)))
  // Lối đá sau nhà → bờ sông
  dirt = Math.max(dirt, 1 - smoothstep(0.55, 1.0, backPathDistance(x, z)))
  // Lối mòn ra cửa hang + khu chợ
  dirt = Math.max(dirt, 1 - smoothstep(0.65, 1.3, cavePathDistance(x, z)))
  // Mặt đường / vỉa hè / nền nhà trong thị trấn
  if (inTownPaved(x, z)) dirt = 1
  void h

  const grass = Math.max(0, 1 - dirt) * (1 - sand)
  dirt *= 1 - sand
  return [grass, dirt, sand]
}
