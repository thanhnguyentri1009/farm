import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { addColliders } from '../../shared/engine/colliders'
import { cityOf } from '../data/cities'
import { ORES } from '../data/items'
import { MONSTERS } from '../data/monsters'
import { battle, spawnMob, type Mob } from '../entities/battle'
import { BattleDriver } from '../entities/BattleDriver'
import { BattleFx, WorldLabels } from '../entities/BattleFx'
import { MobViews } from '../entities/MobViews'
import { player } from '../entities/playerState'
import { bossCleared, drinkFountain, openChest } from '../systems/dungeon'
import { CORRIDOR, generateFloor, roomAt, type Floor } from '../systems/dungeonGen'
import { nodeReady } from '../systems/gathering'
import { onInteract } from '../systems/interact'
import { useRpg, type Interactable } from '../systems/rpgStore'
import { clone } from '../systems/state'
import { sfx } from '../core/audio'
import { buildDungeon, gateCollider, WALL_H } from './dungeonLayout'
import { dungeonRun, leaveDungeon, nextFloor, showSummary } from './dungeonRun'
import { cancelMining, startMining, stepMining, strikeMining, useGather } from './gather'
import { runtime } from './runtime'
import { setMapProvider, townLayer, type MapLayer } from './mapData'

/*
 * Một tầng hầm ngục: phòng sinh theo hạt giống, cửa phòng chiến đấu khoá tới khi dọn sạch, cầu thang / trùm ở phòng xa nhất.
 * Ánh sáng: một đèn điểm theo người chơi + đuốc phát sáng (không đèn thật) để nhẹ máy.
 */

const THEME: Record<number, { floor: string; wall: string; fog: string; light: string }> = {
  1: { floor: '#3c5a52', wall: '#4f6e66', fog: '#0f1c1a', light: '#bfffe8' },
  2: { floor: '#5a4632', wall: '#6e5840', fog: '#1a130c', light: '#ffd9a8' },
  3: { floor: '#4a4a4e', wall: '#5c5c62', fog: '#101012', light: '#ffe2b8' },
  4: { floor: '#34504c', wall: '#4a6460', fog: '#0c1716', light: '#c8f0e8' },
  5: { floor: '#3a2622', wall: '#4e302a', fog: '#1a0806', light: '#ffb080' },
}

const TORCH_GEO = new THREE.ConeGeometry(0.14, 0.4, 6).rotateX(Math.PI).translate(0, 2.4, 0)
const TORCH_MAT = new THREE.MeshBasicMaterial({ color: '#ffb347', toneMapped: false })
const GATE_GEO = new THREE.BoxGeometry(1, WALL_H, 1)
const GATE_MAT = new THREE.MeshStandardMaterial({ color: '#3a3430', metalness: 0.5, roughness: 0.5 })
const PROP_GEO = {
  chest: new THREE.BoxGeometry(1, 0.7, 0.7).translate(0, 0.35, 0),
  stairs: new THREE.CylinderGeometry(1.4, 1.4, 0.2, 16).translate(0, 0.1, 0),
  portal: new THREE.TorusGeometry(1.1, 0.12, 8, 24).translate(0, 1.4, 0),
  spring: new THREE.CylinderGeometry(1, 1.2, 0.5, 12).translate(0, 0.25, 0),
  ore: new THREE.DodecahedronGeometry(0.7, 0).scale(1, 0.75, 1).translate(0, 0.25, 0),
}
const PROP_MAT = {
  chest: new THREE.MeshStandardMaterial({ color: '#8a5a2a', emissive: '#4a2a00', emissiveIntensity: 0.4 }),
  opened: new THREE.MeshStandardMaterial({ color: '#4a3a2a' }),
  stairs: new THREE.MeshBasicMaterial({ color: '#7fd3ff', transparent: true, opacity: 0.6, toneMapped: false }),
  portal: new THREE.MeshBasicMaterial({ color: '#c7a0ff', toneMapped: false }),
  spring: new THREE.MeshStandardMaterial({ color: '#6fd0ff', emissive: '#2a7aa0', emissiveIntensity: 0.6 }),
  dry: new THREE.MeshStandardMaterial({ color: '#606a70' }),
}
const floorAt = () => 0
const REACH = 2

/** Trạng thái phòng trong tầng (biến module của scene, dựng lại mỗi tầng) */
type RoomState = { cleared: boolean; locked: boolean; visited: boolean; used: boolean; mobs: Mob[] }

const ROOM_ICON: Record<Floor['rooms'][number]['type'], [icon: string, label: string] | null> = {
  start: ['🌀', 'Entrance'],
  stairs: ['🪜', 'Stairs down'],
  boss: ['👑', 'Boss'],
  treasure: ['💰', 'Treasure'],
  rest: ['💧', 'Healing spring'],
  mining: ['⛏️', 'Mining room'],
  combat: null,
}

/** Phòng đã vào hiện đầy đủ; phòng kề chưa vào chỉ hiện khung nét đứt */
function dungeonMap(f: Floor, rooms: RoomState[], name: string): MapLayer {
  const rects: MapLayer['rects'] = []
  const paths: MapLayer['paths'] = []
  const places: MapLayer['places'] = []
  const hinted = new Set<number>()
  for (const [a, b] of f.links) {
    if (!rooms[a].visited && !rooms[b].visited) continue
    paths.push({ pts: [f.rooms[a], f.rooms[b]].map((r) => ({ x: r.x, z: r.z })), width: CORRIDOR, color: '#5d5366' })
    for (const i of [a, b]) if (!rooms[i].visited) hinted.add(i)
  }
  for (const rm of f.rooms) {
    const { visited, locked } = rooms[rm.i]
    if (!visited && !hinted.has(rm.i)) continue
    rects.push({
      x0: rm.x - rm.w / 2, x1: rm.x + rm.w / 2, z0: rm.z - rm.d / 2, z1: rm.z + rm.d / 2,
      color: locked ? '#7a3a32' : visited ? '#6d6275' : '#352e3d', kind: visited ? 'room' : 'unknown',
    })
    const icon = visited ? ROOM_ICON[rm.type] : (['❓', ''] as const)
    if (icon) places.push({ x: rm.x, z: rm.z, icon: icon[0], label: icon[1], color: visited ? '#c9b78e' : '#75697f' })
  }
  const xs = f.rooms.map((r) => r.x)
  const zs = f.rooms.map((r) => r.z)
  return {
    title: name,
    subtitle: `Floor ${f.floor}`,
    theme: 'cave',
    rects,
    paths,
    trees: [],
    places,
    marks: [],
    legend: [...Object.values(ROOM_ICON).flatMap((v) => (v ? [{ icon: v[0], label: v[1] }] : [])), { icon: '❓', label: 'Unexplored' }, { icon: '', label: 'Locked — defeat all monsters', color: '#7a3a32' }],
    cx: (Math.min(...xs) + Math.max(...xs)) / 2,
    cz: (Math.min(...zs) + Math.max(...zs)) / 2,
    w: Math.max(...xs) - Math.min(...xs) + 30,
    h: Math.max(...zs) - Math.min(...zs) + 30,
  }
}

export function DungeonScene() {
  const city = useRpg((s) => s.game.city)
  const c = cityOf(city)
  const theme = THEME[c.index]
  const f = useMemo(() => generateFloor({ zone: c.index, floor: dungeonRun.floor, floors: c.floors, seed: dungeonRun.seed, ores: c.ores, tag: city }), [c, city])
  const build = useMemo(() => buildDungeon(f), [f])
  const rooms = useMemo<RoomState[]>(() => f.rooms.map((r) => ({ cleared: r.mobs.length === 0, locked: false, visited: r.type === 'start', used: false, mobs: [] })), [f])
  const [, redraw] = useState(0)
  const [bossDown, setBossDown] = useState(false)
  const lamp = useRef<THREE.PointLight>(null)
  const mats = useMemo(
    () => ({
      floor: new THREE.MeshStandardMaterial({ color: theme.floor, roughness: 0.95 }),
      wall: new THREE.MeshStandardMaterial({ color: theme.wall, roughness: 0.9 }),
    }),
    [theme],
  )
  const torches = useRef<THREE.InstancedMesh>(null)
  const gates = useRef<THREE.InstancedMesh>(null)

  useEffect(() => addColliders(build.colliders), [build])

  useEffect(() => {
    const m = new THREE.Matrix4()
    build.torches.forEach((t, i) => torches.current?.setMatrixAt(i, m.makeTranslation(t.x, 0, t.z)))
    if (torches.current) torches.current.instanceMatrix.needsUpdate = true
  }, [build])

  // sinh quái theo phòng; nối sự kiện hạ quái để mở cửa phòng / thắng trùm
  useEffect(() => {
    for (const rm of f.rooms) for (const mm of rm.mobs) rooms[rm.i].mobs.push(spawnMob(mm.id, mm.x, mm.z, { elite: mm.elite }))
    const base = battle.onKill
    battle.onKill = (mob) => {
      base?.(mob)
      dungeonRun.kills++
      if (MONSTERS[mob.id].boss) {
        const st = useRpg.getState()
        const g = clone(st.game)
        bossCleared(g, g.city, c.floors)
        st.setGame(g, true)
        // dọn quái phụ còn lại
        for (const x of battle.mobs) if (x.minion && x.state !== 'dead') x.hp = 0
        setBossDown(true)
        showSummary(true)
        sfx('level')
      }
      rooms.forEach((r, i) => {
        if (r.cleared || !r.mobs.length || r.mobs.some((x) => x.state !== 'dead')) return
        r.cleared = true
        if (r.locked) {
          r.locked = false
          useRpg.getState().notify(f.rooms[i].type === 'boss' ? 'The way out opens.' : 'Room cleared! The doors unlock.')
          sfx('door')
        }
        redraw((n) => n + 1)
      })
    }
    return () => {
      battle.onKill = base
    }
  }, [f, rooms, c])

  // khoá cửa khi bước vào phòng chiến đấu còn quái; gỡ khi dọn sạch
  const gateOff = useRef<(() => void) | null>(null)
  const current = useRef(-2)
  useFrame((_, dt) => {
    stepMining(Math.min(dt, 0.1), player.x, player.z)
    const i = roomAt(f, player.x, player.z)
    if (lamp.current) lamp.current.position.set(player.x, 3, player.z)
    if (i !== current.current) {
      current.current = i
      if (i >= 0) {
        const r = rooms[i]
        let changed = !r.visited
        r.visited = true
        const rm = f.rooms[i]
        // chỉ khoá khi đã vào hẳn trong phòng (cách mép ≥ 1.5 m) để không kẹt ở cửa
        if (!r.cleared && !r.locked && (rm.type === 'combat' || rm.type === 'boss') && Math.abs(player.x - rm.x) < rm.w / 2 - 1.5 && Math.abs(player.z - rm.z) < rm.d / 2 - 1.5) {
          r.locked = true
          changed = true
          useRpg.getState().notify(rm.type === 'boss' ? `${MONSTERS[rm.mobs[0].id].name} awakens!` : 'The doors slam shut!', rm.type !== 'boss')
          sfx('door')
          for (const m of r.mobs) if (m.state === 'idle' || m.state === 'patrol') m.state = 'chase'
        } else if (!r.cleared && !r.locked) current.current = -2 // thử lại khi vào sâu hơn
        if (changed) redraw((n) => n + 1)
      }
    }
    if (useGather.getState().active) for (const m of battle.mobs) if (m.state === 'windup' && Math.hypot(m.x - player.x, m.z - player.z) < 3) cancelMining('You were attacked!')
  })

  // cửa khoá: khối va chạm + hình chấn song
  const lockedGates = build.gates.filter((g) => rooms[g.room].locked)
  useEffect(() => {
    gateOff.current?.()
    gateOff.current = lockedGates.length ? addColliders(lockedGates.map(gateCollider)) : null
    const m = new THREE.Matrix4()
    const mesh = gates.current
    if (mesh) {
      lockedGates.forEach((g, k) => mesh.setMatrixAt(k, m.makeScale(g.horizontal ? 0.3 : 3.2, 1, g.horizontal ? 3.2 : 0.3).setPosition(g.x, WALL_H / 2, g.z)))
      mesh.count = lockedGates.length
      mesh.instanceMatrix.needsUpdate = true
    }
    return () => {
      gateOff.current?.()
      gateOff.current = null
    }
  }) // chạy mỗi lần render (render chỉ xảy ra khi phòng khoá / mở)

  // runtime + tương tác
  useEffect(() => {
    const props = () => {
      const out: { id: string; x: number; z: number; label: string }[] = []
      for (const rm of f.rooms) {
        const r = rooms[rm.i]
        if (rm.type === 'start') out.push({ id: 'leave', x: rm.x, z: rm.z + rm.d / 2 - 2, label: 'Leave the dungeon' })
        if (rm.type === 'stairs' && r.cleared) out.push({ id: 'stairs', x: rm.x, z: rm.z, label: `Descend to floor ${f.floor + 1}` })
        if (rm.type === 'boss' && r.cleared) out.push({ id: 'leave', x: rm.x, z: rm.z, label: 'Take the portal home' })
        if (rm.type === 'treasure' && !r.used) out.push({ id: `chest:${rm.i}`, x: rm.x, z: rm.z, label: 'Open the chest' })
        if (rm.type === 'rest' && !r.used) out.push({ id: `spring:${rm.i}`, x: rm.x, z: rm.z, label: 'Drink from the spring' })
      }
      return out
    }
    const findNear = (): Interactable | null => {
      for (const p of props()) if (Math.hypot(p.x - player.x, p.z - player.z) < REACH) return { kind: 'node', id: `dg:${p.id}`, label: p.label }
      const game = useRpg.getState().game
      for (const rm of f.rooms) for (const o of rm.ores) if (Math.hypot(o.x - player.x, o.z - player.z) < REACH) return { kind: 'node', id: o.key, label: nodeReady(game, o.key) ? `Mine ${ORES[o.ore].name}` : 'Depleted rock' }
      return null
    }
    runtime.current = {
      combat: true,
      floorAt,
      findNear,
      area: () => `${c.dungeon} — Floor ${f.floor}${f.last ? ' (deepest)' : ''}`,
    }
    setMapProvider(() => dungeonMap(f, rooms, c.dungeon))
    const off = onInteract('node', (t) => {
      if (t.kind !== 'node') return
      if (useGather.getState().active) return strikeMining()
      const st = useRpg.getState()
      if (t.id === 'dg:leave') return leaveDungeon()
      if (t.id === 'dg:stairs') return nextFloor()
      if (t.id.startsWith('dg:chest:') || t.id.startsWith('dg:spring:')) {
        const i = Number(t.id.split(':')[2])
        const r = t.id.startsWith('dg:chest:') ? st.act((g) => openChest(g, `${f.seed}:${f.floor}:${i}`, c.index, f.floor), { save: true }) : st.act(drinkFountain)
        if (r.ok) {
          rooms[i].used = true
          sfx('success')
          redraw((n) => n + 1)
        }
        return
      }
      for (const rm of f.rooms) for (const o of rm.ores) if (o.key === t.id) return startMining(o.key, o.ore, o.x, o.z)
    })
    return () => {
      off()
      cancelMining()
      setMapProvider(townLayer)
    }
  }, [f, rooms, c])

  return (
    <>
      <BattleDriver zone={c.index} inDungeon seed={f.seed + f.floor} />
      <color attach="background" args={[theme.fog]} />
      <fog attach="fog" args={[theme.fog, 8, 38]} />
      <ambientLight intensity={0.25} color={theme.light} />
      <pointLight ref={lamp} color={theme.light} intensity={30} distance={18} decay={1.6} />
      <mesh geometry={build.floor} material={mats.floor} receiveShadow />
      <mesh geometry={build.walls} material={mats.wall} castShadow receiveShadow />
      <instancedMesh ref={torches} args={[TORCH_GEO, TORCH_MAT, build.torches.length]} />
      <instancedMesh ref={gates} args={[GATE_GEO, GATE_MAT, Math.max(1, build.gates.length)]} frustumCulled={false} />
      {f.rooms.map((rm) => {
        const r = rooms[rm.i]
        if (rm.type === 'treasure') return <mesh key={rm.i} geometry={PROP_GEO.chest} material={r.used ? PROP_MAT.opened : PROP_MAT.chest} position={[rm.x, 0, rm.z]} castShadow />
        if (rm.type === 'rest') return <mesh key={rm.i} geometry={PROP_GEO.spring} material={r.used ? PROP_MAT.dry : PROP_MAT.spring} position={[rm.x, 0, rm.z]} />
        if (rm.type === 'stairs' && r.cleared) return <mesh key={rm.i} geometry={PROP_GEO.stairs} material={PROP_MAT.stairs} position={[rm.x, 0, rm.z]} />
        if (rm.type === 'start') return <mesh key={rm.i} geometry={PROP_GEO.portal} material={PROP_MAT.portal} position={[rm.x, 0, rm.z + rm.d / 2 - 2]} />
        if (rm.type === 'boss' && bossDown) return <mesh key={rm.i} geometry={PROP_GEO.portal} material={PROP_MAT.portal} position={[rm.x, 0, rm.z]} />
        if (rm.type === 'mining') return rm.ores.map((o) => <mesh key={o.key} geometry={PROP_GEO.ore} position={[o.x, 0, o.z]} material={oreMat(o.ore)} castShadow />)
        return null
      })}
      <MobViews floorAt={floorAt} />
      <BattleFx floorAt={floorAt} />
      <WorldLabels floorAt={floorAt} />
    </>
  )
}

const ORE_MATS = new Map<string, THREE.Material>()
function oreMat(ore: keyof typeof ORES) {
  let m = ORE_MATS.get(ore)
  if (!m) ORE_MATS.set(ore, (m = new THREE.MeshStandardMaterial({ color: ORES[ore].color, roughness: 0.6, metalness: 0.3, flatShading: true })))
  return m
}
