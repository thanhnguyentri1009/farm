import { LAND } from '../../shared/engine/config'
import { pathCenter } from './terrain'

/** Cổng đặt ở chỗ con đường đất cắt qua cạnh nam hàng rào */
export const GATE_X = pathCenter(LAND.z1)

/** Khoảng cách tới đường hàng rào gần nhất (dùng để không đặt đá chắn hàng rào) */
export function distToFence(x: number, z: number) {
  const inX = x > LAND.x0 && x < LAND.x1
  const inZ = z > LAND.z0 && z < LAND.z1
  const dx = Math.min(Math.abs(x - LAND.x0), Math.abs(x - LAND.x1))
  const dz = Math.min(Math.abs(z - LAND.z0), Math.abs(z - LAND.z1))
  if (inX && inZ) return Math.min(dx, dz)
  if (inX) return dz
  if (inZ) return dx
  return Math.hypot(dx, dz)
}
