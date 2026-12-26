import * as THREE from 'three'
import { mulberry32 } from '../../../shared/engine/random'

/** Vài lá cong 3 tam giác cho dáng, còn lại lá thẳng 1 tam giác cho rậm: cả bụi 17 tam giác */
const BENT = 3
const STRAIGHT = 8

/** Một bụi cỏ (mét): màu đỉnh = độ cao 0..1 (gốc tối, ngọn sáng) */
function clump() {
  const r = mulberry32(41)
  const pos: number[] = []
  const nor: number[] = []
  const tip: number[] = []
  const idx: number[] = []
  for (let b = 0; b < BENT + STRAIGHT; b++) {
    const a = r() * Math.PI * 2
    const d = Math.sqrt(r()) * 0.28
    const ox = Math.cos(a) * d, oz = Math.sin(a) * d
    const f = r() * Math.PI * 2
    const fx = Math.cos(f), fz = Math.sin(f)
    const h = 0.15 + r() * 0.25
    const w = 0.006 + r() * 0.005
    const lean = 0.05 + r() * 0.17
    const base = pos.length / 3
    const put = (side: number, t: number) => {
      const bend = lean * t * t
      pos.push(ox + fx * bend - fz * w * side * (1 - t * 0.45), h * t, oz + fz * bend + fx * w * side * (1 - t * 0.45))
      // pháp tuyến gần thẳng đứng: cỏ bắt nắng giống mặt đất bên dưới nên không lốm đốm
      const n = new THREE.Vector3(-fz * side * 0.35 + fx * 0.2, 1, fx * side * 0.35 + fz * 0.2).normalize()
      nor.push(n.x, n.y, n.z)
      tip.push(t)
    }
    put(-1, 0)
    put(1, 0)
    if (b >= BENT) {
      put(0, 0.92)
      idx.push(base, base + 1, base + 2)
      continue
    }
    put(-1, 0.55)
    put(1, 0.55)
    put(0, 1)
    idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4)
  }
  return { pos, nor, tip, idx }
}

/** Lưới bụi cỏ rải đều trong ô vuông `span` m; vị trí thật do shader cuộn theo camera */
export function grassGeometry(count: number, span: number) {
  const c = clump()
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(c.pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(c.nor, 3))
  g.setAttribute('aTip', new THREE.Float32BufferAttribute(c.tip, 1))
  g.setIndex(c.idx)
  // rải theo ô lưới có xô lệch: đều hơn ngẫu nhiên thuần, không vón cục
  const side = Math.floor(Math.sqrt(count))
  const r = mulberry32(42)
  const seat = new Float32Array(side * side * 4)
  for (let i = 0; i < side * side; i++) {
    seat[i * 4] = (((i % side) + r()) / side) * span
    seat[i * 4 + 1] = ((Math.floor(i / side) + r()) / side) * span
    seat[i * 4 + 2] = r()
    seat[i * 4 + 3] = r()
  }
  g.setAttribute('aSeat', new THREE.InstancedBufferAttribute(seat, 4))
  g.instanceCount = side * side
  return g
}
