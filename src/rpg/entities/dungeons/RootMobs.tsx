import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { MONSTERS } from '../../data/monsters'
import { ELITE_RING } from '../../world/dungeons/caveModels'
import { creatureMaterial } from '../../world/dungeons/rootKit'
import { BARK_BEETLE, BARK_BOAR, BOAR_BARK, FANG_SQUIRREL, HEAL_BUD, HUNTER_VINE, ROT_SPIRIT, SHROOM_RUNNER, TREANT, WHIP } from '../../world/dungeons/rootMonsters'
import type { SceneRuntime } from '../../world/runtime'
import { battle, type Mob } from '../battle'
import { sim } from '../playerState'

/*
 * Quái Hầm Rễ Mục: mỗi loài một InstancedMesh, chân tay vung trong shader theo `iAnim` nên không cần xương.
 * Loài nào không có mặt trong tầng thì mesh ẩn, không tốn lượt vẽ.
 */

const DEATH = 0.7
type Kind = { geo: THREE.BufferGeometry; max: number; /** bước chân mỗi mét */ stride: number }
const KINDS: Record<string, Kind> = {
  'shroom-runner': { geo: SHROOM_RUNNER, max: 16, stride: 7 },
  'bark-beetle': { geo: BARK_BEETLE, max: 10, stride: 6 },
  'fang-squirrel': { geo: FANG_SQUIRREL, max: 10, stride: 5 },
  'hunter-vine': { geo: HUNTER_VINE, max: 8, stride: 0 },
  'rot-spirit': { geo: ROT_SPIRIT, max: 6, stride: 1 },
  'heal-bud': { geo: HEAL_BUD, max: 3, stride: 0 },
  'bark-boar': { geo: BARK_BOAR, max: 1, stride: 3.4 },
  'rotten-treant': { geo: TREANT, max: 1, stride: 2 },
}
const IDS = Object.keys(KINDS)
const MAX_RING = 16
const MAX_WHIP = 4

type Vis = { dead: number; yaw: number; walk: number; go: number; hit: number; x: number; z: number }

/** Mức vung đòn 0…1 và ngả người theo đòn đang ra */
function swingOf(m: Mob) {
  if (m.state === 'windup') return m.brain!.act === 'cast' ? 0.8 : -0.35
  return m.brain!.act || (m.state === 'recover' && m.timer > 0.55 && m.brain!.openUntil < battle.time) ? 1 : 0
}

export function RootMobs({ floorAt }: { floorAt: SceneRuntime['floorAt'] }) {
  const meshes = useRef<Record<string, THREE.InstancedMesh | null>>({})
  const rings = useRef<THREE.InstancedMesh>(null)
  const whips = useRef<THREE.InstancedMesh>(null)
  const bark = useRef<THREE.InstancedMesh>(null)
  const mats = useMemo(
    () => ({
      body: creatureMaterial(),
      whip: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }),
      ring: new THREE.MeshBasicMaterial({ color: '#ffcf4a', transparent: true, opacity: 0.75, depthWrite: false }),
    }),
    [],
  )
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats])
  // hình dùng chung cấp module, thêm thuộc tính iAnim riêng cho lần mở này
  const geos = useMemo(() => {
    const own = (g: THREE.BufferGeometry, n: number) => {
      const c = new THREE.BufferGeometry()
      for (const k of Object.keys(g.attributes)) c.setAttribute(k, g.getAttribute(k))
      c.setAttribute('iAnim', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4))
      return c
    }
    return { ...Object.fromEntries(IDS.map((id) => [id, own(KINDS[id].geo, KINDS[id].max)])), bark: own(BOAR_BARK, 1) } as Record<string, THREE.BufferGeometry>
  }, [])
  useEffect(() => () => Object.values(geos).forEach((g) => g.dispose()), [geos])
  const t = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), p: new THREE.Vector3(), s: new THREE.Vector3(), n: Object.fromEntries(IDS.map((k) => [k, 0])) as Record<string, number> }), [])
  const vis = useRef(new WeakMap<Mob, Vis>())

  useFrame(({ clock }, dt) => {
    const R = rings.current
    const W = whips.current
    const K = bark.current
    if (!R || !W || !K) return
    const time = clock.elapsedTime
    let nr = 0
    let nw = 0
    let nk = 0
    for (const k of IDS) t.n[k] = 0
    for (const mob of battle.mobs) {
      const kind = KINDS[mob.id]
      const mesh = meshes.current[mob.id]
      if (!mob.brain || !kind || !mesh || t.n[mob.id] >= kind.max) continue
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
      let size = MONSTERS[mob.id].size * mob.scale * (mob.elite ? 1.2 : 1)
      if (mob.elite && !die && nr < MAX_RING) R.setMatrixAt(nr++, t.m.compose(t.p.set(x, y - mob.y + 0.05, z), t.q.identity(), t.s.setScalar(size)))
      const down = mob.brain.openUntil > battle.time && !!mob.boss
      let lift = mob.id === 'shroom-runner' ? Math.abs(Math.sin(v.walk)) * 0.08 * v.go : 0
      let lean = v.hit * (mob.id === 'fang-squirrel' ? 0.5 : 0.12)
      let yaw = v.yaw
      let glow = mob.flash > 0 ? 0.9 : 0
      if (mob.id === 'rot-spirit') lift = 0.35 + Math.sin(time * 1.8 + mob.uid) * 0.12
      else if (mob.id === 'heal-bud') size *= 1 + Math.sin(time * 3 + mob.uid) * 0.05
      else if (mob.id === 'rotten-treant') {
        // khuỵu gối khi sơ hở; quét cành thì xoay cả thân
        if (down) lean = 0.3
        if (mob.brain.act.startsWith('sweep')) yaw += mob.state === 'windup' && mob.timer > 0.08 ? 0.7 * Math.max(0, v.hit * -2.8) : -0.6 * Math.max(0, v.hit)
      } else if (mob.id === 'bark-boar' && down) lean = 0.12 + Math.sin(time * 9) * 0.03
      if (mob.brain.act === 'burst') {
        const u = Math.min(1, mob.brain.t / 0.7)
        size *= 1 + u * 0.55
        glow = 0.2 + u * 0.6 + Math.sin(time * 40) * 0.2
      }
      if (mob.brain.act === 'cast') glow = 0.35 + Math.sin(time * 14) * 0.2
      if (mob.brain.shield > 0 || mob.brain.immuneUntil > battle.time) glow = Math.max(glow, 0.45)
      t.q.setFromEuler(t.e.set(lean - die * 1.35, yaw, die * 0.3, 'YXZ'))
      t.m.compose(t.p.set(x, y + (lift - (down ? 0.12 : 0)) * size - die * 0.15, z), t.q, t.s.setScalar(size * (1 - die * die * 0.75)))
      const n = t.n[mob.id]++
      mesh.setMatrixAt(n, t.m)
      ;(geos[mob.id].getAttribute('iAnim') as THREE.InstancedBufferAttribute).setXYZW(n, v.walk, v.go, v.hit, glow)
      if (mob.id === 'bark-boar' && mob.brain.bark && !die) {
        K.setMatrixAt(nk++, t.m)
        ;(geos.bark.getAttribute('iAnim') as THREE.InstancedBufferAttribute).setXYZW(0, 0, 0, 0, glow)
      }
      // roi dây vươn ra lúc quất rồi rụt lại
      if (mob.id === 'hunter-vine' && !die && nw < MAX_WHIP && v.hit > 0.15) {
        const d = mob.brain
        t.q.setFromEuler(t.e.set(0.06, Math.atan2(d.dx, d.dz), 0, 'YXZ'))
        W.setMatrixAt(nw++, t.m.compose(t.p.set(x, y + size * 0.9, z), t.q, t.s.set(1.2, 1.2, 9 * v.hit)))
      }
    }
    for (const id of IDS) {
      const mesh = meshes.current[id]
      if (!mesh) continue
      const n = t.n[id]
      mesh.count = n
      mesh.visible = n > 0
      if (!n) continue
      mesh.instanceMatrix.needsUpdate = true
      geos[id].getAttribute('iAnim').needsUpdate = true
    }
    if (nk) geos.bark.getAttribute('iAnim').needsUpdate = true
    for (const [mesh, n] of [[R, nr], [W, nw], [K, nk]] as const) {
      mesh.count = n
      mesh.visible = n > 0
      mesh.instanceMatrix.needsUpdate = true
    }
  })

  return (
    <>
      {IDS.map((id) => (
        <instancedMesh key={id} ref={(m) => void (meshes.current[id] = m)} args={[geos[id], mats.body, KINDS[id].max]} frustumCulled={false} castShadow />
      ))}
      <instancedMesh ref={bark} args={[geos.bark, mats.body, 1]} frustumCulled={false} castShadow />
      <instancedMesh ref={whips} args={[WHIP, mats.whip, MAX_WHIP]} frustumCulled={false} castShadow />
      <instancedMesh ref={rings} args={[ELITE_RING, mats.ring, MAX_RING]} frustumCulled={false} renderOrder={1} />
    </>
  )
}
