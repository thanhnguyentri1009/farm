import { create } from 'zustand'
import { FISH, RODS, biteDelay, rollFish, type FishId } from './fish'
import { useFarm } from './store'

/*
 * Câu cá: quăng cần → chờ phao chìm → cá cắn (phải bấm ngay) → kéo cần (mini-game: bấm khi kim nằm trong vùng xanh).
 * Trạng thái không lưu lại giữa các lần chơi. Thời gian tính bằng performance.now() (ms).
 */

export type FishPhase = 'idle' | 'casting' | 'waiting' | 'bite' | 'reel'

const CAST_TIME = 650 // ms phao bay ra
const BITE_WINDOW = 1300 // ms để kịp bấm khi cá cắn
const REEL_TIMEOUT = 7000 // kéo lâu quá thì cá giật đứt

type FishingStore = {
  phase: FishPhase
  since: number // lúc vào trạng thái hiện tại
  bobber: { x: number; z: number; fromX: number; fromZ: number } | null
  biteAt: number
  bait: boolean // lần quăng này có mồi
  fish: FishId | null // con cá đang cắn câu
  zone: { center: number; width: number } // vùng xanh trên thanh kéo (0..1)
  speed: number // vòng kim chạy mỗi giây
  canCast: boolean // nhân vật đang đứng trước mặt nước
  cast: (fromX: number, fromZ: number, x: number, z: number) => void
  /** Bấm chuột / nút trong lúc đang câu */
  action: () => void
  cancel: (reason?: string) => void
  tick: (now: number) => void
}

/** Vị trí kim trên thanh kéo (0..1), chạy qua lại */
export function reelMarker(now: number) {
  const s = useFishing.getState()
  const t = ((now - s.since) / 1000) * s.speed
  const f = t % 2
  return f < 1 ? f : 2 - f
}

export const useFishing = create<FishingStore>()((set, get) => ({
  phase: 'idle',
  since: 0,
  bobber: null,
  biteAt: 0,
  bait: false,
  fish: null,
  zone: { center: 0.5, width: 0.3 },
  speed: 0.8,
  canCast: false,

  cast: (fromX, fromZ, x, z) => {
    const farm = useFarm.getState()
    if (!farm.rod) return farm.notify('You need a fishing rod — buy one at the Fish Shop 🎣')
    const bait = farm.useBait()
    const now = performance.now()
    set({
      phase: 'casting',
      since: now,
      bobber: { x, z, fromX, fromZ },
      bait,
      fish: null,
      biteAt: now + CAST_TIME + biteDelay(RODS[farm.rod].tier, bait) * 1000,
    })
  },

  action: () => {
    const s = get()
    const farm = useFarm.getState()
    const now = performance.now()
    if (s.phase === 'casting') return
    if (s.phase === 'waiting') return get().cancel('You reeled in too early — nothing on the hook')
    if (s.phase === 'bite') {
      // cá đã cắn: vào mini-game kéo cần; cá khó + cần kém → vùng xanh hẹp, kim nhanh
      const info = FISH[s.fish!]
      const tier = farm.rod ? RODS[farm.rod].tier : 1
      const width = Math.max(0.08, 0.42 - info.difficulty * 0.3 + (tier - 1) * 0.06)
      const center = width / 2 + Math.random() * (1 - width)
      set({ phase: 'reel', since: now, zone: { center, width }, speed: 0.6 + info.difficulty * 1.1 })
      return
    }
    if (s.phase === 'reel') {
      const m = reelMarker(now)
      const fish = s.fish!
      if (Math.abs(m - s.zone.center) <= s.zone.width / 2) {
        set({ phase: 'idle', bobber: null, fish: null })
        farm.addFish(fish)
      } else get().cancel(`The ${FISH[fish].name.toLowerCase()} slipped away… try again!`)
    }
  },

  cancel: (reason) => {
    if (get().phase === 'idle') return
    set({ phase: 'idle', bobber: null, fish: null })
    if (reason) useFarm.getState().notify(reason)
  },

  tick: (now) => {
    const s = get()
    if (s.phase === 'casting' && now - s.since > CAST_TIME) set({ phase: 'waiting', since: now })
    else if (s.phase === 'waiting' && now > s.biteAt) {
      const farm = useFarm.getState()
      const tier = farm.rod ? RODS[farm.rod].tier : 1
      set({ phase: 'bite', since: now, fish: rollFish(farm.level, tier, s.bait) })
    } else if (s.phase === 'bite' && now - s.since > BITE_WINDOW) get().cancel('Too slow — the fish stole the bait!')
    else if (s.phase === 'reel' && now - s.since > REEL_TIMEOUT) get().cancel(`The ${FISH[s.fish!].name.toLowerCase()} broke free!`)
  },
}))

/** Đang câu (phao ở dưới nước) */
export const isFishing = () => useFishing.getState().phase !== 'idle'
