import { ANIMALS, plural, type AnimalKind } from '../data/animals'
import { PENS, usePlacement, type BuildingId } from './placement'
import { useFarm } from './farmStore'

/*
 * Chăn nuôi theo chuồng: mua chuồng trước (dựng ở chỗ trống gần chợ, dời được bằng G),
 * rồi mua con vật — nó vào chuồng cùng loại còn chỗ.
 */

/** Các chuồng của một loại vật nuôi */
export const pensOf = (kind: AnimalKind, pens = usePlacement.getState().pens) =>
  Object.keys(pens).filter((id) => pens[id] === kind)

/** Số con đang ở trong chuồng */
export const penCount = (pen: BuildingId, animals = useFarm.getState().animals) => animals.filter((a) => a.pen === pen).length

/** Tổng chỗ trống trong các chuồng của một loại */
export function freeSlots(kind: AnimalKind) {
  return pensOf(kind).reduce((n, id) => n + PENS[kind].capacity - penCount(id), 0)
}

export function buyPen(kind: AnimalKind) {
  const farm = useFarm.getState()
  const def = PENS[kind]
  if (farm.coins < def.price) return farm.notify('Not enough coins')
  const id = usePlacement.getState().addPen(kind)
  if (!id) return farm.notify('No free space for a new pen — move things around or plant less soil')
  useFarm.setState({ coins: farm.coins - def.price })
  farm.notify(`Built a ${def.name.toLowerCase()} next to the market — stand by it and press G to move it`)
}

/** Bán một chuồng trống (nửa giá) */
export function sellPen(kind: AnimalKind) {
  const farm = useFarm.getState()
  const pens = pensOf(kind)
  if (!pens.length) return
  const empty = pens.reverse().find((id) => penCount(id) === 0)
  if (!empty) return farm.notify(`Sell the ${plural(kind)} in it first`)
  const price = Math.round(PENS[kind].price * 0.5)
  usePlacement.getState().removePen(empty)
  useFarm.setState({ coins: farm.coins + price })
  farm.notify(`Sold a ${PENS[kind].name.toLowerCase()} +${price} coins`)
}

/** Mua con vật vào chuồng cùng loại còn chỗ */
export function buyAnimal(kind: AnimalKind) {
  const farm = useFarm.getState()
  const pens = pensOf(kind)
  const name = ANIMALS[kind].name.toLowerCase()
  if (!pens.length) return farm.notify(`Buy a ${name} pen first`)
  const pen = pens.find((id) => penCount(id) < PENS[kind].capacity)
  if (!pen) return farm.notify(`Your ${name} pens are full — buy another pen`)
  farm.buyAnimal(kind, pen)
}
