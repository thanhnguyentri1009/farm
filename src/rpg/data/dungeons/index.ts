import type { CityId } from '../../systems/state'
import { FLOORS, type DungeonDef, type DungeonId, type RosterMonster } from './types'
import { slimeCave } from './slimeCave'
import { goblinDen, rotwoodHollow, silkMaze } from './deerTimber'
import { lostMine, mistGraveyard, sleepingForge, sunkenCathedral } from './ironMist'
import { ashTemple, dragonfireAbyss } from './ember'
import { RELICS } from './relics'

export * from './types'

export const DUNGEONS: DungeonDef[] = [slimeCave, rotwoodHollow, goblinDen, silkMaze, lostMine, sleepingForge, sunkenCathedral, mistGraveyard, ashTemple, dragonfireAbyss]
const BY_ID = Object.fromEntries(DUNGEONS.map((d) => [d.id, d])) as Record<DungeonId, DungeonDef>
export const dungeonOf = (id: DungeonId) => BY_ID[id]
export const floorOf = (id: DungeonId, floor: number) => BY_ID[id].floors[floor - 1]
export const cityDungeon = (city: CityId, slot: 'A' | 'B') => DUNGEONS.find((d) => d.city === city && d.slot === slot)!
export const relicOf = (id: string | undefined) => RELICS.find((r) => r.id === id) ?? null
export const titleName = (id: string | null) => DUNGEONS.find((d) => d.titleId === id)?.title ?? null

const ROSTER = new Map<string, RosterMonster>(DUNGEONS.flatMap((d) => d.roster.map((m) => [m.id, m] as const)))
export const rosterOf = (id: string) => ROSTER.get(id) ?? null

/** Kho quái chung: mọi loài đã dựng xong, không gắn với hầm nào */
const POOL = DUNGEONS.filter((d) => d.open).flatMap((d) => d.roster)
export const poolAt = (floor: number) => POOL.filter((m) => m.from <= floor)

/** Kiểm tra dữ liệu (chạy trong test và khi mở bản dev): trả về danh sách lỗi, rỗng = hợp lệ */
export function validateDungeons(itemIds: ReadonlySet<string>): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const d of DUNGEONS) {
    if (seen.has(d.id)) out.push(`${d.id}: duplicate id`)
    seen.add(d.id)
    if (d.floors.length !== FLOORS) out.push(`${d.id}: ${d.floors.length} floors`)
    if (d.roster.length !== 5) out.push(`${d.id}: ${d.roster.length} monsters`)
    for (const m of d.roster) if (!itemIds.has(m.mat.id)) out.push(`${d.id}/${m.id}: unknown material ${m.mat.id}`)
    if (!itemIds.has(d.relicId)) out.push(`${d.id}: unknown relic ${d.relicId}`)
    d.floors.forEach((f, i) => {
      if (f.floor !== i + 1) out.push(`${d.id}: floor order ${f.floor}`)
      if (i && f.level < d.floors[i - 1].level) out.push(`${d.id}/${f.floor}: level goes down`)
      for (const id of f.always) if (!poolAt(f.floor).some((m) => m.id === id)) out.push(`${d.id}/${f.floor}: ${id} is not available`)
      if (f.chest.gold <= 0 || f.chest.xp <= 0) out.push(`${d.id}/${f.floor}: empty chest`)
      for (const r of [...f.chest.items, ...f.chest.choices.flatMap((c) => c.options)]) if (r.kind === 'item' && !itemIds.has(r.id)) out.push(`${d.id}/${f.floor}: unknown reward ${r.id}`)
      if ((f.floor === 5 || f.floor === 10) !== (f.objective.type === 'boss')) out.push(`${d.id}/${f.floor}: boss floor mismatch`)
    })
  }
  return out
}
