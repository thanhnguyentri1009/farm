import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { setFieldCollider, addColliders } from '../../../shared/engine/colliders'
import { IS_MOBILE } from '../../../shared/engine/config'
import { usePbr } from '../../../shared/engine/usePbr'
import { dungeonOf } from '../../data/dungeons'
import { cityOf } from '../../data/cities'
import { BattleDriver } from '../../entities/BattleDriver'
import { BattleFx, WorldLabels } from '../../entities/BattleFx'
import { CaveMobs } from '../../entities/dungeons/CaveMobs'
import { DenMobs } from '../../entities/dungeons/DenMobs'
import { RootMobs } from '../../entities/dungeons/RootMobs'
import { roots } from '../../entities/dungeons/rootHazards'
import { battle } from '../../entities/battle'
import { player } from '../../entities/playerState'
import { onInteract } from '../../systems/interact'
import type { Interactable } from '../../systems/rpgStore'
import { groundAt, reliefTop } from '../../systems/dungeons/layout'
import { mining, nearestOre } from '../gather'
import { setMapProvider, townLayer } from '../mapData'
import { runtime } from '../runtime'
import { WALL_TOP, buildCave, buildProps, type Chunk, type Prop } from './caveGeometry'
import { BAR_GEO, GLOW_SHROOM, LAMP_SHROOM, SPIKE_GEO, boulderGeometry } from './caveModels'
import { DenFittings } from './DenFittings'
import { GROUND_TORCH, HIDE_TENT, SCRAP, SHORING, STAKE_BAR } from './denProps'
import { RootFittings } from './RootFittings'
import { SporeClouds } from './SporeClouds'
import { ROOTLET, ROOT_BAR, WALL_ROOT } from './rootProps'
import { cave, useCave } from './caveRun'
import { sceneReady } from '../travel'
import { CaveFittings } from './CaveFittings'
import { glowMaterial } from './glowMaterial'
import { caveMap, oreSpots } from './caveMap'
import { hookBattle, linkBlocked, live, noteSeen, resetRooms, usePoi as activatePoi, useablePoi } from './caveRooms'

/*
 * Scene một tầng hang: nền / vách / trần theo phòng, đồ trang trí instanced, ánh sáng, va chạm, nối luật chơi.
 * Chỉ phòng đang đứng và phòng nối trực tiếp được vẽ.
 */

const ROCK = boulderGeometry(5, 2)
/** Đèn nấm thật theo người chơi (cộng đèn mang theo = 4 đèn điểm) */
const LAMPS = 3
/** Bộ hình theo kiểu hầm: texture vách / nền, tông màu, ánh sáng, sương */
const LOOKS = {
  grotto: { wallTex: 'rocky_terrain_02', floorTex: 'rocky_terrain_02', floor: '#d2d2ca', wall: '#c2cbcb', ceil: '#8f9a9c', prop: '#b7c2ae', fog: '#050a0a', sky: '#a8cfe0', ground: '#2c3a2a', hemi: 2.5, sun: '#cfe8dc', carry: 38, sight: 34 },
  roots: { wallTex: 'weathered_planks', floorTex: 'forest_ground_04', floor: '#b8977a', wall: '#c08c5c', ceil: '#8a6a4a', prop: '#b89c80', fog: '#120b06', sky: '#f0d4a4', ground: '#6a4a2c', hemi: 3.6, sun: '#ffe2b0', carry: 50, sight: 46 },
  den: { wallTex: 'rocky_terrain_02', floorTex: 'forest_ground_04', floor: '#b39a80', wall: '#c4a484', ceil: '#7e6a58', prop: '#b8a48e', fog: '#0f0905', sky: '#f2cfa0', ground: '#74543a', hemi: 3.9, sun: '#ffd9a4', carry: 48, sight: 48 },
}
/** Hình lặp theo kiểu hầm: vật sát vách, vật trên trần, cửa chặn, bụi lơ lửng */
const KITS = {
  grotto: { side: SPIKE_GEO, top: SPIKE_GEO, bar: BAR_GEO, dust: '#99ffb8' },
  roots: { side: WALL_ROOT, top: ROOTLET, bar: ROOT_BAR, dust: '#ffd76a' },
  den: { side: SHORING, top: SPIKE_GEO, bar: STAKE_BAR, dust: '#ff9a4a' },
}
type Look = (typeof LOOKS)['grotto']
const REACH = 2.2

/** InstancedMesh chỉ chứa các vật thuộc phòng đang thấy; nạp lại khi đổi phòng */
function RoomInstances({ geo, mat, items, shadow }: { geo: THREE.BufferGeometry; mat: THREE.Material; items: Prop[]; shadow?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const seen = useRef(-1)
  useFrame(() => {
    const mesh = ref.current
    if (!mesh || seen.current === live.version) return
    seen.current = live.version
    let n = 0
    for (const p of items) {
      if (!live.visible.includes(p.room)) continue
      mesh.setMatrixAt(n, p.m)
      mesh.setColorAt(n++, p.c)
    }
    mesh.count = n
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[geo, mat, Math.max(1, items.length)]} frustumCulled={false} castShadow={shadow && !IS_MOBILE} receiveShadow={!IS_MOBILE} />
}

function Chunks({ list, mat, cast }: { list: Chunk[]; mat: THREE.Material; cast?: boolean }) {
  const group = useRef<THREE.Group>(null)
  const seen = useRef(-1)
  useFrame(() => {
    if (!group.current || seen.current === live.version) return
    seen.current = live.version
    group.current.children.forEach((c, i) => (c.visible = live.visible.includes(list[i].room)))
  })
  return (
    <group ref={group}>
      {list.map((c) => (
        <mesh key={c.room} geometry={c.geo} material={mat} castShadow={cast} receiveShadow />
      ))}
    </group>
  )
}

export function CaveScene() {
  // giữ tầng lúc mount: cave.built đổi sang tầng kế trong khi màn hình đang tối dần
  const [built] = useState(() => cave.built!)
  const l = built.layout
  const def = dungeonOf(cave.dungeon)
  const scene = useThree((s) => s.scene)
  const kind = def.look ?? 'grotto'
  const rooty = kind === 'roots'
  const look = LOOKS[kind]
  const kit = KITS[kind]
  const rock = usePbr('rocky_terrain_02', 1)
  const side = usePbr(look.wallTex, 1)
  const under = usePbr(look.floorTex, 1)
  const plank = usePbr('weathered_planks', 1)
  // luật chơi phải sẵn sàng trước lần vẽ đầu; reset trong BattleDriver xoá danh sách quái nên sinh quái sau nó (effect bên dưới)
  const geo = useMemo(() => buildCave(l, built.field), [l, built])
  const props = useMemo(() => buildProps(l, built.field), [l, built])
  useEffect(() => () => geo.dispose(), [geo])
  const mats = useMemo(() => {
    const stone = (color: string, rough: number, t = side) =>
      new THREE.MeshStandardMaterial({ map: t.diff, normalMap: t.nor, roughnessMap: t.arm, roughness: rough, color, vertexColors: true, normalScale: new THREE.Vector2(1.5, 1.5) })
    return {
      floor: stone(look.floor, 0.8, under),
      wall: stone(look.wall, 0.85),
      ceil: stone(look.ceil, 1, rooty ? under : side),
      prop: new THREE.MeshStandardMaterial({ map: rock.diff, normalMap: rock.nor, roughness: 0.75, color: look.prop }),
      wood: new THREE.MeshStandardMaterial({ map: plank.diff, normalMap: plank.nor, roughness: 0.85, color: kind === 'den' ? '#d0a878' : look.wall }),
      painted: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }),
      // nấm: màu đỉnh × phát sáng cùng màu
      glow: glowMaterial(1.35),
    }
  }, [rock, side, under, plank, look, rooty, kind])
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats])

  const floorAt = useMemo(() => (x: number, z: number) => groundAt(l.relief, x, z), [l])
  const dark = l.goal.target === 'lamp'

  useEffect(() => setFieldCollider({ ...built.field, top: WALL_TOP + reliefTop(l.relief) }), [built, l])

  // sinh phòng sau khi BattleDriver (con, effect chạy trước) đã reset trận
  useEffect(() => {
    resetRooms(built)
    return hookBattle()
  }, [built])

  const ores = useMemo(() => oreSpots(l, cityOf(def.city).ores), [l, def])
  useEffect(() => addColliders(ores.map((o) => ({ kind: 'circle' as const, x: o.x, z: o.z, r: 0.7 }))), [ores])
  useEffect(() => {
    const findNear = (): Interactable | null => {
      for (const p of l.pois) {
        if (Math.hypot(p.x - player.x, p.z - player.z) > (p.kind === 'cluster' ? 3.4 : REACH)) continue
        const label = useablePoi(p)
        if (label) return { kind: 'node', id: `cave:${p.id}`, label, hold: p.kind === 'chest' && !useCave.getState().claimed }
      }
      return null
    }
    runtime.current = {
      combat: true,
      floorAt,
      findNear,
      area: () => `${def.name} — Floor ${cave.floor}`,
      oreNear: (x, z, facing) => nearestOre(ores, x, z, facing),
    }
    setMapProvider(() => caveMap(l, def.name, ores))
    const off = onInteract('node', (t) => {
      if (t.kind === 'node' && t.id.startsWith('cave:')) activatePoi(t.id.slice(5))
    })
    return () => {
      off()
      mining.key = ''
      setMapProvider(townLayer)
    }
  }, [l, def, floorAt, ores])

  // sau vài khung hình (shader đã biên dịch) mới cho màn chờ sáng lên
  const frames = useRef(0)
  useFrame(() => {
    if (++frames.current === 3) sceneReady()
  })

  return (
    <>
      <BattleDriver zone={1} inDungeon seed={l.seed} />
      <CaveLight glow={props.glow} light={def.theme.light} dark={dark} scene={scene} look={look} />
      <Chunks list={geo.floor} mat={mats.floor} />
      <Chunks list={geo.wall} mat={mats.wall} />
      <Chunks list={geo.ceil} mat={mats.ceil} />
      <RoomInstances geo={ROCK} mat={mats.prop} items={props.rocks} shadow />
      <RoomInstances geo={kit.side} mat={kind === 'grotto' ? mats.prop : mats.wood} items={props.spikes} shadow />
      <RoomInstances geo={kit.top} mat={rooty ? mats.wood : mats.prop} items={props.icicles} />
      <RoomInstances geo={rooty ? LAMP_SHROOM : kind === 'den' ? GROUND_TORCH : GLOW_SHROOM} mat={kind === 'den' ? mats.painted : mats.glow} items={props.caps} />
      {props.tents.length > 0 && <RoomInstances geo={HIDE_TENT} mat={mats.painted} items={props.tents} shadow />}
      {props.scrap.length > 0 && <RoomInstances geo={SCRAP} mat={mats.painted} items={props.scrap} shadow />}
      <Blockers />
      <CaveFittings l={l} ores={ores} stone={mats.prop} glow={mats.glow} floorAt={floorAt} bar={kit.bar} barMat={kind === 'grotto' ? mats.prop : mats.wood} dust={kit.dust} kegs={kind === 'den'} />
      {rooty && <RootFittings l={l} field={built.field} wood={mats.wood} floorAt={floorAt} />}
      {kind === 'den' && <DenFittings l={l} torches={props.caps} floorAt={floorAt} />}
      <SporeClouds l={l} floorAt={floorAt} />
      {/* quái ngẫu nhiên: hầm nào cũng gặp được mọi loài; loài vắng mặt thì mesh ẩn */}
      <CaveMobs floorAt={floorAt} />
      <RootMobs floorAt={floorAt} />
      <DenMobs floorAt={floorAt} />
      <BattleFx floorAt={floorAt} />
      <WorldLabels floorAt={floorAt} />
    </>
  )
}

/** Ánh sáng: nền mờ theo màu hang, một đèn đổ bóng từ trên, đèn mang theo, 3 đèn nấm gần nhất */
function CaveLight({ glow, light, dark, scene, look }: { look: Look;  glow: { room: number; x: number; y: number; z: number }[]; light: string; dark: boolean; scene: THREE.Scene }) {
  const lamp = useRef<THREE.PointLight>(null)
  const sun = useRef<THREE.DirectionalLight>(null)
  const pool = useRef<(THREE.PointLight | null)[]>([])
  const acc = useRef(1)
  const fogFar = useRef(dark ? 11 : look.sight)
  const fog = useMemo(() => new THREE.Fog(look.fog, dark ? 2 : 7, dark ? 11 : look.sight), [dark, look])
  useLayoutEffect(() => {
    const old = { fog: scene.fog, bg: scene.background, env: scene.environment }
    scene.fog = fog
    scene.background = new THREE.Color(look.fog)
    scene.environment = null
    return () => {
      scene.fog = old.fog
      scene.background = old.bg
      scene.environment = old.env
    }
  }, [scene, fog, look])
  const base = dark ? 20 : look.carry
  const order = useMemo(() => glow.map((g) => ({ g, d: 0 })), [glow])
  useFrame((_, dt) => {
    const L = lamp.current
    if (L) {
      L.position.set(player.x, player.y + 3.1, player.z)
      // cầm đuốc thì sáng hơn và bập bùng
      if (roots.torch > 0) L.intensity = look.carry * (1.5 + Math.sin(battle.time * 17) * 0.06)
      else if (L.intensity !== base) L.intensity = base
    }
    const s = sun.current
    if (s) {
      // bám theo lưới 2 m để bóng không rung
      const x = Math.round(player.x / 2) * 2
      const z = Math.round(player.z / 2) * 2
      s.target.position.set(x, player.y, z)
      s.position.set(x + 4, player.y + 16, z - 3)
      s.target.updateMatrixWorld()
    }
    // tầng tối: phòng đã thắp nấm đèn thì nhìn xa hơn
    const want = dark && !live.rooms[live.room]?.lit ? 11 : look.sight
    if (Math.abs(fogFar.current - want) > 0.05) {
      fogFar.current += (want - fogFar.current) * Math.min(1, dt * 1.5)
      fog.far = fogFar.current
      fog.near = fogFar.current * 0.2
    }
    acc.current += dt
    if (acc.current > 0.25) {
      acc.current = 0
      noteSeen()
      for (const o of order) o.d = live.visible.includes(o.g.room) ? (o.g.x - player.x) ** 2 + (o.g.z - player.z) ** 2 : 1e9
      order.sort((a, b) => a.d - b.d)
    }
    for (let i = 0; i < LAMPS; i++) {
      const p = pool.current[i]
      const o = order[i]
      if (!p || !o) continue
      const near = o.d < 500 && !(dark && !live.rooms[o.g.room]?.lit && o.d > 60)
      // đổi chỗ khi đang tắt để không thấy đèn nhảy
      const same = p.position.x === o.g.x && p.position.z === o.g.z
      p.intensity += ((same && near ? 9 : 0) - p.intensity) * Math.min(1, dt * 7)
      if (!same && p.intensity < 0.4) p.position.set(o.g.x, o.g.y, o.g.z)
    }
  })
  return (
    <>
      <hemisphereLight args={[look.sky, look.ground, dark ? 0.7 : look.hemi]} />
      <directionalLight ref={sun} color={look.sun} intensity={dark ? 0.4 : 1.3} castShadow shadow-mapSize={IS_MOBILE ? [512, 512] : [1024, 1024]} shadow-camera-left={-15} shadow-camera-right={15} shadow-camera-top={15} shadow-camera-bottom={-15} shadow-camera-near={9.8} shadow-camera-far={30} shadow-bias={-0.0008} shadow-normalBias={0.05} />
      <pointLight ref={lamp} color="#ffe0b0" intensity={base} distance={dark ? 10 : 15} decay={1.5} />
      {Array.from({ length: LAMPS }, (_, i) => (
        <pointLight key={i} ref={(p) => void (pool.current[i] = p)} color={light} intensity={0} distance={11} decay={1.5} />
      ))}
    </>
  )
}

/** Va chạm của cửa đang đóng và cụm nấm chặn đường; chỉ dựng lại khi trạng thái phòng đổi */
function Blockers() {
  const [v, setV] = useState(-1)
  useFrame(() => {
    if (v !== live.version) setV(live.version)
  })
  useEffect(() => {
    const l = live.built?.layout
    if (!l) return
    return addColliders([
      ...l.links.flatMap((k) =>
        k.gates.filter((g, i) => live.rooms[g.room]?.locked || (k.lock === 'goal' && i === 1 && linkBlocked(k))).map((g) => ({ kind: 'box' as const, x: g.x, z: g.z, rotY: g.rotY, hw: 3, hd: 0.35 })),
      ),
      ...l.pois.filter((p) => p.kind === 'cluster' && l.links.some((k) => k.lock === 'cluster' && k.a === p.room && linkBlocked(k))).map((p) => ({ kind: 'circle' as const, x: p.x, z: p.z, r: 2.1 })),
    ])
  }, [v])
  return null
}
