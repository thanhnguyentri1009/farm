import { SAVE_VERSION, newDungeonSave, newGame, type DungeonSave, type GameState, type Slot } from '../systems/state'
import { CLASSES } from '../data/classes'
import { ITEMS } from '../data/items'

/*
 * Kiểm tra và nâng cấp bản lưu (đặc tả mục 16). Thuần: không đụng storage, để test được.
 * Bản lưu hỏng → trả lỗi; bên gọi phải báo người chơi và KHÔNG ghi đè.
 */

export type LoadResult = { ok: true; state: GameState } | { ok: false; error: string }

/** Các bước nâng cấp: MIGRATIONS[v] đưa bản lưu từ version v lên v + 1 */
const MIGRATIONS: Record<number, (s: Record<string, unknown>) => Record<string, unknown>> = {
  // v1 → v2: thêm class + tên. Bản lưu cũ thành Kiếm sĩ; vũ khí khác loại được cất (túi, hết chỗ thì kho), cấp kiếm gỗ. Không xoá đồ.
  1: (s) => {
    const out: Record<string, unknown> = { ...s, classId: 'warrior', name: typeof s.name === 'string' && s.name ? s.name : 'Adventurer' }
    const equip = { ...(s.equip as Record<string, Slot>) }
    const w = equip.weapon
    const kind = w ? ITEMS[w.id]?.weapon : undefined
    if (kind !== 'sword') {
      let uid = isNum(s.nextUid) ? (s.nextUid as number) : 1000
      if (w) {
        // túi / kho hỏng: để nguyên, bước kiểm tra phía sau sẽ báo lỗi
        if (!isArr(s.bag) || !isArr(s.storage)) return out
        const bag = [...(s.bag as Slot[])]
        const storage = [...(s.storage as Slot[])]
        const free = bag.indexOf(null)
        if (free >= 0) bag[free] = w
        else {
          const sf = storage.indexOf(null)
          if (sf >= 0) storage[sf] = w
          else storage.push(w) // kho đầy: nới thêm một ô thay vì làm mất đồ
        }
        out.bag = bag
        out.storage = storage
      }
      equip.weapon = { id: CLASSES.warrior.firstWeaponId, qty: 1, uid: uid++, rarity: 'common', plus: 0, affixes: [] }
      out.nextUid = uid
    }
    out.equip = equip
    return out
  },
  // v2 → v3: 10 hầm ngục mới + ô bảo vật. Hang Nhầy cũ (Deerbrook) giữ các tầng đã qua; rương mới đều chưa nhận.
  // Bốn thành còn lại vẫn dùng hầm cũ (`dungeons`) nên để nguyên.
  2: (s) => {
    const dungeon: DungeonSave = newDungeonSave()
    const old = (s.dungeons as GameState['dungeons'] | undefined)?.deerbrook
    if (old && old.cleared > 0) {
      const n = Math.min(10, Math.floor(old.cleared))
      dungeon.progress.slime_cave = { completed: Array.from({ length: n }, (_, i) => i + 1), claimed: [], best: {}, bossDay: 0, clears: 0, deaths: 0, seconds: 0 }
    }
    return { ...s, dungeon, equip: { ...(s.equip as object), relic: null } }
  },
}

const isArr = (v: unknown) => Array.isArray(v)
const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v)

export function loadGame(raw: unknown): LoadResult {
  if (raw === null || raw === undefined) return { ok: true, state: newGame() }
  if (typeof raw !== 'object') return { ok: false, error: 'The save data is not readable.' }
  let s = raw as Record<string, unknown>
  if (!isNum(s.version)) return { ok: false, error: 'The save has no version number.' }
  let v = s.version as number
  if (v > SAVE_VERSION) return { ok: false, error: 'This save comes from a newer version of the game.' }
  while (v < SAVE_VERSION) {
    const step = MIGRATIONS[v]
    if (!step) return { ok: false, error: `No upgrade path from save version ${v}.` }
    s = step(s)
    v++
  }
  if (!isNum(s.gold) || (s.gold as number) < 0 || !isArr(s.bag) || !isArr(s.storage) || !isNum(s.level) || typeof s.equip !== 'object')
    return { ok: false, error: 'The save is damaged (missing or invalid fields).' }
  // class phải là một trong 7 class đang có
  if (typeof s.classId !== 'string' || !(s.classId in CLASSES)) return { ok: false, error: 'The save has an unknown class.' }
  // trường mới thêm sau này: lấy giá trị mặc định cho bản lưu cũ
  const fresh = newGame() as unknown as Record<string, unknown>
  return { ok: true, state: { ...fresh, ...s, version: SAVE_VERSION } as GameState }
}
