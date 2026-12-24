import { useEffect, useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { addColliders, toWorldColliders, type LocalCollider } from '../../shared/engine/colliders'
import { baseHeight } from '../world/buildings'
import { defOf, live, usePlacement, type BuildingId } from '../state/placement'
import { getHeight } from '../world/terrain'
import { StaticMerge } from '../../shared/engine/StaticMerge'

const ghostOk = new THREE.MeshBasicMaterial({ color: '#59d36b', transparent: true, opacity: 0.35, depthWrite: false })
const ghostBad = new THREE.MeshBasicMaterial({ color: '#e5484d', transparent: true, opacity: 0.4, depthWrite: false })

/**
 * Đặt một công trình theo vị trí `live[id]` (có thể đổi mỗi khung hình khi đang khiêng đi).
 * Mesh bên trong được gộp lại (StaticMerge) trong hệ toạ độ của công trình nên vẫn di chuyển được.
 * Khối va chạm đăng ký theo vị trí hiện tại; lúc đang khiêng thì tạm bỏ.
 */
export function Placed({ id, colliders, children }: { id: BuildingId; colliders: LocalCollider[]; children: ReactNode }) {
  const group = useRef<THREE.Group>(null)
  const last = useRef({ x: NaN, z: NaN, rotY: NaN })
  const carrying = usePlacement((s) => s.carrying === id)
  const valid = usePlacement((s) => s.valid)
  const saved = usePlacement((s) => s.placements[id])
  const area = defOf(id).area
  const floor = defOf(id).floor

  useFrame(() => {
    const p = live[id]
    const l = last.current
    if (p.x === l.x && p.z === l.z && p.rotY === l.rotY) return
    Object.assign(l, p)
    const g = group.current!
    g.position.set(p.x, baseHeight(p.x, p.z, p.rotY, floor.w, floor.d, getHeight), p.z)
    g.rotation.y = p.rotY
  })

  // khối va chạm theo chỗ đã đặt; không có khi đang khiêng
  useEffect(() => {
    if (carrying) return
    return addColliders(toWorldColliders(saved, colliders))
  }, [carrying, saved, colliders])

  return (
    <group ref={group}>
      <StaticMerge>{children}</StaticMerge>
      {carrying && (
        <mesh material={valid ? ghostOk : ghostBad} position={[area.x ?? 0, 0.12, area.z]} rotation-x={-Math.PI / 2} renderOrder={10}>
          <planeGeometry args={[area.w, area.d]} />
        </mesh>
      )}
    </group>
  )
}
