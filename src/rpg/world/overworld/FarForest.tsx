import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { TreeTemplate } from '../../../shared/engine/ezTree'
import { IS_MOBILE } from '../../../shared/engine/config'
import { CELL, cellData, type TreeKind } from './cells'
import { bakeTreeAtlas, farTreeGeometry, farTreeMaterial, treeAtlas, treesReady } from './farTrees'

const KINDS: TreeKind[] = ['pine', 'oak', 'aspen']
/** Xa hơn mức này thì sương đã che hết */
const RANGE = IS_MOBILE ? 130 : 175
const CAP = IS_MOBILE ? 1600 : 3600
/** Thời gian mỗi khung (ms) để sinh dữ liệu ô mới */
const BUDGET = IS_MOBILE ? 1 : 1.5
const M = new THREE.Matrix4()
const Q = new THREE.Quaternion()
const UP = new THREE.Vector3(0, 1, 0)
const P = new THREE.Vector3()
const S = new THREE.Vector3()

type Far = { x: number; y: number; z: number; h: number; rot: number; tile: number }

/** Cây ở các ô ngoài `active` (ô đang vẽ cây thật), đúng vị trí thật nên lại gần thì cây thật thế chỗ */
export function FarForest({ active, templates }: { active: ReadonlySet<string>; templates: Record<TreeKind, TreeTemplate> }) {
  const kit = useMemo(() => {
    const atlas = treeAtlas(KINDS.length)
    return { atlas, geo: farTreeGeometry(CAP), mat: farTreeMaterial(atlas.texture, KINDS.length) }
  }, [])
  const baked = useRef(false)
  useEffect(() => () => {
    kit.atlas.dispose()
    kit.geo.dispose()
    kit.mat.dispose()
  }, [kit])
  const mesh = useRef<THREE.InstancedMesh>(null)
  const st = useRef({ cells: new Map<string, Far[]>(), todo: [] as string[], at: '', active, dirty: true })

  useFrame(({ gl, camera }) => {
    const m = mesh.current
    if (!m) return
    if (!baked.current) {
      const list = KINDS.map((k) => templates[k])
      if (!treesReady(list)) return
      bakeTreeAtlas(gl, kit.atlas, list)
      baked.current = true
    }
    const s = st.current
    const ci = Math.floor(camera.position.x / CELL)
    const cj = Math.floor(camera.position.z / CELL)
    const at = `${ci},${cj}`
    if (at !== s.at) {
      s.at = at
      const n = Math.ceil(RANGE / CELL)
      const want = new Set<string>()
      const order: [string, number][] = []
      for (let i = -n; i <= n; i++)
        for (let j = -n; j <= n; j++) {
          const d = Math.hypot(i, j) * CELL
          if (d > RANGE) continue
          const key = `${ci + i},${cj + j}`
          want.add(key)
          if (!s.cells.has(key)) order.push([key, d])
        }
      for (const k of s.cells.keys()) if (!want.has(k)) s.cells.delete(k)
      s.todo = order.sort((a, b) => b[1] - a[1]).map(([k]) => k)
      s.dirty = true
    }
    if (s.active !== active) {
      s.active = active
      s.dirty = true
    }
    if (s.todo.length) {
      const until = performance.now() + BUDGET
      while (s.todo.length && performance.now() < until) {
        const key = s.todo.pop()!
        const [ix, iz] = key.split(',').map(Number)
        const out: Far[] = []
        for (const [part, plants] of cellData(ix, iz).parts) {
          const tile = KINDS.indexOf(part.split(':')[0] as TreeKind)
          if (tile >= 0) for (const p of plants) out.push({ x: p.x, y: p.y, z: p.z, h: p.h * p.sy, rot: p.rot, tile })
        }
        s.cells.set(key, out)
      }
      // chờ sinh xong cả loạt mới dựng lại (đỡ gửi lại bộ đệm mỗi khung)
      if (s.todo.length) return
      s.dirty = true
    }
    if (!s.dirty) return
    s.dirty = false
    const tile = m.geometry.getAttribute('aTile') as THREE.InstancedBufferAttribute
    let n = 0
    for (const [key, list] of s.cells) {
      if (active.has(key)) continue
      for (const t of list) {
        if (n >= CAP) break
        Q.setFromAxisAngle(UP, t.rot)
        m.setMatrixAt(n, M.compose(P.set(t.x, t.y - 0.15, t.z), Q, S.set(t.h, t.h, t.h)))
        tile.array[n++] = t.tile
      }
    }
    m.count = n
    m.instanceMatrix.needsUpdate = true
    tile.needsUpdate = true
  })
  return <instancedMesh ref={mesh} args={[kit.geo, kit.mat, CAP]} frustumCulled={false} />
}
