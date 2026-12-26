import { weaponBlock } from '../data/classes'
import { MAX_LEVEL, xpToNext } from '../data/progression'
import { itemDef } from '../data/items'
import { refreshOrders } from './economy'
import { addAll, removeQty } from './inventory'
import { refreshConsignment } from './services'
import { POINTS_PER_LEVEL, playerStats, slotOf } from './stats'
import { HAND_FIRST_KEY, HAND_SLOTS, WEAPON_HAND, clone, fail, type Alloc, type GameState, type Result } from './state'
import type { EquipSlot } from '../data/items'

/*
 * Nhân vật: mặc / tháo đồ, phân điểm, nhận XP và lên cấp, dùng vật phẩm, thời gian trôi.
 */

/** Lý do không mặc được (rỗng = được) */
export function cannotEquip(s: GameState, bagIndex: number): string {
  const it = s.bag[bagIndex]
  if (!it) return 'Pick an item'
  const d = itemDef(it.id)
  if (!d.slot) return 'This cannot be equipped'
  if ((d.level ?? 1) > s.level) return `Requires level ${d.level}`
  return weaponBlock(s.classId, d.weapon)
}

export function equip(state: GameState, bagIndex: number): Result {
  const why = cannotEquip(state, bagIndex)
  if (why) return fail(why)
  const s = clone(state)
  const it = s.bag[bagIndex]!
  const slot = slotOf(it.id)!
  s.bag[bagIndex] = s.equip[slot]
  s.equip[slot] = it
  clampVitals(s)
  return { ok: true, state: s, msg: `Equipped ${itemDef(it.id).name}` }
}

export function unequip(state: GameState, slot: EquipSlot): Result {
  const it = state.equip[slot]
  if (!it) return fail('Nothing equipped there')
  if (slot === 'weapon') return fail('You always need a weapon. Equip another one instead.')
  const s = clone(state)
  if (!addAll(s.bag, [it])) return fail('Your bag is full')
  s.equip[slot] = null
  clampVitals(s)
  return { ok: true, state: s }
}

/** HP / MP không vượt giới hạn mới khi tháo đồ hoặc hết món ăn */
export function clampVitals(s: GameState) {
  const st = playerStats(s)
  s.hp = Math.min(s.hp, st.maxHp)
  s.mp = Math.min(s.mp, st.maxMp)
}

export function allocate(state: GameState, stat: keyof Alloc, n = 1): Result {
  if (n < 1 || n > state.points) return fail('No stat points left')
  const s = clone(state)
  s.alloc[stat] += n
  s.points -= n
  return { ok: true, state: s }
}

/** Cộng XP, lên cấp liên tiếp nếu đủ: mỗi cấp +3 điểm, hồi đầy HP / MP. Trả về số cấp đã lên */
export function gainXp(s: GameState, xp: number): number {
  let ups = 0
  s.xp += Math.max(0, Math.round(xp))
  while (s.level < MAX_LEVEL && s.xp >= xpToNext(s.level)) {
    s.xp -= xpToNext(s.level)
    s.level++
    s.points += POINTS_PER_LEVEL
    ups++
  }
  if (s.level >= MAX_LEVEL) s.xp = 0
  if (ups) {
    const st = playerStats(s)
    s.hp = st.maxHp
    s.mp = st.maxMp
  }
  return ups
}

/** Dùng vật phẩm tiêu hao có tác dụng hồi phục (thuốc, đồ ăn) */
export function consumeItem(state: GameState, id: string): Result {
  const d = itemDef(id)
  if (!d.heal) return fail('This cannot be used here')
  const st = playerStats(state)
  if ((d.heal.hp && state.hp >= st.maxHp && !d.heal.mp) || (d.heal.mp && state.mp >= st.maxMp && !d.heal.hp)) return fail('Already full')
  const s = clone(state)
  if (!removeQty(s.bag, id, 1)) return fail(`No ${d.name} left`)
  s.hp = Math.min(st.maxHp, s.hp + (d.heal.hp ?? 0))
  s.mp = Math.min(st.maxMp, s.mp + (d.heal.mp ?? 0))
  return { ok: true, state: s }
}

/** Thời gian trôi `minutes` phút game: hết món ăn, làm mới hàng ngày */
export function advanceClock(state: GameState, minutes: number): GameState {
  const s = clone(state)
  s.clock += minutes
  if (s.meal && s.clock >= s.meal.until) {
    s.meal = null
    clampVitals(s)
  }
  dailyRefresh(s)
  return s
}

/** Làm mới mọi thứ theo ngày (đơn hàng, ký gửi); gọi được nhiều lần, chỉ đổi khi sang ngày */
export function dailyRefresh(s: GameState) {
  refreshOrders(s)
  refreshConsignment(s)
}

/** Gán bình thuốc vào phím nhanh Q (máu) / R (mana) */
/** Đặt món `id` (đang có trong túi) vào ô tiện ích `i`; null = bỏ ra. Món đã ở ô khác thì chuyển sang ô mới */
export function setHand(state: GameState, i: number, id: string | null): Result {
  if (i < 0 || i >= HAND_SLOTS) return fail('No such hand slot')
  if (id && !state.bag.some((x) => x?.id === id)) return fail('That item is not in your bag')
  const s = clone(state)
  if (id) s.hand = s.hand.map((x) => (x === id ? null : x))
  s.hand[i] = id
  return { ok: true, state: s, msg: id ? `${itemDef(id).name} → slot ${HAND_FIRST_KEY + i}` : undefined }
}

/** Chọn ô đang cầm; WEAPON_HAND = rút vũ khí */
export function holdHand(state: GameState, i: number): Result {
  if (i < WEAPON_HAND || i >= HAND_SLOTS || state.held === i) return fail('')
  return { ok: true, state: { ...state, held: i } }
}

/** Cầm vũ khí ở ô tiện ích `i` là dùng được ngay: trang bị nó, vũ khí cũ vào đúng ô đó (bấm lần nữa là đổi lại) */
export function drawFromHand(state: GameState, i: number): Result {
  const id = state.hand[i]
  const at = id ? state.bag.findIndex((x) => x?.id === id) : -1
  if (at < 0) return fail('That weapon is not in your bag')
  const old = state.equip.weapon?.id ?? null
  const r = equip(state, at)
  if (!r.ok) return r
  const s = r.state
  if (old !== id) {
    s.hand = s.hand.map((x) => (x === old ? null : x))
    s.hand[i] = old
  }
  s.held = WEAPON_HAND
  return r
}

export function setHotkey(state: GameState, key: 'q' | 'r', id: string | null): Result {
  if (id && !itemDef(id).heal) return fail('Only potions and food can go on a hotkey')
  const s = clone(state)
  s.hotkeys[key] = id
  return { ok: true, state: s, msg: id ? `${itemDef(id).name} set to ${key.toUpperCase()}` : undefined }
}

/** Hồi một phần HP và MP (suối trong hầm ngục) */
export function healPlayer(state: GameState, pct: number): Result {
  const s = clone(state)
  const st = playerStats(s)
  s.hp = Math.min(st.maxHp, s.hp + Math.round(st.maxHp * pct))
  s.mp = Math.min(st.maxMp, s.mp + Math.round(st.maxMp * pct))
  return { ok: true, state: s, msg: `The spring restores ${Math.round(pct * 100)}% HP and MP.` }
}

/** Đứng dậy với nửa máu (đánh lại trùm cuối ngay tại cửa) */
export function reviveHalf(state: GameState): Result {
  const s = clone(state)
  s.hp = Math.round(playerStats(s).maxHp / 2)
  return { ok: true, state: s }
}
