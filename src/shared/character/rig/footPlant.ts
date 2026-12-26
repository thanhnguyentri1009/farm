import * as THREE from 'three'

/*
 * Đặt chân theo mặt đất: hoạt ảnh quay trên sàn phẳng, còn đồi núi thì dốc. Đo nền dưới từng bàn chân, hạ hông theo chân thấp hơn,
 * gập lại gối cho đủ tầm rồi nghiêng bàn chân theo dốc. Nền phẳng thì bỏ qua. Không cấp phát mỗi khung.
 */

export type Floor = (x: number, z: number, y: number) => number
/** Lệch nền tối đa (m) còn theo: cao hơn là mép bậc hoặc vực */
const MAX = 0.34
const EPS = 0.006
/** Khoảng đo độ dốc quanh bàn chân (m) */
const SPAN = 0.14
const MAX_TILT = 0.55

type Leg = { thigh: THREE.Bone; shin: THREE.Bone; foot: THREE.Bone; lift: number; pitch: number; roll: number }

const vH = new THREE.Vector3()
const vK = new THREE.Vector3()
const vA = new THREE.Vector3()
const vT = new THREE.Vector3()
const vU = new THREE.Vector3()
const vN = new THREE.Vector3()
const qP = new THREE.Quaternion()
const qR = new THREE.Quaternion()
const qS = new THREE.Quaternion()
const qFoot = new THREE.Quaternion()

/** Xoay xương thêm một góc `r` tính theo trục thế giới */
function turnWorld(b: THREE.Bone, r: THREE.Quaternion) {
  b.parent!.getWorldQuaternion(qP)
  qS.copy(qP).invert().multiply(r).multiply(qP)
  b.quaternion.premultiply(qS)
}

export class FootPlant {
  private legs: Leg[]
  private hips: THREE.Bone
  private root: THREE.Object3D
  private drop = 0
  /** tư thế gốc của hoạt ảnh, trả lại trước lần cập nhật sau */
  private kept: THREE.Quaternion[]
  private hipY = 0
  private bent = false

  constructor(find: (name: string) => THREE.Bone, root: THREE.Object3D) {
    this.root = root
    this.hips = find('hips')
    this.legs = ['L', 'R'].map((s) => ({ thigh: find(`thigh${s}`), shin: find(`shin${s}`), foot: find(`foot${s}`), lift: 0, pitch: 0, roll: 0 }))
    this.kept = this.legs.flatMap(() => [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()])
  }

  /** Gọi trước khi cập nhật hoạt ảnh: mixer bỏ qua xương có giá trị không đổi nên không tự xoá phần đã chỉnh */
  undo() {
    if (!this.bent) return
    this.bent = false
    this.hips.position.y = this.hipY
    this.legs.forEach((l, i) => {
      l.thigh.quaternion.copy(this.kept[i * 3])
      l.shin.quaternion.copy(this.kept[i * 3 + 1])
      l.foot.quaternion.copy(this.kept[i * 3 + 2])
    })
  }

  /** Gọi sau khi hoạt ảnh đã cập nhật. `on` = false (lăn, ngã) thì trả dần về tư thế gốc */
  step(dt: number, floor: Floor, on: boolean) {
    const root = this.root
    root.updateWorldMatrix(true, false)
    const e = root.matrixWorld.elements
    const y0 = e[13]
    // hướng trước và hướng trái của nhân vật trên mặt phẳng ngang
    const fx = e[8], fz = e[10]
    const lx = e[0], lz = e[2]
    const k = Math.min(1, dt * 16)
    let lowest = 0
    let busy = Math.abs(this.drop) > EPS
    root.updateMatrixWorld(true)
    for (const l of this.legs) {
      vA.setFromMatrixPosition(l.foot.matrixWorld)
      let lift = 0, pitch = 0, roll = 0
      if (on) {
        lift = floor(vA.x, vA.z, y0) - y0
        if (Math.abs(lift) > MAX) lift = 0
        else {
          const ahead = floor(vA.x + fx * SPAN, vA.z + fz * SPAN, y0) - floor(vA.x - fx * SPAN, vA.z - fz * SPAN, y0)
          const side = floor(vA.x + lx * SPAN, vA.z + lz * SPAN, y0) - floor(vA.x - lx * SPAN, vA.z - lz * SPAN, y0)
          if (Math.abs(ahead) < MAX) pitch = Math.atan2(ahead, SPAN * 2)
          if (Math.abs(side) < MAX) roll = Math.atan2(side, SPAN * 2)
        }
      }
      l.lift += (lift - l.lift) * k
      l.pitch += (pitch - l.pitch) * k
      l.roll += (roll - l.roll) * k
      lowest = Math.min(lowest, l.lift)
      if (Math.abs(l.lift) > EPS || Math.abs(l.pitch) > 0.02 || Math.abs(l.roll) > 0.02) busy = true
    }
    this.drop += (lowest - this.drop) * k
    if (!busy) return
    this.bent = true
    this.hipY = this.hips.position.y
    this.legs.forEach((l, i) => {
      this.kept[i * 3].copy(l.thigh.quaternion)
      this.kept[i * 3 + 1].copy(l.shin.quaternion)
      this.kept[i * 3 + 2].copy(l.foot.quaternion)
    })
    this.hips.position.y += this.drop
    this.hips.updateMatrixWorld(true)
    for (const l of this.legs) this.solve(l, fx, fz, lx, lz)
  }

  private solve(l: Leg, fx: number, fz: number, lx: number, lz: number) {
    vH.setFromMatrixPosition(l.thigh.matrixWorld)
    vK.setFromMatrixPosition(l.shin.matrixWorld)
    vA.setFromMatrixPosition(l.foot.matrixWorld)
    l.foot.getWorldQuaternion(qFoot)
    const a = vH.distanceTo(vK)
    const b = vK.distanceTo(vA)
    // hông đã hạ `drop` nên cổ chân phải nhấc lại phần chênh
    vT.copy(vA)
    vT.y += l.lift - this.drop
    const d = Math.min((a + b) * 0.998, Math.max(Math.abs(a - b) + 0.02, vH.distanceTo(vT)))
    const now = vU.copy(vK).sub(vH).angleTo(vN.copy(vA).sub(vK))
    const need = Math.PI - Math.acos(Math.max(-1, Math.min(1, (a * a + b * b - d * d) / (2 * a * b))))
    // trục bản lề của gối; chân thẳng đơ thì lấy trục ngang người
    vN.copy(vU).cross(vT.copy(vA).sub(vK))
    if (vN.lengthSq() < 1e-6) vN.set(lx, 0, lz)
    turnWorld(l.shin, qR.setFromAxisAngle(vN.normalize(), need - now))
    l.shin.updateMatrixWorld(true)
    // đùi: đưa cổ chân về đúng chỗ
    vT.copy(vA)
    vT.y += l.lift - this.drop
    vU.setFromMatrixPosition(l.foot.matrixWorld).sub(vH).normalize()
    turnWorld(l.thigh, qR.setFromUnitVectors(vU, vT.sub(vH).normalize()))
    l.thigh.updateMatrixWorld(true)
    // bàn chân: giữ hướng cũ rồi nghiêng theo dốc (dốc lên thì mũi chân ngẩng)
    qR.setFromAxisAngle(vN.set(lx, 0, lz).normalize(), -Math.max(-MAX_TILT, Math.min(MAX_TILT, l.pitch)))
    qS.setFromAxisAngle(vN.set(fx, 0, fz).normalize(), Math.max(-MAX_TILT, Math.min(MAX_TILT, l.roll)))
    qFoot.premultiply(qR).premultiply(qS)
    l.shin.getWorldQuaternion(qP)
    l.foot.quaternion.copy(qP.invert().multiply(qFoot))
    l.foot.updateMatrixWorld(true)
  }
}
