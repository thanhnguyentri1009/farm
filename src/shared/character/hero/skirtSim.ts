import * as THREE from 'three'

/*
 * Vạt áo dài (pháp sư, triệu hồi sư, tư tế): 8 nan quanh hông, mỗi nan 2 đốt. Mỗi khung tính tầm vươn của gối,
 * cổ chân, mũi giày theo hướng từng nan rồi xoè nan vừa đủ để vải bao trọn hai chân, nên chân không bao giờ lòi ra.
 * Xoè ra thì nhanh, rủ xuống thì chậm (có quán tính), thêm chút đung đưa. Không cấp phát mỗi khung.
 */

export type SkirtData = { top: number; knee: number; hem: number; r0: number; rKnee: number[]; rHem: number[] }

const RIBS = 8
/** Bán kính bắp chân / giày cộng khe hở với vải (m) */
const PAD_KNEE = 0.1
const PAD_FOOT = 0.085
const MAX = 1.35
/** Đang lộn nhào: vải cuộn theo người, không bung như chiếc ô */
const MAX_ROLL = 0.5

const DX = Array.from({ length: RIBS }, (_, i) => Math.sin((i / RIBS) * Math.PI * 2))
const DZ = Array.from({ length: RIBS }, (_, i) => Math.cos((i / RIBS) * Math.PI * 2))

export class SkirtSim {
  private up = new Float32Array(RIBS)
  private low = new Float32Array(RIBS)
  private pts = [0, 1, 2, 3, 4, 5, 6, 7].map(() => new THREE.Vector3())
  private q = new THREE.Quaternion()
  private t = Math.random() * 10
  private legs: THREE.Bone[][]
  private ribs: THREE.Bone[][]
  private data: SkirtData
  private hipY: number
  private hips: THREE.Bone

  constructor(find: (name: string) => THREE.Bone, data: SkirtData) {
    this.data = data
    this.legs = ['L', 'R'].map((s) => [`thigh${s}`, `shin${s}`, `foot${s}`, `toe${s}`].map(find))
    this.ribs = DX.map((_, i) => [find(`skirt${i}a`), find(`skirt${i}b`)])
    const hips = find('hips')
    this.hipY = hips.position.y
    this.hips = hips
  }

  /** Điểm dò trong hệ toạ độ hông: gối, cổ chân, gót, mũi giày của hai chân */
  private probe() {
    for (let s = 0; s < 2; s++) {
      const [thigh, shin, foot, toe] = this.legs[s]
      const [knee, ankle, tip, heel] = [this.pts[s * 4], this.pts[s * 4 + 1], this.pts[s * 4 + 2], this.pts[s * 4 + 3]]
      this.q.copy(thigh.quaternion)
      knee.copy(shin.position).applyQuaternion(this.q).add(thigh.position)
      this.q.multiply(shin.quaternion)
      ankle.copy(foot.position).applyQuaternion(this.q).add(knee)
      this.q.multiply(foot.quaternion)
      tip.copy(toe.position).multiplyScalar(1.35).applyQuaternion(this.q).add(ankle)
      heel.set(0, toe.position.y, -0.05).applyQuaternion(this.q).add(ankle)
    }
  }

  step(dt: number) {
    if (dt <= 0) return
    dt = Math.min(dt, 0.1)
    this.t += dt
    this.probe()
    // hông nghiêng quá ~50° chỉ có khi lộn / ngã: siết dần độ xoè
    const { x: hx, z: hz } = this.hips.quaternion
    const upright = Math.max(0, Math.min(1, (1 - 2 * (hx * hx + hz * hz) - 0.15) / 0.5))
    const max = MAX_ROLL + (MAX - MAX_ROLL) * upright
    const d = this.data
    const top = d.top - this.hipY
    const drop = d.top - d.knee
    for (let i = 0; i < RIBS; i++) {
      const x = DX[i], z = DZ[i]
      const restU = Math.atan2(d.rKnee[i] - d.r0, drop)
      let want = 0
      for (let k = 0; k < 8; k++) {
        const p = this.pts[k]
        const foot = k % 4 !== 0
        const out = p.x * x + p.z * z - d.r0 + (foot ? PAD_FOOT * 0.6 : PAD_KNEE)
        const down = Math.max(0.06, top - p.y)
        // bàn chân thấp hơn gối thì đốt dưới lo; chỉ kéo đốt trên khi chân co cao
        const share = foot ? Math.max(0, Math.min(1, 1.6 - down / drop)) : 1
        const a = (Math.atan2(out, down) - restU) * share
        if (a > want) want = a
      }
      want = Math.min(max, want + Math.max(0, Math.sin(this.t * 1.7 + i * 1.3)) * 0.015)
      const u = this.up[i]
      // xoè ngay khi chân đẩy, rủ xuống từ từ
      this.up[i] = want > u ? want : u + (want - u) * Math.min(1, dt * 7)
      // đốt dưới: gấu áo phải bao cổ chân và giày sau khi đốt trên đã xoè
      const a = this.up[i]
      const c = Math.cos(a), s = Math.sin(a)
      const jr = d.r0 + (d.rKnee[i] - d.r0) * c + drop * s
      const jy = top + (d.rKnee[i] - d.r0) * s - drop * c
      const restL = Math.atan2(d.rHem[i] - d.rKnee[i], d.knee - d.hem)
      // không vướng chân thì đốt dưới gần như thẳng đứng (vải rủ theo trọng lực)
      let wl = -a * 0.55
      for (let k = 0; k < 8; k++) {
        // gối cũng tính: đốt trên xoè mạnh thì khớp giữa nhấc lên cao hơn gối
        const p = this.pts[k]
        const below = jy - p.y
        if (below < 0.03) continue
        const need = Math.atan2(p.x * x + p.z * z + (k % 4 ? PAD_FOOT : PAD_KNEE) - jr, below) - restL - a
        if (need > wl) wl = need
      }
      wl = Math.max(-0.9, Math.min(max, wl))
      const l = this.low[i]
      this.low[i] = wl > l ? wl : l + (wl - l) * Math.min(1, dt * 6)
      // trục xoay nằm ngang, vuông góc với hướng nan: quay phương thẳng đứng sang hướng nan
      this.turn(this.ribs[i][0], this.up[i], x, z)
      this.turn(this.ribs[i][1], this.low[i], x, z)
    }
  }

  private turn(b: THREE.Bone, a: number, x: number, z: number) {
    const s = Math.sin(a / 2)
    b.quaternion.set(-z * s, 0, x * s, Math.cos(a / 2))
  }
}
