import { CLASSES, type ClassId } from '../data/classes'
import { newGame } from '../systems/state'

/** Nhân vật đã mua và cầm vũ khí đầu tiên của class (nhân vật mới vào game tay không) */
export function armedGame(classId: ClassId = 'warrior', name = 'Test') {
  const g = newGame(classId, name)
  g.equip.weapon = { id: CLASSES[classId].firstWeaponId, qty: 1, uid: 1, rarity: 'common', plus: 0, affixes: [] }
  return g
}
