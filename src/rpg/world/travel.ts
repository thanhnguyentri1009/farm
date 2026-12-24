import { create } from 'zustand'
import { teleport } from '../entities/playerState'
import { flushSave } from '../../shared/account/cloudSave'

/*
 * Scene đang chơi (thị trấn của thành phố hiện tại, ngoại ô, hầm ngục) và màn chuyển cảnh.
 * Mỗi scene là một nhánh React riêng: đổi scene thì nhánh cũ unmount, tài nguyên và va chạm của nó được gỡ.
 */

export type SceneId = 'town' | 'outskirts' | 'dungeon'
export type Spawn = { x: number; z: number; y?: number; facing?: number }

type World = {
  scene: SceneId
  /** tăng mỗi lần vào lại để scene dựng lại từ đầu (vd. hầm ngục tầng mới) */
  epoch: number
  fading: boolean
  label: string
}

export const useWorld = create<World>()(() => ({ scene: 'town', epoch: 0, fading: false, label: '' }))

const FADE_MS = 450

/** Chuyển scene: màn tối dần → đổi scene + đặt người chơi → sáng lại. Lưu game khi đổi scene */
export function travelTo(scene: SceneId, spawn?: Spawn, label = '') {
  if (useWorld.getState().fading) return
  useWorld.setState({ fading: true, label })
  setTimeout(() => {
    useWorld.setState((w) => ({ scene, epoch: w.epoch + 1 }))
    teleport.next = spawn ? { x: spawn.x, z: spawn.z, y: spawn.y ?? 0, facing: spawn.facing } : null
    void flushSave()
    setTimeout(() => useWorld.setState({ fading: false }), FADE_MS)
  }, FADE_MS)
}
