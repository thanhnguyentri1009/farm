import * as THREE from 'three'

/*
 * Áo choàng: 3 xương nối nhau, mỗi xương một lò xo tắt dần (góc lật ra sau + góc văng ngang).
 * Đích của lò xo lấy từ chuyển động thật của nhân vật: chạy nhanh → bay ra sau, xoay người → văng ngang,
 * thêm gió phất nhẹ. Đoạn dưới mềm hơn và trễ hơn đoạn trên nên vải có độ "lượn". Không cấp phát mỗi khung.
 */

const D = Math.PI / 180
const STIFF = [70, 46, 32]
const DAMP = [10, 7.5, 6]

/** Khoảng vải phải cách trục cẳng chân (m), tính cả độ dày ủng */
const CLEAR = 0.13
/** Từ khớp thứ hai tới gấu áo (m): thấp hơn thì không chạm vải */
const HEM = 0.8
/** Các điểm dọc cẳng chân (m dưới gối) đem so với tấm vải, điểm cuối là gót */
const CALF = [0.16, 0.24, 0.32, 0.4, 0.48]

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

  /** góc nửa dưới bị cẳng chân đẩy ra sau (radian) */
  private kick = 0
  private bones: THREE.Bone[]
  private shins: THREE.Object3D[]
  private root: THREE.Object3D

  constructor(bones: THREE.Bone[], root: THREE.Object3D, shins: THREE.Object3D[] = []) {
    this.shins = shins
    this.bones = bones
    this.root = root
    // xoay quanh trục đứng phải nằm ngoài cùng, không thì bù góc xoay của ngực lại thành kéo xiên tấm vải
    bones[0].rotation.order = 'YXZ'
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
    // lưng cúi về trước bao nhiêu thì trừ bấy nhiêu, không thì chạy chúi người là áo choàng dựng ngược lên trời
    const m = this.bones[0].parent!.matrixWorld.elements
    const lean = Math.atan2(m[4] * Math.sin(yaw) + m[6] * Math.cos(yaw), Math.max(0.2, m[5])) / D
    const lift = Math.min(48, speed * 8.5)
    const hang = Math.max(-4, lift - Math.max(0, lean))
    // vải nặng không xoắn theo vai: trả lại phần lớn góc xoay và nghiêng của ngực so với hướng đi
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    const twist = Math.atan2(m[0] * s + m[2] * c, m[0] * c - m[2] * s)
    const roll = Math.asin(Math.max(-1, Math.min(1, m[1])))
    for (let i = 0; i < 3; i++) {
      // gió: đoạn dưới phất nhiều hơn, chạy càng nhanh càng phần phật
      const flutter = Math.sin(this.t * (5.5 + i * 2.1) + i * 1.7) * (1.2 + i * 0.7 + speed * (0.3 + i * 0.25))
      const target = (i === 0 ? hang : hang * 0.2) + flutter
      const sideT = -turn * (i === 0 ? 2 : 1.5) + Math.sin(this.t * 3.1 + i) * (0.6 + i * 0.4)
      this.vel[i] += (STIFF[i] * (target - this.ang[i]) - DAMP[i] * this.vel[i]) * dt
      this.ang[i] += this.vel[i] * dt
      this.sideV[i] += (STIFF[i] * (sideT - this.side[i]) - DAMP[i] * this.sideV[i]) * dt
      this.side[i] += this.sideV[i] * dt
      // không cho vải lật vào trong người
      if (this.ang[i] < -6) {
        this.ang[i] = -6
        this.vel[i] = Math.max(0, this.vel[i])
      }
      this.bones[i].rotation.set(this.ang[i] * D, i === 0 ? twist * 0.85 : 0, this.side[i] * D - (i === 0 ? roll * 0.7 : 0))
    }
    if (this.shins.length) this.pushBack(dt)
  }

  /** Chân hất ra sau thì đẩy nửa dưới tấm vải theo, không cho ủng lòi qua */
  private pushBack(dt: number) {
    const mid = this.bones[1]
    this.bones[0].updateMatrixWorld(true)
    let need = 0
    for (const shin of this.shins) {
      for (const y of CALF) {
        const p = mid.worldToLocal(shin.localToWorld(this.p.set(0, -y, 0)))
        if (p.y < -HEM || p.y > -0.1 || p.z > CLEAR) continue
        need = Math.max(need, Math.atan2(CLEAR - p.z, -p.y))
      }
    }
    need = Math.min(need, 0.9)
    this.kick += (need - this.kick) * Math.min(1, dt * (need > this.kick ? 30 : 7))
    mid.rotation.x += this.kick
  }
}
