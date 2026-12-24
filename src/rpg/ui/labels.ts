import { itemDef, type StatKey } from '../data/items'
import { dayOf, timeOfDay, type Item } from '../systems/state'

/* Chuỗi hiển thị dùng chung (tách khỏi file component để fast refresh hoạt động) */

export const STAT_NAME: Record<StatKey, string> = { atk: 'ATK', matk: 'MATK', def: 'DEF', hp: 'Max HP', mp: 'Max MP', crit: 'Crit %', aspd: 'Attack speed %' }

export function itemLabel(it: Item) {
  const d = itemDef(it.id)
  return `${d.name}${it.plus ? ` +${it.plus}` : ''}`
}

export const clockText = (clock: number) => {
  const t = timeOfDay(clock)
  return `Day ${dayOf(clock)}, ${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}
