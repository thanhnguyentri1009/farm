import { create } from 'zustand'
import { teleport } from '../entities/playerState'
import { flushSave } from '../../shared/account/cloudSave'

/*
 * Scene đang chơi (thị trấn của thành phố hiện tại, ngoại ô, hầm ngục) và màn chuyển cảnh.
 * Mỗi scene là một nhánh React riêng: đổi scene thì nhánh cũ unmount, tài nguyên và va chạm của nó được gỡ.
 */

export type SceneId = 'town' | 'outskirts' | 'dungeon' | 'world' | 'cave'
export type Spawn = { x: number; z: number; y?: number; facing?: number }

/** Màn chờ đầy đủ (vào tầng hầm): tên, mẹo, tiến độ thật; chờ scene báo đã vẽ xong mới sáng lại */
export type LoadCard = { title: string; sub: string; tip: string; color: string; retry: () => void; back: () => void }

type World = {
  scene: SceneId
  /** tăng mỗi lần vào lại để scene dựng lại từ đầu (vd. hầm ngục tầng mới) */
  epoch: number
  fading: boolean
  label: string
  card: LoadCard | null
  /** 0…1; -1 = nạp lỗi */
  progress: number
}

/** Chỉ bản dev: `?scene=outskirts` vào thẳng ngoại ô, `?scene=world` vào thế giới lớn (không cần đi qua cổng) */
const DEV_SCENE = import.meta.env.DEV ? new URLSearchParams(location.search).get('scene') : null
export const START_SCENE: SceneId = DEV_SCENE === 'outskirts' || DEV_SCENE === 'world' ? DEV_SCENE : 'town'

export const useWorld = create<World>()(() => ({ scene: START_SCENE, epoch: 0, fading: false, label: '', card: null, progress: 0 }))

const FADE_MS = 450
/** Màn chờ có mẹo hiện ít nhất chừng này để kịp đọc */
const CARD_MS = 1700
/** Quá lâu mà scene chưa vẽ được thì coi như lỗi mạng */
const STUCK_MS = 15000

let shownAt = 0
let ready = false
let stuck = 0

/** Chuyển scene: màn tối dần → đổi scene + đặt người chơi → sáng lại. Lưu game khi đổi scene */
export function travelTo(scene: SceneId, spawn?: Spawn, label = '', card: LoadCard | null = null) {
  if (useWorld.getState().fading) return
  useWorld.setState({ fading: true, label, card, progress: 0.35 })
  shownAt = performance.now()
  ready = false
  setTimeout(() => {
    useWorld.setState((w) => ({ scene, epoch: w.epoch + 1, progress: 0.6 }))
    teleport.next = spawn ? { x: spawn.x, z: spawn.z, y: spawn.y ?? 0, facing: spawn.facing } : null
    void flushSave()
    if (!card) return void setTimeout(() => useWorld.setState({ fading: false }), FADE_MS)
    stuck = window.setTimeout(() => !ready && useWorld.setState({ progress: -1 }), STUCK_MS)
  }, FADE_MS)
}

/** Scene có màn chờ gọi sau khung hình đầu tiên */
export function sceneReady() {
  const w = useWorld.getState()
  if (!w.fading || !w.card || ready) return
  ready = true
  clearTimeout(stuck)
  useWorld.setState({ progress: 1 })
  setTimeout(() => useWorld.setState({ fading: false, card: null }), Math.max(150, CARD_MS - (performance.now() - shownAt)))
}

/** Lỗi trước khi đổi scene (vd. không dựng được tầng): hiện màn chờ với hai nút */
export function loadFailed(card: LoadCard) {
  clearTimeout(stuck)
  useWorld.setState({ fading: true, card, progress: -1 })
}
/** Bỏ màn chờ đang lỗi để thử lại hoặc quay ra */
export function dropCard() {
  clearTimeout(stuck)
  useWorld.setState({ fading: false, card: null, progress: 0 })
}
