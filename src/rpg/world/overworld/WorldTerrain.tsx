import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { usePbr } from '../../../shared/engine/usePbr'
import { IS_MOBILE } from '../../../shared/engine/config'
import { LOD_STEPS, TILE, stepTile, tileJob, tileKey, worldGroundMaterial, type TileJob } from './terrain'

/*
 * Vẽ nền thế giới theo ô TILE m quanh camera; ô gần chi tiết 2 m, xa 4 m / 8 m.
 * Ô chưa dựng xong mức mới thì vẫn vẽ mức cũ đang có; job dựng chạy trong ngân sách vài ms mỗi khung.
 * Geometry giữ trong cache (giới hạn số lượng, bỏ cái lâu không dùng).
 */

/** Vẽ ô có mép gần nhất trong bán kính này (sương mù che phần xa) */
const RANGE = IS_MOBILE ? 190 : 250
const LOD_DIST = [70, 160] as const
const BUDGET_MS = IS_MOBILE ? 3 : 4
const CACHE = 60
/** Phạm vi ô (cả vùng núi viền ngoài vùng đi được) */
const MIN_I = -8
const MAX_I = 7

type Shown = { tile: string; geo: THREE.BufferGeometry }

export function WorldTerrain() {
  const grass = usePbr('leafy_grass', 50)
  const dirt = usePbr('forest_ground_04', 12)
  const rock = usePbr('rocky_terrain_02', 1)
  const mat = useMemo(() => worldGroundMaterial({ grass: grass.diff, dirt: dirt.diff, rock: rock.diff }), [grass, dirt, rock])
  useEffect(() => () => mat.dispose(), [mat])

  const store = useMemo(() => ({ ready: new Map<string, { geo: THREE.BufferGeometry; used: number }>(), jobs: new Map<string, TileJob>(), frame: 0 }), [])
  useEffect(
    () => () => {
      for (const v of store.ready.values()) v.geo.dispose()
      store.ready.clear()
      store.jobs.clear()
    },
    [store],
  )
  const [shown, setShown] = useState<Shown[]>([])
  const shownRef = useRef(shown)

  useFrame(({ camera }) => {
    const f = ++store.frame
    const cx = camera.position.x
    const cz = camera.position.z
    const want: { ix: number; iz: number; step: number; d: number }[] = []
    const r = Math.ceil(RANGE / TILE) + 1
    const ci = Math.floor(cx / TILE)
    const cj = Math.floor(cz / TILE)
    for (let ix = Math.max(MIN_I, ci - r); ix <= Math.min(MAX_I, ci + r); ix++)
      for (let iz = Math.max(MIN_I, cj - r); iz <= Math.min(MAX_I, cj + r); iz++) {
        // khoảng cách từ camera tới mép ô gần nhất
        const dx = Math.max(ix * TILE - cx, 0, cx - (ix + 1) * TILE)
        const dz = Math.max(iz * TILE - cz, 0, cz - (iz + 1) * TILE)
        const d = Math.hypot(dx, dz)
        if (d > RANGE) continue
        const step = d < LOD_DIST[0] ? LOD_STEPS[0] : d < LOD_DIST[1] ? LOD_STEPS[1] : LOD_STEPS[2]
        want.push({ ix, iz, step, d })
      }
    want.sort((a, b) => a.d - b.d)

    // chạy job theo thứ tự gần trước; khung đầu (chưa có gì) dựng hết luôn để không lộ lỗ dưới chân
    const first = shownRef.current.length === 0
    const t0 = performance.now()
    for (const w of want) {
      const key = tileKey(w.ix, w.iz, w.step)
      if (store.ready.has(key)) continue
      let job = store.jobs.get(key)
      if (!job) store.jobs.set(key, (job = tileJob(w.ix, w.iz, w.step)))
      const left = first ? 1e9 : BUDGET_MS - (performance.now() - t0)
      if (left <= 0) break
      if (stepTile(job, left)) {
        store.ready.set(key, { geo: job.geo!, used: f })
        store.jobs.delete(key)
      }
    }
    // job của ô không còn cần (đi xa) thì bỏ
    if (store.jobs.size > 8) for (const k of store.jobs.keys()) if (!want.some((w) => tileKey(w.ix, w.iz, w.step) === k)) store.jobs.delete(k)

    // ô hiển thị: mức mong muốn nếu có, không thì mức khác đang sẵn
    const next: Shown[] = []
    for (const w of want) {
      const tile = `${w.ix},${w.iz}`
      let hit = store.ready.get(tileKey(w.ix, w.iz, w.step))
      if (!hit) for (const s of LOD_STEPS) if ((hit = store.ready.get(tileKey(w.ix, w.iz, s)))) break
      if (!hit) continue
      hit.used = f
      next.push({ tile, geo: hit.geo })
    }
    // giới hạn cache: bỏ geometry lâu không dùng (không phải cái đang hiện)
    if (store.ready.size > CACHE) {
      const old = [...store.ready.entries()].filter(([, v]) => v.used < f).sort((a, b) => a[1].used - b[1].used)
      for (const [k, v] of old.slice(0, store.ready.size - CACHE)) {
        v.geo.dispose()
        store.ready.delete(k)
      }
    }
    // so theo tên ô (thứ tự theo khoảng cách đổi liên tục khi đi)
    next.sort((a, b) => (a.tile < b.tile ? -1 : 1))
    const cur = shownRef.current
    if (next.length === cur.length && next.every((s, i) => s.geo === cur[i].geo)) return
    shownRef.current = next
    setShown(next)
  })

  return (
    <>
      {shown.map((s) => (
        <mesh key={s.tile} geometry={s.geo} material={mat} receiveShadow />
      ))}
    </>
  )
}
