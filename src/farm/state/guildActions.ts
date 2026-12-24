import { GUILD_FLOOR_Y } from '../world/terrain'
import { ladderTarget } from '../../shared/guild/layout'
import { guildAim, toggleDoor } from '../../shared/guild/doors'
import { useFarm } from './farmStore'

/** Bấm E ở cửa đang đứng gần */
export function toggleGuildDoor() {
  if (guildAim.door >= 0) toggleDoor(guildAim.door)
}

/** Leo thang trong tháp: tầng 2 ↔ tầng chuông */
export function climbLadder() {
  useFarm.setState({ pendingTeleport: ladderTarget(guildAim.ladderUp, GUILD_FLOOR_Y) })
}
