import { create } from 'zustand'
import { flushSave } from '../../../shared/account/cloudSave'
import { sfx } from '../../core/audio'
import { seedOf } from '../../core/rng'
import { FLOORS, dungeonOf, floorOf, rosterOf, type Difficulty, type DungeonId } from '../../data/dungeons'
import { battle, run } from '../../entities/battle'
import { chestView, claimChest, type ClaimRequest, type ClaimResult } from '../../systems/dungeons/chestService'
import type { BuiltFloor } from '../../systems/dungeons/floorGenerator'
import { generateFloor } from '../../systems/dungeons/floorGenerator'
import { missingChests, progressOf, touchProgress } from '../../systems/dungeons/progress'
import { useRpg } from '../../systems/rpgStore'
import { clone, type Item } from '../../systems/state'
import { loadFailed, travelTo, type LoadCard } from '../travel'
import { caveMouth } from '../../data/dungeons/forest'
import { goHome } from './home'

/*
 * Một lượt vào hầm ngục: tầng đang chơi, thống kê, vào / xuống tầng / rời hầm / nhận rương.
 * Số liệu đổi liên tục nằm ở biến module; phần giao diện cần vẽ nằm ở `useCave`.
 */

export type RunStats = { startedAt: number; floorAt: number; kills: number; floorKills: number; xp: number; floorXp: number; gold: number; deaths: number; chests: number[]; floors: number[]; gear: Omit<Item, 'uid'>[] }
export const cave = {
  dungeon: 'slime_cave' as DungeonId,
  floor: 1,
  difficulty: 'normal' as Difficulty,
  skip: false,
  focus: null as string | null,
  seed: 1,
  built: null as BuiltFloor | null,
  /** đã dùng lượt đánh lại trùm cuối ngay tại cửa phòng */
  retried: false,
  stats: freshStats(),
}
function freshStats(): RunStats {
  const t = performance.now()
  return { startedAt: t, floorAt: t, kills: 0, floorKills: 0, xp: 0, floorXp: 0, gold: 0, deaths: 0, chests: [], floors: [], gear: [] }
}

export type Goal = { text: string; count: number; need: number; seconds: number | null; /** % HP của mầm sáng cần bảo vệ */ ward?: number | null; done: boolean }
export type Defeat = { by: string; tip: string; gold: number; lost: { id: string; n: number }[]; retry: boolean }
export type Summary = { dungeon: DungeonId; minutes: number; seconds: number; floors: number[]; kills: number; xp: number; gold: number; gear: Omit<Item, 'uid'>[]; mats: Record<string, number>; chests: number[] }
export type Pick = { key: number; id: string; n: number; at: number }

type CaveUi = {
  goal: Goal
  /** 'playing' = đang chơi, 'done' = đã xong tầng, 'down' = đã gục */
  phase: 'playing' | 'done' | 'down'
  floor: number
  roomsSeen: number
  rooms: number
  /** câu nhắc khi phòng bị khoá */
  locked: boolean
  /** giây còn lại của cây đuốc đang cầm */
  torch: number | null
  /** bom choáng đang mang (tổ goblin) */
  bombs: number
  claimed: boolean
  defeat: Defeat | null
  summary: Summary | null
  picks: Pick[]
  /** đang niệm cuộn về thành (0…1), null = không */
  cast: number | null
  /** cửa hầm đang xem (màn chọn tầng) */
  gate: DungeonId
}
export const useCave = create<CaveUi>()(() => ({
  goal: { text: '', count: 0, need: 0, seconds: null, done: false }, phase: 'playing', floor: 1, roomsSeen: 1, rooms: 1, locked: false, torch: null, bombs: 0, claimed: false, defeat: null, summary: null, picks: [], cast: null, gate: 'slime_cave',
}))

export type EnterOpts = { difficulty?: Difficulty; skip?: boolean; focus?: string | null }

/** Vào hầm từ cửa rừng */
export function enterCave(dungeon: DungeonId, floor: number, o: EnterOpts = {}) {
  const st = useRpg.getState()
  const g = clone(st.game)
  const difficulty = o.difficulty ?? 'normal'
  // nhớ lựa chọn farm gần nhất của từng hầm
  touchProgress(g, dungeon).farm = { difficulty, skipPuzzles: !!o.skip, focus: o.focus ?? null }
  st.setGame(g, true)
  Object.assign(cave, { dungeon, difficulty, skip: !!o.skip, focus: o.focus ?? null, retried: false, stats: freshStats() })
  run.loot = {}
  startFloor(floor)
}

/** Dựng tầng mới (hạt giống mới) rồi chuyển cảnh */
export function startFloor(floor: number) {
  const d = dungeonOf(cave.dungeon)
  const st = useRpg.getState()
  st.openPanel(null)
  Object.assign(cave, { floor, seed: (Math.random() * 1e9) | 0 })
  cave.stats.floorAt = performance.now()
  cave.stats.floorKills = cave.stats.floorXp = 0
  const def = floorOf(cave.dungeon, floor)
  const card: LoadCard = { title: def.name, sub: `${d.name} · Floor ${floor}/${FLOORS}`, tip: loadTip(cave.dungeon, floor, []), color: d.theme.light, retry: () => startFloor(floor), back: () => leaveCave() }
  try {
    cave.built = generateFloor(cave.dungeon, floor, cave.seed, { skip: cave.skip, focus: cave.focus })
  } catch {
    return loadFailed(card)
  }
  const l = cave.built.layout
  card.tip = loadTip(cave.dungeon, floor, l.lineup)
  useCave.setState({
    phase: 'playing', floor, roomsSeen: 1, rooms: l.rooms.length, locked: false, torch: null, defeat: null, summary: null, cast: null,
    claimed: progressOf(st.game, cave.dungeon).claimed.includes(floor),
    goal: { text: l.goal.text, count: 0, need: l.goal.count ?? 0, seconds: l.goal.seconds ?? null, done: false },
  })
  travelTo('cave', { x: l.entry.x, z: l.entry.z, facing: l.entry.facing }, '', card)
}

/** Một mẹo cho màn chờ: bẫy của hầm, quái của tầng, hoặc điểm riêng của tầng */
export function loadTip(dungeon: DungeonId, floor: number, lineup: string[]) {
  const d = dungeonOf(dungeon)
  const f = floorOf(dungeon, floor)
  const tips = [f.special, ...d.hazards.map((h) => `${h.name}: ${h.desc}`), ...lineup.map((m) => rosterOf(m)!).map((m) => `${m.name}: ${m.desc}`)]
  return tips[Math.floor(Math.random() * tips.length)]
}

/** Ghi giờ chơi vào hầm rồi mở bảng tổng kết ở cửa rừng */
export function leaveCave(to: 'mouth' | 'inn' | 'plaza' = 'mouth') {
  const st = useRpg.getState()
  const s = cave.stats
  const seconds = Math.round((performance.now() - s.startedAt) / 1000)
  const g = clone(st.game)
  touchProgress(g, cave.dungeon).seconds += seconds
  st.setGame(g, true)
  useCave.setState({
    defeat: null, cast: null,
    summary: { dungeon: cave.dungeon, minutes: Math.floor(seconds / 60), seconds: seconds % 60, floors: [...s.floors], kills: s.kills, xp: s.xp, gold: s.gold, gear: s.gear, mats: { ...(run.loot ?? {}) }, chests: [...s.chests] },
  })
  run.loot = null
  const at = to === 'mouth' ? caveMouth(cave.dungeon) : null
  if (at) travelTo('world', at, dungeonOf(cave.dungeon).forest)
  else goHome(to === 'plaza' ? 'plaza' : 'inn')
  // chờ chuyển cảnh xong mới hiện bảng
  setTimeout(() => useRpg.getState().openPanel('cave-summary'), 1000)
}

/** Nhận rương của tầng đang chơi */
export async function claimFloorChest(choices: ClaimRequest['choices']): Promise<ClaimResult> {
  const r = await claimChest(
    {
      read: () => useRpg.getState().game,
      write: (next) => {
        const prev = useRpg.getState().game
        try {
          useRpg.getState().setGame(next)
        } catch (e) {
          // không ghi được bản lưu trên máy: trả lại trạng thái cũ, rương vẫn còn
          useRpg.setState({ game: prev })
          throw e
        }
        void flushSave()
      },
    },
    { dungeon: cave.dungeon, floor: cave.floor, choices, completedThisRun: cave.stats.floors },
  )
  if (r.ok) {
    cave.stats.chests.push(cave.floor)
    cave.stats.gold += r.data.gold
    cave.stats.xp += r.data.xp
    useCave.setState({ claimed: true })
    sfx('success')
  }
  return r
}
export const currentChest = () => chestView(useRpg.getState().game, cave.dungeon, cave.floor)
export const stillMissing = () => missingChests(useRpg.getState().game, cave.dungeon)

let pickKey = 0
/** Dòng "vừa nhặt": gộp cùng loại, tự tắt sau 4 giây (HUD lọc theo `at`) */
export function notePick(id: string, n: number) {
  const now = performance.now()
  const picks = useCave.getState().picks.filter((p) => now - p.at < 4000)
  const same = picks.find((p) => p.id === id)
  useCave.setState({ picks: same ? picks.map((p) => (p === same ? { ...p, n: p.n + n, at: now } : p)) : [...picks, { key: ++pickKey, id, n, at: now }].slice(-5) })
}

/** Tên và mẹo của thứ vừa hạ gục người chơi */
export function killerNote(): { by: string; tip: string } {
  const m = battle.lastHit
  const r = m && rosterOf(m.id)
  if (r) {
    const seen = useRpg.getState().game.dungeon.codex[r.id]
    return { by: r.name, tip: seen?.weak || (seen?.kills ?? 0) >= 5 ? `${r.name} is weak to ${WEAK_NAME[r.weak]}.` : r.desc }
  }
  if (m?.brain) return { by: m.brain.title, tip: 'Watch the marks on the ground and dodge out before they fill.' }
  // bẫy sát thương của hầm (bẫy đầu tiên trong danh sách)
  const h = dungeonOf(cave.dungeon).hazards[0]
  return { by: 'the cave itself', tip: h.desc }
}
export const WEAK_NAME: Record<string, string> = { slash: 'Slashing', pierce: 'Piercing', crush: 'Crushing', light: 'Light', ice: 'Ice', fire: 'Fire', lightning: 'Lightning', poison: 'Poison', arcane: 'Arcane' }

export const lootSeedOf = (uid: number) => seedOf(cave.seed, cave.floor, uid, 'cave')
