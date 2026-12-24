import { PLAY_RADIUS } from '../../shared/engine/config'

/*
 * Thế giới không còn là hòn đảo; giờ là một khoảng đất trống giữa rừng rậm.
 * "Clearing" (khoảng trống) có hình elip dẹt, bao phủ nông trại + thị trấn + núi.
 * Ngoài ranh giới clearing là rừng; không còn biển hay bãi cát.
 */

/*
 * "Clearing" = khoảng đất trống giữa rừng bao phủ nông trại + thị trấn + chợ.
 * Kích thước vừa đủ: đông ôm tới cửa hang (x≈48), nam ôm tới cuối thị trấn (z≈75).
 * Ngoài ranh giới này là rừng rậm, tạo tường xanh bao quanh.
 */
export const ISLAND = {
  cx: -2,
  cz: 20,
  rx: 58,  // bán trục đông–tây: rìa đông ở x≈56 (cửa hang x=48 còn trong clearing)
  rz: 72,  // bán trục bắc–nam: rìa nam ở z≈92 (thị trấn z=72 còn trong clearing)
  beach: 0,
}

/** Khoảng cách tới bìa rừng: âm = trong vùng clearing (đất trống), dương = trong rừng sâu */
export function coastDistance(x: number, z: number) {
  const dx = x - ISLAND.cx
  const dz = z - ISLAND.cz
  const rho = Math.hypot(dx, dz)
  if (rho < 1e-3) return -ISLAND.rx
  const d = Math.hypot(dx / ISLAND.rx, dz / ISLAND.rz)
  return (d - 1) * Math.min(ISLAND.rx, ISLAND.rz)
}

/** Giữ nhân vật trong khoảng đất trống, không đi lạc vào rừng */
export function keepOnIsland(p: { x: number; z: number }, margin: number) {
  const over = coastDistance(p.x, p.z) + margin
  if (over <= 0) return
  const dx = p.x - ISLAND.cx
  const dz = p.z - ISLAND.cz
  const k = Math.max(0, 1 - over / Math.hypot(dx, dz))
  p.x = ISLAND.cx + dx * k
  p.z = ISLAND.cz + dz * k
}

/** Không còn bờ biển — địa hình tự nhiên, không bị kéo xuống thành bãi cát */
export function shapeIsland(_x: number, _z: number, h: number) {
  void _x; void _z
  return h
}

/** Không còn bãi biển (0 everywhere) */
export function beachAmount(_x: number, _z: number) {
  void _x; void _z
  return 0
}

/** Mức cỏ ngoại ô (xa vùng chơi chính): 0 → 1 khi tiến ra bìa rừng */
export function lawnAmountIsland(x: number, z: number) {
  return Math.max(0, Math.min(1, (Math.hypot(x, z) - PLAY_RADIUS + 10) / 10))
}
