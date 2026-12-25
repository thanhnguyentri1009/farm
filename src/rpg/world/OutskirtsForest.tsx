import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { IS_MOBILE } from '../../shared/engine/config'
import { cachedTreeTemplate, tickWind, type TreeTemplate } from '../../shared/engine/ezTree'
import { mulberry32 } from '../../shared/engine/random'
import type { Outskirts, TreeKind } from '../data/outskirts'
import { undergrowth, type Undergrowth } from './forestParts'

/*
 * Rừng ngoại ô: cây ez-tree thật (thông / sồi / dương) + bụi cây + khúc gỗ đổ + dương xỉ, cỏ cao.
 * Chỉ sinh vùng camera đang nhìn: rừng chia ô CELL m, ô nào gần "điểm nhìn" (trước camera LOOK_AHEAD m)
 * mới được gắn vào scene và dựng ma trận; ô bị bỏ lại xa thì gỡ ra. Mẫu cây ez-tree cũng chỉ sinh
 * khi lần đầu có ô cần tới (rồi giữ trong cache). Sương mù ngoại ô che chỗ rừng mọc ra / biến mất.
 */

const CELL = 24
/** Gắn ô khi tâm ô trong bán kính này quanh điểm nhìn; gỡ khi ra xa hơn UNLOAD (chênh lệch để lia camera không nhấp nháy) */
const LOAD = IS_MOBILE ? 30 : 40
const UNLOAD = LOAD + 12
const LOOK_AHEAD = IS_MOBILE ? 16 : 22
/** Ô sát camera luôn gắn (quay camera tại chỗ không làm rừng quanh mình biến mất) */
const AROUND = CELL * 1.3
const NEAR_DETAIL = IS_MOBILE ? 0.2 : 0.3
const FAR_DETAIL = IS_MOBILE ? 0.14 : 0.18
const UNDERGROWTH = IS_MOBILE ? 1400 : 3200
const TREE_SHADOW = !IS_MOBILE

const PRESET: Record<TreeKind | 'bush', { preset: string; seed: number }> = {
  pine: { preset: 'Pine Medium', seed: 21 },
  oak: { preset: 'Oak Medium', seed: 7 },
  aspen: { preset: 'Aspen Medium', seed: 33 },
  bush: { preset: 'Bush 2', seed: 5 },
}
type PartKey = `${TreeKind | 'bush'}:${'near' | 'far'}`

function template(key: PartKey): TreeTemplate {
  const [kind, lod] = key.split(':') as [TreeKind | 'bush', 'near' | 'far']
  const p = PRESET[kind]
  return cachedTreeTemplate(p.preset, p.seed, kind === 'bush' ? 0.3 : lod === 'near' ? NEAR_DETAIL : FAR_DETAIL)
}

/** Một cây trong ô: chỉ số liệu thô (rẻ); ma trận dựng khi ô được gắn */
type Plant = { x: number; z: number; h: number; rot: number; sy: number }
type Chunk = { id: string; cx: number; cz: number; parts: [PartKey, Plant[]][] }

/** Chia cây + bụi vào ô lưới (không sinh mẫu cây, không dựng ma trận) */
function buildChunks(l: Outskirts): Chunk[] {
  const map = new Map<string, { cx: number; cz: number; parts: Map<PartKey, Plant[]> }>()
  const rand = mulberry32(l.zone * 31 + 7)
  const add = (key: PartKey, x: number, z: number, h: number) => {
    const ix = Math.floor(x / CELL)
    const iz = Math.floor(z / CELL)
    const id = `${ix},${iz}`
    let c = map.get(id)
    if (!c) map.set(id, (c = { cx: (ix + 0.5) * CELL, cz: (iz + 0.5) * CELL, parts: new Map() }))
    let list = c.parts.get(key)
    if (!list) c.parts.set(key, (list = []))
    list.push({ x, z, h, rot: rand() * Math.PI * 2, sy: 0.92 + rand() * 0.16 })
  }
  for (const t of l.trees) add(`${t.kind}:${t.far ? 'far' : 'near'}`, t.x, t.z, t.h)
  for (const b of l.bushes) add('bush:near', b.x, b.z, 1.3 * b.s)
  return [...map].map(([id, c]) => ({ id, cx: c.cx, cz: c.cz, parts: [...c.parts] }))
}

const Q = new THREE.Quaternion()
const UP = new THREE.Vector3(0, 1, 0)

function Part({ part, plants, height, shadow }: { part: TreeTemplate['leaves']; plants: Plant[]; height: number; shadow: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current!
    const m = new THREE.Matrix4()
    const p = new THREE.Vector3()
    const s = new THREE.Vector3()
    plants.forEach((t, i) => {
      const k = t.h / height
      Q.setFromAxisAngle(UP, t.rot)
      mesh.setMatrixAt(i, m.compose(p.set(t.x, -0.08, t.z), Q, s.set(k, k * t.sy, k)))
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [plants, height])
  return <instancedMesh ref={ref} args={[part.geometry, part.material, plants.length]} castShadow={shadow} receiveShadow />
}

/** Một ô rừng: lúc gắn mới lấy mẫu cây (sinh nếu chưa có) và dựng ma trận */
const ChunkView = memo(function ChunkView({ chunk, leafFor }: { chunk: Chunk; leafFor: (m: THREE.Material) => THREE.Material }) {
  return (
    <>
      {chunk.parts.map(([key, plants]) => {
        const t = template(key)
        const shadow = TREE_SHADOW && !key.startsWith('bush')
        return (
          <group key={key}>
            <Part part={t.branches} plants={plants} height={t.height} shadow={shadow} />
            <Part part={{ geometry: t.leaves.geometry, material: leafFor(t.leaves.material) }} plants={plants} height={t.height} shadow={shadow} />
          </group>
        )
      })}
    </>
  )
})

function Cards({ u }: { u: Undergrowth }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current!
    u.matrices.forEach((m, i) => mesh.setMatrixAt(i, m))
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [u])
  // sát đất, nhỏ: không đổ bóng
  return <instancedMesh ref={ref} args={[u.geometry, u.material, u.matrices.length]} receiveShadow />
}

const LOG_GEO = new THREE.CylinderGeometry(0.3, 0.34, 1, 12, 1).rotateZ(Math.PI / 2)
const LOG_MAT = new THREE.MeshStandardMaterial({ color: '#6a5038', roughness: 0.95 })

/** Khúc gỗ đổ (ít, có va chạm nên luôn có mặt) */
function Logs({ l }: { l: Outskirts }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current!
    const m = new THREE.Matrix4()
    l.logs.forEach((g, i) => {
      Q.setFromAxisAngle(UP, g.r)
      mesh.setMatrixAt(i, m.compose(new THREE.Vector3(g.x, 0.24, g.z), Q, new THREE.Vector3(g.len, 1, 1)))
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [l])
  return <instancedMesh ref={ref} args={[LOG_GEO, LOG_MAT, l.logs.length]} castShadow receiveShadow />
}

/** Màu lá theo vùng: vùng núi / đầm lầy tối và ngả xám hơn */
const LEAF_TINT: Record<number, string> = { 3: '#b8c4b0', 4: '#a8b49a', 5: '#9c8f80' }

export function OutskirtsForest({ l }: { l: Outskirts }) {
  const chunks = useMemo(() => buildChunks(l), [l])
  const under = useMemo(() => undergrowth(l, UNDERGROWTH), [l])
  useLayoutEffect(
    () => () => {
      for (const u of [under.fern, under.grass]) {
        u.geometry.dispose()
        ;(u.material as THREE.MeshStandardMaterial).map?.dispose()
        u.material.dispose()
      }
    },
    [under],
  )
  // vật liệu lá nhuộm theo vùng (bản sao; giữ nguyên shader gió của bản gốc)
  const leafFor = useMemo(() => {
    const tint = LEAF_TINT[l.zone]
    const cache = new Map<THREE.Material, THREE.Material>()
    return (m: THREE.Material) => {
      if (!tint) return m
      let c = cache.get(m)
      if (!c) {
        const src = m as THREE.MeshStandardMaterial
        const copy = src.clone()
        copy.color.multiply(new THREE.Color(tint))
        copy.onBeforeCompile = src.onBeforeCompile
        cache.set(m, (c = copy))
      }
      return c
    }
  }, [l])

  // ô đang gắn: chỉ setState khi tập ô thật sự đổi (đi / lia camera sang vùng khác)
  const [active, setActive] = useState<ReadonlySet<string>>(() => new Set())
  const activeRef = useRef(active)
  const fwd = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ clock, camera }) => {
    tickWind(clock.elapsedTime)
    camera.getWorldDirection(fwd)
    const len = Math.hypot(fwd.x, fwd.z) || 1
    const px = camera.position.x + (fwd.x / len) * LOOK_AHEAD
    const pz = camera.position.z + (fwd.z / len) * LOOK_AHEAD
    const cur = activeRef.current
    let changed = false
    const want = (c: Chunk) => {
      if (Math.hypot(c.cx - camera.position.x, c.cz - camera.position.z) < AROUND) return true
      const d = Math.hypot(c.cx - px, c.cz - pz)
      return cur.has(c.id) ? d <= UNLOAD : d < LOAD
    }
    for (const c of chunks) {
      if (want(c) !== cur.has(c.id)) {
        changed = true
        break
      }
    }
    if (!changed) return
    const next = new Set<string>()
    for (const c of chunks) if (want(c)) next.add(c.id)
    activeRef.current = next
    setActive(next)
  })

  return (
    <>
      {chunks.map((c) => (active.has(c.id) ? <ChunkView key={c.id} chunk={c} leafFor={leafFor} /> : null))}
      <Logs l={l} />
      <Cards u={under.fern} />
      <Cards u={under.grass} />
    </>
  )
}
