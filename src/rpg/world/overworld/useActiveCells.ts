import { useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

/*
 * Tập ô lưới đang "sống" quanh camera: ô gần điểm nhìn (trước camera `ahead` m) trong bán kính `load` được gắn,
 * ra xa hơn `unload` mới gỡ (chênh lệch để lia camera không nhấp nháy); ô sát camera luôn gắn.
 * Chỉ xét các ô quanh camera (không duyệt cả thế giới) và chỉ setState khi tập ô thật sự đổi.
 */

export type CellOpts = { cell: number; load: number; unload: number; ahead: number; around: number; min: number; max: number }

const fwd = new THREE.Vector3()

export function useActiveCells(o: CellOpts): ReadonlySet<string> {
  const [active, setActive] = useState<ReadonlySet<string>>(() => new Set())
  const ref = useRef(active)
  const next = useRef(new Set<string>())
  useFrame(({ camera }) => {
    camera.getWorldDirection(fwd)
    const len = Math.hypot(fwd.x, fwd.z) || 1
    const cx = camera.position.x
    const cz = camera.position.z
    const px = cx + (fwd.x / len) * o.ahead
    const pz = cz + (fwd.z / len) * o.ahead
    const cur = ref.current
    const want = next.current
    want.clear()
    const reach = o.unload + o.ahead + o.cell
    const i0 = Math.max(o.min, Math.floor((cx - reach) / o.cell))
    const i1 = Math.min(o.max, Math.floor((cx + reach) / o.cell))
    const j0 = Math.max(o.min, Math.floor((cz - reach) / o.cell))
    const j1 = Math.min(o.max, Math.floor((cz + reach) / o.cell))
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        const mx = (i + 0.5) * o.cell
        const mz = (j + 0.5) * o.cell
        const key = `${i},${j}`
        const near = Math.hypot(mx - cx, mz - cz) < o.around
        const d = Math.hypot(mx - px, mz - pz)
        if (near || (cur.has(key) ? d <= o.unload : d < o.load)) want.add(key)
      }
    let same = want.size === cur.size
    if (same) for (const k of want) if (!cur.has(k)) {
      same = false
      break
    }
    if (same) return
    const snap = new Set(want)
    ref.current = snap
    setActive(snap)
  })
  return active
}
