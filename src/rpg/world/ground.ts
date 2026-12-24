import { guildDistance, guildFloorY, guildLocal } from '../../shared/guild/layout'
import { GROUND_Y, GUILD_FLOOR } from '../data/town'

const tmp = { x: 0, z: 0 }

/** Cao độ sàn tại (x, z) với người đang ở độ cao y: trong hội theo tầng (bậc thềm, cầu thang), ngoài trời phẳng */
export function floorAt(x: number, z: number, y: number) {
  if (guildDistance(x, z) < 2) {
    const l = guildLocal(x, z, tmp)
    const f = guildFloorY(l.x, l.z, y - GUILD_FLOOR)
    if (f !== null) return GUILD_FLOOR + f
  }
  return GROUND_Y
}
