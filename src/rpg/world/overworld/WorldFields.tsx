import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { addColliders } from '../../../shared/engine/colliders'
import { usePbr } from '../../../shared/engine/usePbr'
import { CITY_FIELDS, type CityField } from '../../data/cityFields'
import { activeSpots, nearFields } from './fieldQuery'
import { cityOf } from '../../data/cities'
import { ORES } from '../../data/items'
import { heightAt } from '../../data/world'
import { nodeReady } from '../../systems/gathering'
import { useRpg } from '../../systems/rpgStore'
import type { CityId } from '../../systems/state'
import { rockGeometry } from '../forestParts'
import { Herbs } from '../Herbs'
import { Windmill } from '../Windmill'

/*
 * Cánh đồng quanh mỗi thành trên thế giới lớn: mỏ quặng, thảo dược, điểm nhiệm vụ, cối xay gió.
 * Chỉ cánh đồng trong bán kính NEAR quanh người chơi mới gắn vào scene (kiểm tra 2 lần / giây).
 */

const ORE_GEO = rockGeometry(8, 0.85).scale(1.15, 1.15, 1.15)
const SPOT_GEO = new THREE.BoxGeometry(0.7, 0.5, 0.5).translate(0, 0.25, 0)
const SPOT_MAT = new THREE.MeshStandardMaterial({ color: '#9a6a3a', emissive: '#5a3a10', emissiveIntensity: 0.4 })

const M = new THREE.Matrix4()
const Q = new THREE.Quaternion()
const UP = new THREE.Vector3(0, 1, 0)
const P = new THREE.Vector3()
const S = new THREE.Vector3()

function Field({ f, oreMat }: { f: CityField; oreMat: THREE.Material }) {
  const nodes = useRpg((s) => s.game.nodes)
  const clock = useRpg((s) => Math.floor(s.game.clock / 10))
  const quests = useRpg((s) => s.game.quests.active)
  const ores = useRef<THREE.InstancedMesh>(null)
  const spots = useRef<THREE.InstancedMesh>(null)
  // mỏ cạn thì thu nhỏ lại, hồi thì hiện lại
  useLayoutEffect(() => {
    const mesh = ores.current
    if (!mesh) return
    const g = useRpg.getState().game
    const c = new THREE.Color()
    f.ores.forEach((o, i) => {
      const s = nodeReady(g, o.key) ? 1 : 0.35
      Q.setFromAxisAngle(UP, (i * 2.4) % 6.28)
      mesh.setMatrixAt(i, M.compose(P.set(o.x, heightAt(o.x, o.z) + 0.2, o.z), Q, S.set(s, s, s)))
      mesh.setColorAt(i, c.set(ORES[o.ore].color))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [f, nodes, clock])
  const spotList = useMemo(() => activeSpots(f), [f, quests]) // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const mesh = spots.current
    if (!mesh) return
    spotList.forEach((p, i) => mesh.setMatrixAt(i, M.compose(P.set(p.x, heightAt(p.x, p.z), p.z), Q.identity(), S.set(1, 1, 1))))
    mesh.count = spotList.length
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [spotList])
  useEffect(() => addColliders(f.ores.map((o) => ({ kind: 'circle' as const, x: o.x, z: o.z, r: 0.6 }))), [f])
  return (
    <>
      <instancedMesh ref={ores} args={[ORE_GEO, oreMat, f.ores.length]} castShadow receiveShadow />
      <instancedMesh ref={spots} args={[SPOT_GEO, SPOT_MAT, Math.max(1, f.spots.length)]} castShadow />
      <Herbs herbs={f.herbs} />
      <Windmill x={f.landmark.x} y={heightAt(f.landmark.x, f.landmark.z)} z={f.landmark.z} roof={cityOf(f.city).palette.roof} />
    </>
  )
}

export function WorldFields() {
  const stone = usePbr('rocky_terrain_02', 1)
  // quặng: texture đá, nhuộm màu khoáng theo từng mỏ (instanceColor)
  const oreMat = useMemo(() => new THREE.MeshStandardMaterial({ map: stone.diff, normalMap: stone.nor, roughness: 0.6, metalness: 0.25 }), [stone])
  useEffect(() => () => oreMat.dispose(), [oreMat])
  const [near, setNear] = useState<CityId[]>([])
  const acc = useRef(1)
  useFrame((_, dt) => {
    acc.current += dt
    if (acc.current < 0.5) return
    acc.current = 0
    const ids = nearFields().map((f) => f.city)
    setNear((cur) => (cur.length === ids.length && cur.every((c, i) => c === ids[i]) ? cur : ids))
  })
  return (
    <>
      {near.map((id) => (
        <Field key={id} f={CITY_FIELDS[id]} oreMat={oreMat} />
      ))}
    </>
  )
}
