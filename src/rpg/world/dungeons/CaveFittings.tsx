import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { IS_MOBILE } from '../../../shared/engine/config'
import { mulberry32 } from '../../../shared/engine/random'
import { ORES, RARITY, itemDef, type Rarity } from '../../data/items'
import { battle } from '../../entities/battle'
import { BOULDER_R, FUSE, hazards } from '../../entities/dungeons/hazards'
import { player } from '../../entities/playerState'
import { nodeReady } from '../../systems/gathering'
import { useRpg } from '../../systems/rpgStore'
import type { FloorLayout, Poi, PoiKind } from '../../systems/dungeons/layout'
import type { OreSpot } from '../gather'
import { boulderGeometry, BASIN, BOOM_SHROOM, CHAINS, CHEST_BODY, CHEST_LID, GLOW_SHROOM, KEY_GEO, LAMP_SHROOM, LEVER_ARM, LEVER_BASE, PEDESTAL, SHAFT, shaftMaterial } from './caveModels'
import { currentChest, useCave } from './caveRun'
import { linkBlocked, live } from './caveRooms'
import { POOL_GEO, slimePoolMaterial, slimeTime } from './slimeMaterial'

/*
 * Đồ có trạng thái trong tầng: cửa đá trồi lên, vũng nhầy, nấm nổ, đá lăn, rương, suối, cần gạt, nấm đèn, quặng.
 * Mỗi loại một InstancedMesh hoặc một mesh đã gộp; ma trận ghi thẳng trong một useFrame duy nhất.
 */

const BARS = [-1.95, -1.3, -0.65, 0, 0.65, 1.3, 1.95]
const BAR_H = 2.7
const ORE_GEO = boulderGeometry(8, 3).scale(1.1, 1.1, 1.1)
const BOULDER_GEO = boulderGeometry(3).scale(BOULDER_R * 1.6, BOULDER_R * 1.6, BOULDER_R * 1.6)
const DISC = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2)

const m = new THREE.Matrix4()
const q = new THREE.Quaternion()
const e = new THREE.Euler()
const p = new THREE.Vector3()
const s = new THREE.Vector3()
const c = new THREE.Color()
const put = (x: number, y: number, z: number, rx: number, ry: number, rz: number, sx: number, sy = sx, sz = sx) => m.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), s.set(sx, sy, sz))
const done = (mesh: THREE.InstancedMesh, n: number) => {
  mesh.count = n
  mesh.visible = n > 0
  mesh.instanceMatrix.needsUpdate = true
}

const ORDER = Object.keys(RARITY) as Rarity[]
/** Màu ánh sáng khi bật nắp: theo món hiếm nhất trong rương */
function bestColor() {
  const v = currentChest()
  let best = 0
  for (const x of [...v.items, ...v.choices.flatMap((c) => c.options)]) best = Math.max(best, ORDER.indexOf(x.rarity ?? (itemDef(x.id).slot === 'relic' ? ORDER[ORDER.length - 1] : ORDER[0])))
  return best > 0 ? RARITY[ORDER[best]].color : '#ffe2a0'
}

export function CaveFittings({ l, ores, stone, glow, floorAt, bar, barMat, dust, kegs }: { /** `shrooms` là thùng thuốc, DenFittings vẽ */ kegs?: boolean; bar: THREE.BufferGeometry; barMat: THREE.Material; /** màu bụi / đom đóm lơ lửng */ dust: string;  l: FloorLayout; ores: OreSpot[]; stone: THREE.Material; glow: THREE.Material; floorAt: (x: number, z: number) => number }) {
  const bars = useRef<THREE.InstancedMesh>(null)
  const cluster = useRef<THREE.InstancedMesh>(null)
  const pools = useRef<THREE.InstancedMesh>(null)
  const acid = useRef<THREE.InstancedMesh>(null)
  const booms = useRef<THREE.InstancedMesh>(null)
  const balls = useRef<THREE.InstancedMesh>(null)
  const lamps = useRef<THREE.InstancedMesh>(null)
  const bases = useRef<THREE.InstancedMesh>(null)
  const arms = useRef<THREE.InstancedMesh>(null)
  const oreMesh = useRef<THREE.InstancedMesh>(null)
  const tide = useRef<THREE.Mesh>(null)
  const lid = useRef<THREE.Mesh>(null)
  const shine = useRef<THREE.Mesh>(null)
  const chains = useRef<THREE.Mesh>(null)
  const key = useRef<THREE.Mesh>(null)
  const portal = useRef<THREE.Mesh>(null)
  const spring = useRef<THREE.Mesh>(null)

  const mats = useMemo(
    () => ({
      slime: slimePoolMaterial('#4f9a3c', '#3f8a2c'),
      acid: slimePoolMaterial('#b8c62a', '#a8b81a'),
      water: slimePoolMaterial('#3aa6c8', '#2a90c0'),
      painted: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15 }),
      gold: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.6, emissive: '#7a4a00', emissiveIntensity: 0.6 }),
      shaft: shaftMaterial('#bfe8d0', 0.3),
      gate: shaftMaterial('#8fd0ff', 0.75),
      chest: shaftMaterial(bestColor(), 1.1),
    }),
    [],
  )
  useEffect(() => () => Object.values(mats).forEach((x) => x.dispose()), [mats])

  const of = useMemo(() => (k: PoiKind) => l.pois.filter((x) => x.kind === k), [l])
  const one = (k: PoiKind): Poi | undefined => of(k)[0]
  const gates = useMemo(() => l.links.flatMap((k) => k.gates.map((g, i) => ({ g, k, i, lift: 0 }))), [l])
  const clusters = useMemo(() => of('cluster').map((x) => ({ x, k: l.links.find((k) => k.lock === 'cluster' && k.a === x.room)! })), [of, l])
  const slime = useMemo(() => l.pools.filter((x) => !x.acid), [l])
  const acids = useMemo(() => l.pools.filter((x) => x.acid), [l])
  const chest = one('chest')
  const exit = one('exit')
  const port = one('portal')
  const well = one('spring')
  const keyAt = one('key')
  const lamp = useMemo(() => of('lamp'), [of])
  const lever = useMemo(() => of('lever'), [of])
  const fin = l.rooms[l.final]
  // rương quay mặt về giữa phòng
  const chestYaw = chest ? Math.atan2(fin.x - chest.x, fin.z - chest.z) : 0
  const state = useRef({ gateV: -1, drain: 1, lid: 0, oreV: '' })

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    const st = state.current
    slimeTime.value = t
    const step = Math.min(1, dt * 6)

    // cửa: chỉ ghi lại ma trận khi có cửa đang chuyển động hoặc phòng đổi trạng thái
    let moving = st.gateV !== live.version
    for (const a of gates) {
      const want = live.rooms[a.g.room]?.locked || (a.k.lock === 'goal' && a.i === 1 && linkBlocked(a.k)) ? 1 : 0
      if (Math.abs(want - a.lift) > 0.002) {
        a.lift += (want - a.lift) * step
        moving = true
      } else a.lift = want
    }
    if (moving && bars.current) {
      st.gateV = live.version
      let n = 0
      for (const a of gates) {
        if (a.lift < 0.01) continue
        const cx = Math.cos(a.g.rotY)
        const sx = Math.sin(a.g.rotY)
        const y = floorAt(a.g.x, a.g.z) - BAR_H * (1 - a.lift) - 0.1
        BARS.forEach((o, i) => bars.current!.setMatrixAt(n++, put(a.g.x + cx * o, y, a.g.z - sx * o, ((i % 3) - 1) * 0.07, i * 1.3, ((i * 7) % 5 - 2) * 0.03, 1, BAR_H * (0.86 + ((i * 5) % 4) * 0.05), 1)))
      }
      done(bars.current, n)
    }

    if (cluster.current) {
      let n = 0
      for (const a of clusters) {
        if (!linkBlocked(a.k)) continue
        const fuse = live.fuses.find((f) => f.id === a.x.id)
        const pop = fuse ? 1 + (fuse.t / FUSE) * 0.35 + Math.sin(t * 40) * 0.04 : 1
        for (let i = 0; i < 10; i++) {
          const ang = i * 2.4
          const d = 0.35 + (i / 10) * 1.4
          const h = (1.9 - (i / 10) * 0.9) * pop
          cluster.current.setMatrixAt(n++, put(a.x.x + Math.sin(ang) * d, floorAt(a.x.x, a.x.z), a.x.z + Math.cos(ang) * d, Math.cos(ang) * 0.12, ang, -Math.sin(ang) * 0.12, h, h * 1.15, h))
        }
      }
      done(cluster.current, n)
    }

    if (acid.current) {
      st.drain += ((hazards.drained ? 0 : 1) - st.drain) * Math.min(1, dt * 1.2)
      let n = 0
      if (st.drain > 0.02) for (const a of acids) acid.current.setMatrixAt(n++, put(a.x, floorAt(a.x, a.z) + 0.03, a.z, 0, 0, 0, a.r * st.drain, 1, a.r * st.drain))
      done(acid.current, n)
    }

    if (booms.current) {
      let n = 0
      for (const b of hazards.shrooms) {
        if (b.goneUntil > battle.time || !live.visible.includes(b.room)) continue
        const k = b.fuse >= 0 ? 1 + (b.fuse / FUSE) * 0.45 + Math.sin(t * 45) * 0.05 : 1 + Math.sin(t * 2 + b.x) * 0.02
        booms.current.setMatrixAt(n++, put(b.x, floorAt(b.x, b.z), b.z, 0, b.x * 3, 0, 1.05 * k, 0.95 * k, 1.05 * k))
      }
      done(booms.current, n)
    }

    if (balls.current) {
      let n = 0
      for (const b of hazards.boulders) if (b.live) balls.current.setMatrixAt(n++, put(b.x, floorAt(b.x, b.z) + BOULDER_R * 0.9, b.z, -b.roll, 0, 0, 1))
      done(balls.current, n)
    }

    if (lamps.current) {
      let n = 0
      for (const a of lamp) {
        const on = live.used.has(a.id)
        lamps.current.setColorAt(n, c.set(on ? '#ffffff' : '#2e2a22'))
        const k = on ? 1.75 + Math.sin(t * 1.6) * 0.04 : 1.5
        lamps.current.setMatrixAt(n++, put(a.x, floorAt(a.x, a.z), a.z, 0, a.x, 0, k))
      }
      done(lamps.current, n)
      if (lamps.current.instanceColor) lamps.current.instanceColor.needsUpdate = true
    }
    if (bases.current && arms.current) {
      lever.forEach((a, i) => {
        const y = floorAt(a.x, a.z)
        bases.current!.setMatrixAt(i, put(a.x, y, a.z, 0, 0, 0, 1))
        arms.current!.setMatrixAt(i, put(a.x, y + 0.5, a.z, live.used.has(a.id) ? 0.8 : -0.6, 0, 0, 1))
      })
      done(bases.current, lever.length)
      done(arms.current, lever.length)
    }

    if (tide.current) {
      tide.current.visible = hazards.tide >= 0
      tide.current.position.y = hazards.tide
    }

    const ui = useCave.getState()
    if (lid.current) {
      // nắp mở hẳn khi đã nhận rương
      st.lid += ((ui.claimed || live.lid || useRpg.getState().panel === 'cave-chest' ? 1 : 0) - st.lid) * Math.min(1, dt * 7)
      lid.current.rotation.x = -st.lid * 1.9
      if (shine.current) {
        shine.current.visible = st.lid > 0.05 && !ui.claimed
        shine.current.scale.set(0.5, 0.75 * st.lid, 0.5)
      }
    }
    if (chains.current) chains.current.visible = ui.phase !== 'done' && !ui.claimed
    if (portal.current) {
      portal.current.visible = ui.phase === 'done'
      portal.current.rotation.y = t * 0.5
    }
    if (key.current && keyAt) {
      key.current.visible = !live.used.has(keyAt.id)
      key.current.position.y = floorAt(keyAt.x, keyAt.z) + 1.1 + Math.sin(t * 2) * 0.1
      key.current.rotation.y = t * 1.4
    }
    if (spring.current && well) {
      const w = live.used.has(well.id) ? 0.35 : 1
      spring.current.scale.set(1.1, w, 1.1)
      spring.current.position.y = floorAt(well.x, well.z) + 0.04 + 0.22 * w
    }
  })

  // vũng nhầy thường đứng yên: ghi một lần
  useEffect(() => {
    const mesh = pools.current
    if (!mesh) return
    slime.forEach((a, i) => mesh.setMatrixAt(i, put(a.x, floorAt(a.x, a.z) + 0.03, a.z, 0, 0, 0, a.r, 1, a.r)))
    done(mesh, slime.length)
  }, [slime, floorAt])

  // quặng: đổi khi vừa đào hoặc mỏ hồi
  const nodes = useRpg((g) => g.game.nodes)
  useEffect(() => {
    const mesh = oreMesh.current
    if (!mesh) return
    const g = useRpg.getState().game
    ores.forEach((o, i) => {
      mesh.setMatrixAt(i, put(o.x, floorAt(o.x, o.z) + 0.2, o.z, 0, i * 2.1, 0, nodeReady(g, o.key) ? 1 : 0.35))
      mesh.setColorAt(i, c.set(ORES[o.ore].color))
    })
    done(mesh, ores.length)
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [ores, nodes, floorAt])

  const cy = chest ? floorAt(chest.x, chest.z) : 0
  return (
    <>
      <instancedMesh ref={bars} args={[bar, barMat, Math.max(1, gates.length * BARS.length)]} frustumCulled={false} castShadow />
      {clusters.length > 0 && <instancedMesh ref={cluster} args={[GLOW_SHROOM, glow, clusters.length * 10]} frustumCulled={false} />}
      {slime.length > 0 && <instancedMesh ref={pools} args={[POOL_GEO, mats.slime, slime.length]} frustumCulled={false} />}
      {acids.length > 0 && <instancedMesh ref={acid} args={[POOL_GEO, mats.acid, acids.length]} frustumCulled={false} />}
      {l.shrooms.length > 0 && !kegs && <instancedMesh ref={booms} args={[BOOM_SHROOM, glow, l.shrooms.length]} frustumCulled={false} />}
      {l.boulders && <instancedMesh ref={balls} args={[BOULDER_GEO, stone, hazards.boulders.length]} frustumCulled={false} castShadow />}
      {lamp.length > 0 && <instancedMesh ref={lamps} args={[LAMP_SHROOM, glow, lamp.length]} frustumCulled={false} />}
      {lever.length > 0 && (
        <>
          <instancedMesh ref={bases} args={[LEVER_BASE, mats.painted, lever.length]} frustumCulled={false} castShadow />
          <instancedMesh ref={arms} args={[LEVER_ARM, mats.painted, lever.length]} frustumCulled={false} />
        </>
      )}
      {ores.length > 0 && <instancedMesh ref={oreMesh} args={[ORE_GEO, stone, ores.length]} frustumCulled={false} castShadow />}
      {l.goal.type === 'survive' && l.goal.seconds !== undefined && <mesh ref={tide} geometry={DISC} material={mats.slime} position={[fin.x, 0, fin.z]} scale={[fin.hw + 3, 1, fin.hd + 3]} visible={false} />}
      {chest && (
        <group position={[chest.x, cy, chest.z]} rotation-y={chestYaw}>
          <mesh geometry={PEDESTAL} material={stone} receiveShadow />
          <mesh geometry={CHEST_BODY} material={mats.painted} position-y={0.22} castShadow />
          <mesh ref={lid} geometry={CHEST_LID} material={mats.painted} position={[0, 0.95, -0.35]} castShadow />
          <mesh ref={shine} geometry={SHAFT} material={mats.chest} position-y={0.8} visible={false} />
          <mesh ref={chains} geometry={CHAINS} material={mats.painted} position-y={0.22} />
        </group>
      )}
      {keyAt && <mesh ref={key} geometry={KEY_GEO} material={mats.gold} position={[keyAt.x, 1, keyAt.z]} />}
      {well && (
        <group>
          <mesh geometry={BASIN} material={stone} position={[well.x, floorAt(well.x, well.z), well.z]} castShadow />
          <mesh ref={spring} geometry={POOL_GEO} material={mats.water} position={[well.x, 0.2, well.z]} />
        </group>
      )}
      {exit && <mesh geometry={SHAFT} material={mats.shaft} position={[exit.x, floorAt(exit.x, exit.z), exit.z]} />}
      {port && <mesh ref={portal} geometry={SHAFT} material={mats.gate} position={[port.x, floorAt(port.x, port.z), port.z]} visible={false} />}
      <Spores color={dust} />
    </>
  )
}

const SPORES = IS_MOBILE ? 50 : 130
/** Bào tử sáng lơ lửng quanh người chơi: vị trí cuộn vòng trong shader nên CPU không phải làm gì */
function Spores({ color }: { color: string }) {
  const { geo, mat } = useMemo(() => {
    const a = new Float32Array(SPORES * 3)
    const rand = mulberry32(77)
    for (let i = 0; i < a.length; i++) a[i] = rand()
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(a, 3))
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color(color) }, uTime: slimeTime, uAt: { value: new THREE.Vector3() } },
      vertexShader: /* glsl */ `uniform float uTime; uniform vec3 uAt; varying float vA;
        void main(){
          vec3 box = vec3(24., 4.5, 24.);
          vec3 q = position * box + vec3(sin(uTime * .3 + position.y * 30.) * .6, uTime * (.08 + position.x * .12), cos(uTime * .25 + position.x * 30.) * .6);
          vec3 w = mod(q - uAt, box) - box * .5 + uAt;
          w.y = uAt.y + mod(q.y, box.y) + .15;
          vec4 mv = viewMatrix * vec4(w, 1.);
          vA = (.35 + .65 * sin(uTime * 1.5 + position.z * 40.) ) * smoothstep(12., 5., length(w.xz - uAt.xz));
          gl_PointSize = clamp(26. / -mv.z, 1., 7.) * (1. + position.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `uniform vec3 uColor; varying float vA; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(uColor, smoothstep(.5, .05, d) * max(0., vA) * .55); }`,
    })
    return { geo, mat }
  }, [color])
  useEffect(
    () => () => {
      geo.dispose()
      mat.dispose()
    },
    [geo, mat],
  )
  useFrame(() => void (mat.uniforms.uAt.value as THREE.Vector3).set(player.x, player.y, player.z))
  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={3} />
}
