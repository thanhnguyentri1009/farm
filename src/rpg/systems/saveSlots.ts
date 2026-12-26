import { cloudStorage, flushSave } from '../../shared/account/cloudSave'
import { CLASSES, DEFAULT_CLASS, type ClassId } from '../data/classes'
import { cityOf } from '../data/cities'
import { dailyRefresh } from './character'
import { newGame, type CityId } from './state'
import { slotCount } from './perks'

/*
 * Các ô lưu nhân vật, số ô theo tài khoản (perks.ts), đồng bộ Supabase như bản lưu nông trại. Ô 1 giữ key cũ 'rpg-save-v1' để bản lưu cũ còn nguyên.
 * Ô đang chơi nhớ trong trình duyệt. Chỉ ghi bản lưu khi người chơi đã vào game (Tiếp tục / Bắt đầu hành trình).
 */

const slotKey = (i: number) => (i === 0 ? 'rpg-save-v1' : `rpg-save-${i + 1}`)
const ACTIVE_KEY = 'rpg-active-slot'

export type SlotSummary = { slot: number; name: string; classId: ClassId; className: string; level: number; city: string }

export const slot = { active: readActive(), writes: false }

function readActive() {
  // Node (test) không có localStorage
  const n = typeof localStorage === 'undefined' ? 0 : Number(localStorage.getItem(ACTIVE_KEY))
  return Number.isInteger(n) && n >= 0 && n < slotCount() ? n : 0
}

export const activeKey = () => slotKey(slot.active)

/** Thông tin hiển thị của từng ô (null = trống). Bản lưu cũ chưa có class tính là Kiếm sĩ */
export function slotSummaries(): (SlotSummary | null)[] {
  return Array.from({ length: slotCount() }, (_, i) => {
    const raw = cloudStorage.getItem(slotKey(i)) as string | null
    if (!raw) return null
    try {
      const g = (JSON.parse(raw) as { state?: { game?: Record<string, unknown> } }).state?.game
      if (!g) return null
      const classId = (typeof g.classId === 'string' && g.classId in CLASSES ? g.classId : DEFAULT_CLASS) as ClassId
      const city = typeof g.city === 'string' ? cityOf(g.city as CityId)?.name ?? '' : ''
      return { slot: i, name: typeof g.name === 'string' && g.name ? g.name : 'Adventurer', classId, className: CLASSES[classId].name, level: Number(g.level) || 1, city }
    } catch {
      return { slot: i, name: 'Damaged save', classId: DEFAULT_CLASS, className: '?', level: 0, city: '' }
    }
  })
}

export const firstEmptySlot = (list = slotSummaries()) => list.findIndex((s) => s === null)

function setActive(i: number) {
  slot.active = i
  if (typeof localStorage !== 'undefined') localStorage.setItem(ACTIVE_KEY, String(i))
}

/** Hàm gắn từ rpgStore (tránh import vòng): nạp lại store từ ô đang chọn / thay trạng thái game */
export const slotHooks = {
  rehydrate: async () => {},
  replace: (_g: ReturnType<typeof newGame>) => {},
}

/** Tiếp tục ô `i`: đọc bản lưu (nâng cấp nếu cũ) rồi mới cho ghi */
export async function openSlot(i: number) {
  setActive(i)
  slot.writes = false
  await slotHooks.rehydrate()
  slot.writes = true
}

/** Tạo nhân vật mới ở ô `i` (ghi đè nếu ô đã có, bên gọi phải xác nhận trước) */
export function createInSlot(i: number, classId: ClassId, name: string) {
  setActive(i)
  slot.writes = true
  const g = newGame(classId, name)
  dailyRefresh(g)
  slotHooks.replace(g)
  void flushSave()
}
