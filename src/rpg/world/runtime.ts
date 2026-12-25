import type * as THREE from 'three'
import type { Interactable } from '../systems/rpgStore'
import type { OreSpot } from './gather'

/*
 * Phần phụ thuộc scene mà người chơi cần mỗi bước: sàn, điểm tương tác, tên khu vực, giới hạn camera.
 * Scene đang mount đặt `runtime.current`; người chơi chỉ gọi qua đây nên dùng chung cho thị trấn, ngoại ô, hầm ngục.
 */

export type SceneRuntime = {
  /** có quái: click chuột = đánh; không có: click = tương tác */
  combat: boolean
  floorAt: (x: number, z: number, y: number) => number
  findNear: () => Interactable | null
  area: (x: number, y: number, z: number) => string
  clampCamera?: (look: THREE.Vector3, want: THREE.Vector3) => void
  /** mỏ quặng trong tầm với (cầm cuốc + click = gõ một nhát); scene không có mỏ thì bỏ trống */
  oreNear?: (x: number, z: number, facing: number) => OreSpot | null
  /** giữ người chơi trong vùng chơi (ngoài va chạm) */
  bound?: (p: { x: number; z: number }) => void
}

export const runtime: { current: SceneRuntime } = {
  current: { combat: false, floorAt: () => 0, findNear: () => null, area: () => '' },
}
