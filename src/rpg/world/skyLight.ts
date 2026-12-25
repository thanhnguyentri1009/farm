import * as THREE from 'three'
import { SUN_INTENSITY } from '../../shared/engine/config'

/** Nguồn sáng chính lúc này (mặt trời hoặc mặt trăng): DayNight ghi, RpgPlayer đọc để đặt directionalLight theo người chơi */
export const skyLight = {
  dir: [0.8, 0.15, 0.55] as [number, number, number],
  intensity: SUN_INTENSITY,
  color: new THREE.Color('#ffb36b'),
}
