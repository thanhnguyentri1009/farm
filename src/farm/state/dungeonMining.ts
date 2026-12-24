import { DUNGEON } from '../../shared/engine/config'
import { ORES, type OreId } from '../data/ores'

/*
 * Cục đá/quặng rải trong hầm ngục. Mỗi tầng spawn 4-6 cục dựa trên MAX_FLOOR hiện tại.
 * Click gần (có pickaxe trên tay thì nhanh hơn — sau này) → trừ HP → HP=0 → nhận 1-3 ore vào túi.
 */

export type OreNode = {
  id: number
  kind: OreId
  hp: number
  maxHp: number
}

export const ORE_HP: Record<OreId, number> = {
  stone:      40,
  copper_ore: 60,
  iron_ore:   90,
  gold_ore:   130,
}

/** Số ore rơi ra khi đập vỡ (min, max) */
export const ORE_DROP: Record<OreId, [number, number]> = {
  stone:      [2, 4],
  copper_ore: [1, 3],
  iron_ore:   [1, 2],
  gold_ore:   [1, 2],
}

/** Hash tất định cho (floor, index, salt) */
function hashRand(floor: number, i: number, salt: number): number {
  const s = Math.sin(floor * 374761 + i * 198491317 + salt * 2654435) * 43758.5453
  return s - Math.floor(s)
}

/** Danh sách ore phù hợp tầng */
function availableOres(floor: number): OreId[] {
  return (Object.keys(ORES) as OreId[]).filter((k) => floor >= ORES[k].minFloor)
}

/** Kế hoạch spawn ore cho tầng */
export function spawnOrePlan(floor: number): { kind: OreId; x: number; z: number }[] {
  const count = 4 + Math.floor(hashRand(floor, 0, 7) * 3)  // 4-6 cục
  const choices = availableOres(floor)
  const list: { kind: OreId; x: number; z: number }[] = []
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + hashRand(floor, i, 11) * 0.8
    const minR = 5
    const maxR = Math.min(DUNGEON.width, DUNGEON.length) / 2 - 3
    const r = minR + hashRand(floor, i, 13) * (maxR - minR)
    const x = DUNGEON.cx + Math.cos(angle) * r
    const z = DUNGEON.cz + Math.sin(angle) * r
    // Ưu tiên ore quý theo tầng
    const idx = Math.floor(hashRand(floor, i, 17) * choices.length)
    list.push({ kind: choices[idx], x, z })
  }
  return list
}

export function createOreNodes(floor: number, startId: number): { nodes: OreNode[]; positions: { x: number; z: number }[]; nextId: number } {
  const plan = spawnOrePlan(floor)
  const nodes: OreNode[] = []
  const positions: { x: number; z: number }[] = []
  let id = startId
  for (const p of plan) {
    const hp = ORE_HP[p.kind]
    nodes.push({ id: id++, kind: p.kind, hp, maxHp: hp })
    positions.push({ x: p.x, z: p.z })
  }
  return { nodes, positions, nextId: id }
}
