import { MAX_ACTIVE, QUESTS, RANKS, RANK_INFO, dailyIds, questDef, questReward, type QuestDef } from '../data/quests'
import { itemDef } from '../data/items'
import { gainXp } from './character'
import { addAll, countOf, removeQty } from './inventory'
import { clone, dayOf, fail, type GameState, type QuestProgress, type Result } from './state'

/*
 * Luồng nhiệm vụ: available → active → ready → claimed (đặc tả mục 10). Bỏ nhiệm vụ không bị phạt.
 * Thu thập / giao hàng tính theo số đồ trong túi; diệt quái, nói chuyện, khám phá đếm sự kiện từ lúc nhận.
 */

export type BoardEntry = { def: QuestDef; state: 'available' | 'active' | 'ready' | 'claimed'; locked: string }

/** Làm mới danh sách nhiệm vụ ngày (gọi khi mở bảng / sang ngày) */
export function refreshDaily(s: GameState) {
  const day = dayOf(s.clock)
  if (s.quests.daily.day !== day) s.quests.daily = { day, ids: dailyIds(day, s.city) }
}

/** Nhiệm vụ đã xong chưa (theo dữ liệu hiện tại) */
function isDone(s: GameState, p: QuestProgress, d: QuestDef) {
  if (d.kind === 'gather' || (d.kind === 'deliver' && !d.npcs)) return countOf(s.bag, d.item!) >= d.qty
  return p.count >= d.qty
}

/** Cập nhật trạng thái ready / active của mọi nhiệm vụ đang nhận */
export function syncQuests(s: GameState) {
  for (const p of s.quests.active) {
    const d = questDef(p.id)
    if (d) p.status = isDone(s, p, d) ? 'ready' : 'active'
  }
}

/** Bảng nhiệm vụ của thành phố hiện tại */
export function board(s: GameState): BoardEntry[] {
  const day = dayOf(s.clock)
  const ids = [...QUESTS.filter((d) => d.city === s.city).map((d) => d.id), ...(s.quests.daily.day === day ? s.quests.daily.ids : dailyIds(day, s.city))]
  return ids.map((id) => {
    const def = questDef(id)!
    const act = s.quests.active.find((p) => p.id === id)
    const state = act ? act.status : s.quests.claimed.includes(id) ? 'claimed' : 'available'
    const locked = def.rank > s.guild.rank ? `Requires rank ${RANKS[def.rank]}` : ''
    return { def, state, locked }
  })
}

export function accept(state: GameState, id: string): Result {
  const d = questDef(id)
  if (!d) return fail('Unknown quest')
  if (state.quests.active.some((p) => p.id === id)) return fail('You already took this quest')
  if (state.quests.claimed.includes(id)) return fail('You already finished this quest')
  if (state.quests.active.length >= MAX_ACTIVE) return fail(`You can take at most ${MAX_ACTIVE} quests at once`)
  if (d.rank > state.guild.rank) return fail(`Requires rank ${RANKS[d.rank]}`)
  const s = clone(state)
  if (d.give && !addAll(s.bag, [{ id: d.give, qty: d.qty }])) return fail('Your bag is full')
  s.quests.active.push({ id, status: 'active', count: 0, acceptedAt: s.clock })
  syncQuests(s)
  return { ok: true, state: s, msg: `Quest accepted: ${d.title}` }
}

export function abandon(state: GameState, id: string): Result {
  const d = questDef(id)
  if (!state.quests.active.some((p) => p.id === id) || !d) return fail('Not an active quest')
  const s = clone(state)
  s.quests.active = s.quests.active.filter((p) => p.id !== id)
  if (d.give) removeQty(s.bag, d.give, countOf(s.bag, d.give))
  if (d.kind === 'explore' && d.item) removeQty(s.bag, d.item, countOf(s.bag, d.item))
  return { ok: true, state: s, msg: `Quest abandoned: ${d.title}` }
}

/** Trả nhiệm vụ ở tiếp tân: giao đồ (nếu có), nhận XP / vàng / điểm guild. Túi đầy thì giữ nguyên `ready` */
export function claim(state: GameState, id: string): Result<{ levels: number }> {
  const s = clone(state)
  syncQuests(s)
  const p = s.quests.active.find((x) => x.id === id)
  const d = questDef(id)
  if (!p || !d) return fail('Not an active quest')
  if (p.status !== 'ready') return fail('This quest is not finished yet')
  if (d.kind === 'gather' && !removeQty(s.bag, d.item!, d.qty)) return fail(`Need ${d.qty} ${itemDef(d.item!).name}`)
  if (d.kind === 'explore' && d.item) removeQty(s.bag, d.item, countOf(s.bag, d.item))
  if (d.rewardItems && !addAll(s.bag, d.rewardItems.map((r) => ({ ...r })))) return fail('Your bag is full. Make room to receive the reward.')
  const r = questReward(d)
  s.gold += r.gold
  s.guild.points += r.gp
  const levels = gainXp(s, r.xp)
  s.quests.active = s.quests.active.filter((x) => x.id !== id)
  s.quests.claimed.push(id)
  return { ok: true, state: s, msg: `Quest complete: +${r.xp} XP, +${r.gold} gold, +${r.gp} guild points`, data: { levels } }
}

// ─── Sự kiện tiến độ (gọi từ thế giới) ───

/** Nói chuyện với NPC: nhiệm vụ trò chuyện / giao hàng tận tay */
export function recordTalk(s: GameState, npc: string): string | null {
  if (!s.talked.includes(npc)) s.talked.push(npc)
  let note: string | null = null
  for (const p of s.quests.active) {
    const d = questDef(p.id)
    if (!d?.npcs?.includes(npc) || p.status === 'ready') continue
    if (d.kind === 'deliver') {
      if (!removeQty(s.bag, d.item!, d.qty)) continue
      p.count = d.qty
      note = `Delivered: ${d.title}`
    } else if (d.kind === 'talk') {
      const seen = new Set(p.seen ?? [])
      if (seen.has(npc)) continue
      seen.add(npc)
      p.seen = [...seen]
      p.count = seen.size
      note = `${d.title}: ${p.count}/${d.qty}`
    }
  }
  syncQuests(s)
  return note
}

export function recordKill(s: GameState, monster: string) {
  s.kills[monster] = (s.kills[monster] ?? 0) + 1
  for (const p of s.quests.active) {
    const d = questDef(p.id)
    if ((d?.kind === 'kill' || d?.kind === 'boss') && d.monsters?.includes(monster) && p.count < d.qty) p.count++
  }
  syncQuests(s)
}

/** Chạm điểm khám phá; trả về true nếu điểm này có ích cho nhiệm vụ đang nhận */
export function recordExplore(s: GameState, spot: string): boolean {
  let used = false
  for (const p of s.quests.active) {
    const d = questDef(p.id)
    if (d?.kind !== 'explore' || !spot.startsWith(d.spot!) || p.count >= d.qty) continue
    const seen = new Set(p.seen ?? [])
    if (seen.has(spot)) continue
    if (d.item && !addAll(s.bag, [{ id: d.item, qty: 1 }])) continue
    seen.add(spot)
    p.seen = [...seen]
    p.count++
    used = true
  }
  syncQuests(s)
  return used
}

export function recordFloor(s: GameState, dungeon: string, floor: number) {
  for (const p of s.quests.active) {
    const d = questDef(p.id)
    if (d?.kind === 'dungeon' && d.dungeon === dungeon && floor >= d.floor!) p.count = 1
  }
  // id cũ 'grotto-1' giữ nguyên: ai đã đạt bài thi theo luật cũ không bị thu hồi
  if (dungeon === 'deerbrook' && floor >= 3 && !s.guild.trials.includes('grotto-1')) s.guild.trials.push('grotto-1')
  syncQuests(s)
}

/** Ghi nhận bài thi thăng hạng (hạ trùm, 3 tinh anh…) */
export function recordTrial(s: GameState, trial: string) {
  if (!s.guild.trials.includes(trial)) s.guild.trials.push(trial)
}

/** Nguyên liệu đang cần cho nhiệm vụ thu thập (giữ lại khi bán) */
export function questNeeds(s: GameState): Record<string, number> {
  const out: Record<string, number> = {}
  for (const p of s.quests.active) {
    const d = questDef(p.id)
    if (d && (d.kind === 'gather' || d.kind === 'deliver') && d.item) out[d.item] = (out[d.item] ?? 0) + d.qty
  }
  return out
}

/** Điều kiện còn thiếu để thăng hạng tiếp theo (rỗng = thăng được) */
export function promoteBlockers(s: GameState): string[] {
  const next = s.guild.rank + 1
  if (next >= RANKS.length) return ['You are already rank S']
  const r = RANK_INFO[next]
  const out: string[] = []
  if (s.guild.points < r.points) out.push(`Earn ${r.points - s.guild.points} more guild points`)
  if (s.level < r.level) out.push(`Reach level ${r.level}`)
  if (r.trial && !s.guild.trials.includes(r.trial)) out.push(`Trial: ${r.trialText}`)
  return out
}

export function promote(state: GameState): Result {
  const b = promoteBlockers(state)
  if (b.length) return fail(b[0])
  const s = clone(state)
  s.guild.rank++
  return { ok: true, state: s, msg: `Promoted to rank ${RANKS[s.guild.rank]}!` }
}
