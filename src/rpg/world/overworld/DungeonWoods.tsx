import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useCharacter } from '../../../shared/character/useCharacter'
import { addColliders, type Collider } from '../../../shared/engine/colliders'
import { GeoKit, at, tubeBetween } from '../../../shared/engine/geoKit'
import { usePbr } from '../../../shared/engine/usePbr'
import { rng } from '../../core/rng'
import { dungeonOf } from '../../data/dungeons'
import { FORESTS, trailDist, type DungeonForest, type Mouth } from '../../data/dungeons/forest'
import { heightAt } from '../../data/world'
import { player } from '../../entities/playerState'
import { noise } from '../../systems/dungeons/floorShape'
import { boulderGeometry, boxUv, CHEST_BODY, CHEST_LID, GLOW_SHROOM, paint } from '../dungeons/caveModels'
import { glowMaterial } from '../dungeons/glowMaterial'
import { limb } from '../dungeons/rootKit'
import { merge } from '../dungeons/caveModels'
import { dungeonLock } from '../../systems/dungeons/progress'
import { useRpg } from '../../systems/rpgStore'
import { MouthSigns } from './MouthSigns'

/*
 * Rừng hầm ngục cạnh thành: miệng hang đá, cây rỗng, trại nghỉ, cọc sơn dẫn đường (xanh 1 vạch = hầm A, đỏ 2 vạch = hầm B).
 * Mỗi khu rừng gộp còn 5 mesh (đá, gỗ + đồ sơn, vật phát sáng, lòng hang tối, lửa) và chỉ gắn vào scene khi người chơi ở gần.
 */

const NEAR = 170
const WOOD = '#7a5836'
const BARK = '#5c4a38'

const boulder = (seed: number) => boulderGeometry(seed, 3)

type Key = 'rock' | 'paint' | 'glow' | 'dark'
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)

/** Miệng hang: vòm đá tảng chồng lên nhau, lùi dần vào lòng tối; gốc ở giữa cửa, cửa quay về +z */
function caveMouthParts(kit: GeoKit<Key>, m: Mouth, solids: Collider[]) {
  const y = heightAt(m.x, m.z)
  const base = at(m.x, y, m.z, 0, m.facing, 0)
  const put = (key: Key, g: THREE.BufferGeometry, c: string | null, local: THREE.Matrix4) => kit.add(key, g, c, base.clone().multiply(local))
  const r = rng(77)
  const tint = () => ['#e6e8dc', '#d2d8c8', '#f0f0e4', '#c6d0b8'][Math.floor(r() * 4)]
  // khung cửa: hai cột đá + mái vòm
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) put('rock', boulder(i + (s > 0 ? 9 : 3)), tint(), at(s * (2.35 + r() * 0.35), 0.5 + i * 0.95, 0.2 - i * 0.1, r(), r() * 6, r(), 1.25 - i * 0.08, 0.95, 1.2))
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (i / 6)
    put('rock', boulder(20 + i), tint(), at(Math.cos(a) * 2.2, 3.1 + Math.sin(a) * 1.35, 0, r() * 0.6, r() * 6, r() * 0.6, 1.15, 0.95, 1.25))
  }
  // gò đá phía sau: thoải dần thành sườn đồi phủ rêu
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI * 2
    const d = Math.sqrt(r()) * 5.2
    const x = Math.cos(a) * d * 1.15
    const z = -4.6 + Math.sin(a) * d * 0.8
    const h = Math.max(0.4, 4.6 * (1 - (d / 5.6) ** 2))
    if (z > -1.6 && Math.abs(x) < 2.6) continue
    const s = 1.5 + r() * 1.1
    put('rock', boulder(40 + (i % 9)), h > 2.6 ? '#b4cc8c' : tint(), at(x, h * 0.72, z, r(), r() * 6, r(), s * 1.2, s, s))
  }
  // lòng hang: ống tối thu nhỏ vào trong
  const throat = new THREE.CylinderGeometry(2.3, 1.5, 4.4, 14, 1, true).rotateX(Math.PI / 2)
  throat.scale(-1, 1, 1)
  put('dark', throat, '#ffffff', at(0, 1.7, -2.2, 0, 0, 0, 1, 1.15, 1))
  put('dark', new THREE.CircleGeometry(1.6, 14), '#ffffff', at(0, 1.6, -4.3))
  // nấm sáng hai bên cửa: dấu hiệu nhìn thấy từ 40 m
  for (let i = 0; i < 13; i++) {
    const s = i % 2 ? 1 : -1
    const k = 0.45 + r() * 0.75
    put('glow', GLOW_SHROOM, null, at(s * (1.35 + r() * 1.5), -0.05, 0.9 + r() * 1.6 - (i > 8 ? 2.6 : 0), 0, r() * 6, (r() - 0.5) * 0.3, k, k * 1.2, k))
  }
  // biển gỗ tên hầm
  put('paint', box(0.14, 1.7, 0.14), WOOD, at(3.5, 0.85, 2.3))
  put('paint', box(1.5, 0.5, 0.08), '#8a6840', at(3.5, 1.45, 2.38, 0, 0, 0.04))
  put('paint', box(1.2, 0.08, 0.03), '#4a90d8', at(3.5, 1.45, 2.44, 0, 0, 0.04))
  const c = Math.cos(m.facing)
  const n = Math.sin(m.facing)
  const w = (x: number, z: number, rr: number) => solids.push({ kind: 'circle', x: m.x + x * c + z * n, z: m.z - x * n + z * c, r: rr })
  w(-2.9, 0, 1.3)
  w(2.9, 0, 1.3)
  w(0, -5.2, 4.2)
  w(-3.6, -2.8, 2)
  w(3.6, -2.8, 2)
}

/** Cây cổ thụ rỗng ruột: thân phình, rễ nổi, hốc tối ở gốc; cửa bị rễ và ván bịt khi hầm chưa mở */
function hollowTreeParts(kit: GeoKit<Key>, m: Mouth, solids: Collider[]) {
  const y = heightAt(m.x, m.z)
  const base = at(m.x, y, m.z, 0, m.facing, 0)
  const put = (key: Key, g: THREE.BufferGeometry, c: string | null, local: THREE.Matrix4) => kit.add(key, g, c, base.clone().multiply(local))
  const trunk = new THREE.CylinderGeometry(1.7, 3, 8.5, 22, 10).translate(0, 4.2, -2.4)
  const p = trunk.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getX(i), p.getZ(i) + 2.4)
    // sống vỏ chạy dọc thân
    const k = 1 + Math.sin(a * 11 + p.getY(i) * 0.35) * 0.05 + noise(a * 3, p.getY(i) * 0.7) * 0.12
    p.setX(i, p.getX(i) * k)
    p.setZ(i, (p.getZ(i) + 2.4) * k - 2.4)
  }
  trunk.computeVertexNormals()
  put('paint', trunk, BARK, at(0, 0, 0))
  const r = rng(91)
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.35
    if (Math.cos(a) > 0.85) continue
    const e = 4 + r() * 1.6
    put('paint', tubeBetween({ x: Math.sin(a) * 2.1, y: 1.4, z: -2.4 + Math.cos(a) * 2.1 }, { x: Math.sin(a) * e, y: -0.25, z: -2.4 + Math.cos(a) * e }, 0.42, 7), '#54432f', at(0, 0, 0))
  }
  for (let i = 0; i < 6; i++) {
    const a = r() * 6.28
    const h = 5.6 + r() * 2.6
    put('paint', tubeBetween({ x: Math.sin(a) * 1.2, y: h, z: -2.4 + Math.cos(a) * 1.2 }, { x: Math.sin(a) * (3.4 + r() * 2), y: h + 1.5 + r() * 2, z: -2.4 + Math.cos(a) * (3.4 + r() * 2) }, 0.24, 6), BARK, at(0, 0, 0))
  }
  // hốc tối + mép hốc
  put('dark', new THREE.CircleGeometry(1.15, 18), '#ffffff', at(0, 1.35, 0.62, -0.1, 0, 0, 1, 1.35, 1))
  put('paint', new THREE.TorusGeometry(1.18, 0.22, 7, 20), '#6b5740', at(0, 1.35, 0.6, -0.1, 0, 0, 1, 1.35, 1))
  if (!dungeonOf(m.dungeon).open) for (const [i, z] of [-0.5, 0.15, 0.75].entries()) put('paint', box(2.9, 0.32, 0.1), '#80603a', at(0, 0.75 + i * 0.62, 0.86, 0, 0, z * 0.35))
  for (let i = 0; i < 7; i++) put('glow', GLOW_SHROOM, null, at((i % 2 ? 1 : -1) * (1.5 + r() * 0.9), 0.1, 0.7 + r() * 0.6, 0, r() * 6, 0, 0.5 + r() * 0.4))
  solids.push({ kind: 'circle', x: m.x - Math.sin(m.facing) * 2.4, z: m.z - Math.cos(m.facing) * 2.4, r: 3 })
}

/** Trại: lều vải, đống lửa đá, khúc gỗ ngồi, rương kho, thùng hàng của người bán */
function campParts(kit: GeoKit<Key>, f: DungeonForest, solids: Collider[]) {
  const c = f.camp
  const put = (key: Key, g: THREE.BufferGeometry, color: string | null, x: number, z: number, y = 0, rx = 0, ry = 0, rz = 0, s = 1) => kit.add(key, g, color, at(c.x + x, heightAt(c.x + x, c.z + z) + y, c.z + z, rx, ry, rz, s, s, s))
  // lều chữ A: hai mái nghiêng, đòn nóc, đáy mở ra lửa
  const tent = new THREE.CylinderGeometry(1.9, 1.9, 3.6, 3, 1, true).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2)
  put('paint', tent, '#c9b48a', -5.4, 2.6, 0.92, 0, 0.5)
  put('paint', box(4, 0.1, 0.1), WOOD, -5.4, 2.6, 2.85, 0, 0.5)
  for (let i = 0; i < 9; i++) put('rock', boulder(i), '#e0e0d4', Math.sin(i * 0.7) * 0.85, Math.cos(i * 0.7) * 0.85, 0.08, i, i * 2, 0, 0.26)
  for (let i = 0; i < 4; i++) put('paint', new THREE.CylinderGeometry(0.08, 0.1, 1, 6).rotateZ(1.25), '#3a2a1c', 0, 0, 0.2, 0, i * 1.57)
  for (const [x, z, ry] of [[-2.6, 0.4, 1.4], [1.2, 2.7, 0.2]]) put('paint', new THREE.CylinderGeometry(0.26, 0.28, 1.9, 9).rotateZ(Math.PI / 2), BARK, x, z, 0.24, 0, ry)
  // kho: rương trên bệ ván
  put('paint', CHEST_BODY, null, 5, 2.4, 0.12, 0, -1.9)
  put('paint', CHEST_LID, null, 5 + Math.sin(-1.9) * -0.35, 2.4 + Math.cos(-1.9) * -0.35, 0.85, 0, -1.9)
  put('paint', box(1.6, 0.12, 1.4), WOOD, 5, 2.4, 0.04, 0, -1.9)
  // hàng của người bán: thùng, vải trải
  put('paint', box(0.9, 0.8, 0.9), '#8b6a42', 6.2, -3, 0.4, 0, 0.3)
  put('paint', box(0.7, 0.6, 0.7), '#9a784c', 6, -3.9, 0.3, 0, 0.8)
  put('paint', box(1.9, 0.75, 0.7), '#7d5c38', 4.2, -2.9, 0.38, 0, -0.9)
  put('paint', box(2, 0.05, 0.85), '#a8483a', 4.2, -2.9, 0.79, 0, -0.9)
  for (let i = 0; i < 4; i++) put('paint', new THREE.SphereGeometry(0.1, 8, 6), i % 2 ? '#d64a3a' : '#3f7de0', 4.2 + (i - 1.5) * 0.24, -2.9 + (i - 1.5) * 0.3, 0.92)
  for (const [x, z, r] of [[-5.4, 2.6, 1.8], [0, 0, 0.95], [5, 2.4, 0.8], [6.1, -3.4, 0.9], [4.2, -2.9, 0.9]]) solids.push({ kind: 'circle', x: c.x + x, z: c.z + z, r })
}

/** Cọc gỗ sơn hai bên đường mòn, cách nhau ~11 m */
function posts(kit: GeoKit<Key>, f: DungeonForest) {
  for (const t of f.trails) {
    let walked = 4
    let side = 1
    for (let i = 1; i < t.pts.length; i++) {
      const a = t.pts[i - 1]
      const b = t.pts[i]
      const len = Math.hypot(b.x - a.x, b.z - a.z)
      const nx = -(b.z - a.z) / len
      const nz = (b.x - a.x) / len
      for (; walked < len; walked += 11) {
        side = -side
        const x = a.x + ((b.x - a.x) * walked) / len + nx * 2.1 * side
        const z = a.z + ((b.z - a.z) * walked) / len + nz * 2.1 * side
        if (trailDist(x, z) < 1.8) continue
        const y = heightAt(x, z)
        kit.add('paint', new THREE.CylinderGeometry(0.09, 0.12, 1.5, 7), WOOD, at(x, y + 0.7, z, 0.04 * side, 0, 0.05))
        const n = t.to === 'A' ? 1 : 2
        for (let k = 0; k < n; k++) kit.add('paint', new THREE.CylinderGeometry(0.112, 0.114, 0.14, 8), t.to === 'A' ? '#3f8ae0' : '#d8483a', at(x, y + 1.3 - k * 0.24, z, 0.04 * side, 0, 0.05))
      }
      walked -= len
    }
  }
}

function Merchant({ f }: { f: DungeonForest }) {
  const ch = useCharacter('merchant', { npc: true })
  useEffect(() => {
    const x = f.camp.x + 5
    const z = f.camp.z - 3.7
    ch.root.position.set(x, heightAt(x, z), z)
    ch.root.rotation.y = -0.9
  }, [ch, f])
  useFrame((_, dt) => ch.animator.update(Math.min(dt, 0.1)))
  return <primitive object={ch.root} />
}

const FLAME = (() => {
  const g = new THREE.ConeGeometry(0.34, 1.15, 9, 5, true).translate(0, 0.6, 0)
  const p = g.getAttribute('position')
  const a = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) a.set([1, 0.75 - p.getY(i) * 0.45, 0.22 - p.getY(i) * 0.15], i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(a, 3))
  return g
})()
const FLAME_MAT = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })

function Woods({ f }: { f: DungeonForest }) {
  const stone = usePbr('rocky_terrain_02', 1)
  const flame = useRef<THREE.Mesh>(null)
  const { geo, solids } = useMemo(() => {
    const kit = new GeoKit<Key>()
    const solids: Collider[] = []
    for (const m of f.mouths) (m.kind === 'cave' ? caveMouthParts : hollowTreeParts)(kit, m, solids)
    campParts(kit, f, solids)
    posts(kit, f)
    const geo = kit.build()
    boxUv(geo.rock!, 2.2)
    return { geo, solids }
  }, [f])
  const mats = useMemo(
    () => ({
      rock: new THREE.MeshStandardMaterial({ map: stone.diff, normalMap: stone.nor, vertexColors: true, roughness: 0.9 }),
      paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }),
      glow: glowMaterial(1.1),
      dark: new THREE.MeshBasicMaterial({ color: '#050805', side: THREE.DoubleSide }),
    }),
    [stone],
  )
  useEffect(() => addColliders(solids), [solids])
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo])
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    flame.current?.scale.set(1 + Math.sin(t * 11) * 0.12, 1 + Math.sin(t * 9 + 1) * 0.18, 1 + Math.cos(t * 13) * 0.12)
  })
  return (
    <>
      <mesh geometry={geo.rock} material={mats.rock} castShadow receiveShadow />
      <mesh geometry={geo.paint} material={mats.paint} castShadow receiveShadow />
      <mesh geometry={geo.glow} material={mats.glow} />
      <mesh geometry={geo.dark} material={mats.dark} />
      {f.mouths.filter((m) => m.kind === 'tree' && dungeonOf(m.dungeon).open).map((m) => <RootDoor key={m.dungeon} m={m} mat={mats.paint} />)}
      <MouthSigns mouths={f.mouths} />
      <mesh ref={flame} geometry={FLAME} material={FLAME_MAT} position={[f.camp.x, heightAt(f.camp.x, f.camp.z) + 0.1, f.camp.z]} />
      <Suspense fallback={null}>
        <Merchant f={f} />
      </Suspense>
    </>
  )
}

/** Nửa bức màn rễ che hốc cây (s = ±1); mọc từ mép hốc vươn vào giữa */
const curtain = (s: 1 | -1) =>
  merge(
    Array.from({ length: 6 }, (_, i) => {
      const y = 0.15 + i * 0.44
      const g = limb([[s * 1.35, y + (i % 2) * 0.25, 0.1], [s * 0.7, y + Math.sin(i * 2) * 0.22, 0.26], [s * 0.1, y + Math.cos(i * 3) * 0.2, 0.2], [-s * 0.45, y + 0.12, 0.12]], 0.17, 0.06, 10, 7)
      return paint(g, i % 2 ? '#54432f' : '#665038')
    }),
  )
const CURTAINS = [curtain(1), curtain(-1)]
/** Rễ ở cửa hầm cây: tự tách sang hai bên khi đủ điều kiện vào */
function RootDoor({ m, mat }: { m: Mouth; mat: THREE.Material }) {
  const open = useRpg((s) => !dungeonLock(s.game, m.dungeon))
  const halves = useRef<(THREE.Mesh | null)[]>([])
  const u = useRef(open ? 1 : 0)
  useFrame((_, dt) => {
    // chỉ chuyển động khi người chơi đã tới gần, để được thấy rễ tách ra
    const near = Math.hypot(player.x - m.x, player.z - m.z) < 16
    u.current += ((open && near ? 1 : 0) - u.current) * Math.min(1, dt * 1.6)
    halves.current.forEach((h, i) => {
      if (!h) return
      const s = i ? -1 : 1
      h.position.x = s * u.current * 0.75
      h.rotation.y = s * u.current * 1.25
      h.scale.x = 1 - u.current * 0.35
    })
  })
  return (
    <group position={[m.x, heightAt(m.x, m.z), m.z]} rotation-y={m.facing}>
      <group position-z={0.72}>
        {CURTAINS.map((g, i) => <mesh key={i} ref={(x) => void (halves.current[i] = x)} geometry={g} material={mat} castShadow />)}
      </group>
    </group>
  )
}

export function DungeonWoods() {
  const [near, setNear] = useState<DungeonForest | null>(null)
  const acc = useRef(1)
  useFrame((_, dt) => {
    acc.current += dt
    if (acc.current < 0.5) return
    acc.current = 0
    const f = Object.values(FORESTS).find((x) => Math.hypot(x.wood.x - player.x, x.wood.z - player.z) < NEAR) ?? null
    if (f !== near) setNear(f)
  })
  return near && <Woods f={near} />
}
