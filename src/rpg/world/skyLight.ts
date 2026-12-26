import * as THREE from 'three'
import { SUN_INTENSITY } from '../../shared/engine/config'

/** Nguồn sáng chính lúc này (mặt trời hoặc mặt trăng) và màu trời: DayNight ghi, RpgPlayer và SkyDome đọc */
export const skyLight = {
  dir: [0.8, 0.15, 0.55] as [number, number, number],
  intensity: SUN_INTENSITY,
  color: new THREE.Color('#ffb36b'),
  zenith: new THREE.Color('#3f74b5'),
  /** màu chân trời = màu sương */
  fog: new THREE.Color('#b9cddc'),
  night: 0,
  warm: 0,
}
