import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { cloudStorage, flushSave } from '../../shared/account/cloudSave'
import { MAX_STAMINA } from '../data/progression'
import { loadGame } from '../core/save'
import { newGame, type GameState, type Result } from './state'
import { dailyRefresh } from './character'
import { activeKey, slot, slotHooks } from './saveSlots'
import type { ServiceId } from '../data/town'

/*
 * Store của chế độ RPG: `game` (trạng thái lưu, thuần) + trạng thái giao diện (không lưu).
 * Mọi thay đổi `game` đi qua `act(...)`: chạy hàm thuần, thành công thì thay cả object, thất bại thì báo lý do.
 */

/** Điểm có thể tương tác khi đứng gần (bấm E) */
export type Interactable =
  | { kind: 'npc'; id: string; label: string }
  | { kind: 'citizen'; index: number; label: string }
  | { kind: 'door'; label: string }
  | { kind: 'ladder'; label: string }
  | { kind: 'node'; id: string; label: string; /** phải giữ phím HOLD_MS mới làm */ hold?: boolean }
  | { kind: 'exit'; id: string; label: string }
  | { kind: 'pickup'; id: number; label: string }

export type Dialogue = { speaker: string; role?: string; lines: string[]; index: number; then?: () => void }
export type Panel = 'inventory' | 'character' | 'quests' | 'map' | 'menu' | 'dev' | 'dungeon' | 'cave-enter' | 'cave-chest' | 'cave-floor' | 'cave-defeat' | 'cave-summary' | 'cave-conquest' | 'codex' | null

type RpgStore = {
  game: GameState
  /** lỗi đọc bản lưu: còn lỗi thì không ghi đè */
  loadError: string | null
  stamina: number
  /** lá chắn hiện có (Thành Lũy), không lưu */
  shield: number
  near: Interactable | null
  area: string
  dialogue: Dialogue | null
  shop: ServiceId | 'guild' | 'camp' | null
  panel: Panel
  toast: { text: string; id: number; bad?: boolean } | null
  /** chạy một thao tác trên game; `save` = lưu ngay (giao dịch, trả nhiệm vụ, nghỉ, đổi scene) */
  act: <T>(fn: (g: GameState) => Result<T>, opts?: { save?: boolean; quiet?: boolean }) => Result<T>
  setGame: (g: GameState, save?: boolean) => void
  setNear: (near: Interactable | null) => void
  openDialogue: (speaker: string, lines: string[], role?: string, then?: () => void) => void
  advanceDialogue: () => void
  closeDialogue: () => void
  openShop: (s: ServiceId | 'guild' | 'camp' | null) => void
  openPanel: (p: Panel) => void
  notify: (text: string, bad?: boolean) => void
}

let toastId = 0
/** bản lưu đọc lỗi: chặn mọi lần ghi để không đè mất dữ liệu cũ */
let corrupt = false

export const useRpg = create<RpgStore>()(
  persist(
    (set, get) => ({
      game: newGame(),
      loadError: null,
      stamina: MAX_STAMINA,
      shield: 0,
      near: null,
      area: 'Deerbrook',
      dialogue: null,
      shop: null,
      panel: null,
      toast: null,
      act: (fn, opts) => {
        const r = fn(get().game)
        if (r.ok) {
          set({ game: r.state })
          if (r.msg && !opts?.quiet) get().notify(r.msg)
          if (opts?.save) void flushSave()
        } else if (!opts?.quiet) get().notify(r.reason, true)
        return r
      },
      setGame: (game, save) => {
        set({ game })
        if (save) void flushSave()
      },
      setNear: (near) => set({ near }),
      openDialogue: (speaker, lines, role, then) => set({ dialogue: { speaker, role, lines, index: 0, then } }),
      advanceDialogue: () => {
        const d = get().dialogue
        if (!d) return
        if (d.index + 1 < d.lines.length) set({ dialogue: { ...d, index: d.index + 1 } })
        else {
          set({ dialogue: null })
          d.then?.()
        }
      },
      closeDialogue: () => set({ dialogue: null }),
      openShop: (shop) => set({ shop, dialogue: null }),
      openPanel: (panel) => set({ panel }),
      notify: (text, bad) => set({ toast: { text, id: ++toastId, bad } }),
    }),
    {
      name: 'rpg-save-v1',
      // key thật là ô lưu đang chọn (saveSlots.ts); tên 'rpg-save-v1' chỉ là tên mặc định của persist
      storage: createJSONStorage(() => ({
        getItem: () => cloudStorage.getItem(activeKey()),
        // chưa vào game (màn hình chính / chọn class) hoặc bản lưu hỏng: không ghi
        setItem: (_k: string, v: string): void => {
          if (slot.writes && !corrupt) cloudStorage.setItem(activeKey(), v)
        },
        removeItem: () => cloudStorage.removeItem(activeKey()),
      })),
      version: 1,
      partialize: (s) => ({ game: s.game }),
      merge: (saved, current) => {
        const r = loadGame((saved as { game?: unknown } | undefined)?.game ?? null)
        if (!r.ok) {
          corrupt = true
          return { ...current, loadError: r.error }
        }
        const game = r.state
        dailyRefresh(game)
        return { ...current, game }
      },
    },
  ),
)

slotHooks.rehydrate = async () => {
  corrupt = false
  useRpg.setState({ loadError: null })
  await useRpg.persist.rehydrate()
}
slotHooks.replace = (game) => {
  corrupt = false
  useRpg.setState({ game, loadError: null, dialogue: null, shop: null, panel: null, near: null })
}

/** Đang mở bảng / hộp thoại: nhân vật đứng yên, chuột được thả */
export const uiBlocking = (s: Pick<RpgStore, 'dialogue' | 'shop' | 'panel'>) => s.dialogue !== null || s.shop !== null || (s.panel !== null && s.panel !== 'inventory')
