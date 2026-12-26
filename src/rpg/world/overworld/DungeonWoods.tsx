import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useCharacter } from '../../../shared/character/useCharacter'
import { addColliders, type Collider } from '../../../shared/engine/colliders'
import { IS_MOBILE } from '../../../shared/engine/config'
import { cachedTreeTemplate } from '../../../shared/engine/ezTree'
import { GeoKit } from '../../../shared/engine/geoKit'
import { usePbr } from '../../../shared/engine/usePbr'
import { dungeonOf } from '../../data/dungeons'
import { FORESTS, type DungeonForest, type Mouth } from '../../data/dungeons/forest'
import { heightAt } from '../../data/world'
import { player } from '../../entities/playerState'
import { boxUv, merge, paint } from '../dungeons/caveModels'
import { glowMaterial } from '../dungeons/glowMaterial'
import { limb } from '../dungeons/rootKit'
import { dungeonLock } from '../../systems/dungeons/progress'
import { useRpg } from '../../systems/rpgStore'
import { MouthSigns } from './MouthSigns'
import { campParts, posts } from './campParts'
import { MOUTHS, mossTop, type Key } from './mouthParts'

/*
 * Rừng hầm ngục cạnh thành: cửa hầm (mouthParts), trại nghỉ và cọc sơn dẫn đường (campParts; xanh 1 vạch = hầm A, đỏ 2 vạch = hầm B).
 * Mỗi khu rừng gộp mỗi vật liệu một mesh và chỉ gắn vào scene khi người chơi ở gần.
 */

const NEAR = 170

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
  const stone = usePbr('cliff_rock', 1)
  const plank = usePbr('weathered_planks', 1)
  const flame = useRef<THREE.Mesh>(null)
  const { geo, solids } = useMemo(() => {
    const kit = new GeoKit<Key>()
    const solids: Collider[] = []
    for (const m of f.mouths) MOUTHS[m.kind](kit, m, solids)
    campParts(kit, f, solids)
    posts(kit, f)
    const geo = kit.build()
    boxUv(geo.rock!, 3)
    mossTop(geo.rock!)
    boxUv(geo.wood!, 1.6)
    if (geo.bark) boxUv(geo.bark, 1.4)
    return { geo, solids }
  }, [f])
  const mats = useMemo(
    () => ({
      rock: new THREE.MeshStandardMaterial({ map: stone.diff, normalMap: stone.nor, vertexColors: true, roughness: 0.9 }),
      // ảnh ván rất tối: nhân sáng để cọc và biển gỗ không thành que than
      wood: new THREE.MeshStandardMaterial({ color: new THREE.Color(1.8, 1.75, 1.7), map: plank.diff, normalMap: plank.nor, vertexColors: true, roughness: 0.9 }),
      bark: barkMaterial(),
      paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }),
      glow: glowMaterial(1.1),
      dark: new THREE.MeshBasicMaterial({ color: '#050805', side: THREE.DoubleSide }),
    }),
    [stone, plank],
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
      <mesh geometry={geo.wood} material={mats.wood} castShadow receiveShadow />
      {geo.bark && <mesh geometry={geo.bark} material={mats.bark} castShadow receiveShadow />}
      <mesh geometry={geo.paint} material={mats.paint} castShadow receiveShadow />
      <mesh geometry={geo.glow} material={mats.glow} />
      <mesh geometry={geo.dark} material={mats.dark} />
      {f.mouths.filter((m) => DOORS[m.kind] && dungeonOf(m.dungeon).open).map((m) => <Door key={m.dungeon} m={m} mat={mats.paint} />)}
      {f.mouths.filter((m) => m.kind === 'tree').map((m) => <Crown key={m.dungeon} m={m} />)}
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
/** Cánh cổng cọc của tổ goblin (s = ±1), bản lề ở mép ngoài */
const stakeLeaf = (s: 1 | -1) =>
  merge([
    ...[0.2, 0.55, 0.9, 1.25].map((x, i) => paint(new THREE.CylinderGeometry(0.15, 0.17, 2.6 + (i % 2) * 0.2, 7).translate(s * x, 1.3, 0), i % 2 ? '#5f4a36' : '#6d553d')),
    ...[0.7, 1.9].map((y) => paint(new THREE.BoxGeometry(1.45, 0.16, 0.1).translate(s * 0.72, y, 0.17), '#4f3d2c')),
  ])
/** Cửa tự mở theo kiểu miệng hầm; cổng cọc xoay quanh bản lề nên không trượt nhiều */
const DOORS: Partial<Record<Mouth['kind'], { leaves: THREE.BufferGeometry[]; z: number; slide: number; turn: number }>> = {
  tree: { leaves: [curtain(1), curtain(-1)], z: 1.06, slide: 0.75, turn: 1.25 },
  camp: { leaves: [stakeLeaf(1), stakeLeaf(-1)], z: 0.1, slide: 1.35, turn: 1.45 },
}
/** Rễ / cổng cọc ở cửa hầm: tự mở sang hai bên khi đủ điều kiện vào */
function Door({ m, mat }: { m: Mouth; mat: THREE.Material }) {
  const open = useRpg((s) => !dungeonLock(s.game, m.dungeon))
  const halves = useRef<(THREE.Mesh | null)[]>([])
  const u = useRef(open ? 1 : 0)
  const d = DOORS[m.kind]!
  useFrame((_, dt) => {
    // chỉ chuyển động khi người chơi đã tới gần, để được thấy rễ tách ra
    const near = Math.hypot(player.x - m.x, player.z - m.z) < 16
    u.current += ((open && near ? 1 : 0) - u.current) * Math.min(1, dt * 1.6)
    halves.current.forEach((h, i) => {
      if (!h) return
      const s = i ? -1 : 1
      h.position.x = s * u.current * d.slide
      h.rotation.y = s * u.current * d.turn
      h.scale.x = 1 - u.current * 0.35
    })
  })
  return (
    <group position={[m.x, heightAt(m.x, m.z), m.z]} rotation-y={m.facing}>
      <group position-z={d.z}>
        {d.leaves.map((g, i) => <mesh key={i} ref={(x) => void (halves.current[i] = x)} geometry={g} material={mat} castShadow />)}
      </group>
    </group>
  )
}

/** Vỏ cây lấy từ mẫu sồi đang dùng trong rừng, không tải thêm ảnh */
function barkMaterial() {
  const src = cachedTreeTemplate(CROWN.preset, CROWN.seed, CROWN.detail).branches.material as THREE.MeshPhongMaterial
  return new THREE.MeshStandardMaterial({ map: src.map, normalMap: src.normalMap, vertexColors: true, roughness: 0.95, side: THREE.DoubleSide })
}
const CROWN = { preset: 'Oak Medium', seed: 7, detail: IS_MOBILE ? 0.2 : 0.3, height: 21 }
/** Tán cây cổ thụ: một cây sồi khổng lồ trồng lọt trong thân rỗng, thân mẫu bị vỏ ngoài che kín */
function Crown({ m }: { m: Mouth }) {
  const t = useMemo(() => cachedTreeTemplate(CROWN.preset, CROWN.seed, CROWN.detail), [])
  const s = CROWN.height / t.height
  return (
    <group position={[m.x - Math.sin(m.facing) * 2.4, heightAt(m.x, m.z) - 0.5, m.z - Math.cos(m.facing) * 2.4]} scale={s}>
      <mesh geometry={t.branches.geometry} material={t.branches.material} castShadow />
      <mesh geometry={t.leaves.geometry} material={t.leaves.material} castShadow receiveShadow />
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
