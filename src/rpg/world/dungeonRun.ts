import { create } from 'zustand'
import { cityOf } from '../data/cities'
import { DUNGEON_GATE } from '../data/town'
import { run } from '../entities/battle'
import { reachFloor } from '../systems/dungeon'
import { useRpg } from '../systems/rpgStore'
import { clone } from '../systems/state'
import { travelTo } from './travel'

/*
 * Lượt hầm ngục đang chơi: tầng, hạt giống, thống kê cho màn tổng kết.
 */

export type Summary = { title: string; floor: number; minutes: number; kills: number; gold: number; loot: Record<string, number>; victory: boolean }

export const dungeonRun = { floor: 1, seed: 1, startedAt: 0, kills: 0, gold0: 0 }
export const useDungeonUi = create<{ summary: Summary | null }>()(() => ({ summary: null }))

/** Spawn trước cổng hầm ngục trong thị trấn */
export const DUNGEON_RETURN = { x: DUNGEON_GATE.x, z: DUNGEON_GATE.z + 3, facing: 0 }

export function enterDungeon(floor: number) {
  const st = useRpg.getState()
  const city = cityOf(st.game.city)
  Object.assign(dungeonRun, { floor, seed: (Math.random() * 1e9) | 0, startedAt: performance.now(), kills: 0, gold0: st.game.gold })
  run.loot = {}
  const g = clone(st.game)
  reachFloor(g, g.city, floor)
  st.setGame(g, true)
  st.openPanel(null)
  travelTo('dungeon', { x: 0, z: 0, facing: Math.PI }, `${city.dungeon} — Floor ${floor}`)
}

export function nextFloor() {
  const st = useRpg.getState()
  const city = cityOf(st.game.city)
  dungeonRun.floor++
  const g = clone(st.game)
  reachFloor(g, g.city, dungeonRun.floor)
  st.setGame(g, true)
  travelTo('dungeon', { x: 0, z: 0, facing: Math.PI }, `${city.dungeon} — Floor ${dungeonRun.floor}`)
}

export function showSummary(victory: boolean) {
  const st = useRpg.getState()
  useDungeonUi.setState({
    summary: {
      title: victory ? `${cityOf(st.game.city).dungeon} cleared!` : 'Run summary',
      floor: dungeonRun.floor,
      minutes: Math.round((performance.now() - dungeonRun.startedAt) / 60000),
      kills: dungeonRun.kills,
      gold: st.game.gold - dungeonRun.gold0,
      loot: { ...(run.loot ?? {}) },
      victory,
    },
  })
}

export function leaveDungeon() {
  showSummary(false)
  run.loot = null
  travelTo('town', DUNGEON_RETURN, cityOf(useRpg.getState().game.city).name)
}
