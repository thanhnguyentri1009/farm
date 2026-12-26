import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { MONSTERS } from '../../data/monsters'
import { ELITE_RING } from '../../world/dungeons/caveModels'
import { creatureMaterial, rigged } from '../../world/dungeons/rootKit'
import type { SceneRuntime } from '../../world/runtime'
import { battle, type Mob } from '../battle'
import { sim } from '../playerState'

/*
 * Vẽ quái hầm có khớp trong shader: mỗi loài một InstancedMesh, chân tay vung theo `iAnim` nên không cần xương.
 * Loài nào không có mặt trong tầng thì mesh ẩn, không tốn lượt vẽ. Hầm rễ và tổ goblin chỉ khác bảng loài.
 */

const DEATH = 0.7
const MAX_RING = 16

/** Dáng của một con trong khung hình này; `pose` của từng loài sửa thêm */
export type Pose = { size: number; lift: number; lean: number; yaw: number; glow: number }
export type Vis = { dead: number; yaw: number; walk: number; go: number; hit: number; x: number; z: number }
export type Kind = {
  geo: THREE.BufferGeometry
  max: number
  /** bước chân mỗi mét */
  stride: number
  /** hình cao hơn cỡ va chạm bao nhiêu lần */
  tall?: number
  pose?: (m: Mob, v: Vis, o: Pose, time: number, down: boolean) => void
  /** dùng hình khác lúc này (Thủ Lĩnh vừa ném rìu) */
  swap?: () => string | null
}
/** Phần vẽ thêm bám theo quái (vỏ cây, roi dây, vòng bùa) */
export type Extra = { begin: () => void; mob: (m: Mob, v: Vis, matrix: THREE.Matrix4, y: number, size: number, glow: number) => void; end: () => void }

/** Mức vung đòn: lấy đà âm, ra đòn 1 */
function swingOf(m: Mob) {
  const act = m.brain!.act
  if (act === 'horn' || act === 'eat') return 0.9
  if (m.state === 'windup') return act === 'cast' ? 0.8 : -0.35
  return act || (m.state === 'recover' && m.timer > 0.55 && m.brain!.openUntil < battle.time) ? 1 : 0
}

export function RigMobs({ floorAt, kinds, extra }: { floorAt: SceneRuntime['floorAt']; kinds: Record<string, Kind>; extra?: Extra }) {
  const ids = useMemo(() => Object.keys(kinds), [kinds])
  const meshes = useRef<Record<string, THREE.InstancedMesh | null>>({})
  const rings = useRef<THREE.InstancedMesh>(null)
  const mats = useMemo(() => ({ body: creatureMaterial(), ring: new THREE.MeshBasicMaterial({ color: '#ffcf4a', transparent: true, opacity: 0.75, depthWrite: false }) }), [])
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats])
  const geos = useMemo(() => Object.fromEntries(ids.map((id) => [id, rigged(kinds[id].geo, kinds[id].max)])) as Record<string, THREE.BufferGeometry>, [ids, kinds])
  useEffect(() => () => Object.values(geos).forEach((g) => g.dispose()), [geos])
  const t = useMemo(
    () => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), p: new THREE.Vector3(), s: new THREE.Vector3(), o: { size: 1, lift: 0, lean: 0, yaw: 0, glow: 0 } as Pose, n: Object.fromEntries(ids.map((k) => [k, 0])) as Record<string, number> }),
    [ids],
  )
  const vis = useRef(new WeakMap<Mob, Vis>())

  useFrame(({ clock }, dt) => {
    const R = rings.current
    if (!R) return
    const time = clock.elapsedTime
    const { o } = t
    let nr = 0
    for (const k of ids) t.n[k] = 0
    extra?.begin()
    for (const mob of battle.mobs) {
      const kind = kinds[mob.id]
      if (!mob.brain || !kind) continue
      const id = kind.swap?.() ?? mob.id
      const mesh = meshes.current[id]
      if (!mesh || t.n[id] >= kinds[id].max) continue
      const x = mob.px + (mob.x - mob.px) * sim.alpha
      const z = mob.pz + (mob.z - mob.pz) * sim.alpha
      let v = vis.current.get(mob)
      if (!v) vis.current.set(mob, (v = { dead: 0, yaw: mob.facing, walk: mob.uid, go: 0, hit: 0, x, z }))
      if (mob.state === 'dead') {
        v.dead += dt
        if (v.dead > DEATH) continue
      }
      const die = Math.min(1, v.dead / DEATH)
      const moved = Math.min(0.4, Math.hypot(x - v.x, z - v.z))
      v.x = x
      v.z = z
      v.walk += moved * kind.stride
      v.go += ((moved > 0.004 && !die ? 1 : 0) - v.go) * Math.min(1, dt * 10)
      v.hit += (swingOf(mob) - v.hit) * Math.min(1, dt * (mob.state === 'windup' ? 7 : 16))
      v.yaw += Math.atan2(Math.sin(mob.facing - v.yaw), Math.cos(mob.facing - v.yaw)) * Math.min(1, dt * 12)
      const y = floorAt(x, z, 0) + mob.y
      const base = MONSTERS[mob.id].size * mob.scale * (mob.elite ? 1.2 : 1)
      if (mob.elite && !die && nr < MAX_RING) R.setMatrixAt(nr++, t.m.compose(t.p.set(x, y - mob.y + 0.05, z), t.q.identity(), t.s.setScalar(base)))
      const down = mob.brain.openUntil > battle.time && !!mob.boss
      o.size = base * (kind.tall ?? 1)
      o.lift = 0
      o.lean = v.hit * 0.12
      o.yaw = v.yaw
      o.glow = mob.flash > 0 ? 0.9 : 0
      kind.pose?.(mob, v, o, time, down)
      if (mob.brain.act === 'cast') o.glow = 0.35 + Math.sin(time * 14) * 0.2
      if (mob.brain.shield > 0 || mob.brain.immuneUntil > battle.time) o.glow = Math.max(o.glow, 0.45)
      const { size } = o
      t.q.setFromEuler(t.e.set(o.lean - die * 1.35, o.yaw, die * 0.3, 'YXZ'))
      t.m.compose(t.p.set(x, y + (o.lift - (down ? 0.12 : 0)) * size - die * 0.15, z), t.q, t.s.setScalar(size * (1 - die * die * 0.75)))
      const n = t.n[id]++
      mesh.setMatrixAt(n, t.m)
      ;(geos[id].getAttribute('iAnim') as THREE.InstancedBufferAttribute).setXYZW(n, v.walk, v.go, v.hit, o.glow)
      if (!die) extra?.mob(mob, v, t.m, y, size, o.glow)
    }
    for (const id of ids) {
      const mesh = meshes.current[id]
      if (!mesh) continue
      const n = t.n[id]
      mesh.count = n
      mesh.visible = n > 0
      if (!n) continue
      mesh.instanceMatrix.needsUpdate = true
      geos[id].getAttribute('iAnim').needsUpdate = true
    }
    extra?.end()
    R.count = nr
    R.visible = nr > 0
    R.instanceMatrix.needsUpdate = true
  })

  return (
    <>
      {ids.map((id) => (
        <instancedMesh key={id} ref={(m) => void (meshes.current[id] = m)} args={[geos[id], mats.body, kinds[id].max]} frustumCulled={false} castShadow />
      ))}
      <instancedMesh ref={rings} args={[ELITE_RING, mats.ring, MAX_RING]} frustumCulled={false} renderOrder={1} />
    </>
  )
}
