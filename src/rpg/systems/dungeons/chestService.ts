import { rng, seedOf, type Rng } from '../../core/rng'
import { CLASSES } from '../../data/classes'
import { dungeonOf, floorOf, FLOORS, type ChestChoice, type DungeonId, type Reward } from '../../data/dungeons'
import { GEM_COLORS, gemId } from '../../data/dungeons/build'
import { RARITY, TIERS, equipId, itemDef, type Rarity } from '../../data/items'
import { MAX_LEVEL, xpToNext } from '../../data/progression'
import { gainXp } from '../character'
import { rollAffixes } from '../crafting'
import { addAll, withUid } from '../inventory'
import { clone, type GameState, type Item } from '../state'
import { progressOf, touchProgress } from './progress'

/*
 * Rương tầng: ĐƯỜNG DUY NHẤT để nhận thưởng (dungeons.md mục 7.1, 7.6, 12).
 * Mỗi nhân vật nhận mỗi rương đúng một lần. Nhận trọn hoặc không nhận gì: tính hết trên bản sao, ghi đã nhận,
 * lưu được rồi mới thay trạng thái đang chơi.
 */

type Loot = Omit<Item, 'uid'>
export type ChestView = { gold: number; xp: number; items: Loot[]; choices: { id: ChestChoice['id']; label: string; pick: number; options: Loot[] }[]; titleId?: string }

/** Trang bị thưởng: dòng phụ theo hạt giống của món; nhẫn có thêm một dòng như nhẫn rơi */
function gear(id: string, rarity: Rarity, r: Rng): Loot {
  const d = itemDef(id)
  if (d.slot === 'relic') return { id, qty: 1, rarity: 'legendary', plus: 0, affixes: [] }
  const n = RARITY[rarity].affixes + (d.slot === 'ring' ? 1 : 0)
  return { id, qty: 1, rarity, plus: 0, affixes: rollAffixes(r, n, TIERS.indexOf(d.tier!)) }
}

function resolve(s: GameState, dungeon: DungeonId, reward: Reward, r: Rng): Loot[] {
  switch (reward.kind) {
    case 'item':
      return [itemDef(reward.id).kind === 'equipment' ? gear(reward.id, reward.rarity ?? 'common', r) : { id: reward.id, qty: reward.qty }]
    case 'weapon':
      return [gear(equipId(reward.tier, CLASSES[s.classId].weaponType), reward.rarity, r)]
    case 'gem':
      return [{ id: gemId(GEM_COLORS[Math.floor(r() * GEM_COLORS.length)], reward.size), qty: 1 }]
    case 'mats': {
      const out: Loot[] = []
      const roster = dungeonOf(dungeon).roster
      for (let i = 0; i < reward.qty; i++) {
        const id = roster[Math.floor(r() * roster.length)].mat.id
        const same = out.find((x) => x.id === id)
        if (same) same.qty++
        else out.push({ id, qty: 1 })
      }
      return out
    }
  }
}

/** Phần thưởng thật của rương cho nhân vật này: hạt giống từ nhân vật + hầm + tầng, tải lại không đổi kết quả */
export function chestView(s: GameState, dungeon: DungeonId, floor: number): ChestView {
  const c = floorOf(dungeon, floor).chest
  const seed = (tag: string, i: number) => rng(seedOf(s.name, s.classId, dungeon, floor, tag, i))
  return {
    gold: c.gold,
    xp: c.xp,
    items: c.items.flatMap((x, i) => resolve(s, dungeon, x, seed('item', i))),
    choices: c.choices.map((ch) => ({ id: ch.id, label: ch.label, pick: ch.pick, options: ch.options.flatMap((o, i) => resolve(s, dungeon, o, seed(ch.id, i))) })),
    titleId: c.titleId,
  }
}

/** Cộng XP; phần dư khi chạm cấp tối đa đổi thành vàng 10 : 1 */
export function grantXp(s: GameState, xp: number): { levels: number; gold: number } {
  let need = -s.xp
  for (let l = s.level; l < MAX_LEVEL; l++) need += xpToNext(l)
  const over = s.level >= MAX_LEVEL ? xp : Math.max(0, xp - need)
  const levels = gainXp(s, xp - over)
  const gold = Math.floor(over / 10)
  s.gold += gold
  return { levels, gold }
}

/** Đặt đồ: túi → kho → hòm quà guild (không bao giờ mất) */
export function storeAll(s: GameState, items: Loot[]) {
  const placed: { item: Item; where: 'bag' | 'storage' | 'gift' }[] = []
  for (const raw of items) {
    const item = withUid(s, raw as Item)
    const where = addAll(s.bag, [item]) ? 'bag' : addAll(s.storage, [item]) ? 'storage' : 'gift'
    if (where === 'gift') s.dungeon.giftBox.push(item)
    placed.push({ item, where })
  }
  return placed
}

export type ClaimRequest = {
  dungeon: DungeonId
  floor: number
  /** vị trí món đã chọn của từng nhóm chọn */
  choices: Partial<Record<ChestChoice['id'], number[]>>
  /** các tầng hoàn thành trong chính lượt này (không tính lượt trước) */
  completedThisRun: readonly number[]
}
export type ClaimOutcome = { placed: ReturnType<typeof storeAll>; gold: number; xp: number; levels: number; conquered: boolean; titleId?: string }
export type ClaimResult = { ok: true; data: ClaimOutcome } | { ok: false; reason: string; retry?: boolean }

export const choiceMissing = (view: ChestView, choices: ClaimRequest['choices']) =>
  view.choices.find((c) => {
    const p = choices[c.id] ?? []
    return p.length !== c.pick || new Set(p).size !== p.length || p.some((i) => !Number.isInteger(i) || i < 0 || i >= c.options.length)
  })

/** Phần thuần: trạng thái mới sau khi nhận (không đụng `state`) */
export function buildClaim(state: GameState, q: ClaimRequest): { ok: true; state: GameState; data: ClaimOutcome } | { ok: false; reason: string } {
  if (!q.completedThisRun.includes(q.floor)) return { ok: false, reason: 'Clear this floor first' }
  if (progressOf(state, q.dungeon).claimed.includes(q.floor)) return { ok: false, reason: 'You already took this floor’s reward' }
  const view = chestView(state, q.dungeon, q.floor)
  const miss = choiceMissing(view, q.choices)
  if (miss) return { ok: false, reason: miss.label }
  const s = clone(state)
  const picked = view.choices.flatMap((c) => q.choices[c.id]!.map((i) => c.options[i]))
  const placed = storeAll(s, [...picked, ...view.items])
  s.gold += view.gold
  const xp = grantXp(s, view.xp)
  const p = touchProgress(s, q.dungeon)
  p.claimed.push(q.floor)
  if (view.titleId && !s.title) s.title = view.titleId
  return { ok: true, state: s, data: { placed, gold: view.gold + xp.gold, xp: view.xp, levels: xp.levels, conquered: p.claimed.length === FLOORS, titleId: view.titleId } }
}

/** Nơi giữ trạng thái: `write` ghi bản lưu và trạng thái như một khối, ném lỗi nếu không lưu được (khi đó phải giữ trạng thái cũ) */
export type ChestStore = { read: () => GameState; write: (next: GameState) => void | Promise<void> }

let busy = false
/** Nhận rương. Bấm nhiều lần khi đang nhận chỉ xử lý một lần */
export async function claimChest(store: ChestStore, q: ClaimRequest): Promise<ClaimResult> {
  if (busy) return { ok: false, reason: 'Opening…' }
  busy = true
  try {
    const r = buildClaim(store.read(), q)
    if (!r.ok) return r
    await store.write(r.state)
    return { ok: true, data: r.data }
  } catch {
    return { ok: false, reason: 'Could not save. The reward was not taken.', retry: true }
  } finally {
    busy = false
  }
}

/** Lấy đồ trong hòm quà guild về túi (món nào vừa thì lấy); trả về số món lấy được */
export function takeGifts(s: GameState) {
  const left: Item[] = []
  let n = 0
  for (const it of s.dungeon.giftBox) if (addAll(s.bag, [it])) n++
  else left.push(it)
  s.dungeon.giftBox = left
  return n
}
