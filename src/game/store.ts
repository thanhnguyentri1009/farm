import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { PLOT_COLS, PLOT_ROWS } from './config'

export type TileState = 'soil' | 'tilled' // đất thường / đã cuốc thành luống

type FarmStore = {
  tiles: TileState[]
  aimTile: number | null // ô ruộng đang được tâm ngắm chỉ vào
  toggleTile: (index: number) => void
  setAim: (index: number | null) => void
}

const initialTiles = (): TileState[] =>
  Array.from({ length: PLOT_COLS * PLOT_ROWS }, (_, i) => {
    const col = i % PLOT_COLS
    const row = Math.floor(i / PLOT_COLS)
    // Cuốc sẵn 3 hàng gần chỗ người chơi đứng để thấy ngay
    return row >= 16 && row < 19 && col >= 4 && col < 20 ? 'tilled' : 'soil'
  })

// Tạm lưu ở localStorage; bước sau sẽ đồng bộ lên Supabase
export const useFarm = create<FarmStore>()(
  persist(
    (set) => ({
      tiles: initialTiles(),
      aimTile: null,
      toggleTile: (index) =>
        set((s) => {
          const tiles = [...s.tiles]
          tiles[index] = tiles[index] === 'tilled' ? 'soil' : 'tilled'
          return { tiles }
        }),
      setAim: (aimTile) => set({ aimTile }),
    }),
    { name: 'farm-save-v2', partialize: (s) => ({ tiles: s.tiles }) },
  ),
)
