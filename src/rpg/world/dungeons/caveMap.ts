import type { OreId } from '../../data/items'
import { battle } from '../../entities/battle'
import type { FloorLayout, PoiKind, RoomKind } from '../../systems/dungeons/layout'
import { useRpg } from '../../systems/rpgStore'
import type { OreSpot } from '../gather'
import type { MapLayer, MapPlace } from '../mapData'
import { cave, useCave } from './caveRun'
import { linkBlocked, live } from './caveRooms'

/** Mỏ quặng trong tầng. Khoá cố định theo hầm + tầng (không theo lượt) để vào lại không hồi mỏ ngay và save không phình */
export function oreSpots(l: FloorLayout, kinds: readonly OreId[]): OreSpot[] {
  return l.pois.filter((p) => p.kind === 'ore').map((p, i) => ({ key: `cave:${l.dungeon}:${l.floor}:${i}`, ore: kinds[(l.floor + i) % kinds.length], x: p.x, z: p.z }))
}

const ROOM: Partial<Record<RoomKind, [string, string]>> = { elite: ['💀', 'Elite'], rest: ['💧', 'Spring'], mining: ['⛏️', 'Ore'], final: ['🏆', 'Last chamber'] }
const POI: Partial<Record<PoiKind, [string, string]>> = { exit: ['🚪', 'Way out'], key: ['🔑', 'Key'], lever: ['🕹️', 'Lever'], lamp: ['🍄', 'Lamp mushroom'], cocoon: ['🥚', 'Cocoon'], cluster: ['💥', 'Mushroom cluster'], seed: ['🌰', 'Glowing seed'], valve: ['🚰', 'Sap valve'], torch: ['🔥', 'Torch'], 'spore-nest': ['🍄', 'Spore nest'], rings: ['🧩', 'Ring puzzle'], crate: ['📦', 'Supply crate'], cage: ['⛓️', 'Cage'], forge: ['🔥', 'Forge'], hex: ['📜', 'Painted board'] }
/** điểm này còn thì vật phá được tương ứng phải còn sống */
const BODY: Partial<Record<PoiKind, string>> = { cocoon: 'cocoon', forge: 'goblin-forge' }

/** Bản đồ tầng: phòng đã vào rõ, phòng kề mờ, phòng chưa thấy thì không vẽ */
export function caveMap(l: FloorLayout, title: string, ores: OreSpot[]): MapLayer {
  const seen = (i: number) => live.rooms[i]?.visited
  const known = (i: number) => live.rooms[i]?.hinted || seen(i)
  const places: MapPlace[] = []
  for (const r of l.rooms) {
    const icon = ROOM[r.kind]
    if (icon && known(r.i)) places.push({ x: r.x, z: r.z, icon: icon[0], label: icon[1], color: seen(r.i) ? '#3f6b4f' : '#4a4a4a' })
  }
  for (const p of l.pois) {
    const icon = POI[p.kind]
    if (icon && seen(p.room) && !live.used.has(p.id) && (!BODY[p.kind] || battle.mobs.some((m) => m.id === BODY[p.kind] && m.state !== 'dead' && Math.hypot(m.x - p.x, m.z - p.z) < 1)))
      places.push({ x: p.x, z: p.z, icon: icon[0], label: icon[1], color: '#8a6a2a', small: true })
  }
  const g = useRpg.getState().game
  for (const o of ores) if ((g.nodes[o.key] ?? 0) <= g.clock && l.rooms.some((r) => seen(r.i) && Math.abs(r.x - o.x) < r.hw && Math.abs(r.z - o.z) < r.hd)) places.push({ x: o.x, z: o.z, icon: '⛏️', color: '#7a6a5a', small: true })
  // con cuối cùng của phòng: hiện sau 15 giây để khỏi đi tìm
  const marks: MapLayer['marks'] = []
  const st = live.rooms[live.room]
  if (st?.locked && st.since > 15) {
    const left = st.mobs.filter((m) => m.state !== 'dead')
    if (left.length === 1) marks.push({ x: left[0].x, z: left[0].z, text: '!' })
  }
  const xs = l.rooms.flatMap((r) => [r.x - r.hw, r.x + r.hw])
  const zs = l.rooms.flatMap((r) => [r.z - r.hd, r.z + r.hd])
  const x0 = Math.min(...xs)
  const x1 = Math.max(...xs)
  const z0 = Math.min(...zs)
  const z1 = Math.max(...zs)
  return {
    title: `${title} — Floor ${cave.floor}`,
    subtitle: useCave.getState().goal.text,
    theme: 'cave',
    rects: l.rooms.filter((r) => known(r.i)).map((r) => ({ x0: r.x - r.hw, x1: r.x + r.hw, z0: r.z - r.hd, z1: r.z + r.hd, kind: seen(r.i) ? ('room' as const) : ('unknown' as const), color: live.rooms[r.i].locked ? '#7a3a32' : r.i === live.room ? '#5c8a68' : seen(r.i) ? '#46664f' : '#2c352f' })),
    paths: l.links.filter((k) => seen(k.a) || seen(k.b)).map((k) => ({ pts: k.path, width: 3.4, color: linkBlocked(k) ? '#7a3a32' : '#46664f' })),
    trees: [],
    places,
    marks,
    legend: [...Object.values(ROOM), ...Object.entries(POI).filter(([k]) => l.pois.some((p) => p.kind === k)).map(([, v]) => v)].map(([icon, label]) => ({ icon, label })),
    cx: (x0 + x1) / 2,
    cz: (z0 + z1) / 2,
    w: x1 - x0 + 16,
    h: z1 - z0 + 16,
  }
}
