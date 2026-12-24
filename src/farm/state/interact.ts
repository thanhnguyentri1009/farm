import { DUNGEON_SPAWN, FARM_RETURN } from '../../shared/engine/config'
import { useFarm, type ShopKind } from './farmStore'
import { climbLadder, toggleGuildDoor } from './guildActions'
import { openShop } from '../ui/shopUi'

/** Bấm E (hoặc nút trên điện thoại) khi đứng gần một điểm tương tác */
export function interact(kind: ShopKind) {
  const s = useFarm.getState()
  if (kind === 'cave') s.goToScene('dungeon', { ...DUNGEON_SPAWN })
  else if (kind === 'dungeon-exit') s.goToScene('farm', { ...FARM_RETURN })
  else if (kind === 'dungeon-stairs') s.descendFloor()
  else if (kind === 'dungeon-chest') s.claimChest(s.floor)
  else if (kind === 'guild-door') toggleGuildDoor()
  else if (kind === 'guild-ladder') climbLadder()
  else openShop(kind)
}
