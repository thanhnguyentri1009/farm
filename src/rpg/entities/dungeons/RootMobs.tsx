import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { creatureMaterial, rigged } from '../../world/dungeons/rootKit'
import { BARK_BEETLE, BARK_BOAR, BOAR_BARK, FANG_SQUIRREL, HEAL_BUD, HUNTER_VINE, ROT_SPIRIT, SHROOM_RUNNER, TREANT, WHIP } from '../../world/dungeons/rootMonsters'
import type { SceneRuntime } from '../../world/runtime'
import { creature } from '../creatures/creatureModel'
import { monsterGeometry } from '../monsterModels'
import { RigMobs, type Extra, type Kind } from './RigMobs'

/* Quái Hầm Rễ Mục và dơi rêu, cộng vỏ cây trên lưng lợn rừng và roi của dây leo. */

/** Lợn rừng cao bao nhiêu mét khi size = 1 */
const BOAR_H = 0.95
const KINDS: Record<string, Kind> = {
  'shroom-runner': {
    geo: SHROOM_RUNNER, max: 16, stride: 7,
    pose: (m, v, o, time) => {
      o.lift = Math.abs(Math.sin(v.walk)) * 0.08 * v.go
      if (m.brain!.act !== 'burst') return
      const u = Math.min(1, m.brain!.t / 0.7)
      o.size *= 1 + u * 0.55
      o.glow = 0.2 + u * 0.6 + Math.sin(time * 40) * 0.2
    },
  },
  'moss-bat': { geo: monsterGeometry('moss-bat'), model: { id: 'moss-bat', h: 2.3, fly: 1 }, max: 16, stride: 4 },
  'bark-beetle': { geo: BARK_BEETLE, max: 10, stride: 6 },
  'fang-squirrel': { geo: FANG_SQUIRREL, model: { id: 'fang-squirrel', h: 1.15 }, max: 10, stride: 5, pose: (_m, v, o) => void (o.lean = v.hit * 0.5) },
  'hunter-vine': { geo: HUNTER_VINE, max: 8, stride: 0 },
  'rot-spirit': { geo: ROT_SPIRIT, max: 6, stride: 1, pose: (m, _v, o, time) => void (o.lift = 0.35 + Math.sin(time * 1.8 + m.uid) * 0.12) },
  'heal-bud': { geo: HEAL_BUD, max: 3, stride: 0, pose: (m, _v, o, time) => void (o.size *= 1 + Math.sin(time * 3 + m.uid) * 0.05) },
  'bark-boar': { geo: BARK_BOAR, model: { id: 'bark-boar', h: BOAR_H }, max: 1, stride: 3.4, pose: (_m, _v, o, time, down) => void (down && (o.lean = 0.12 + Math.sin(time * 9) * 0.03)) },
  'rotten-treant': {
    geo: TREANT, model: { id: 'rotten-treant', h: 1.9 }, max: 1, stride: 2,
    pose: (m, v, o, _time, down) => {
      // khuỵu gối khi sơ hở; quét cành thì xoay cả thân
      if (down) o.lean = 0.3
      if (m.brain!.act.startsWith('sweep')) o.yaw += m.state === 'windup' && m.timer > 0.08 ? 0.7 * Math.max(0, v.hit * -2.8) : -0.6 * Math.max(0, v.hit)
    },
  },
}
const MAX_WHIP = 4

type Meshes = { bark: THREE.InstancedMesh | null; whips: THREE.InstancedMesh | null }
/** Vỏ cây dính theo thân lợn rừng, roi vươn ra từ dây leo */
function barkAndWhips(geo: THREE.BufferGeometry, on: Meshes): Extra {
  const t = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), p: new THREE.Vector3(), s: new THREE.Vector3() }
  let nw = 0
  let nk = 0
  return {
    begin: () => void (nw = nk = 0),
    mob: (mob, v, matrix, y, size, glow) => {
      const b = mob.brain!
      if (mob.id === 'bark-boar' && b.bark && on.bark) {
        // vỏ dựng theo cỡ size = 1, còn ma trận của model thật theo đơn vị riêng của file
        const c = creature('bark-boar')
        const k = c ? c.moves.height / BOAR_H : 1
        on.bark.setMatrixAt(nk++, t.m.copy(matrix).scale(t.s.setScalar(k)))
        ;(geo.getAttribute('iAnim') as THREE.InstancedBufferAttribute).setXYZW(0, 0, 0, 0, glow)
        geo.getAttribute('iAnim').needsUpdate = true
      }
      // roi dây vươn ra lúc quất rồi rụt lại
      if (mob.id === 'hunter-vine' && nw < MAX_WHIP && v.hit > 0.15) {
        t.q.setFromEuler(t.e.set(0.06, Math.atan2(b.dx, b.dz), 0, 'YXZ'))
        on.whips?.setMatrixAt(nw++, t.m.compose(t.p.set(v.x, y + size * 0.9, v.z), t.q, t.s.set(1.2, 1.2, 9 * v.hit)))
      }
    },
    end: () => {
      for (const [mesh, n] of [[on.whips, nw], [on.bark, nk]] as const) {
        if (!mesh) continue
        mesh.count = n
        mesh.visible = n > 0
        mesh.instanceMatrix.needsUpdate = true
      }
    },
  }
}

export function RootMobs({ floorAt }: { floorAt: SceneRuntime['floorAt'] }) {
  const meshes = useMemo<Meshes>(() => ({ bark: null, whips: null }), [])
  const mats = useMemo(() => ({ body: creatureMaterial(), whip: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }) }), [])
  const geo = useMemo(() => rigged(BOAR_BARK, 1), [])
  useEffect(
    () => () => {
      geo.dispose()
      Object.values(mats).forEach((m) => m.dispose())
    },
    [geo, mats],
  )
  const extra = useMemo(() => barkAndWhips(geo, meshes), [geo, meshes])
  return (
    <>
      <RigMobs floorAt={floorAt} kinds={KINDS} extra={extra} />
      <instancedMesh ref={(x) => void (meshes.bark = x)} args={[geo, mats.body, 1]} frustumCulled={false} castShadow />
      <instancedMesh ref={(x) => void (meshes.whips = x)} args={[WHIP, mats.whip, MAX_WHIP]} frustumCulled={false} castShadow />
    </>
  )
}
