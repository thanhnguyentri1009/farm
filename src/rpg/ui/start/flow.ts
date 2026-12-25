import { create } from 'zustand'
import { DEFAULT_CLASS, type ClassId } from '../../data/classes'

/*
 * Luồng vào game: màn hình chính → (chọn ô lưu) → chọn class → nhập tên → tải → thị trấn.
 * `lobby`: trạng thái cảnh sảnh guild đọc mỗi khung hình (biến module, không qua React).
 */

export type Screen = 'title' | 'slots' | 'select' | 'name' | 'loading' | 'game'

type Flow = {
  screen: Screen
  /** ô lưu sẽ tạo nhân vật mới */
  newSlot: number
  classId: ClassId
  go: (screen: Screen) => void
  pick: (classId: ClassId) => void
}

export const useFlow = create<Flow>()((set) => ({
  screen: 'title',
  newSlot: 0,
  classId: DEFAULT_CLASS,
  go: (screen) => set({ screen }),
  pick: (classId) => {
    lobby.attack++
    set({ classId })
  },
}))

export const lobby = {
  /** góc xoay thêm của từng nhân vật (kéo chuột) */
  yaw: { warrior: 0, archer: 0, mage: 0, assassin: 0, guardian: 0, summoner: 0, healer: 0 } as Record<ClassId, number>,
  /** tăng khi đổi class / bấm bắt đầu: nhân vật đang chọn đánh một đòn / ăn mừng */
  attack: 0,
  cheer: 0,
}

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
