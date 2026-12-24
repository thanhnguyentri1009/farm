import { useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { MONSTERS } from '../data/monsters'
import { battle, type Mob } from './battle'
import { MONSTER_MAT, monsterGeometry } from './monsterModels'
import type { SceneRuntime } from '../world/runtime'

/*
 * Hình ảnh quái: mỗi con 1 mesh (geometry gộp theo loại). Vị trí đọc từ `battle.mobs` mỗi khung hình.
 * Danh sách chỉ dựng lại khi `battle.version` đổi (sinh / chết), không mỗi khung.
 */

const ELITE_RING = new THREE.RingGeometry(0.55, 0.75, 24).rotateX(-Math.PI / 2)
const ELITE_MAT = new THREE.MeshBasicMaterial({ color: '#ffcf4a', transparent: true, opacity: 0.7, depthWrite: false })

function MobView({ mob, floorAt }: { mob: Mob; floorAt: SceneRuntime['floorAt'] }) {
  const ref = useRef<THREE.Group>(null)
  const def = MONSTERS[mob.id]
  const size = def.size * (mob.elite ? 1.25 : 1)
  useFrame(({ clock }) => {
    const g = ref.current
    if (!g) return
    g.visible = mob.state !== 'dead'
    if (!g.visible) return
    const t = clock.elapsedTime + mob.uid
    const ground = floorAt(mob.x, mob.z, 0)
    const fly = def.shape === 'flyer' || def.shape === 'ghost' ? 0.3 + Math.sin(t * 3) * 0.15 : 0
    g.position.set(mob.x, ground + mob.y + fly, mob.z)
    g.rotation.y = mob.facing
    // báo đòn: phồng lên và ngả ra sau; trúng đòn: nảy
    let sx = 1
    let sy = 1
    if (mob.state === 'windup') {
      sy = 1.12
      sx = 0.94
      g.rotation.x = -0.18
    } else {
      g.rotation.x = 0
      if (def.shape === 'slime') sy = 1 + Math.sin(t * 6) * 0.06
    }
    if (mob.flash > 0) {
      sx *= 1.12
      sy *= 0.9
    }
    if (mob.boss && mob.boss.stunned > 0) g.rotation.z = Math.sin(t * 10) * 0.08
    else g.rotation.z = 0
    g.scale.set(size * sx, size * sy, size * sx)
  })
  return (
    <group ref={ref}>
      <mesh geometry={monsterGeometry(mob.id)} material={MONSTER_MAT} castShadow />
      {mob.elite && <mesh geometry={ELITE_RING} material={ELITE_MAT} position-y={0.04} />}
    </group>
  )
}

export function MobViews({ floorAt }: { floorAt: SceneRuntime['floorAt'] }) {
  const [list, setList] = useState<Mob[]>([])
  const seen = useRef(-1)
  useFrame(() => {
    if (seen.current === battle.version) return
    seen.current = battle.version
    // chỉ dựng lại khi thêm / bớt con (đổi trạng thái chết thì MobView tự ẩn)
    if (list.length !== battle.mobs.length || list.some((m, i) => m !== battle.mobs[i])) setList([...battle.mobs])
  })
  return (
    <>
      {list.map((m) => (
        <MobView key={m.uid} mob={m} floorAt={floorAt} />
      ))}
    </>
  )
}
