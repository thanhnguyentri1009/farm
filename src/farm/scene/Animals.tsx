import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { ANIMALS, GOODS, MAX_ANIMALS, type AnimalKind, type GoodId } from '../data/animals'
import { forgetAnimal, stepAnimal } from '../state/animalMotion'
import { canvasTexture } from '../../shared/engine/meshUtils'
import { useFarm } from '../state/farmStore'
import { getHeight } from '../world/terrain'

/*
 * Gà, cừu, bò kiểu hoạt hình dễ thương. Mỗi con gồm vài khối ghép sẵn (thân, đầu, 4 chân) tô màu theo đỉnh,
 * nên cả đàn chỉ tốn ít lệnh vẽ. Mặt hướng về +z.
 */

type V3 = [number, number, number]
type Part = [THREE.BufferGeometry, string, V3, V3?, V3?] // hình, màu, vị trí, góc xoay, tỉ lệ

const sphere = (r: number, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h)
const cyl = (rt: number, rb: number, h: number, s = 10) => new THREE.CylinderGeometry(rt, rb, h, s)
const cone = (r: number, h: number, s = 10) => new THREE.ConeGeometry(r, h, s)
const rbox = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 3, r)

/** Ghép các khối thành một hình, màu từng khối ghi vào màu đỉnh */
function build(parts: Part[]) {
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const c = new THREE.Color()
  const geos = parts.map(([g0, color, p, r = [0, 0, 0], s = [1, 1, 1]]) => {
    const g = g0.index ? g0.toNonIndexed() : g0.clone()
    g.deleteAttribute('uv')
    q.setFromEuler(new THREE.Euler(...r))
    g.applyMatrix4(m.compose(new THREE.Vector3(...p), q, new THREE.Vector3(...s)))
    c.set(color).convertSRGBToLinear()
    const n = g.attributes.position.count
    const col = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    return g
  })
  return mergeGeometries(geos)!
}

/** Mắt to tròn long lanh: tròng đen + hai đốm sáng */
function eyes(x: number, y: number, z: number, r: number, turn: number): Part[] {
  return [-1, 1].flatMap((s) => [
    [sphere(r, 12, 10), '#1c1512', [s * x, y, z], [0, s * turn, 0], [1, 1.1, 0.6]] as Part,
    [sphere(r * 0.38, 8, 6), '#ffffff', [s * (x + Math.sin(s * turn) * r * 0.45) + s * r * 0.15, y + r * 0.4, z + r * 0.42]] as Part,
    [sphere(r * 0.18, 6, 5), '#ffffff', [s * x - s * r * 0.2, y - r * 0.35, z + r * 0.5]] as Part,
  ])
}

type Model = {
  body: THREE.BufferGeometry
  head: THREE.BufferGeometry
  headPos: V3
  leg: THREE.BufferGeometry
  legs: V3[]
  legSwing: number
  bob: number
  markerY: number
  graze: number // cúi đầu bao nhiêu khi đứng ăn
}

// ---------- Gà ----------
function chicken(variant: number): Model {
  const [main, wing, tail] = variant ? ['#c2733a', '#9c5528', '#6e3a1c'] : ['#fbf7ef', '#ece4d4', '#e2d8c4']
  const body = build([
    [sphere(0.15), main, [0, 0.21, 0], [0, 0, 0], [0.95, 0.88, 1.15]],
    [sphere(0.1), main, [0, 0.27, 0.09]], // ức
    ...[-1, 1].map((s) => [sphere(0.1), wing, [s * 0.125, 0.22, -0.02], [0.25, 0, s * 0.15], [0.35, 0.65, 1.05]] as Part),
    ...[-0.45, 0, 0.45].map((a) => [sphere(0.07), tail, [a * 0.08, 0.33, -0.15], [-0.7, a, 0], [0.45, 1.3, 0.6]] as Part),
  ])
  const head = build([
    [sphere(0.085), main, [0, 0, 0]],
    ...[-0.04, 0, 0.04].map((z, i) => [sphere(0.03 - i * 0.003), '#e0322b', [0, 0.085 - Math.abs(z) * 0.4, z + 0.01]] as Part),
    [sphere(0.022), '#e0322b', [0, -0.055, 0.06], [0, 0, 0], [0.8, 1.4, 0.8]],
    [cone(0.026, 0.06, 8), '#f2a531', [0, -0.008, 0.095], [Math.PI / 2, 0, 0]],
    ...eyes(0.052, 0.018, 0.05, 0.02, 0.6),
  ])
  const leg = build([
    [cyl(0.012, 0.012, 0.12, 6), '#f2a531', [0, -0.06, 0]],
    ...[-0.5, 0, 0.5].map((a) => [new THREE.BoxGeometry(0.012, 0.01, 0.06), '#f2a531', [Math.sin(a) * 0.025, -0.12, Math.cos(a) * 0.025], [0, a, 0]] as Part),
  ])
  return { body, head, headPos: [0, 0.36, 0.12], leg, legs: [[-0.05, 0.12, 0], [0.05, 0.12, 0]], legSwing: 0.6, bob: 0.02, markerY: 0.75, graze: 0.9 }
}

// ---------- Cừu ----------
function sheep(variant: number): Model {
  const wool = variant ? '#f4efe6' : '#ebe2d2'
  const wool2 = variant ? '#fffaf2' : '#f4ecde'
  const face = '#3d302a'
  const puffs: Part[] = []
  const rnd = (i: number) => ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1
  for (let i = 0; i < 22; i++) {
    // các cụm len rải trên mặt một khối bầu dục
    const u = rnd(i) * Math.PI * 2
    const v = Math.acos(rnd(i + 50) * 1.6 - 0.8)
    const x = Math.sin(v) * Math.cos(u) * 0.24
    const y = Math.cos(v) * 0.2
    const z = Math.sin(v) * Math.sin(u) * 0.32
    puffs.push([new THREE.IcosahedronGeometry(0.13 + rnd(i + 99) * 0.05, 1), i % 3 ? wool : wool2, [x, 0.55 + y, z]])
  }
  const body = build([
    [sphere(0.3), wool, [0, 0.55, 0], [0, 0, 0], [0.85, 0.75, 1.1]],
    ...puffs,
    [sphere(0.07), wool2, [0, 0.6, -0.4]], // đuôi
  ])
  const head = build([
    [sphere(0.12), face, [0, 0, 0.04], [0, 0, 0], [0.85, 0.95, 1.2]],
    [sphere(0.07), '#55453c', [0, -0.04, 0.15], [0, 0, 0], [1, 0.75, 0.8]], // mõm
    [new THREE.IcosahedronGeometry(0.09, 1), wool2, [0, 0.1, -0.01]],
    [new THREE.IcosahedronGeometry(0.06, 1), wool, [0.06, 0.08, 0.04]],
    [new THREE.IcosahedronGeometry(0.06, 1), wool, [-0.06, 0.08, 0.04]],
    ...[-1, 1].map((s) => [sphere(0.06), face, [s * 0.13, 0.03, -0.01], [0, 0, s * 0.5], [1.5, 0.45, 0.8]] as Part),
    ...[-1, 1].map((s) => [sphere(0.035), '#f2c6c0', [s * 0.14, 0.03, 0.005], [0, 0, s * 0.5], [1.1, 0.3, 0.55]] as Part),
    ...eyes(0.062, 0.035, 0.115, 0.028, 0.5),
  ])
  const leg = build([
    [cyl(0.038, 0.034, 0.32, 8), face, [0, -0.16, 0]],
    [cyl(0.042, 0.042, 0.05, 8), '#211915', [0, -0.315, 0]],
  ])
  return {
    body,
    head,
    headPos: [0, 0.7, 0.34],
    leg,
    legs: [[-0.12, 0.34, 0.18], [0.12, 0.34, -0.18], [0.12, 0.34, 0.18], [-0.12, 0.34, -0.18]],
    legSwing: 0.45,
    bob: 0.025,
    markerY: 1.2,
    graze: 0.75,
  }
}

// ---------- Bò ----------
function cow(variant: number): Model {
  // biến thể 0: bò sữa trắng đốm đen; 1: bò nâu
  const coat = variant ? '#b9814f' : '#f7f3ea'
  const spot = variant ? '#8e5c33' : '#2a2422'
  const pink = '#f1b3a8'
  const spots: Part[] = [
    [sphere(0.2), spot, [0.36, 1.02, 0.25], [0, 0, 0], [0.18, 0.9, 1.1]],
    [sphere(0.18), spot, [-0.36, 0.95, -0.2], [0, 0, 0], [0.18, 1.0, 1.2]],
    [sphere(0.15), spot, [0.36, 0.9, -0.38], [0, 0, 0], [0.18, 0.8, 0.9]],
    [sphere(0.2), spot, [0.05, 1.33, -0.1], [0, 0, 0], [1.2, 0.15, 1.0]],
    [sphere(0.13), spot, [-0.36, 1.08, 0.38], [0, 0, 0], [0.18, 0.9, 0.9]],
  ]
  const body = build([
    [rbox(0.72, 0.66, 1.4, 0.24), coat, [0, 1.0, 0]],
    ...spots,
    [sphere(0.15), pink, [0, 0.66, -0.3], [0, 0, 0], [1, 0.7, 1]], // bầu vú
    ...[[-0.06, -0.06], [0.06, -0.06], [-0.06, 0.06], [0.06, 0.06]].map(([x, z]) => [cyl(0.022, 0.018, 0.07, 6), pink, [x, 0.57, -0.3 + z]] as Part),
    [cyl(0.02, 0.02, 0.6, 6), coat, [0, 0.92, -0.73], [0.15, 0, 0]], // đuôi
    [sphere(0.06), spot, [0, 0.62, -0.77], [0, 0, 0], [0.8, 1.5, 0.8]],
    [new THREE.TorusGeometry(0.2, 0.03, 8, 20), '#c8382e', [0, 1.13, 0.62], [Math.PI / 2 - 0.5, 0, 0]], // vòng cổ
    [sphere(0.06), '#f1c232', [0, 0.95, 0.75]], // chuông
  ])
  const head = build([
    [rbox(0.42, 0.42, 0.46, 0.15), coat, [0, 0, 0.05]],
    [sphere(0.12), spot, [0.13, 0.12, 0.12], [0, 0, 0], [0.9, 0.7, 0.9]],
    [rbox(0.44, 0.26, 0.2, 0.1), pink, [0, -0.13, 0.3]], // mõm
    ...[-1, 1].map((s) => [sphere(0.03), '#7a4a44', [s * 0.09, -0.11, 0.4], [0, 0, 0], [1, 0.7, 0.5]] as Part),
    ...[-1, 1].map((s) => [cone(0.04, 0.17, 8), '#f1e6c8', [s * 0.17, 0.25, -0.02], [0, 0, -s * 0.7]] as Part),
    ...[-1, 1].map((s) => [sphere(0.09), coat, [s * 0.28, 0.08, -0.02], [0, 0, s * 0.35], [1.5, 0.45, 0.8]] as Part),
    ...[-1, 1].map((s) => [sphere(0.06), pink, [s * 0.3, 0.08, 0.005], [0, 0, s * 0.35], [1.3, 0.3, 0.6]] as Part),
    ...eyes(0.12, 0.07, 0.25, 0.045, 0.45),
  ])
  const leg = build([
    [cyl(0.08, 0.07, 0.62, 10), coat, [0, -0.31, 0]],
    [cyl(0.078, 0.082, 0.1, 10), '#2e2622', [0, -0.6, 0]],
  ])
  return {
    body,
    head,
    headPos: [0, 1.25, 0.82],
    leg,
    legs: [[-0.22, 0.66, 0.5], [0.22, 0.66, -0.5], [0.22, 0.66, 0.5], [-0.22, 0.66, -0.5]],
    legSwing: 0.35,
    bob: 0.03,
    markerY: 2.0,
    graze: 0.7,
  }
}

const MAKERS: Record<AnimalKind, (v: number) => Model> = { chicken, sheep, cow }
const cache = new Map<string, Model>()
const getModel = (kind: AnimalKind, v: number) => {
  const key = `${kind}${v}`
  if (!cache.has(key)) cache.set(key, MAKERS[kind](v))
  return cache.get(key)!
}

const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })

// Bong bóng báo có sản phẩm (trứng / len / sữa)
const bubbles = Object.fromEntries(
  (Object.keys(GOODS) as GoodId[]).map((g) => {
    const tex = canvasTexture(128, 140, (c) => {
      c.fillStyle = 'rgba(0,0,0,0.18)'
      c.beginPath()
      c.arc(64, 66, 56, 0, Math.PI * 2)
      c.fill()
      c.fillStyle = '#fffdf6'
      c.beginPath()
      c.arc(64, 60, 56, 0, Math.PI * 2)
      c.moveTo(52, 112)
      c.lineTo(64, 136)
      c.lineTo(76, 112)
      c.fill()
      c.strokeStyle = '#f0b429'
      c.lineWidth = 6
      c.beginPath()
      c.arc(64, 60, 52, 0, Math.PI * 2)
      c.stroke()
      c.font = '64px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(GOODS[g].icon, 64, 64)
    })
    return [g, new THREE.SpriteMaterial({ map: tex, depthWrite: false })]
  }),
) as Record<GoodId, THREE.SpriteMaterial>

// ---------- Vẽ gộp: mỗi loại × biến thể × bộ phận là một InstancedMesh ----------

type Anim = { graze: number; nextPeck: number; peck: number; t: number; legs: number[]; lean: number; prevHeading: number }
const anims = new Map<number, Anim>()
const animOf = (id: number) => {
  let s = anims.get(id)
  if (!s) {
    // prevHeading = NaN để bỏ qua lean frame đầu tiên (tránh giật khi khởi tạo)
    s = { graze: 0, nextPeck: (id * 0.37) % 3, peck: 0, t: id * 1.3, legs: [0, 0, 0, 0], lean: 0, prevHeading: NaN }
    anims.set(id, s)
  }
  return s
}

const KINDS = Object.keys(MAKERS) as AnimalKind[]
const GROUPS = KINDS.flatMap((kind) => [0, 1].map((v) => ({ kind, v, key: `${kind}${v}` })))
const CAP = MAX_ANIMALS

const _m = new THREE.Matrix4()
const _root = new THREE.Matrix4()
const _body = new THREE.Matrix4()
const _tmp = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _p = new THREE.Vector3()
const ONE = new THREE.Vector3(1, 1, 1)

/** Toàn bộ vật nuôi: di chuyển + cử động trong một vòng lặp, vẽ bằng vài InstancedMesh */
export function Animals() {
  const animals = useFarm((s) => s.animals)
  const meshes = useRef<Record<string, { body: THREE.InstancedMesh | null; head: THREE.InstancedMesh | null; leg: THREE.InstancedMesh | null }>>({})
  const markers = useRef<Map<number, THREE.Sprite>>(new Map())

  // quên trạng thái của con đã bán
  useEffect(() => {
    const ids = new Set(animals.map((a) => a.id))
    for (const id of [...anims.keys()]) if (!ids.has(id)) {
      anims.delete(id)
      forgetAnimal(id)
    }
  }, [animals])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const now = Date.now()
    const counts: Record<string, number> = {}
    for (const g of GROUPS) counts[g.key] = 0
    for (const a of useFarm.getState().animals) {
      const v = a.id % 2
      const key = `${a.kind}${v}`
      const model = getModel(a.kind, v)
      const set = meshes.current[key]
      if (!set?.body || !set.head || !set.leg) continue
      const m = stepAnimal(a, dt)
      const s = animOf(a.id)
      s.t += dt

      // chân bước theo quãng đường đi (dùng vel để fade in/out mượt)
      const moving = m.vel > 0.08
      const velRatio = Math.min(1, m.vel / (a.kind === 'chicken' ? 0.9 : a.kind === 'sheep' ? 0.7 : 0.6))
      const swing = moving ? Math.sin(m.phase) * model.legSwing * velRatio : 0
      const bob   = moving ? Math.abs(Math.sin(m.phase)) * model.bob * velRatio : 0

      // nghiêng thân khi quay (lean vào cua)
      let dh = 0
      if (!Number.isNaN(s.prevHeading)) {
        dh = Math.atan2(Math.sin(m.heading - s.prevHeading), Math.cos(m.heading - s.prevHeading))
      }
      s.prevHeading = m.heading
      const leanTarget = moving ? Math.max(-0.22, Math.min(0.22, (dh / Math.max(dt, 0.001)) * -0.08)) : 0
      s.lean += (leanTarget - s.lean) * Math.min(1, dt * 4)

      // đứng yên: cúi xuống ăn cỏ / gà mổ thóc
      const grazing = !moving && m.wait > 0.8
      if (a.kind === 'chicken') {
        s.nextPeck -= dt
        if (grazing && s.nextPeck <= 0) {
          s.peck = 0.35
          s.nextPeck = 0.4 + Math.random() * 1.2
        }
        s.peck = Math.max(0, s.peck - dt)
        s.graze = s.peck > 0 ? Math.sin((s.peck / 0.35) * Math.PI) : 0
      } else s.graze += ((grazing ? 1 : 0) - s.graze) * Math.min(1, dt * 2.5)

      // gà: đầu thúc tới trước theo bước chân (đặc trưng quan trọng của gà)
      const chickBob = a.kind === 'chicken' && moving ? Math.max(0, Math.sin(m.phase)) * 0.2 : 0
      const pitch = s.graze * model.graze + chickBob + (moving ? Math.sin(m.phase * 2) * 0.03 : Math.sin(s.t * 0.8) * 0.04)
      const turn  = moving ? 0 : Math.sin(s.t * 0.5) * 0.25 * (1 - s.graze)

      const i = counts[key]++
      const y = getHeight(m.x, m.z)
      _root.compose(_p.set(m.x, y, m.z), _q.setFromEuler(_e.set(0, m.heading, 0)), ONE)
      // lean (Z) + bob (Y) trong toạ độ cục bộ của con vật
      _e.set(0, 0, s.lean)
      _body.multiplyMatrices(_root, _tmp.compose(_p.set(0, bob, 0), _q.setFromEuler(_e), ONE))
      set.body.setMatrixAt(i, _body)
      _m.multiplyMatrices(_body, _tmp.compose(_p.set(...model.headPos), _q.setFromEuler(_e.set(pitch, turn, 0, 'YXZ')), ONE))
      set.head.setMatrixAt(i, _m)
      model.legs.forEach((lp, k) => {
        // Dáng đi chéo đôi (diagonal trot): chân 0+1 cùng pha, chân 2+3 ngược pha
        // Với 2 chân (gà): xen kẽ trái/phải như bình thường
        const want = model.legs.length === 2 ? (k === 0 ? swing : -swing) : (k < 2 ? swing : -swing)
        s.legs[k] += (want - s.legs[k]) * Math.min(1, dt * 14)
        _m.multiplyMatrices(_root, _tmp.compose(_p.set(...lp), _q.setFromEuler(_e.set(s.legs[k], 0, 0)), ONE))
        set.leg!.setMatrixAt(i * model.legs.length + k, _m)
      })

      // bong bóng sản phẩm nhấp nhô trên đầu khi đã có
      const mk = markers.current.get(a.id)
      if (mk) {
        mk.visible = now >= a.readyAt
        if (mk.visible) mk.position.set(m.x, y + model.markerY + Math.sin(s.t * 3) * 0.06, m.z)
      }
    }
    for (const g of GROUPS) {
      const set = meshes.current[g.key]
      if (!set?.body || !set.head || !set.leg) continue
      const n = counts[g.key]
      const legs = getModel(g.kind, g.v).legs.length
      set.body.count = n
      set.head.count = n
      set.leg.count = n * legs
      set.body.instanceMatrix.needsUpdate = true
      set.head.instanceMatrix.needsUpdate = true
      set.leg.instanceMatrix.needsUpdate = true
    }
  })

  return (
    <>
      {GROUPS.map((g) => {
        const model = getModel(g.kind, g.v)
        const reg = (part: 'body' | 'head' | 'leg') => (el: THREE.InstancedMesh | null) => {
          meshes.current[g.key] ??= { body: null, head: null, leg: null }
          meshes.current[g.key][part] = el
          if (el) el.count = 0
        }
        return (
          <group key={g.key}>
            <instancedMesh ref={reg('body')} args={[model.body, skin, CAP]} castShadow receiveShadow frustumCulled={false} />
            <instancedMesh ref={reg('head')} args={[model.head, skin, CAP]} castShadow frustumCulled={false} />
            <instancedMesh ref={reg('leg')} args={[model.leg, skin, CAP * model.legs.length]} castShadow frustumCulled={false} />
          </group>
        )
      })}
      {animals.map((a) => (
        <sprite
          key={a.id}
          ref={(el) => void (el ? markers.current.set(a.id, el) : markers.current.delete(a.id))}
          material={bubbles[ANIMALS[a.kind].good]}
          scale={[0.42, 0.46, 1]}
          visible={false}
        />
      ))}
    </>
  )
}
