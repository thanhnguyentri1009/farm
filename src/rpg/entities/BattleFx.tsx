import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { MONSTERS } from '../data/monsters'
import { RARITY } from '../data/items'
import { battle } from './battle'
import { SkillFxView } from './SkillFxView'
import type { SceneRuntime } from '../world/runtime'

/*
 * Đạn, vùng báo đòn, cột sáng đồ rơi: mỗi loại một InstancedMesh (1 draw call), không đổ bóng.
 * Số sát thương và thanh máu quái: lớp HTML phủ trên canvas, chiếu toạ độ mỗi khung (pool cố định).
 */

const SHOT_GEO = new THREE.SphereGeometry(0.13, 8, 6)
const SHOT_MAT = new THREE.MeshBasicMaterial({ toneMapped: false })
const SHOT_COLORS = ['#ffffff', '#e8d8a8', '#8fd0ff', '#b86bff', '#ff8a2e'].map((c) => new THREE.Color(c))
const DISC_GEO = new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2)
const LINE_GEO = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
const MARK_MAT = new THREE.MeshBasicMaterial({ color: '#ff3b2e', transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false })
const POISON_MAT = new THREE.MeshBasicMaterial({ color: '#7bd13a', transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false })
const PILLAR_GEO = new THREE.CylinderGeometry(0.12, 0.12, 3, 8, 1, true).translate(0, 1.5, 0)
const PILLAR_MAT = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
const GOLD = new THREE.Color('#ffd34d')

export function BattleFx({ floorAt }: { floorAt: SceneRuntime['floorAt'] }) {
  const shots = useRef<THREE.InstancedMesh>(null)
  const discs = useRef<THREE.InstancedMesh>(null)
  const poison = useRef<THREE.InstancedMesh>(null)
  const lines = useRef<THREE.InstancedMesh>(null)
  const pillars = useRef<THREE.InstancedMesh>(null)
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), c: new THREE.Color() }), [])

  useFrame(({ clock }) => {
    const { m, q, p, s, up, c } = tmp
    const sh = shots.current
    if (sh) {
      let n = 0
      for (const b of battle.shots) {
        if (!b.alive) continue
        p.set(b.x, floorAt(b.x, b.z, 0) + b.y, b.z)
        s.setScalar(b.kind === 4 ? 2 : 1)
        m.compose(p, q.identity(), s)
        sh.setMatrixAt(n, m)
        sh.setColorAt(n, SHOT_COLORS[b.kind] ?? SHOT_COLORS[0])
        n++
      }
      sh.count = n
      sh.instanceMatrix.needsUpdate = true
      if (sh.instanceColor) sh.instanceColor.needsUpdate = true
    }
    let nd = 0
    let np = 0
    let nl = 0
    for (const k of battle.marks) {
      if (!k.alive) continue
      // vùng báo đòn lớn dần tới kích thước thật khi sắp đánh
      const u = Math.min(1, k.t / Math.max(0.05, k.dur))
      const y = floorAt(k.x, k.z, 0) + 0.05
      if (k.line) {
        p.set(k.x, y, k.z)
        q.setFromAxisAngle(up, k.angle)
        s.set(k.r * 2, 1, k.line * (0.3 + 0.7 * u))
        m.compose(p, q, s)
        lines.current?.setMatrixAt(nl++, m)
      } else {
        p.set(k.x, y, k.z)
        const r = k.hurt ? k.r : k.r * (0.35 + 0.65 * u)
        s.set(r, 1, r)
        m.compose(p, q.identity(), s)
        if (k.hurt) poison.current?.setMatrixAt(np++, m)
        else discs.current?.setMatrixAt(nd++, m)
      }
    }
    for (const [mesh, n] of [[discs.current, nd], [poison.current, np], [lines.current, nl]] as const) {
      if (!mesh) continue
      mesh.count = n
      mesh.instanceMatrix.needsUpdate = true
    }
    const pl = pillars.current
    if (pl) {
      let n = 0
      const pulse = 0.85 + Math.sin(clock.elapsedTime * 4) * 0.15
      for (const d of battle.pickups) {
        if (!d.alive) continue
        p.set(d.x, floorAt(d.x, d.z, 0), d.z)
        s.set(1, pulse, 1)
        m.compose(p, q.identity(), s)
        pl.setMatrixAt(n, m)
        if (d.drop.kind === 'gold') c.copy(GOLD)
        else c.set(RARITY[d.drop.item.rarity ?? 'common'].color)
        pl.setColorAt(n, c)
        n++
      }
      pl.count = n
      pl.instanceMatrix.needsUpdate = true
      if (pl.instanceColor) pl.instanceColor.needsUpdate = true
    }
  })

  return (
    <>
      <instancedMesh ref={shots} args={[SHOT_GEO, SHOT_MAT, battle.shots.length]} frustumCulled={false} />
      <instancedMesh ref={discs} args={[DISC_GEO, MARK_MAT, battle.marks.length]} frustumCulled={false} renderOrder={1} />
      <instancedMesh ref={poison} args={[DISC_GEO, POISON_MAT, battle.marks.length]} frustumCulled={false} renderOrder={1} />
      <instancedMesh ref={lines} args={[LINE_GEO, MARK_MAT, battle.marks.length]} frustumCulled={false} renderOrder={1} />
      <instancedMesh ref={pillars} args={[PILLAR_GEO, PILLAR_MAT, battle.pickups.length]} frustumCulled={false} />
      <SkillFxView />
    </>
  )
}

const N_BARS = 12
const BAR_RANGE = 22

/** Số sát thương bay lên + thanh máu quái gần (DOM, cập nhật trực tiếp, không qua React) */
export function WorldLabels({ floorAt }: { floorAt: SceneRuntime['floorAt'] }) {
  const v = useMemo(() => new THREE.Vector3(), [])
  const pt = useMemo(() => ({ x: 0, y: 0 }), [])
  const layer = useMemo(() => {
    const root = document.createElement('div')
    root.className = 'rpg-labels'
    const nums = battle.nums.map(() => root.appendChild(document.createElement('span')))
    const bars = Array.from({ length: N_BARS }, () => {
      const b = root.appendChild(document.createElement('div'))
      b.className = 'rpg-mobbar'
      b.appendChild(document.createElement('i'))
      return b
    })
    return { root, nums, bars }
  }, [])
  useEffect(() => {
    document.body.appendChild(layer.root)
    return () => layer.root.remove()
  }, [layer])

  useFrame(({ camera, size }, dt) => {
    // chiếu toạ độ thế giới ra màn hình vào `pt`; false nếu nằm sau camera
    const project = (x: number, y: number, z: number) => {
      v.set(x, y, z).project(camera)
      pt.x = (v.x * 0.5 + 0.5) * size.width
      pt.y = (-v.y * 0.5 + 0.5) * size.height
      return v.z < 1
    }
    for (let i = 0; i < battle.nums.length; i++) {
      const n = battle.nums[i]
      const el = layer.nums[i]
      if (!n.alive) {
        if (el.style.display !== 'none') el.style.display = 'none'
        continue
      }
      n.t += dt
      if (n.t > 0.9) n.alive = false
      if (!project(n.x, floorAt(n.x, n.z, 0) + n.y + n.t * 1.2, n.z)) continue
      if (el.textContent !== n.text) el.textContent = n.text
      el.style.display = 'block'
      el.style.color = n.color
      el.className = n.big ? 'big' : ''
      el.style.opacity = String(1 - Math.max(0, n.t - 0.5) / 0.4)
      el.style.transform = `translate(${pt.x}px, ${pt.y}px) translate(-50%, -50%)`
    }
    let k = 0
    for (const m of battle.mobs) {
      if (k >= N_BARS) break
      if (m.state === 'dead' || m.hp >= m.max || MONSTERS[m.id].boss) continue
      if (Math.hypot(m.x - camera.position.x, m.z - camera.position.z) > BAR_RANGE) continue
      if (!project(m.x, floorAt(m.x, m.z, 0) + m.y + 1.4 * MONSTERS[m.id].size * (m.elite ? 1.25 : 1), m.z)) continue
      const b = layer.bars[k++]
      b.style.display = 'block'
      b.style.transform = `translate(${pt.x}px, ${pt.y}px) translate(-50%, -50%)`
      ;(b.firstChild as HTMLElement).style.width = `${Math.max(0, (m.hp / m.max) * 100)}%`
    }
    for (; k < N_BARS; k++) if (layer.bars[k].style.display !== 'none') layer.bars[k].style.display = 'none'
  })
  return null
}
