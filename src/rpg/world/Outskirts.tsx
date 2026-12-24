import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { addColliders, type Collider } from '../../shared/engine/colliders'
import { usePbr } from '../../shared/engine/usePbr'
import { IS_MOBILE } from '../../shared/engine/config'
import { cityOf } from '../data/cities'
import { ORES, itemDef } from '../data/items'
import { OUT, OUT_GATE, outskirtsOf, trailX, type Outskirts as Layout } from '../data/outskirts'
import { questDef } from '../data/quests'
import { STREET, GATE_Z } from '../data/town'
import { battle, spawnMob } from '../entities/battle'
import { BattleDriver } from '../entities/BattleDriver'
import { BattleFx, WorldLabels } from '../entities/BattleFx'
import { MobViews } from '../entities/MobViews'
import { player } from '../entities/playerState'
import { explore, gatherHerb, nodeReady } from '../systems/gathering'
import { onInteract } from '../systems/interact'
import { useRpg, type Interactable } from '../systems/rpgStore'
import { seedOf } from '../core/rng'
import { sfx } from '../core/audio'
import { cancelMining, startMining, stepMining, strikeMining, useGather } from './gather'
import { runtime, type SceneRuntime } from './runtime'
import { setMapProvider, townLayer, type MapLayer } from './mapData'
import { travelTo } from './travel'

/*
 * Ngoại ô thành phố hiện tại: cây, đá, mỏ quặng, thảo dược, trại quái, điểm khám phá nhiệm vụ.
 * Cây / đá / mỏ đều là InstancedMesh; quái dùng chung hệ thống trận đánh.
 */

const REACH = 1.9
const TRUNK_GEO = new THREE.CylinderGeometry(0.16, 0.24, 1.6, 6).translate(0, 0.8, 0)
const CROWN_GEO = new THREE.ConeGeometry(1.1, 2.6, 7).translate(0, 2.6, 0)
const ROCK_GEO = new THREE.DodecahedronGeometry(0.6, 0)
const ORE_GEO = new THREE.DodecahedronGeometry(0.7, 0).scale(1, 0.75, 1)
const HERB_GEO = new THREE.ConeGeometry(0.22, 0.5, 5).translate(0, 0.25, 0)
const TRUNK_MAT = new THREE.MeshStandardMaterial({ color: '#6b4a2e', roughness: 0.9 })
const CROWN_MAT = new THREE.MeshStandardMaterial({ color: '#4f7a3a', roughness: 0.85, flatShading: true })
const ROCK_MAT = new THREE.MeshStandardMaterial({ color: '#8d877d', roughness: 0.95, flatShading: true })
const ORE_MAT = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.25, flatShading: true })
const HERB_MAT = new THREE.MeshStandardMaterial({ roughness: 0.8, flatShading: true })
const SPOT_GEO = new THREE.BoxGeometry(0.7, 0.5, 0.5).translate(0, 0.25, 0)
const SPOT_MAT = new THREE.MeshStandardMaterial({ color: '#9a6a3a', emissive: '#5a3a10', emissiveIntensity: 0.4 })
const WALL_MAT = new THREE.MeshStandardMaterial({ color: '#9a9184', roughness: 0.95 })
const DOOR_MAT = new THREE.MeshStandardMaterial({ color: '#5a4030', roughness: 0.9 })
const HERB_COLORS: Record<string, string> = { 'herb-moonleaf': '#b9e6c4', 'herb-sunroot': '#e0a24a', 'herb-frostcap': '#8fc6ea' }

const floorAt = () => 0

/** Tường thành phía bắc với cổng mở ở giữa (đứng ở cổng bấm E để về thị trấn) */
const WALL_Z = 1.6
const GATE_HALF = 2.4
function wallBoxes(): Collider[] {
  const w0 = (OUT.x0 - 4 + -GATE_HALF) / 2
  const hw = (-GATE_HALF - (OUT.x0 - 4)) / 2
  return [
    { kind: 'box', x: w0, z: WALL_Z, rotY: 0, hw, hd: 0.6 },
    { kind: 'box', x: -w0, z: WALL_Z, rotY: 0, hw, hd: 0.6 },
    // cổng đóng phía sau người chơi (không đi xuyên ra khỏi scene)
    { kind: 'box', x: 0, z: WALL_Z + 0.6, rotY: 0, hw: GATE_HALF, hd: 0.2 },
  ]
}

function nodeColliders(l: Layout): Collider[] {
  return [
    ...l.trees.map((t): Collider => ({ kind: 'circle', x: t.x, z: t.z, r: 0.35 * t.s })),
    ...l.rocks.filter((r) => r.s > 0.8).map((r): Collider => ({ kind: 'circle', x: r.x, z: r.z, r: 0.5 * r.s })),
    ...l.ores.map((o): Collider => ({ kind: 'circle', x: o.x, z: o.z, r: 0.6 })),
    ...wallBoxes(),
  ]
}

function useInstances(ref: React.RefObject<THREE.InstancedMesh | null>, items: { x: number; z: number; s?: number; r?: number; y?: number }[], deps: unknown[]) {
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const up = new THREE.Vector3(0, 1, 0)
    items.forEach((it, i) => {
      q.setFromAxisAngle(up, it.r ?? (i * 2.4) % 6.28)
      const s = it.s ?? 1
      m.compose(new THREE.Vector3(it.x, it.y ?? 0, it.z), q, new THREE.Vector3(s, s, s))
      mesh.setMatrixAt(i, m)
    })
    mesh.count = items.length
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}

/** Đường mòn: một dải lượn theo trailX */
function trailGeometry() {
  const pts: number[] = []
  const idx: number[] = []
  let i = 0
  for (let z = 1; z >= OUT.z0; z -= 2) {
    const x = trailX(z)
    pts.push(x - 1.6, 0.015, z, x + 1.6, 0.015, z)
    if (i > 0) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2)
    i++
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
const TRAIL_GEO = trailGeometry()

function outskirtsMap(l: Layout): MapLayer {
  return {
    rects: [
      { x0: OUT.x0, x1: OUT.x1, z0: OUT.z0, z1: OUT.z1, color: '#4d6b3a' },
      { x0: -GATE_HALF, x1: GATE_HALF, z0: 0, z1: 2.5, color: '#a39887' },
    ],
    points: [
      ...l.ores.map((o) => ({ x: o.x, z: o.z, color: ORES[o.ore].color, r: 2 })),
      ...l.camps.map((c) => ({ x: c.x, z: c.z, color: '#d8433a', r: 3.5 })),
      { x: OUT_GATE.x, z: OUT_GATE.z, color: '#ffe9a8', r: 3, label: 'To town' },
      ...l.spots.map((s) => ({ x: s.x, z: s.z, color: '#ffd34d', r: 3, label: '?' })),
    ],
    cx: 0,
    cz: (OUT.z0 + OUT.z1) / 2,
    w: OUT.x1 - OUT.x0 + 8,
    h: OUT.z1 - OUT.z0 + 8,
  }
}

/** Điểm khám phá đang cần cho nhiệm vụ đã nhận (chưa nhặt) */
function activeSpots(l: Layout) {
  const q = useRpg.getState().game.quests.active
  return l.spots.filter((s) =>
    q.some((p) => {
      const d = questDef(p.id)
      return d?.kind === 'explore' && s.id.startsWith(d.spot!) && p.count < d.qty && !(p.seen ?? []).includes(s.id)
    }),
  )
}

export function Outskirts() {
  const city = useRpg((s) => s.game.city)
  const l = useMemo(() => outskirtsOf(city), [city])
  const c = cityOf(city)
  const nodes = useRpg((s) => s.game.nodes)
  const clock = useRpg((s) => Math.floor(s.game.clock / 10))
  const quests = useRpg((s) => s.game.quests.active)
  const grass = usePbr('leafy_grass', 50)
  const groundMat = useMemo(() => new THREE.MeshStandardMaterial({ map: grass.diff, normalMap: grass.nor, roughnessMap: grass.arm, color: c.palette.grass }), [grass, c])
  const dirt = usePbr('forest_ground_04', 12)
  const trailMat = useMemo(() => new THREE.MeshStandardMaterial({ map: dirt.diff, color: '#b8a48a', roughness: 1 }), [dirt])
  const crownMat = useMemo(() => {
    const m = CROWN_MAT.clone()
    m.color.set(c.index === 5 ? '#4a3a2e' : c.index === 4 ? '#4a6a4a' : c.index === 3 ? '#4f6a48' : '#4f7a3a')
    return m
  }, [c])

  const trunks = useRef<THREE.InstancedMesh>(null)
  const crowns = useRef<THREE.InstancedMesh>(null)
  const rocks = useRef<THREE.InstancedMesh>(null)
  const ores = useRef<THREE.InstancedMesh>(null)
  const herbs = useRef<THREE.InstancedMesh>(null)
  const spots = useRef<THREE.InstancedMesh>(null)

  useInstances(trunks, l.trees, [l])
  useInstances(crowns, l.trees, [l])
  useInstances(rocks, l.rocks.map((r) => ({ ...r, y: 0.15 * r.s })), [l])
  // mỏ / cỏ đã cạn thì thu nhỏ lại, hồi thì hiện lại
  const g = useRpg.getState().game
  useInstances(ores, l.ores.map((o) => ({ ...o, s: nodeReady(g, o.key) ? 1 : 0.35, y: 0.2 })), [l, nodes, clock])
  useInstances(herbs, l.herbs.map((h) => ({ ...h, s: nodeReady(g, h.key) ? 1 : 0.01 })), [l, nodes, clock])
  const spotList = useMemo(() => activeSpots(l), [l, quests]) // eslint-disable-line react-hooks/exhaustive-deps
  useInstances(spots, spotList, [spotList])
  useLayoutEffect(() => {
    const c2 = new THREE.Color()
    l.ores.forEach((o, i) => ores.current?.setColorAt(i, c2.set(ORES[o.ore].color)))
    l.herbs.forEach((h, i) => herbs.current?.setColorAt(i, c2.set(HERB_COLORS[h.herb] ?? '#9ad07a')))
    if (ores.current?.instanceColor) ores.current.instanceColor.needsUpdate = true
    if (herbs.current?.instanceColor) herbs.current.instanceColor.needsUpdate = true
  }, [l])

  useEffect(() => addColliders(nodeColliders(l)), [l])

  // quái: sinh theo trại sau khi trận đánh được khởi tạo (BattleDriver mount trước)
  useEffect(() => {
    for (const camp of l.camps) camp.mobs.forEach((m, i) => spawnMob(m.id, camp.x + Math.cos(i * 2.1) * 2.5, camp.z + Math.sin(i * 2.1) * 2.5, { elite: m.elite }))
  }, [l])

  // runtime: người chơi dùng sàn / điểm tương tác của ngoại ô
  useEffect(() => {
    const findNear = (): Interactable | null => {
      const { x, z } = player
      if (Math.hypot(x - OUT_GATE.x, z - OUT_GATE.z) < 2.6) return { kind: 'exit', id: 'town', label: `Return to ${c.name}` }
      const game = useRpg.getState().game
      for (const o of l.ores) if (Math.hypot(o.x - x, o.z - z) < REACH) return { kind: 'node', id: o.key, label: nodeReady(game, o.key) ? `Mine ${ORES[o.ore].name}` : 'Depleted rock' }
      for (const h of l.herbs) if (nodeReady(game, h.key) && Math.hypot(h.x - x, h.z - z) < 1.5) return { kind: 'node', id: h.key, label: `Pick ${itemDef(h.herb).name}` }
      for (const s of activeSpots(l)) if (Math.hypot(s.x - x, s.z - z) < 1.8) return { kind: 'node', id: `spot:${s.id}`, label: s.label }
      return null
    }
    const rt: SceneRuntime = {
      combat: true,
      floorAt,
      findNear,
      area: (x, _y, z) => (Math.hypot(x, z - 0) < 10 ? `${c.name} — Outskirts gate` : z < -80 ? `${c.name} — Deep wilds` : `${c.name} — Outskirts`),
      bound: (p) => {
        p.x = Math.max(OUT.x0 + 1, Math.min(OUT.x1 - 1, p.x))
        p.z = Math.max(OUT.z0 + 1, Math.min(OUT.z1, p.z))
      },
    }
    runtime.current = rt
    setMapProvider(() => outskirtsMap(l))
    const offExit = onInteract('exit', () => travelTo('town', { x: STREET.cx, z: GATE_Z + 3.2, facing: 0 }, c.name))
    const offNode = onInteract('node', (t) => {
      if (t.kind !== 'node') return
      if (useGather.getState().active) return strikeMining()
      if (t.id.startsWith('spot:')) {
        const r = useRpg.getState().act((g2) => explore(g2, t.id.slice(5)), { save: true })
        if (r.ok) sfx('success')
        return
      }
      const o = l.ores.find((n) => n.key === t.id)
      if (o) return startMining(o.key, o.ore, o.x, o.z)
      const h = l.herbs.find((n) => n.key === t.id)
      if (h) {
        const r = useRpg.getState().act((g2) => gatherHerb(g2, h.key, h.herb), { save: true })
        if (r.ok) sfx('pickup')
      }
    })
    return () => {
      offExit()
      offNode()
      cancelMining()
      setMapProvider(townLayer)
    }
  }, [l, c])

  useFrame((_, dt) => stepMining(Math.min(dt, 0.1), player.x, player.z))

  // bỏ mỏ đang đào khi bị đánh (quái đến gần)
  useFrame(() => {
    if (!useGather.getState().active) return
    for (const m of battle.mobs) if (m.state === 'windup' && Math.hypot(m.x - player.x, m.z - player.z) < 3) return cancelMining('You were attacked!')
  })

  const W = OUT.x1 - OUT.x0 + 60
  const D = OUT.z1 - OUT.z0 + 60
  return (
    <>
      <BattleDriver zone={c.index} inDungeon={false} seed={seedOf('out', city)} />
      <mesh position={[0, -0.02, (OUT.z0 + OUT.z1) / 2]} rotation-x={-Math.PI / 2} material={groundMat} receiveShadow>
        <planeGeometry args={[W, D]} />
      </mesh>
      <mesh geometry={TRAIL_GEO} material={trailMat} receiveShadow />
      {/* tường thành phía sau cổng */}
      <mesh position={[(OUT.x0 - 4 - GATE_HALF) / 2, 1.6, WALL_Z]} material={WALL_MAT} castShadow receiveShadow>
        <boxGeometry args={[-GATE_HALF - (OUT.x0 - 4), 3.2, 1.2]} />
      </mesh>
      <mesh position={[(OUT.x1 + 4 + GATE_HALF) / 2, 1.6, WALL_Z]} material={WALL_MAT} castShadow receiveShadow>
        <boxGeometry args={[OUT.x1 + 4 - GATE_HALF, 3.2, 1.2]} />
      </mesh>
      <mesh position={[0, 4, WALL_Z]} material={WALL_MAT} castShadow>
        <boxGeometry args={[GATE_HALF * 2 + 1.6, 1.6, 1.4]} />
      </mesh>
      <mesh position={[0, 1.6, WALL_Z + 0.7]} material={DOOR_MAT}>
        <boxGeometry args={[GATE_HALF * 2, 3.2, 0.1]} />
      </mesh>
      <instancedMesh ref={trunks} args={[TRUNK_GEO, TRUNK_MAT, l.trees.length]} castShadow={!IS_MOBILE} />
      <instancedMesh ref={crowns} args={[CROWN_GEO, crownMat, l.trees.length]} castShadow={!IS_MOBILE} />
      <instancedMesh ref={rocks} args={[ROCK_GEO, ROCK_MAT, l.rocks.length]} castShadow receiveShadow />
      <instancedMesh ref={ores} args={[ORE_GEO, ORE_MAT, l.ores.length]} castShadow />
      <instancedMesh ref={herbs} args={[HERB_GEO, HERB_MAT, l.herbs.length]} />
      <instancedMesh ref={spots} args={[SPOT_GEO, SPOT_MAT, Math.max(1, l.spots.length)]} castShadow />
      <Landmark x={l.landmark.x} z={l.landmark.z} roof={c.palette.roof} />
      <MobViews floorAt={floorAt} />
      <BattleFx floorAt={floorAt} />
      <WorldLabels floorAt={floorAt} />
    </>
  )
}

const MILL_WALL = new THREE.MeshStandardMaterial({ color: '#d9cfbd', roughness: 0.9 })
const MILL_BLADE = new THREE.MeshStandardMaterial({ color: '#7a5a3a', roughness: 0.9 })

/** Cối xay gió (mốc của ngoại ô; nhiệm vụ "gói đồ thất lạc" nằm cạnh đây) */
function Landmark({ x, z, roof }: { x: number; z: number; roof: string }) {
  const blades = useRef<THREE.Group>(null)
  const roofMat = useMemo(() => new THREE.MeshStandardMaterial({ color: roof, roughness: 0.8 }), [roof])
  useEffect(() => addColliders([{ kind: 'circle', x, z, r: 2.4 }]), [x, z])
  useFrame((_, dt) => {
    if (blades.current) blades.current.rotation.z += dt * 0.6
  })
  return (
    <group position={[x, 0, z]}>
      <mesh position-y={3.5} material={MILL_WALL} castShadow receiveShadow>
        <cylinderGeometry args={[1.6, 2.2, 7, 10]} />
      </mesh>
      <mesh position-y={8} material={roofMat} castShadow>
        <coneGeometry args={[2, 2.2, 10]} />
      </mesh>
      <group ref={blades} position={[0, 6.6, 2]}>
        {[0, 1].map((i) => (
          <mesh key={i} rotation-z={(i * Math.PI) / 2} position={[0, 0, 0]} material={MILL_BLADE} castShadow>
            <boxGeometry args={[0.5, 7, 0.08]} />
          </mesh>
        ))}
      </group>
    </group>
  )
}
