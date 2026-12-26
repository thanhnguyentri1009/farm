import { sfx } from '../../core/audio'
import { dungeonOf } from '../../data/dungeons'
import { FORESTS, type DungeonForest, type Mouth } from '../../data/dungeons/forest'
import { player } from '../../entities/playerState'
import { dungeonLock } from '../../systems/dungeons/progress'
import { useRpg, type Interactable } from '../../systems/rpgStore'
import { clone } from '../../systems/state'
import { useCave } from '../dungeons/caveRun'
import type { MapPlace } from '../mapData'

/* Điểm tương tác của rừng hầm ngục: cửa hầm, rương kho, người bán ở trại; khám phá trại */

const LIST = Object.values(FORESTS)
const near = (x: number, z: number, r: number) => Math.hypot(player.x - x, player.z - z) < r
const door = (m: Mouth) => ({ x: m.x + Math.sin(m.facing) * 1.6, z: m.z + Math.cos(m.facing) * 1.6 })

export function woodsNear(): Interactable | null {
  for (const f of LIST) {
    if (!near(f.wood.x, f.wood.z, 120)) continue
    for (const m of f.mouths) {
      const d = door(m)
      if (!near(d.x, d.z, 2.6)) continue
      const def = dungeonOf(m.dungeon)
      const lock = dungeonLock(useRpg.getState().game, m.dungeon)
      return { kind: 'node', id: `dungeon:${m.dungeon}`, label: lock ? `${def.name} (sealed)` : `Enter the ${def.name} · Lv ${def.levels[0]}–${def.levels[1]}` }
    }
    if (near(f.camp.x + 5, f.camp.z + 2.4, 2.3)) return { kind: 'node', id: 'camp:storage', label: 'Open your storage' }
    if (near(f.camp.x + 4.6, f.camp.z - 3.2, 2.6)) return { kind: 'node', id: 'camp:shop', label: 'Trade with the camp merchant' }
  }
  return null
}

/** Cửa chưa mở trông thế nào */
const SEALED: Record<Mouth['kind'], string> = {
  cave: 'Fallen rocks fill the mouth of the cave.',
  tree: 'Living roots knot across the way in. Something shifts in the dark behind them.',
  camp: 'The stake gate is barred from the inside. Yellow eyes blink behind it, then vanish.',
  silk: 'White silk seals the cleft from wall to wall. It hums when you touch it.',
}

/** Bấm E ở rừng; false = không phải điểm của rừng */
export function activateWoods(id: string) {
  const st = useRpg.getState()
  if (id === 'camp:storage' || id === 'camp:shop') {
    sfx('open')
    st.openShop(id === 'camp:shop' ? 'camp' : 'storage')
    return true
  }
  if (!id.startsWith('dungeon:')) return false
  const m = LIST.flatMap((f) => f.mouths).find((x) => `dungeon:${x.dungeon}` === id)!
  const lock = dungeonLock(st.game, m.dungeon)
  if (lock) {
    st.openDialogue(dungeonOf(m.dungeon).name, [SEALED[m.kind], lock])
    return true
  }
  sfx('open')
  useCave.setState({ gate: m.dungeon })
  st.openPanel('cave-enter')
  return true
}

/** Tới trại lần đầu: mở đi nhanh từ thành ra trại */
export function discoverCamp() {
  const f: DungeonForest | undefined = LIST.find((x) => near(x.camp.x, x.camp.z, 9))
  const st = useRpg.getState()
  if (!f || st.game.camps.includes(f.city)) return
  const g = clone(st.game)
  g.camps.push(f.city)
  st.setGame(g, true)
  st.notify(`${f.name} camp discovered. The dungeon road in town now leads straight here.`)
  sfx('success')
}

const ICON: Record<Mouth['kind'], string> = { cave: '🕳️', tree: '🌳', camp: '⛺', silk: '🕸️' }
export const WOODS_PLACES: MapPlace[] = LIST.flatMap((f) => [
  { x: f.camp.x, z: f.camp.z, icon: '🏕️', label: `${f.name} camp`, color: '#7a5a2a', minScale: 0.6 },
  ...f.mouths.map((m) => ({ x: m.x, z: m.z, icon: ICON[m.kind], label: dungeonOf(m.dungeon).name, color: m === f.mouths[0] ? '#2f6fd0' : '#b8402a', minScale: 0.6 })),
])
export const WOODS_PATHS = LIST.flatMap((f) => f.trails.map((t) => ({ pts: t.pts, width: 3, color: '#cbb07c' })))
