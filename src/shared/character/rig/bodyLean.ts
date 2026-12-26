import * as THREE from 'three'

/*
 * Nghiêng người theo quán tính: vừa bứt tốc thì chúi tới, hãm lại thì ngả ra sau. Không nghiêng trái / phải khi đổi hướng:
 * hướng đi bám theo chuột nên chỉ cần lia camera là người đổ qua đổ lại.
 * Xoay cả thân quanh bàn chân (gốc của model) nên không đụng tới hoạt ảnh. Không cấp phát mỗi khung.
 */

const G = 9.8
const MAX_PITCH = (8 * Math.PI) / 180
/** Người chỉ ngả một phần góc cân bằng, phần còn lại do bàn chân đặt lệch */
const SHARE = 0.275

export class BodyLean {
  private x = 0
  private z = 0
  private speed = 0
  private accel = 0
  private ready = false
  private root: THREE.Object3D
  private body: THREE.Object3D

  constructor(root: THREE.Object3D, body: THREE.Object3D) {
    this.root = root
    this.body = body
  }

  step(dt: number) {
    if (dt <= 0) return
    this.root.updateWorldMatrix(true, false)
    const m = this.root.matrixWorld.elements
    const v = Math.hypot(m[12] - this.x, m[14] - this.z) / dt
    this.x = m[12]
    this.z = m[14]
    // khung đầu hoặc vừa dịch chuyển tức thời
    if (!this.ready || v > 16) {
      this.ready = true
      this.speed = this.accel = 0
      return
    }
    const push = (v - this.speed) / dt
    this.speed += (v - this.speed) * Math.min(1, dt * 14)
    this.accel += (Math.max(-30, Math.min(30, push)) - this.accel) * Math.min(1, dt * 7)
    const pitch = Math.atan(this.accel / G) * SHARE
    this.body.rotation.x = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch))
  }
}
