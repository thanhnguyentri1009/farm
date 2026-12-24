import * as THREE from 'three'
import { BIKES, BIKE_IDS, type BikeId } from '../data/bikes'
import { GeoKit, at, tubeBetween } from '../../shared/engine/geoKit'

/*
 * Xe đạp dựng bằng khối, cỡ vừa nhân vật chibi. Hướng tới +z, bánh chạm đất ở y = 0.
 * Mỗi xe: thân (khung, yên, tay lái, giỏ) + bánh xe + giò đạp, màu ghi vào màu đỉnh
 * để cả chiếc xe chỉ dùng một vật liệu. Dùng chung cho xe người chơi đang đạp và xe bày ở tiệm.
 */

export const WHEEL_R = 0.25
export const REAR_Z = -0.33
export const FRONT_Z = 0.31
/** Trục giò đạp */
export const CRANK = { y: 0.27, z: 0, arm: 0.09 }
/** Mặt yên (hông nhân vật ngồi lên) */
export const SADDLE = { y: 0.64, z: -0.13 }
/** Tay nắm */
export const GRIP = { y: 0.77, z: 0.27, halfW: 0.22 }

const DARK = '#262626'
const METAL = '#b9bdc2'

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const P = {
  bb: v(0, CRANK.y, CRANK.z),
  seatTop: v(0, 0.55, -0.11),
  headTop: v(0, 0.63, 0.23),
  headBot: v(0, 0.47, 0.26),
  rear: v(0, WHEEL_R, REAR_Z),
  front: v(0, WHEEL_R, FRONT_Z),
}

/** Bánh xe tâm ở gốc toạ độ, quay quanh trục x */
function wheel() {
  const k = new GeoKit<'w'>()
  k.add('w', new THREE.TorusGeometry(WHEEL_R - 0.022, 0.024, 8, 28), DARK, at(0, 0, 0, 0, Math.PI / 2))
  k.add('w', new THREE.TorusGeometry(WHEEL_R - 0.05, 0.01, 4, 28), METAL, at(0, 0, 0, 0, Math.PI / 2))
  k.add('w', new THREE.CylinderGeometry(0.025, 0.025, 0.09, 10), METAL, at(0, 0, 0, 0, 0, Math.PI / 2))
  for (let i = 0; i < 8; i++) k.add('w', new THREE.BoxGeometry(0.006, (WHEEL_R - 0.05) * 2, 0.006), METAL, at(0, 0, 0, (i * Math.PI) / 8))
  return k.build().w!
}

/** Giò đạp + đĩa xích, tâm ở trục giò, quay quanh trục x */
function crank() {
  const k = new GeoKit<'c'>()
  k.add('c', new THREE.CylinderGeometry(0.075, 0.075, 0.012, 20), METAL, at(0.05, 0, 0, 0, 0, Math.PI / 2))
  k.add('c', new THREE.CylinderGeometry(0.016, 0.016, 0.2, 8), METAL, at(0, 0, 0, 0, 0, Math.PI / 2))
  for (const s of [1, -1]) {
    // hai đùi đạp ngược chiều nhau; bàn đạp ngang ở đầu
    k.add('c', new THREE.BoxGeometry(0.018, CRANK.arm, 0.022), METAL, at(0.08 * s, (-CRANK.arm / 2) * s, 0))
    k.add('c', new THREE.BoxGeometry(0.09, 0.018, 0.06), DARK, at(0.12 * s, -CRANK.arm * s, 0))
  }
  return k.build().c!
}

/** Thân xe (khung, yên, tay lái, chắn bùn, giỏ) theo màu từng xe */
function body(id: BikeId) {
  const info = BIKES[id]
  const k = new GeoKit<'b'>()
  const frame = (a: THREE.Vector3, b: THREE.Vector3, r = 0.02) => k.add('b', tubeBetween(a, b, r), info.color)
  frame(P.bb, P.seatTop)
  frame(P.bb, P.headBot, 0.022)
  // xe đi phố: khung thấp (bước chân qua dễ); xe khác: ống ngang trên
  frame(info.basket ? v(0, 0.38, -0.05) : P.seatTop, info.basket ? P.headBot.clone().setY(0.5) : P.headTop)
  frame(P.headBot, P.headTop, 0.026)
  for (const s of [1, -1]) {
    const rear = P.rear.clone().setX(0.045 * s)
    frame(P.bb, rear, 0.013)
    frame(P.seatTop, rear, 0.012)
    frame(P.headBot, P.front.clone().setX(0.04 * s), 0.015)
  }
  // cốt yên, yên, cổ lái, ghi đông, tay nắm
  k.add('b', tubeBetween(P.seatTop, v(0, SADDLE.y - 0.02, SADDLE.z), 0.014), METAL)
  k.add('b', new THREE.BoxGeometry(0.11, 0.04, 0.22), DARK, at(0, SADDLE.y - 0.01, SADDLE.z - 0.01, 0.05))
  k.add('b', tubeBetween(P.headTop, v(0, GRIP.y, GRIP.z - 0.01), 0.016), METAL)
  k.add('b', new THREE.CylinderGeometry(0.013, 0.013, GRIP.halfW * 2, 8), METAL, at(0, GRIP.y, GRIP.z, 0, 0, Math.PI / 2))
  for (const s of [1, -1]) k.add('b', new THREE.CylinderGeometry(0.019, 0.019, 0.09, 8), DARK, at(s * (GRIP.halfW - 0.03), GRIP.y, GRIP.z, 0, 0, Math.PI / 2))
  // chắn bùn sau
  // (cung tròn quay về mặt phẳng y–z: bắt đầu ở phía sau bánh, vòng lên quá đỉnh một chút)
  k.add('b', new THREE.TorusGeometry(WHEEL_R + 0.035, 0.02, 4, 14, Math.PI * 0.6), info.color, at(0, WHEEL_R, REAR_Z, 0, Math.PI / 2, 0, 1, 1, 1.8))
  if (info.basket) {
    // giỏ mây trước tay lái
    const wicker = '#b88a4e'
    const bz = 0.43
    const by = 0.68
    k.add('b', new THREE.BoxGeometry(0.3, 0.012, 0.22), wicker, at(0, by - 0.09, bz))
    for (const s of [1, -1]) {
      k.add('b', new THREE.BoxGeometry(0.3, 0.18, 0.012), wicker, at(0, by, bz + s * 0.11))
      k.add('b', new THREE.BoxGeometry(0.012, 0.18, 0.22), wicker, at(s * 0.15, by, bz))
    }
    k.add('b', tubeBetween(v(0, 0.47, 0.3), v(0, by - 0.09, bz - 0.06), 0.01), METAL)
  }
  return k.build().b!
}

export type BikeGeos = { body: Record<BikeId, THREE.BufferGeometry>; wheel: THREE.BufferGeometry; crank: THREE.BufferGeometry }

let cache: BikeGeos | null = null
/** Khối hình xe đạp (dựng một lần, dùng chung) */
export function bikeGeos(): BikeGeos {
  cache ??= {
    body: Object.fromEntries(BIKE_IDS.map((id) => [id, body(id)])) as Record<BikeId, THREE.BufferGeometry>,
    wheel: wheel(),
    crank: crank(),
  }
  return cache
}

/** Cả chiếc xe đứng yên trong một khối (để bày ở tiệm) */
export function wholeBike(id: BikeId) {
  const g = bikeGeos()
  const k = new GeoKit<'x'>()
  k.add('x', g.body[id], null)
  k.add('x', g.wheel, null, at(0, WHEEL_R, REAR_Z))
  k.add('x', g.wheel, null, at(0, WHEEL_R, FRONT_Z))
  k.add('x', g.crank, null, at(0, CRANK.y, CRANK.z, 0.6))
  return k.build().x!
}

/** Vật liệu xe đạp: màu theo màu đỉnh */
export const BIKE_MATERIAL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.25 })
