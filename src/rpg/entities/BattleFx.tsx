import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { MONSTERS } from '../data/monsters'
import { RARITY, itemDef } from '../data/items'
import { CONE_ARC, battle } from './battle'
import { headHeight } from './creatures/heights'
import { sim } from './playerState'
import { useRpg } from '../systems/rpgStore'
import { SkillFxView } from './SkillFxView'
import { canvasTexture } from '../../shared/engine/meshUtils'
import type { SceneRuntime } from '../world/runtime'

/*
 * Đạn, vùng báo đòn, cột sáng đồ rơi: mỗi loại một InstancedMesh (1 draw call), không đổ bóng.
 * Số sát thương và thanh máu quái: lớp HTML phủ trên canvas, chiếu toạ độ mỗi khung (pool cố định).
 */

const SHOT_GEO = new THREE.SphereGeometry(0.13, 8, 6)
const SHOT_MAT = new THREE.MeshBasicMaterial({ toneMapped: false })
/** Tô một màu theo đỉnh, bỏ index để gộp được */
const paint = (g: THREE.BufferGeometry, hex: string) => {
  const c = new THREE.Color(hex)
  const n = g.getAttribute('position').count
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3))
  return g.toNonIndexed()
}
/** Mũi tên (đạn kind 1) dọc +Z: thân gỗ, đầu sắt, lông đuôi; màu theo đỉnh để gộp một mesh */
const ARROW_GEO = (() => {
  const shaft = paint(new THREE.CylinderGeometry(0.011, 0.011, 0.68, 5).rotateX(Math.PI / 2), '#a07a4a')
  const head = paint(new THREE.ConeGeometry(0.028, 0.09, 5).rotateX(Math.PI / 2).translate(0, 0, 0.38), '#c8ccd2')
  const f1 = paint(new THREE.PlaneGeometry(0.05, 0.12).rotateX(Math.PI / 2).translate(0, 0, -0.27), '#efe6d2')
  const f2 = paint(new THREE.PlaneGeometry(0.05, 0.12).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).translate(0, 0, -0.27), '#efe6d2')
  for (const g of [shaft, head, f1, f2]) g.deleteAttribute('uv')
  return mergeGeometries([shaft, head, f1, f2])!
})()
/** Dao ném (đạn kind 7) dọc +Z: lưỡi dẹt dính độc, chuôi tối */
const KNIFE_GEO = (() => {
  const blade = paint(new THREE.ConeGeometry(0.05, 0.3, 4).rotateX(Math.PI / 2).scale(1, 0.35, 1).translate(0, 0, 0.13), '#a9e07a')
  const grip = paint(new THREE.CylinderGeometry(0.018, 0.018, 0.14, 5).rotateX(Math.PI / 2).translate(0, 0, -0.09), '#2a2024')
  for (const g of [blade, grip]) g.deleteAttribute('uv')
  return mergeGeometries([blade, grip])!
})()
const ARROW_MAT = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
// 0 · 1 tên · 2 cầu phép · 3 đạn phép của quái · 4 cầu lửa (to) · 5 tia sáng thánh · 6 cầu linh hồn (sách phép) · 7 dao ném · 8 axit
const SHOT_COLORS = ['#ffffff', '#e8d8a8', '#8fd0ff', '#b86bff', '#ff8a2e', '#ffe27a', '#d9c2ff', '#a9e07a', '#c6e03a', '#a59c90'].map((c) => new THREE.Color(c))
const DISC_GEO = new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2)
/** Quạt CONE_ARC mở về +Z */
const CONE_GEO = new THREE.CircleGeometry(1, 28, -Math.PI / 2 - CONE_ARC / 2, CONE_ARC).rotateX(-Math.PI / 2)
const LINE_GEO = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
// màu dấu báo đòn theo instanceColor: đỏ thường, tím = không đỡ được
const MARK_MAT = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -200 })
const MARK_RED = new THREE.Color('#ff3b2e')
const MARK_UNBLOCK = new THREE.Color('#b04cff')
/** Biểu tượng khiên vỡ giữa dấu đòn không đỡ được (một InstancedMesh, nằm phẳng trên đất) */
const BROKEN_GEO = new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2)
const BROKEN_MAT = new THREE.MeshBasicMaterial({
  map: canvasTexture(128, 128, (g) => {
    g.translate(64, 64)
    const shield = () => {
      g.beginPath()
      g.moveTo(0, -48)
      g.quadraticCurveTo(40, -44, 42, -36)
      g.quadraticCurveTo(42, 20, 0, 52)
      g.quadraticCurveTo(-42, 20, -42, -36)
      g.quadraticCurveTo(-40, -44, 0, -48)
      g.closePath()
    }
    shield()
    g.fillStyle = '#f4ecff'
    g.fill()
    g.lineWidth = 7
    g.strokeStyle = '#3a1060'
    g.stroke()
    // vết nứt chéo qua khiên
    g.beginPath()
    g.moveTo(-6, -52)
    g.lineTo(8, -16)
    g.lineTo(-8, 6)
    g.lineTo(10, 30)
    g.lineTo(2, 56)
    g.lineWidth = 9
    g.strokeStyle = '#3a1060'
    g.stroke()
  }),
  transparent: true,
  depthWrite: false,
  toneMapped: false,
})
const POISON_MAT = new THREE.MeshBasicMaterial({ color: '#7bd13a', transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false })
const PILLAR_GEO = new THREE.CylinderGeometry(0.12, 0.12, 3, 8, 1, true).translate(0, 1.5, 0)
const PILLAR_MAT = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })

export function BattleFx({ floorAt }: { floorAt: SceneRuntime['floorAt'] }) {
  const shots = useRef<THREE.InstancedMesh>(null)
  const arrows = useRef<THREE.InstancedMesh>(null)
  const knives = useRef<THREE.InstancedMesh>(null)
  const discs = useRef<THREE.InstancedMesh>(null)
  const cones = useRef<THREE.InstancedMesh>(null)
  const poison = useRef<THREE.InstancedMesh>(null)
  const lines = useRef<THREE.InstancedMesh>(null)
  const pillars = useRef<THREE.InstancedMesh>(null)
  const broken = useRef<THREE.InstancedMesh>(null)
  // tạo sẵn bộ màu theo instance cho dấu báo đòn (tránh dựng lại shader khi dấu đầu tiên xuất hiện)
  useEffect(() => {
    for (const mesh of [discs.current, lines.current, cones.current]) mesh?.setColorAt(0, MARK_RED)
  }, [])
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), c: new THREE.Color() }), [])

  useFrame(({ clock }) => {
    const { m, q, p, s, up, c } = tmp
    const sh = shots.current
    const ar = arrows.current
    const kn = knives.current
    if (sh && ar && kn) {
      let n = 0
      let na = 0
      let nk = 0
      for (const b of battle.shots) {
        if (!b.alive) continue
        p.set(b.x, floorAt(b.x, b.z, 0) + b.y, b.z)
        if (b.kind === 1 || b.kind === 7) {
          // mũi tên, dao ném: xoay theo hướng bay
          q.setFromAxisAngle(up, Math.atan2(b.dx, b.dz))
          m.compose(p, q, s.setScalar(1))
          if (b.kind === 1) ar.setMatrixAt(na++, m)
          else kn.setMatrixAt(nk++, m)
          continue
        }
        s.setScalar(b.kind === 4 ? 2 : 1)
        m.compose(p, q.identity(), s)
        sh.setMatrixAt(n, m)
        sh.setColorAt(n, SHOT_COLORS[b.kind] ?? SHOT_COLORS[0])
        n++
      }
      sh.count = n
      ar.count = na
      ar.instanceMatrix.needsUpdate = true
      kn.count = nk
      kn.instanceMatrix.needsUpdate = true
      sh.instanceMatrix.needsUpdate = true
      if (sh.instanceColor) sh.instanceColor.needsUpdate = true
    }
    let nd = 0
    let np = 0
    let nl = 0
    let nc = 0
    let nb = 0
    for (const k of battle.marks) {
      if (!k.alive) continue
      // vùng báo đòn lớn dần tới kích thước thật khi sắp đánh
      const u = Math.min(1, k.t / Math.max(0.05, k.dur))
      const y = floorAt(k.x, k.z, 0) + 0.05
      if (k.line < 0) {
        m.compose(p.set(k.x, y, k.z), q.setFromAxisAngle(up, k.angle), s.setScalar(k.r * (0.35 + 0.65 * u)))
        cones.current?.setColorAt(nc, k.unblockable ? MARK_UNBLOCK : MARK_RED)
        cones.current?.setMatrixAt(nc++, m)
      } else if (k.line) {
        p.set(k.x, y, k.z)
        q.setFromAxisAngle(up, k.angle)
        s.set(k.r * 2, 1, k.line * (0.3 + 0.7 * u))
        m.compose(p, q, s)
        lines.current?.setColorAt(nl, k.unblockable ? MARK_UNBLOCK : MARK_RED)
        lines.current?.setMatrixAt(nl++, m)
      } else {
        p.set(k.x, y, k.z)
        const r = k.hurt ? k.r : k.r * (0.35 + 0.65 * u)
        s.set(r, 1, r)
        m.compose(p, q.identity(), s)
        if (k.hurt) poison.current?.setMatrixAt(np++, m)
        else {
          discs.current?.setColorAt(nd, k.unblockable ? MARK_UNBLOCK : MARK_RED)
          discs.current?.setMatrixAt(nd++, m)
        }
      }
      if (k.unblockable && !k.hurt) {
        p.set(k.x, y + 0.03, k.z)
        m.compose(p, q.setFromAxisAngle(up, k.line ? k.angle : 0), s.setScalar(1))
        broken.current?.setMatrixAt(nb++, m)
      }
    }
    for (const [mesh, n] of [[discs.current, nd], [poison.current, np], [lines.current, nl], [cones.current, nc], [broken.current, nb]] as const) {
      if (!mesh) continue
      mesh.count = n
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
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
        c.set(RARITY[d.drop.item.rarity ?? 'common'].color)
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
      <instancedMesh ref={arrows} args={[ARROW_GEO, ARROW_MAT, battle.shots.length]} frustumCulled={false} />
      <instancedMesh ref={knives} args={[KNIFE_GEO, ARROW_MAT, battle.shots.length]} frustumCulled={false} />
      <instancedMesh ref={discs} args={[DISC_GEO, MARK_MAT, battle.marks.length]} frustumCulled={false} renderOrder={1} />
      <instancedMesh ref={poison} args={[DISC_GEO, POISON_MAT, battle.marks.length]} frustumCulled={false} renderOrder={1} />
      <instancedMesh ref={cones} args={[CONE_GEO, MARK_MAT, 6]} frustumCulled={false} renderOrder={1} />
      <instancedMesh ref={lines} args={[LINE_GEO, MARK_MAT, battle.marks.length]} frustumCulled={false} renderOrder={1} />
      <instancedMesh ref={broken} args={[BROKEN_GEO, BROKEN_MAT, battle.marks.length]} frustumCulled={false} renderOrder={2} />
      <instancedMesh ref={pillars} args={[PILLAR_GEO, PILLAR_MAT, battle.pickups.length]} frustumCulled={false} />
      <SkillFxView />
    </>
  )
}

const N_BARS = 12
const N_ITEMS = 16
/** Tên đồ / thảo dược hiện trong khoảng này quanh camera */
const ITEM_RANGE = 16
const BAR_RANGE = 22

/** Số sát thương bay lên + thanh máu quái gần (DOM, cập nhật trực tiếp, không qua React) */
/** Điểm có tên trên mặt đất (thảo dược…): chỉ hiện khi còn hái được (`key` trong game.nodes) */
export type GroundLabel = { key: string; x: number; z: number; text: string }

export function WorldLabels({ floorAt, nodes }: { floorAt: SceneRuntime['floorAt']; nodes?: readonly GroundLabel[] }) {
  const v = useMemo(() => new THREE.Vector3(), [])
  const pt = useMemo(() => ({ x: 0, y: 0 }), [])
  const layer = useMemo(() => {
    const root = document.createElement('div')
    root.className = 'rpg-labels'
    const nums = battle.nums.map(() => root.appendChild(document.createElement('span')))
    // nhãn trên đầu quái: tên + cấp, thanh máu bên dưới (chỉ hiện khi đã mất máu)
    const bars = Array.from({ length: N_BARS }, () => {
      const tag = root.appendChild(document.createElement('div'))
      tag.className = 'rpg-mobtag'
      const name = tag.appendChild(document.createElement('span'))
      const lv = tag.appendChild(document.createElement('b'))
      const bar = tag.appendChild(document.createElement('div'))
      bar.className = 'rpg-mobbar'
      const fill = bar.appendChild(document.createElement('i'))
      return { tag, name, lv, bar, fill, key: '', x: 0, y: 0 }
    })
    // tên đồ nhặt được: thảo dược + đồ quái rơi (màu theo độ hiếm)
    const items = Array.from({ length: N_ITEMS }, () => {
      const el = root.appendChild(document.createElement('div'))
      el.className = 'rpg-itemtag'
      return { el, key: '' }
    })
    return { root, nums, bars, items }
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
    const plv = useRpg.getState().game.level
    for (const m of battle.mobs) {
      if (k >= N_BARS) break
      const def = MONSTERS[m.id]
      // trùm đã có thanh máu lớn trên đầu màn hình
      if (m.state === 'dead' || def.boss) continue
      const x = m.px + (m.x - m.px) * sim.alpha
      const z = m.pz + (m.z - m.pz) * sim.alpha
      if (Math.hypot(x - camera.position.x, z - camera.position.z) > BAR_RANGE) continue
      const size = def.size * m.scale * (m.elite ? 1.25 : 1)
      const head = headHeight(m.id) * size + 0.25
      if (!project(x, floorAt(x, z, 0) + m.y + head, z)) continue
      // đứng chụm thì nhãn sau nhích lên trên nhãn trước thay vì đè chữ
      for (let j = 0; j < k; j++) {
        const o = layer.bars[j]
        if (Math.abs(o.x - pt.x) < 104 && Math.abs(o.y - pt.y) < 27) pt.y = o.y - 27
      }
      const b = layer.bars[k++]
      b.x = pt.x
      b.y = pt.y
      const key = `${m.uid}:${plv}`
      if (b.key !== key) {
        // chỉ ghi chữ / màu khi đổi con quái hoặc người chơi lên cấp
        b.key = key
        b.name.textContent = m.elite ? `Elite ${def.name}` : def.name
        b.lv.textContent = `Lv ${m.level}`
        const gap = m.level - plv
        b.lv.className = gap >= 5 ? 'hard' : gap >= 2 ? 'tough' : gap <= -5 ? 'easy' : ''
        b.tag.classList.toggle('elite', m.elite)
      }
      if (b.tag.style.display !== 'flex') b.tag.style.display = 'flex'
      b.tag.style.transform = `translate(${pt.x}px, ${pt.y}px) translate(-50%, -100%)`
      const hurt = m.hp < m.max
      if ((b.bar.style.display === 'block') !== hurt) b.bar.style.display = hurt ? 'block' : 'none'
      if (hurt) b.fill.style.width = `${Math.max(0, (m.hp / m.max) * 100)}%`
    }
    for (; k < N_BARS; k++) if (layer.bars[k].tag.style.display !== 'none') layer.bars[k].tag.style.display = 'none'

    let n = 0
    const show = (key: string, text: string, color: string, x: number, y: number, z: number) => {
      if (n >= N_ITEMS || !project(x, y, z)) return
      const it = layer.items[n++]
      if (it.key !== key) {
        it.key = key
        it.el.textContent = text
        it.el.style.color = color
      }
      if (it.el.style.display !== 'block') it.el.style.display = 'block'
      it.el.style.transform = `translate(${pt.x}px, ${pt.y}px) translate(-50%, -100%)`
    }
    const cx = camera.position.x
    const cz = camera.position.z
    for (const d of battle.pickups) {
      if (!d.alive || Math.hypot(d.x - cx, d.z - cz) > ITEM_RANGE) continue
      const text = `${itemDef(d.drop.item.id).name}${d.drop.item.qty > 1 ? ` ×${d.drop.item.qty}` : ''}`
      show(`p${d.id}`, text, RARITY[d.drop.item.rarity ?? 'common'].color, d.x, floorAt(d.x, d.z, 0) + 1.5, d.z)
    }
    if (nodes) {
      const g = useRpg.getState().game
      for (const p of nodes) {
        if ((g.nodes[p.key] ?? 0) > g.clock || Math.hypot(p.x - cx, p.z - cz) > ITEM_RANGE) continue
        show(`n${p.key}`, p.text, '#bff0b0', p.x, floorAt(p.x, p.z, 0) + 1.1, p.z)
      }
    }
    for (; n < N_ITEMS; n++) if (layer.items[n].el.style.display !== 'none') layer.items[n].el.style.display = 'none'
  })
  return null
}
