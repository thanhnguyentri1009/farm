import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { addColliders, type Collider } from '../../../shared/engine/colliders'
import { IS_MOBILE } from '../../../shared/engine/config'
import type { GuildMat } from '../../../shared/guild/kit'
import { useGuildMaterials } from '../../../shared/guild/materials'
import { gateFrames, type GateFrame } from '../../data/cityFields'
import { cityOf } from '../../data/cities'
import { CITY_SITES, siteOf } from '../../data/world'
import { player } from '../../entities/playerState'
import type { CityId } from '../../systems/state'
import { DOOR, DOOR_BLOCK, WALL_Z, buildCityRing, doorLeafGeometry, wallSideColliders } from '../outerWall'
import { gateSignTex } from '../townSigns'
import { gateLock } from './fieldQuery'

/*
 * Tường thành thật trên thế giới lớn: dùng lại mặt tường + cổng vòm + nóc nhà của ngoại ô cũ, ghép 4 mặt quanh mỗi
 * thành. Cánh cổng tách riêng (InstancedMesh, 8 cánh / thành) tự mở khi người chơi lại gần và đủ hạng guild.
 * Chỉ thành trong RANGE mới gắn vào scene; geometry dựng một lần mỗi thành rồi giữ lại.
 */

const RANGE = IS_MOBILE ? 260 : 340
const OPEN_R = 12
const WALL_CAST: Partial<Record<GuildMat, boolean>> = { stone: true, roof: true, rock: true, plaster: !IS_MOBILE }
const SIGN_GEO = new THREE.PlaneGeometry(3.6, 0.9).rotateY(Math.PI)
const LEAF = { left: doorLeafGeometry(-1), right: doorLeafGeometry(1) }

const ringCache = new Map<CityId, Partial<Record<GuildMat, THREE.BufferGeometry>>>()
function ringOf(id: CityId) {
  let g = ringCache.get(id)
  if (!g) {
    const s = siteOf(id)
    const c = cityOf(id)
    g = buildCityRing(
      c.palette,
      gateFrames(id).map((f) => ({ ox: f.ox - s.x, oz: f.oz - s.z, rot: f.rot })),
    )
    ringCache.set(id, g)
  }
  return g
}

/** Collider cục bộ của mặt tường → toạ độ thế giới (cùng phép quay rotation-y của three) */
function toWorld(c: Collider, f: GateFrame): Collider {
  const cs = Math.cos(f.rot)
  const sn = Math.sin(f.rot)
  const x = f.ox + c.x * cs + c.z * sn
  const z = f.oz - c.x * sn + c.z * cs
  return c.kind === 'box' ? { ...c, x, z, rotY: c.rotY + f.rot } : { ...c, x, z }
}

const M = new THREE.Matrix4()
const H = new THREE.Matrix4()
const R = new THREE.Matrix4()

function CityRing({ id }: { id: CityId }) {
  const mats = useGuildMaterials()
  const site = siteOf(id)
  const geos = ringOf(id)
  const frames = useMemo(() => gateFrames(id), [id])
  const sign = useMemo(() => new THREE.MeshStandardMaterial({ map: gateSignTex(cityOf(id).name), roughness: 0.8 }), [id])
  useEffect(() => () => sign.dispose(), [sign])
  useEffect(() => addColliders(frames.flatMap((f) => wallSideColliders().map((c) => toWorld(c, f)))), [frames])
  const left = useRef<THREE.InstancedMesh>(null)
  const right = useRef<THREE.InstancedMesh>(null)
  // độ mở 0..1 của từng cổng (-1 = chưa vẽ lần nào) và collider chắn khe khi cửa đóng
  const open = useRef(frames.map(() => -1))
  const blocks = useRef<((() => void) | null)[]>(frames.map(() => null))
  useEffect(() => () => blocks.current.forEach((off) => off?.()), [])
  useFrame((_, dt) => {
    const l = left.current
    const r = right.current
    if (!l || !r) return
    let dirty = false
    frames.forEach((f, i) => {
      const near = Math.hypot(player.x - f.door.x, player.z - f.door.z) < OPEN_R
      const shut = !near || !!gateLock(id)
      if (shut && !blocks.current[i]) blocks.current[i] = addColliders([toWorld(DOOR_BLOCK, f)])
      else if (!shut && blocks.current[i]) {
        blocks.current[i]!()
        blocks.current[i] = null
      }
      const target = shut ? 0 : 1
      const cur = open.current[i]
      if (cur === target) return
      const v = cur < 0 ? target : target > cur ? Math.min(1, cur + dt * 1.6) : Math.max(0, cur - dt * 1.6)
      open.current[i] = v
      // mở gần vuông góc, áp sát vách hầm cổng (quá 90° thì cánh lẹm vào vách)
      const a = v * Math.PI * 0.47
      // gốc mặt tường (toạ độ cục bộ của thành) → bản lề → xoay cánh vào trong thành (+z cục bộ)
      const side = M.makeRotationY(f.rot).setPosition(f.ox - site.x, 0, f.oz - site.z)
      l.setMatrixAt(i, H.makeTranslation(-DOOR.r, 0, DOOR.z).premultiply(side).multiply(R.makeRotationY(-a)))
      r.setMatrixAt(i, H.makeTranslation(DOOR.r, 0, DOOR.z).premultiply(side).multiply(R.makeRotationY(a)))
      dirty = true
    })
    if (dirty) {
      l.instanceMatrix.needsUpdate = true
      r.instanceMatrix.needsUpdate = true
      l.computeBoundingSphere()
      r.computeBoundingSphere()
    }
  })
  return (
    <group position={[site.x, site.y, site.z]}>
      {(Object.keys(geos) as GuildMat[]).map((key) => (
        <mesh key={key} geometry={geos[key]} material={mats[key]} castShadow={WALL_CAST[key] ?? false} receiveShadow />
      ))}
      <instancedMesh ref={left} args={[LEAF.left, mats.wood, frames.length]} castShadow />
      <instancedMesh ref={right} args={[LEAF.right, mats.wood, frames.length]} castShadow />
      {frames.map((f) => (
        <group key={f.side} position={[f.ox - site.x, 0, f.oz - site.z]} rotation-y={f.rot}>
          <mesh geometry={SIGN_GEO} material={sign} position={[0, 5.55, WALL_Z - 0.86]} />
        </group>
      ))}
    </group>
  )
}

export function CityWalls() {
  const [near, setNear] = useState<CityId[]>([])
  const acc = useRef(1)
  useFrame((_, dt) => {
    acc.current += dt
    if (acc.current < 0.5) return
    acc.current = 0
    const ids = CITY_SITES.filter((c) => Math.hypot(c.x - player.x, c.z - player.z) < RANGE).map((c) => c.id)
    setNear((cur) => (cur.length === ids.length && cur.every((c, i) => c === ids[i]) ? cur : ids))
  })
  return (
    <>
      {near.map((id) => (
        <CityRing key={id} id={id} />
      ))}
    </>
  )
}
