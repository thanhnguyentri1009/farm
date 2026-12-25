import * as THREE from 'three'

/*
 * Áo choàng: 3 xương nối nhau, mỗi xương một lò xo tắt dần (góc lật ra sau + góc văng ngang).
 * Đích của lò xo lấy từ chuyển động thật của nhân vật: chạy nhanh → bay ra sau, xoay người → văng ngang,
 * thêm gió phất nhẹ. Đoạn dưới mềm hơn và trễ hơn đoạn trên nên vải có độ "lượn". Không cấp phát mỗi khung.
 */

const D = Math.PI / 180
const STIFF = [70, 46, 32]
const DAMP = [10, 7.5, 6]

export class CapeSim {
  private ang = [0, 0, 0]
  private vel = [0, 0, 0]
  private side = [0, 0, 0]
  private sideV = [0, 0, 0]
  private prev = new THREE.Vector3()
  private prevYaw = 0
  private ready = false
  private t = Math.random() * 10
  private p = new THREE.Vector3()
  private q = new THREE.Quaternion()
  private e = new THREE.Euler()

  private bones: THREE.Bone[]
  private root: THREE.Object3D

  constructor(bones: THREE.Bone[], root: THREE.Object3D) {
    this.bones = bones
    this.root = root
  }

  step(dt: number) {
    if (dt <= 0) return
    dt = Math.min(dt, 0.1)
    this.root.getWorldPosition(this.p)
    this.root.getWorldQuaternion(this.q)
    const yaw = this.e.setFromQuaternion(this.q, 'YXZ').y
    if (!this.ready) {
      this.prev.copy(this.p)
      this.prevYaw = yaw
      this.ready = true
    }
    const vx = (this.p.x - this.prev.x) / dt
    const vz = (this.p.z - this.prev.z) / dt
    this.prev.copy(this.p)
    let dyaw = yaw - this.prevYaw
    if (dyaw > Math.PI) dyaw -= Math.PI * 2
    if (dyaw < -Math.PI) dyaw += Math.PI * 2
    this.prevYaw = yaw
    // dịch chuyển tức thời (dịch chuyển / hồi sinh) thì bỏ qua
    const speed = Math.min(8, Math.max(0, vx * Math.sin(yaw) + vz * Math.cos(yaw)))
    const turn = Math.max(-6, Math.min(6, dyaw / dt))
    this.t += dt
    const lift = Math.min(62, speed * 10)
    for (let i = 0; i < 3; i++) {
      // gió: đoạn dưới phất nhiều hơn, chạy càng nhanh càng phần phật
      const flutter = Math.sin(this.t * (5.5 + i * 2.1) + i * 1.7) * (1.2 + i * 0.8 + speed * (0.6 + i * 0.5))
      const target = (i === 0 ? lift : lift * 0.28) + flutter
      const sideT = -turn * (i === 0 ? 7 : 4) + Math.sin(this.t * 3.1 + i) * (0.6 + i * 0.4)
      this.vel[i] += (STIFF[i] * (target - this.ang[i]) - DAMP[i] * this.vel[i]) * dt
      this.ang[i] += this.vel[i] * dt
      this.sideV[i] += (STIFF[i] * (sideT - this.side[i]) - DAMP[i] * this.sideV[i]) * dt
      this.side[i] += this.sideV[i] * dt
      // không cho vải lật vào trong người
      if (this.ang[i] < -6) {
        this.ang[i] = -6
        this.vel[i] = Math.max(0, this.vel[i])
      }
      this.bones[i].rotation.set(this.ang[i] * D, 0, this.side[i] * D)
    }
  }
}
