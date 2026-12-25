import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { addColliders, type Collider } from '../../shared/engine/colliders'
import { usePbr } from '../../shared/engine/usePbr'
import type { GuildMat } from '../../shared/guild/kit'
import { useGuildMaterials } from '../../shared/guild/materials'
import { IS_MOBILE } from '../../shared/engine/config'
import { cityOf } from '../data/cities'
import { ORES, itemDef } from '../data/items'
import { MONSTERS } from '../data/monsters'
import { OUT, OUT_GATE, outskirtsOf, trailX, type Outskirts as Layout } from '../data/outskirts'
import { questDef } from '../data/quests'
import { STREET, GATE_Z } from '../data/town'
import { spawnMob } from '../entities/battle'
import { BattleDriver } from '../entities/BattleDriver'
import { BattleFx, WorldLabels } from '../entities/BattleFx'
import { MobViews } from '../entities/MobViews'
import { player } from '../entities/playerState'
import { explore, gatherHerb, nodeReady } from '../systems/gathering'
import { onInteract } from '../systems/interact'
import { useRpg, type Interactable } from '../systems/rpgStore'
import { seedOf } from '../core/rng'
import { sfx } from '../core/audio'
import { mining, nearestOre } from './gather'
import { GATE_HALF, WALL_Z, buildOuterWall, outerWallColliders } from './outerWall'
import { gateSignTex } from './townSigns'
import { groundGeometry, groundMaterial, rockGeometry } from './forestParts'
import { OutskirtsForest } from './OutskirtsForest'
import { Herbs } from './Herbs'
import { runtime, type SceneRuntime } from './runtime'
import { setMapProvider, townLayer, type MapLayer } from './mapData'
import { travelTo } from './travel'

/*
 * Ngoại ô thành phố hiện tại: rừng (OutskirtsForest), đá, mỏ quặng, thảo dược, trại quái, điểm khám phá nhiệm vụ.
 * Đá / mỏ là InstancedMesh, thảo dược ở Herbs; quái dùng chung hệ thống trận đánh.
 */

const ROCK_GEO = rockGeometry(3)
const ORE_GEO = rockGeometry(8, 0.85).scale(1.15, 1.15, 1.15)
const SPOT_GEO = new THREE.BoxGeometry(0.7, 0.5, 0.5).translate(0, 0.25, 0)
const SPOT_MAT = new THREE.MeshStandardMaterial({ color: '#9a6a3a', emissive: '#5a3a10', emissiveIntensity: 0.4 })

const floorAt = () => 0

function nodeColliders(l: Layout): Collider[] {
  return [
    ...l.trees.map((t): Collider => ({ kind: 'circle', x: t.x, z: t.z, r: t.kind === 'oak' ? 0.6 : 0.45 })),
    ...l.logs.map((g): Collider => ({ kind: 'box', x: g.x, z: g.z, rotY: g.r, hw: g.len / 2, hd: 0.34 })),
    ...l.rocks.filter((r) => r.s > 0.8).map((r): Collider => ({ kind: 'circle', x: r.x, z: r.z, r: 0.5 * r.s })),
    ...l.ores.map((o): Collider => ({ kind: 'circle', x: o.x, z: o.z, r: 0.6 })),
    ...outerWallColliders(),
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

/** Đường mòn cho bản đồ (cùng công thức trailX với nền) */
const TRAIL_PTS = Array.from({ length: 41 }, (_, i) => ({ x: trailX(-i * 2.9), z: -i * 2.9 }))

/** Phần tĩnh của bản đồ ngoại ô, dựng một lần khi vào scene */
function outskirtsMap(l: Layout): MapLayer {
  const c = cityOf(l.city)
  const ores = [...new Set(l.ores.map((o) => o.ore))]
  return {
    title: `${c.name} Outskirts`,
    subtitle: `Recommended level ${c.levels[0]}–${c.levels[1]}`,
    theme: 'land',
    rects: [
      { x0: OUT.x0, x1: OUT.x1, z0: OUT.z0, z1: 0, color: '#b3c486', kind: 'ground' },
      { x0: OUT.x0, x1: -GATE_HALF, z0: 0, z1: 1.6, color: '#a89c88', kind: 'building' },
      { x0: GATE_HALF, x1: OUT.x1, z0: 0, z1: 1.6, color: '#a89c88', kind: 'building' },
    ],
    paths: [
      { pts: TRAIL_PTS, width: 4, color: '#a98d5c' },
      { pts: TRAIL_PTS, width: 3, color: '#d2b985' },
    ],
    trees: l.trees.map((t) => ({ x: t.x, z: t.z, r: t.s * 1.5, kind: t.kind === 'pine' ? 'pine' : t.kind === 'aspen' ? 'aspen' : 'broad' })),
    places: [
      ...l.herbs.map((h) => ({ x: h.x, z: h.z, icon: '', color: '#5fd06a', small: true })),
      ...l.ores.map((o) => ({ x: o.x, z: o.z, icon: '', color: ORES[o.ore].color, small: true })),
      { x: l.landmark.x, z: l.landmark.z, icon: '🏚️', label: 'Old Windmill', color: '#8a5a34' },
      ...l.camps.map((k) => {
        const m = MONSTERS[k.mobs[0].id]
        return { x: k.x, z: k.z, icon: k.mobs.some((b) => b.elite) ? '👹' : '⚔️', label: `${m.name} Lv ${m.level}`, color: '#c0392b' }
      }),
      { x: OUT_GATE.x, z: OUT_GATE.z, icon: '🚪', label: `To ${c.name}`, color: '#8a5a34' },
    ],
    marks: [],
    legend: [
      { icon: '🚪', label: 'Town gate' },
      { icon: '⚔️', label: 'Monster camp' },
      { icon: '👹', label: 'Elite camp' },
      { icon: '🏚️', label: 'Landmark' },
      { icon: '', label: 'Herbs', color: '#5fd06a' },
      ...ores.map((o) => ({ icon: '', label: ORES[o].name, color: ORES[o].color })),
    ],
    cx: 0,
    cz: (OUT.z0 + OUT.z1) / 2,
    w: OUT.x1 - OUT.x0 + 6,
    h: OUT.z1 - OUT.z0 + 6,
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
  const W = OUT.x1 - OUT.x0 + 60
  const D = OUT.z1 - OUT.z0 + 60
  const grass = usePbr('leafy_grass', 50)
  const dirt = usePbr('forest_ground_04', 12)
  const stone = usePbr('rocky_terrain_02', 1)
  const groundGeo = useMemo(() => groundGeometry(l, W, D, (OUT.z0 + OUT.z1) / 2), [l, W, D])
  const groundMat = useMemo(() => groundMaterial({ grass: grass.diff, grassNor: grass.nor, dirt: dirt.diff }, c.palette.grass), [grass, dirt, c])
  const rockMat = useMemo(() => new THREE.MeshStandardMaterial({ map: stone.diff, normalMap: stone.nor, color: '#c9c2b6', roughness: 0.95 }), [stone])
  // quặng: cùng texture đá, nhuộm màu khoáng theo từng mỏ (instanceColor)
  const oreMat = useMemo(() => new THREE.MeshStandardMaterial({ map: stone.diff, normalMap: stone.nor, roughness: 0.6, metalness: 0.25 }), [stone])
  useEffect(() => () => groundGeo.dispose(), [groundGeo])
  useEffect(() => () => [groundMat, rockMat, oreMat].forEach((m) => m.dispose()), [groundMat, rockMat, oreMat])

  const rocks = useRef<THREE.InstancedMesh>(null)
  const ores = useRef<THREE.InstancedMesh>(null)
  const spots = useRef<THREE.InstancedMesh>(null)

  useInstances(rocks, l.rocks.map((r) => ({ ...r, y: 0.15 * r.s })), [l])
  // mỏ / cỏ đã cạn thì thu nhỏ lại, hồi thì hiện lại
  const g = useRpg.getState().game
  useInstances(ores, l.ores.map((o) => ({ ...o, s: nodeReady(g, o.key) ? 1 : 0.35, y: 0.2 })), [l, nodes, clock])
  const spotList = useMemo(() => activeSpots(l), [l, quests]) // eslint-disable-line react-hooks/exhaustive-deps
  useInstances(spots, spotList, [spotList])
  useLayoutEffect(() => {
    const c2 = new THREE.Color()
    l.ores.forEach((o, i) => ores.current?.setColorAt(i, c2.set(ORES[o.ore].color)))
    if (ores.current?.instanceColor) ores.current.instanceColor.needsUpdate = true
  }, [l])

  useEffect(() => addColliders(nodeColliders(l)), [l])
  const herbLabels = useMemo(() => l.herbs.map((h) => ({ key: h.key, x: h.x, z: h.z, text: itemDef(h.herb).name })), [l])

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
      for (const h of l.herbs) if (nodeReady(game, h.key) && Math.hypot(h.x - x, h.z - z) < 1.5) return { kind: 'node', id: h.key, label: `Pick ${itemDef(h.herb).name}` }
      for (const s of activeSpots(l)) if (Math.hypot(s.x - x, s.z - z) < 1.8) return { kind: 'node', id: `spot:${s.id}`, label: s.label }
      return null
    }
    const rt: SceneRuntime = {
      combat: true,
      floorAt,
      findNear,
      area: (x, _y, z) => (Math.hypot(x, z - 0) < 10 ? `${c.name} — Outskirts gate` : z < -80 ? `${c.name} — Deep wilds` : `${c.name} — Outskirts`),
      oreNear: (x, z, facing) => nearestOre(l.ores, x, z, facing),
      bound: (p) => {
        p.x = Math.max(OUT.x0 + 1, Math.min(OUT.x1 - 1, p.x))
        p.z = Math.max(OUT.z0 + 1, Math.min(OUT.z1, p.z))
      },
    }
    runtime.current = rt
    const map = outskirtsMap(l)
    setMapProvider(() => ({ ...map, marks: activeSpots(l).map((s) => ({ x: s.x, z: s.z, text: '!' as const })) }))
    const offExit = onInteract('exit', () => travelTo('town', { x: STREET.cx, z: GATE_Z + 3.2, facing: 0 }, c.name))
    const offNode = onInteract('node', (t) => {
      if (t.kind !== 'node') return
      if (t.id.startsWith('spot:')) {
        const r = useRpg.getState().act((g2) => explore(g2, t.id.slice(5)), { save: true })
        if (r.ok) sfx('success')
        return
      }
      const h = l.herbs.find((n) => n.key === t.id)
      if (h) {
        const r = useRpg.getState().act((g2) => gatherHerb(g2, h.key, h.herb), { save: true })
        if (r.ok) sfx('pickup')
      }
    })
    return () => {
      offExit()
      offNode()
      mining.key = ''
      setMapProvider(townLayer)
    }
  }, [l, c])

  return (
    <>
      <BattleDriver zone={c.index} inDungeon={false} seed={seedOf('out', city)} />
      <mesh position-y={-0.02} geometry={groundGeo} material={groundMat} receiveShadow />
      <CityWall name={c.name} roof={c.palette.roof} awning={c.palette.awning} />
      <OutskirtsForest l={l} />
      <instancedMesh ref={rocks} args={[ROCK_GEO, rockMat, l.rocks.length]} castShadow receiveShadow />
      <instancedMesh ref={ores} args={[ORE_GEO, oreMat, l.ores.length]} castShadow receiveShadow />
      <Herbs herbs={l.herbs} />
      <instancedMesh ref={spots} args={[SPOT_GEO, SPOT_MAT, Math.max(1, l.spots.length)]} castShadow />
      <Landmark x={l.landmark.x} z={l.landmark.z} roof={c.palette.roof} />
      <MobViews floorAt={floorAt} />
      <BattleFx floorAt={floorAt} />
      <WorldLabels floorAt={floorAt} nodes={herbLabels} />
    </>
  )
}

const SIGN_GEO = new THREE.PlaneGeometry(3.6, 0.9).rotateY(Math.PI)
/** Vật liệu nào đổ bóng */
const WALL_CAST: Partial<Record<GuildMat, boolean>> = { stone: true, roof: true, plaster: !IS_MOBILE }

/** Tường thành + cổng phía bắc (đứng ở cổng bấm E để về thị trấn) */
function CityWall({ name, roof, awning }: { name: string; roof: string; awning: string }) {
  const mats = useGuildMaterials()
  const geos = useMemo(() => buildOuterWall({ roof, awning }), [roof, awning])
  const sign = useMemo(() => new THREE.MeshStandardMaterial({ map: gateSignTex(name), roughness: 0.8 }), [name])
  useEffect(() => () => Object.values(geos).forEach((g) => g.dispose()), [geos])
  useEffect(() => () => sign.dispose(), [sign])
  return (
    <>
      {(Object.keys(geos) as GuildMat[]).map((key) => (
        <mesh key={key} geometry={geos[key]} material={mats[key]} castShadow={WALL_CAST[key] ?? false} receiveShadow />
      ))}
      <mesh geometry={SIGN_GEO} material={sign} position={[0, 5.55, WALL_Z - 0.86]} />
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
