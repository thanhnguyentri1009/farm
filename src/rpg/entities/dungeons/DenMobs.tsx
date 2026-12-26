import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { ELITE_RING } from '../../world/dungeons/caveModels'
import { HUES, hintHue } from '../../world/dungeons/denGoals'
import { BUTCHER_GEO, CHIEF_BARE, CHIEF_GEO, DEN_SCOUT, DEN_WARRIOR, FORGE_GEO, GOBLIN_SHAMAN, GOBLIN_SLINGER, IRONSHIELD, MEAT_PLATE } from '../../world/dungeons/denMonsters'
import { SIGNS } from '../../world/dungeons/denProps'
import type { SceneRuntime } from '../../world/runtime'
import { battle } from '../battle'
import { den } from './denHazards'
import { RigMobs, type Extra, type Kind, type Pose, type Vis } from './RigMobs'
import type { Mob } from '../battle'

/* Quái tổ goblin, cộng vòng bùa dưới chân con được tăng sức và dấu màu trên đầu ba thầy bùa. */

/** Goblin: nhún theo bước, ngủ thì ngồi gục, thổi còi thì ngửa người */
const goblin = (m: Mob, v: Vis, o: Pose, time: number, down: boolean) => {
  const b = m.brain!
  o.lift = Math.abs(Math.sin(v.walk)) * 0.035 * v.go
  o.lean = v.hit * 0.16 + v.go * 0.08
  if (b.asleep) {
    o.lift = -0.2
    o.lean = 0.42 + Math.sin(time * 1.6 + m.uid) * 0.05
  } else if (b.act === 'horn') o.lean = -0.18
  else if (m.stunUntil > battle.time) o.lean = 0.16 + Math.sin(time * 7) * 0.07
  if (down) o.lean = 0.5 + Math.sin(time * 8) * 0.03
  if (b.buffUntil > battle.time) o.glow = Math.max(o.glow, 0.16)
}
const still = (m: Mob, _v: Vis, o: Pose, time: number) => void (m.id === 'goblin-forge' && (o.size *= 1 + Math.sin(time * 9) * 0.008))

const KINDS: Record<string, Kind> = {
  'den-scout': { geo: DEN_SCOUT, model: { id: 'goblin-scout', h: 1.2 }, max: 10, stride: 4.6, tall: 1.12, pose: goblin },
  'goblin-slinger': { geo: GOBLIN_SLINGER, model: { id: 'goblin-slinger', h: 1.2 }, max: 8, stride: 4.6, tall: 1.12, pose: goblin },
  'den-warrior': { geo: DEN_WARRIOR, model: { id: 'goblin-warrior', h: 1.15 }, max: 8, stride: 4, tall: 1.1, pose: goblin },
  'goblin-shield': { geo: IRONSHIELD, model: { id: 'goblin-shield', h: 1.15 }, max: 6, stride: 4, tall: 1.1, pose: goblin },
  'goblin-shaman': { geo: GOBLIN_SHAMAN, model: { id: 'goblin-shaman', h: 1.2 }, max: 6, stride: 4.4, tall: 1.1, pose: goblin },
  'hook-butcher': { geo: BUTCHER_GEO, model: { id: 'goblin-butcher', h: 1.2 }, max: 1, stride: 2.6, tall: 1.15, pose: goblin },
  'goblin-chief': { geo: CHIEF_GEO, model: { id: 'goblin-chief', h: 1.1 }, max: 1, stride: 2.6, tall: 1.5, pose: goblin, swap: () => (den.axe.live ? 'chief-bare' : null) },
  'chief-bare': { geo: CHIEF_BARE, model: { id: 'goblin-chief-bare', h: 1.1 }, max: 1, stride: 2.6, tall: 1.5, pose: goblin },
  'meat-plate': { geo: MEAT_PLATE, max: 4, stride: 0, tall: 1.5, pose: still },
  'goblin-forge': { geo: FORGE_GEO, max: 3, stride: 0, pose: still },
}
const MAX_RING = 14
const MAX_SIGN = 6

export function DenMobs({ floorAt }: { floorAt: SceneRuntime['floorAt'] }) {
  const rings = useRef<THREE.InstancedMesh>(null)
  const signs = useRef<(THREE.InstancedMesh | null)[]>([])
  const mats = useMemo(
    () => ({
      ring: new THREE.MeshBasicMaterial({ color: '#c86bff', transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }),
      sign: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }),
    }),
    [],
  )
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats])
  const extra = useMemo<Extra>(() => {
    const t = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), p: new THREE.Vector3(), s: new THREE.Vector3() }
    let nr = 0
    const ns = HUES.map(() => 0)
    return {
      begin: () => {
        nr = 0
        ns.fill(0)
      },
      mob: (mob, v, _matrix, y, size) => {
        const b = mob.brain!
        if (b.buffUntil > battle.time && nr < MAX_RING) rings.current?.setMatrixAt(nr++, t.m.compose(t.p.set(v.x, y + 0.06, v.z), t.q.identity(), t.s.setScalar(size * 0.75 * (1 + Math.sin(battle.time * 6) * 0.06))))
        if (b.hue < 0 || ns[b.hue] >= MAX_SIGN) return
        // dấu màu quay chậm trên đầu; con cần hạ kế tiếp thì nhảy lên xuống khi đã sai nhiều lần
        const hint = hintHue() === b.hue
        t.q.setFromEuler(t.e.set(0, battle.time * 1.3, 0))
        signs.current[b.hue]?.setMatrixAt(ns[b.hue]++, t.m.compose(t.p.set(v.x, y + size * 1.42 + 0.35 + (hint ? Math.abs(Math.sin(battle.time * 6)) * 0.4 : 0), v.z), t.q, t.s.setScalar(hint ? 1.9 : 1.4)))
      },
      end: () => {
        const show = (mesh: THREE.InstancedMesh | null, n: number) => {
          if (!mesh) return
          mesh.count = n
          mesh.visible = n > 0
          mesh.instanceMatrix.needsUpdate = true
        }
        show(rings.current, nr)
        ns.forEach((n, i) => show(signs.current[i], n))
      },
    }
  }, [])
  return (
    <>
      <RigMobs floorAt={floorAt} kinds={KINDS} extra={extra} />
      <instancedMesh ref={rings} args={[ELITE_RING, mats.ring, MAX_RING]} frustumCulled={false} renderOrder={1} />
      {SIGNS.map((g, i) => <instancedMesh key={i} ref={(x) => void (signs.current[i] = x)} args={[g, mats.sign, MAX_SIGN]} frustumCulled={false} />)}
    </>
  )
}
