import { clampGuildCamera, guildDistance, guildLocal, guildSpotAt } from '../../shared/guild/layout'
import { doorNear, guildAim } from '../../shared/guild/doors'
import { DUNGEON_GATE, GATE_Z, GUILD_FLOOR, NPCS, STREET } from '../data/town'
import { cityOf } from '../data/cities'
import { FORESTS } from '../data/dungeons/forest'
import { citizenNear } from '../entities/citizenMotion'
import { player } from '../entities/playerState'
import { areaOf } from '../systems/areas'
import { useRpg, type Interactable } from '../systems/rpgStore'
import { floorAt } from './ground'
import type { SceneRuntime } from './runtime'

const TALK_REACH = 1.6
const tmpL = { x: 0, z: 0 }
/** Cổng thành (ra ngoại ô) và cổng hầm ngục: đứng trước là bấm E được */
export const GATE_SPOT = { x: STREET.cx, z: GATE_Z + 1.6 }
export const DUNGEON_SPOT = { x: DUNGEON_GATE.x, z: DUNGEON_GATE.z + 1.8 }

function findNear(): Interactable | null {
  const { x, y, z } = player
  guildAim.door = -1
  if (guildDistance(x, z) < 1.5) {
    const l = guildLocal(x, z, tmpL)
    const ly = y - GUILD_FLOOR
    const spot = guildSpotAt(l.x, ly, l.z)
    if (spot === 'guild-ladder') {
      guildAim.ladderUp = ly < 9
      return { kind: 'ladder', label: ly < 9 ? 'Climb to the bell' : 'Climb down' }
    }
    if (spot === 'guild-desk') return { kind: 'npc', id: 'guild-desk', label: 'Talk to Lyra (Guild reception)' }
    if (spot === 'guild-board') return { kind: 'npc', id: 'guild-board', label: 'Read the quest board' }
    guildAim.door = doorNear(l.x, ly, l.z)
    if (guildAim.door >= 0) return { kind: 'door', label: 'Open / close the door' }
    return null
  }
  const city = cityOf(useRpg.getState().game.city)
  if (Math.hypot(x - DUNGEON_SPOT.x, z - DUNGEON_SPOT.z) < 2) {
    const f = FORESTS[city.id]
    return { kind: 'exit', id: 'dungeon', label: f ? (useRpg.getState().game.camps.includes(city.id) ? `Go to the ${f.name} camp` : `Take the road to ${f.name} (${city.dungeon})`) : `Enter the ${city.dungeon}` }
  }
  let best: Interactable | null = null
  let bestD = TALK_REACH
  for (const n of NPCS) {
    const d = Math.hypot(n.talk.x - x, n.talk.z - z)
    if (d < bestD) {
      bestD = d
      best = { kind: 'npc', id: n.id, label: n.service ? `${n.role} — ${n.name}` : `Talk to ${n.name} (${n.role})` }
    }
  }
  if (best) return best
  const c = citizenNear(x, z, 1.8)
  return c >= 0 ? { kind: 'citizen', index: c, label: 'Chat with the townsperson' } : null
}

export const townRuntime: SceneRuntime = {
  combat: false,
  floorAt,
  findNear,
  area: (x, y, z) => areaOf(x, y, z),
  clampCamera: (look, want) => {
    if (guildDistance(player.x, player.z) < 12) clampGuildCamera(look, want, GUILD_FLOOR)
  },
}
