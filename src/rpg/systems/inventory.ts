import { itemDef } from '../data/items'
import type { GameState, Item, Slot } from './state'

/*
 * Lưới ô đồ (túi, kho). Các hàm ở đây sửa mảng được truyền vào: bên gọi phải clone trạng thái trước.
 * `addAll` kiểm tra chỗ cho mọi món trước khi đặt, nên hoặc đặt hết, hoặc không đổi gì.
 */

/** Hai món có gộp chồng được không (cùng loại, chồng được, không khoá) */
const stacks = (a: Item, b: Item) => a.id === b.id && itemDef(a.id).stack > 1 && !a.locked && !b.locked

export function countOf(slots: Slot[], id: string) {
  let n = 0
  for (const s of slots) if (s && s.id === id) n += s.qty
  return n
}

export const freeSlots = (slots: Slot[]) => slots.filter((s) => s === null).length

/** Số ô trống cần thêm để chứa `items` (đã tính chồng vào ô sẵn có) */
function slotsNeeded(slots: Slot[], items: Item[]) {
  const room = new Map<string, number>()
  for (const s of slots) if (s && itemDef(s.id).stack > 1 && !s.locked) room.set(s.id, (room.get(s.id) ?? 0) + itemDef(s.id).stack - s.qty)
  let need = 0
  for (const it of items) {
    const max = itemDef(it.id).stack
    if (max === 1) {
      need += it.qty
      continue
    }
    let left = it.qty
    const r = room.get(it.id) ?? 0
    const used = Math.min(r, left)
    left -= used
    room.set(it.id, r - used)
    if (left > 0) {
      const extra = Math.ceil(left / max)
      need += extra
      room.set(it.id, (room.get(it.id) ?? 0) + extra * max - left)
    }
  }
  return need
}

export const canAddAll = (slots: Slot[], items: Item[]) => slotsNeeded(slots, items) <= freeSlots(slots)

/** Đặt `items` vào lưới; trả về false (không đổi gì) nếu không đủ chỗ */
export function addAll(slots: Slot[], items: Item[]): boolean {
  if (!canAddAll(slots, items)) return false
  for (const it of items) {
    const max = itemDef(it.id).stack
    let left = it.qty
    if (max > 1) {
      for (const s of slots) {
        if (left <= 0) break
        if (s && stacks(s, it) && s.qty < max) {
          const n = Math.min(max - s.qty, left)
          s.qty += n
          left -= n
        }
      }
    }
    while (left > 0) {
      const i = slots.indexOf(null)
      const n = Math.min(max, left)
      slots[i] = { ...it, qty: n }
      left -= n
    }
  }
  return true
}

/** Bỏ `qty` món `id` (ưu tiên ô ít nhất trước); false nếu không đủ, không đổi gì. Không đụng đồ khoá */
export function removeQty(slots: Slot[], id: string, qty: number): boolean {
  let have = 0
  for (const s of slots) if (s && s.id === id && !s.locked) have += s.qty
  if (have < qty) return false
  let left = qty
  const order = slots.map((s, i) => [s, i] as const).filter(([s]) => s && s.id === id && !s.locked).sort((a, b) => a[0]!.qty - b[0]!.qty)
  for (const [s, i] of order) {
    if (left <= 0) break
    const n = Math.min(s!.qty, left)
    s!.qty -= n
    left -= n
    if (s!.qty === 0) slots[i] = null
  }
  return true
}

/** Lấy `qty` từ ô `index` ra (trả về phần lấy được), null nếu không đủ */
export function takeAt(slots: Slot[], index: number, qty: number): Item | null {
  const s = slots[index]
  if (!s || s.qty < qty || qty <= 0) return null
  const out = { ...s, qty }
  s.qty -= qty
  if (s.qty === 0) slots[index] = null
  return out
}

/** Gộp chồng rồi xếp theo loại → tên (nút "Sắp xếp") */
export function sortSlots(slots: Slot[]): Slot[] {
  const items = slots.filter((s): s is Item => s !== null)
  const merged: Slot[] = Array.from({ length: slots.length }, () => null)
  const order = ['equipment', 'tool', 'consumable', 'gem', 'material', 'quest', 'misc']
  items.sort((a, b) => {
    const da = itemDef(a.id)
    const db = itemDef(b.id)
    return order.indexOf(da.kind) - order.indexOf(db.kind) || da.name.localeCompare(db.name) || (b.plus ?? 0) - (a.plus ?? 0)
  })
  addAll(merged, items)
  return merged
}

/** Cấp uid cho món không chồng (trang bị, công cụ) để UI và khoá đồ nhận diện từng món */
export function withUid(s: GameState, it: Item): Item {
  if (itemDef(it.id).stack > 1) return it
  return { ...it, uid: s.nextUid++ }
}
