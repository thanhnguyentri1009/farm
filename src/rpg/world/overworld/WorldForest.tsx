import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { addColliders } from '../../../shared/engine/colliders'
import { IS_MOBILE } from '../../../shared/engine/config'
import { cachedTreeTemplate, tickWind, type TreeTemplate } from '../../../shared/engine/ezTree'
import { usePbr } from '../../../shared/engine/usePbr'
import { rockGeometry, undergrowthKit } from '../forestParts'
import { CELL, cellData, type CellData, type Plant, type TreeKind } from './cells'
import { useActiveCells } from './useActiveCells'

/*
 * Cây cối của thế giới lớn: chỉ các ô 32 m quanh camera (useActiveCells) được sinh và vẽ.
 * Mỗi loại cây / mức chi tiết là MỘT InstancedMesh chung cho mọi ô đang sống (số draw call không tăng theo số ô);
 * ma trận dựng lại khi tập ô đổi hoặc camera đi xa > REBUILD m (để đổi mức chi tiết gần / xa).
 * Va chạm của ô gắn khi ô vào, gỡ khi ô ra.
 */

const LOAD = IS_MOBILE ? 40 : 58
const OPTS = { cell: CELL, load: LOAD, unload: LOAD + 14, ahead: IS_MOBILE ? 16 : 24, around: CELL * 1.3, min: -25, max: 24 }
/** Ô có tâm gần camera hơn mức này dùng mẫu cây chi tiết */
const NEAR = IS_MOBILE ? 30 : 40
const REBUILD = 6
const NEAR_DETAIL = IS_MOBILE ? 0.2 : 0.3
const FAR_DETAIL = IS_MOBILE ? 0.12 : 0.16
const SHADOW = !IS_MOBILE

const PRESET: Record<TreeKind | 'bush', { preset: string; seed: number }> = {
  pine: { preset: 'Pine Medium', seed: 21 },
  oak: { preset: 'Oak Medium', seed: 7 },
  aspen: { preset: 'Aspen Medium', seed: 33 },
  bush: { preset: 'Bush 2', seed: 5 },
}
type Lod = 'near' | 'far'
type Slot = `${TreeKind}:${Lod}` | 'bush:near'
const SLOTS: Slot[] = ['pine:near', 'pine:far', 'oak:near', 'oak:far', 'aspen:near', 'aspen:far', 'bush:near']
/** Sức chứa mỗi InstancedMesh (đủ cho vùng rừng dày nhất trong bán kính tải) */
const CAP: Record<Slot, number> = { 'pine:near': 900, 'pine:far': 1800, 'oak:near': 400, 'oak:far': 800, 'aspen:near': 700, 'aspen:far': 1400, 'bush:near': 700 }

/** Màu lá theo vùng (thứ tự BIOMES): núi / đầm lầy tối, núi lửa xám úa */
const LEAF_TINT = ['#ffffff', '#e6efd8', '#b8c4b0', '#a8b49a', '#9c8f80'].map((c) => new THREE.Color(c))

function template(slot: Slot): TreeTemplate {
  const [kind, lod] = slot.split(':') as [TreeKind | 'bush', Lod]
  const p = PRESET[kind]
  return cachedTreeTemplate(p.preset, p.seed, kind === 'bush' ? 0.3 : lod === 'near' ? NEAR_DETAIL : FAR_DETAIL)
}

const Q = new THREE.Quaternion()
const UP = new THREE.Vector3(0, 1, 0)
const M = new THREE.Matrix4()
const P = new THREE.Vector3()
const S = new THREE.Vector3()

function fill(mesh: THREE.InstancedMesh | null, list: Plant[], height: number, cap: number, tint: boolean) {
  if (!mesh) return
  const n = Math.min(cap, list.length)
  for (let i = 0; i < n; i++) {
    const t = list[i]
    const k = t.h / height
    Q.setFromAxisAngle(UP, t.rot)
    mesh.setMatrixAt(i, M.compose(P.set(t.x, t.y - 0.08, t.z), Q, S.set(k, k * t.sy, k)))
    if (tint) mesh.setColorAt(i, LEAF_TINT[t.tint])
  }
  mesh.count = n
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  mesh.computeBoundingSphere()
}

const ROCK_GEO = rockGeometry(5)

export function WorldForest() {
  const active = useActiveCells(OPTS)
  const tpl = useMemo(() => Object.fromEntries(SLOTS.map((s) => [s, template(s)])) as Record<Slot, TreeTemplate>, [])
  const kit = useMemo(() => undergrowthKit(), [])
  const stone = usePbr('rocky_terrain_02', 1)
  const rockMat = useMemo(() => new THREE.MeshStandardMaterial({ map: stone.diff, color: '#c9c2b6', roughness: 0.95 }), [stone])
  useEffect(() => () => rockMat.dispose(), [rockMat])

  const branches = useRef<Partial<Record<Slot, THREE.InstancedMesh | null>>>({})
  const leaves = useRef<Partial<Record<Slot, THREE.InstancedMesh | null>>>({})
  const rocks = useRef<THREE.InstancedMesh>(null)
  const ferns = useRef<THREE.InstancedMesh>(null)
  const grass = useRef<THREE.InstancedMesh>(null)
  const st = useMemo(() => ({ x: Infinity, z: Infinity, dirty: true, cells: [] as CellData[] }), [])

  // ô vào / ra: sinh dữ liệu ô (cache), gắn / gỡ va chạm
  const offs = useMemo(() => new Map<string, () => void>(), [])
  useLayoutEffect(() => {
    const cells: CellData[] = []
    for (const key of active) {
      const [ix, iz] = key.split(',').map(Number)
      const c = cellData(ix, iz)
      cells.push(c)
      if (!offs.has(key)) offs.set(key, addColliders(c.colliders))
    }
    for (const [key, off] of offs)
      if (!active.has(key)) {
        off()
        offs.delete(key)
      }
    st.cells = cells
    st.dirty = true
  }, [active, offs, st])
  useEffect(
    () => () => {
      for (const off of offs.values()) off()
      offs.clear()
    },
    [offs],
  )

  useFrame(({ clock, camera }) => {
    tickWind(clock.elapsedTime)
    const cx = camera.position.x
    const cz = camera.position.z
    if (!st.dirty && Math.hypot(cx - st.x, cz - st.z) < REBUILD) return
    st.dirty = false
    st.x = cx
    st.z = cz
    const lists = Object.fromEntries(SLOTS.map((s) => [s, [] as Plant[]])) as Record<Slot, Plant[]>
    const rockList: Plant[] = []
    const fernList: Plant[] = []
    const grassList: Plant[] = []
    for (const c of st.cells) {
      const near = Math.hypot((c.ix + 0.5) * CELL - cx, (c.iz + 0.5) * CELL - cz) < NEAR
      for (const [key, plants] of c.parts) {
        const kind = key.split(':')[0]
        if (kind === 'bush' && !near) continue
        const slot = `${kind}:${kind === 'bush' || near ? 'near' : 'far'}` as Slot
        for (const p of plants) lists[slot].push(p)
      }
      for (const r of c.rocks) rockList.push({ x: r.x, y: r.y + 0.08, z: r.z, h: r.s, rot: r.r, sy: 1, tint: 0 })
      // tầng thấp chỉ ở ô gần (nhỏ, xa không thấy)
      if (near) {
        for (const f of c.ferns) fernList.push(f)
        for (const g of c.grass) grassList.push(g)
      }
    }
    for (const s of SLOTS) {
      fill(branches.current[s] ?? null, lists[s], tpl[s].height, CAP[s], false)
      fill(leaves.current[s] ?? null, lists[s], tpl[s].height, CAP[s], true)
    }
    fill(rocks.current, rockList, 1, 1200, false)
    fill(ferns.current, fernList, 1, 2500, false)
    fill(grass.current, grassList, 1, 2500, false)
  })

  return (
    <>
      {SLOTS.map((s) => {
        const shadow = SHADOW && !s.startsWith('bush')
        return (
          <group key={s}>
            <instancedMesh ref={(m) => void (branches.current[s] = m)} args={[tpl[s].branches.geometry, tpl[s].branches.material, CAP[s]]} castShadow={shadow} receiveShadow />
            <instancedMesh ref={(m) => void (leaves.current[s] = m)} args={[tpl[s].leaves.geometry, tpl[s].leaves.material, CAP[s]]} castShadow={shadow} receiveShadow />
          </group>
        )
      })}
      <instancedMesh ref={rocks} args={[ROCK_GEO, rockMat, 1200]} castShadow receiveShadow />
      {/* sát đất, nhỏ: không đổ bóng */}
      <instancedMesh ref={ferns} args={[kit.fern.geometry, kit.fern.material, 2500]} receiveShadow />
      <instancedMesh ref={grass} args={[kit.grass.geometry, kit.grass.material, 2500]} receiveShadow />
    </>
  )
}
