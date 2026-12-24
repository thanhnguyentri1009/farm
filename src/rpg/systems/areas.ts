import { guildDistance } from '../../shared/guild/layout'
import { GATE_Z, GUILD_FLOOR, MARKET_RECT, PLAZA_RECT, type Rect } from '../data/town'

const inRect = (r: Rect, x: number, z: number, pad = 0) => x >= r.x0 - pad && x <= r.x1 + pad && z >= r.z0 - pad && z <= r.z1 + pad

/** Tên khu vực ở (x, y, z) để hiện trên HUD */
export function areaOf(x: number, y: number, z: number): string {
  if (guildDistance(x, z) < 0) {
    const ly = y - GUILD_FLOOR
    if (ly > 9) return 'Guild Bell Tower'
    return ly > 2.2 ? 'Adventurer’s Guild · Upper Floor' : 'Adventurer’s Guild'
  }
  if (guildDistance(x, z) < 8 && z > PLAZA_RECT.z1) return 'Guild Courtyard'
  if (inRect(PLAZA_RECT, x, z, 2)) return 'Fountain Plaza'
  if (z < GATE_Z + 9) return 'Town Gate'
  if (inRect(MARKET_RECT, x, z, 6)) return 'Market Street'
  return 'Deerbrook'
}
