import { WATER_LEVEL } from './config'

/*
 * Hòn đảo chứa cả nông trại, dòng sông và thị trấn; xung quanh là biển.
 * Bờ biển là hình elip uốn lượn nhẹ, tâm lệch về phía nam để ôm trọn thị trấn.
 * Chỉ là hàm thuần: địa hình, cỏ, cây và mặt sông dùng chung.
 */

export const ISLAND = {
  cx: -4,
  cz: 12,
  rx: 58, // bán trục đông – tây (m)
  rz: 76, // bán trục bắc – nam: dài hơn để chứa thị trấn phía nam
  beach: 9, // bề rộng bãi cát tính từ mép nước vào trong
}

/** Khoảng cách (m) từ (x, z) tới mép nước, đo theo hướng ra tâm đảo: âm = trên đảo, dương = ngoài biển */
export function coastDistance(x: number, z: number) {
  const dx = x - ISLAND.cx
  const dz = z - ISLAND.cz
  const rho = Math.hypot(dx, dz)
  if (rho < 1e-3) return -ISLAND.rx
  const a = Math.atan2(dz, dx)
  // bờ biển lồi lõm: vài sóng sin theo góc (không dùng noise để khỏi vòng import với terrain)
  const wobble = 1 + Math.sin(a * 3 + 1.3) * 0.04 + Math.sin(a * 7 + 0.4) * 0.025 + Math.sin(a * 13 + 2.2) * 0.012
  const d = Math.hypot(dx / ISLAND.rx, dz / ISLAND.rz) / wobble
  return ((d - 1) * rho) / d
}

/** Kéo điểm đang đứng ra ngoài biển về lại đảo, cách mép nước `margin` m (dùng cho nhân vật, không cấp phát) */
export function keepOnIsland(p: { x: number; z: number }, margin: number) {
  const over = coastDistance(p.x, p.z) + margin
  if (over <= 0) return
  const dx = p.x - ISLAND.cx
  const dz = p.z - ISLAND.cz
  const k = Math.max(0, 1 - over / Math.hypot(dx, dz))
  p.x = ISLAND.cx + dx * k
  p.z = ISLAND.cz + dz * k
}

/** Hạ mặt đất ven biển thành bãi cát thoải xuống đáy biển */
export function shapeIsland(x: number, z: number, h: number) {
  const c = coastDistance(x, z)
  if (c < -ISLAND.beach - 6) return h
  // bãi cát: cao hơn mặt biển ~0.9 m ở mép trong, dốc dần ra ngoài, đáy biển sâu tối đa 5 m
  const beach = Math.max(WATER_LEVEL - 5, WATER_LEVEL + 0.2 - c * 0.09)
  return Math.min(h, beach)
}

/** Mức cát của bãi biển (0 → 1) */
export function beachAmount(x: number, z: number) {
  const t = Math.min(1, Math.max(0, (coastDistance(x, z) + ISLAND.beach) / 4))
  return t * t * (3 - 2 * t)
}
