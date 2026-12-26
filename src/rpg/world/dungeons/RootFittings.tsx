import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { canvasTexture } from '../../../shared/engine/meshUtils'
import { battle } from '../../entities/battle'
import { LASH_STAY, clearRoots, cloudOn, roots } from '../../entities/dungeons/rootHazards'
import { player } from '../../entities/playerState'
import { sampleField, type Field } from '../../systems/dungeons/floorShape'
import type { FloorLayout, PoiKind } from '../../systems/dungeons/layout'
import { live } from './caveRooms'
import { glowMaterial } from './glowMaterial'
import { STEPS, carried, puzzle } from './rootGoals'
import { FIRE, KNOB, LASH_ROOT, LEAVES, NEST, POST, RINGS, RING_HUB, SAP, SEED, SPROUT, TORCH, TURN_POST, VALVE_BASE, VALVE_WHEEL } from './rootProps'

/*
 * Đồ có trạng thái của hầm rễ. Vật chỉ có ở một tầng thì chỉ dựng ở tầng đó, nên mỗi tầng thêm vài lượt vẽ.
 */

const FRUIT = new THREE.IcosahedronGeometry(0.42, 2)
/** Khối mây: bầu dẹt, mép mờ dần theo góc nhìn */
const PUFF = new THREE.IcosahedronGeometry(1, 3)
const PUFFS = 4
const KNOBS = ['#f0402c', '#3fc04a', '#3c8cf0'].map((c) => new THREE.Color(c))
const LEAF_ON = new THREE.Color('#d8ff7a')
const LEAF_OFF = new THREE.Color('#6f7a3a')

const m = new THREE.Matrix4()
const q = new THREE.Quaternion()
const e = new THREE.Euler()
const p = new THREE.Vector3()
const s = new THREE.Vector3()
const put = (x: number, y: number, z: number, rx: number, ry: number, rz: number, sx: number, sy = sx, sz = sx) => m.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), s.set(sx, sy, sz))
const done = (mesh: THREE.InstancedMesh | null, n: number) => {
  if (!mesh) return
  mesh.count = n
  mesh.visible = n > 0
  mesh.instanceMatrix.needsUpdate = true
}
type Mesh = THREE.InstancedMesh | null

const cloudMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `varying vec3 vN; varying vec3 vV;
      void main(){ vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.); vN = normalMatrix * mat3(instanceMatrix) * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `varying vec3 vN; varying vec3 vV;
      void main(){
        float d = abs(dot(normalize(vN), normalize(vV)));
        // đứng trong mây thì phần sát camera tan bớt để còn thấy đường
        float near = smoothstep(.6, 3.5, length(vV));
        gl_FragColor = vec4(.86, .76, .26, d * d * .34 * near);
      }`,
  })

/** Vân gỗ đồng tâm trên sàn phòng tròn */
const treeRings = () =>
  canvasTexture(512, 512, (g) => {
    g.translate(256, 256)
    for (let r = 250; r > 4; r -= 7 + Math.sin(r * 0.7) * 3) {
      g.beginPath()
      for (let a = 0; a <= 6.3; a += 0.12) {
        const k = r + Math.sin(a * 3 + r * 0.02) * 4 + Math.sin(a * 7) * 1.5
        g.lineTo(Math.cos(a) * k, Math.sin(a) * k)
      }
      g.lineWidth = r % 3 > 1.5 ? 3 : 1.4
      g.strokeStyle = `rgba(38, 20, 8, ${0.5 * Math.min(1, (256 - r) / 40)})`
      g.stroke()
    }
  })
const FLOOR_DISC = new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2)

export function RootFittings({ l, field, wood, floorAt }: { l: FloorLayout; field: Field; wood: THREE.Material; floorAt: (x: number, z: number) => number }) {
  const refs = useRef<Record<string, Mesh>>({})
  const set = (k: string) => (x: Mesh) => void (refs.current[k] = x)
  const hand = useRef<THREE.Mesh>(null)
  const plate = useRef<THREE.Group>(null)
  const sprout = useRef<THREE.Mesh>(null)
  const flies = useRef<THREE.Mesh>(null)
  const mats = useMemo(
    () => ({
      painted: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }),
      glow: glowMaterial(1.1),
      fire: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
      cloud: cloudMaterial(),
      knob: new THREE.MeshBasicMaterial({ toneMapped: false }),
      fruit: new THREE.MeshStandardMaterial({ color: '#7a3a22', roughness: 0.6, emissive: '#5a1a08' }),
      leaf: [0, 1, 2].map(() => new THREE.MeshBasicMaterial({ color: LEAF_OFF, toneMapped: false })),
      rings: new THREE.MeshBasicMaterial({ map: treeRings(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
      fly: new THREE.MeshBasicMaterial({ color: '#ffe98a', transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }),
    }),
    [],
  )
  useEffect(
    () => () => {
      mats.rings.map?.dispose()
      Object.values(mats).flat().forEach((x) => x.dispose())
      clearRoots()
    },
    [mats],
  )

  const of = useMemo(() => {
    const by = (k: PoiKind) => l.pois.filter((x) => x.kind === k)
    // đuốc quay mặt vào phòng: ngược hướng gần vách nhất
    const torch = by('torch').map((x) => {
      const gx = sampleField(field, x.x + 0.5, x.z) - sampleField(field, x.x - 0.5, x.z)
      const gz = sampleField(field, x.x, x.z + 0.5) - sampleField(field, x.x, x.z - 0.5)
      const k = Math.hypot(gx, gz) || 1
      return { x: x.x + (gx / k) * 0.75, z: x.z + (gz / k) * 0.75, yaw: Math.atan2(-gx, -gz) }
    })
    const valve = by('valve').map((x) => ({ ...x, yaw: Math.atan2(l.rooms[x.room].x - x.x, l.rooms[x.room].z - x.z), spin: 0 }))
    return { torch, valve, seed: by('seed'), nest: by('spore-nest'), ring: by('ring'), plate: by('rings')[0], hint: by('hint')[0] }
  }, [l, field])
  const fin = l.rooms[l.final]
  const angles = useRef(puzzle.rings.map((v) => (v / STEPS) * Math.PI * 2))

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    const R = refs.current
    let n = 0
    let f = 0
    for (const a of roots.strikes) {
      if (!a.live) continue
      const y = floorAt(a.x, a.z)
      if (a.fruit) {
        if (a.t < a.warn) R.fruit?.setMatrixAt(f++, put(a.x, y + 0.3 + (1 - a.t / a.warn) * 9, a.z, t * 4, a.x, 0, a.r * 0.8))
        continue
      }
      // đất nứt: đầu rễ nhú dần, tới lúc quật thì vọt lên, xong rút xuống
      const up = a.t < a.warn ? (a.t / a.warn) * 0.14 : Math.min(1, (a.t - a.warn) / 0.08) * (1 - Math.max(0, (a.t - a.warn - LASH_STAY * 0.55) / (LASH_STAY * 0.45)))
      R.lash?.setMatrixAt(n++, put(a.x, y - 2 * (1 - up) * 0.95, a.z, 0, a.x * 5 + a.z, 0, a.r * 0.85, 1, a.r * 0.85))
    }
    done(R.lash, n)
    done(R.fruit, f)

    n = 0
    if (R.cloud)
      for (const c of roots.clouds) {
        if (!cloudOn(c) || (c.room >= 0 && !live.visible.includes(c.room))) continue
        const fade = c.until === Infinity ? 1 : Math.min(1, (c.until - battle.time) / 0.8)
        for (let i = 0; i < PUFFS; i++) {
          const a = i * 1.571 + t * 0.12 + c.x
          const d = c.r * 0.42
          R.cloud.setMatrixAt(n++, put(c.x + Math.sin(a) * d, floorAt(c.x, c.z) + 0.75 + Math.sin(t * 0.8 + i * 2) * 0.15, c.z + Math.cos(a) * d, 0, a, 0, c.r * 0.68 * fade, c.r * 0.46 * fade, c.r * 0.68 * fade))
        }
      }
    done(R.cloud, n)

    n = 0
    if (R.post)
      for (const a of roots.posts) {
        const back = a.goneUntil - battle.time
        // gãy thì sụp nhanh, 1.5 giây cuối trồi lên lại
        const up = back <= 0 ? 1 : back > 24.6 ? (back - 24.6) / 0.4 : Math.max(0, 1 - back / 1.5) * 0.6
        if (up > 0.01) R.post.setMatrixAt(n++, put(a.x, floorAt(a.x, a.z) - 5.4 * (1 - up), a.z, 0, a.x, 0, a.r / 1.15, 1, a.r / 1.15))
      }
    done(R.post, n)

    // lửa: đuốc trên vách + ổ đang cháy
    n = 0
    if (R.fire) {
      for (const a of of.torch) {
        const k = 1 + Math.sin(t * 13 + a.x) * 0.12
        R.fire.setMatrixAt(n++, put(a.x + Math.sin(a.yaw) * 0.24, floorAt(a.x, a.z) + 2.14, a.z + Math.cos(a.yaw) * 0.24, 0, t * 2 + a.x, 0, 1.15, 1.2 * k, 1.15))
      }
      for (const a of of.nest) if (live.used.has(a.id)) R.fire.setMatrixAt(n++, put(a.x, floorAt(a.x, a.z) + 0.25, a.z, 0, t * 1.5, 0, 2.6, 1.6 + Math.sin(t * 11 + a.z) * 0.25, 2.6))
      done(R.fire, n)
    }
    n = 0
    if (R.nest)
      for (const a of of.nest) {
        const burnt = live.used.has(a.id)
        const k = burnt ? 0.55 : 1.1 + Math.sin(t * 1.7 + a.x) * 0.04
        R.nest.setMatrixAt(n++, put(a.x, floorAt(a.x, a.z), a.z, 0, a.x, 0, k, burnt ? 0.4 : k, k))
      }
    done(R.nest, n)

    n = 0
    for (const a of of.seed) {
      if (live.used.has(a.id)) continue
      const up = carried(a.id) ? 1.05 : 0.65 + Math.sin(t * 2.2 + a.x) * 0.08
      R.seed?.setMatrixAt(n++, put(a.x, floorAt(a.x, a.z) + up, a.z, 0, t * 1.3, 0.2, 1.25))
    }
    done(R.seed, n)

    n = 0
    let sap = 0
    for (const a of of.valve) {
      const on = live.used.has(a.id)
      a.spin += ((on ? 7 : 0) - a.spin) * Math.min(1, dt * 2)
      const y = floorAt(a.x, a.z)
      R.valve?.setMatrixAt(n, put(a.x, y, a.z, 0, a.yaw, 0, 1.15))
      R.wheel?.setMatrixAt(n++, put(a.x + Math.sin(a.yaw) * 0.72, y + 0.83, a.z + Math.cos(a.yaw) * 0.72, 0, a.yaw, a.spin, 1.1))
      if (on) R.sap?.setMatrixAt(sap++, put(a.x, y, a.z, 0, a.yaw, 0, 1.15, 1.15, 1.15))
    }
    done(R.valve, n)
    done(R.wheel, n)
    done(R.sap, sap)

    if (plate.current) {
      for (let i = 0; i < 3; i++) {
        const want = (puzzle.rings[i] / STEPS) * Math.PI * 2
        const now = angles.current[i]
        const d = Math.atan2(Math.sin(want - now), Math.cos(want - now))
        angles.current[i] = now + d * Math.min(1, dt * 6)
        plate.current.children[i].rotation.y = angles.current[i]
        mats.leaf[i].color.lerp(puzzle.rings[i] === 0 ? LEAF_ON : LEAF_OFF, Math.min(1, dt * 6))
      }
    }
    if (flies.current && of.hint) {
      const on = !puzzle.solved && puzzle.time > 0
      flies.current.visible = on
      flies.current.position.y = floorAt(of.hint.x, of.hint.z) + 1.2 + Math.sin(t * 1.4) * 0.2
      flies.current.scale.setScalar((puzzle.time < 90 ? 0.4 : 1) * (1 + Math.sin(t * 5) * 0.15))
    }
    if (sprout.current) {
      const w = roots.ward
      const k = 1.15 + Math.sin(t * 1.5) * 0.02 - w.flash * 0.6
      sprout.current.scale.set(k, k * (w.on ? 0.55 + 0.45 * (w.hp / w.max) : 1), k)
      sprout.current.rotation.z = Math.sin(t * 0.9) * 0.03 + w.flash * Math.sin(t * 60) * 0.3
    }
    // đuốc đang cầm: lửa đi theo tay phải
    if (hand.current) {
      const on = roots.torch > 0
      hand.current.visible = on
      if (on) {
        const a = player.facing
        hand.current.position.set(player.x + Math.sin(a) * 0.35 - Math.cos(a) * 0.42, player.y + 1.25, player.z + Math.cos(a) * 0.35 + Math.sin(a) * 0.42)
        // sắp tắt thì nhỏ dần
        const k = Math.min(1, 0.35 + roots.torch / 8)
        hand.current.scale.set(k, k * (1.1 + Math.sin(t * 14) * 0.15), k)
      }
    }
  })

  // màu núm và đuốc đứng yên: ghi một lần
  useEffect(() => {
    const R = refs.current
    of.torch.forEach((a, i) => R.torch?.setMatrixAt(i, put(a.x, floorAt(a.x, a.z), a.z, 0, a.yaw, 0, 1)))
    done(R.torch, of.torch.length)
    of.ring.forEach((a, i) => {
      const yaw = Math.atan2(of.plate.x - a.x, of.plate.z - a.z)
      R.turn?.setMatrixAt(i, put(a.x, floorAt(a.x, a.z), a.z, 0, yaw, 0, 1))
      R.knob?.setMatrixAt(i, put(a.x, floorAt(a.x, a.z), a.z, 0, yaw, 0, 1))
      R.knob?.setColorAt(i, KNOBS[i])
    })
    done(R.turn, of.ring.length)
    done(R.knob, of.ring.length)
  }, [of, floorAt])

  const disc = of.plate ? l.rooms[of.plate.room] : fin.shape === 'arena' ? fin : null
  return (
    <>
      <instancedMesh ref={set('lash')} args={[LASH_ROOT, wood, roots.strikes.length]} frustumCulled={false} castShadow />
      <instancedMesh ref={set('cloud')} args={[PUFF, mats.cloud, (l.clouds.length + 8) * PUFFS]} frustumCulled={false} renderOrder={2} />
      {l.goal.type === 'boss' && <instancedMesh ref={set('fruit')} args={[FRUIT, mats.fruit, roots.strikes.length]} frustumCulled={false} castShadow />}
      {l.posts.length > 0 && <instancedMesh ref={set('post')} args={[POST, wood, l.posts.length]} frustumCulled={false} castShadow receiveShadow />}
      {of.nest.length > 0 && (
        <>
          <instancedMesh ref={set('nest')} args={[NEST, mats.painted, of.nest.length]} frustumCulled={false} castShadow />
          <instancedMesh ref={set('torch')} args={[TORCH, mats.painted, Math.max(1, of.torch.length)]} frustumCulled={false} />
          <instancedMesh ref={set('fire')} args={[FIRE, mats.fire, of.torch.length + of.nest.length]} frustumCulled={false} renderOrder={3} />
          <mesh ref={hand} geometry={FIRE} material={mats.fire} visible={false} renderOrder={3} />
        </>
      )}
      {of.seed.length > 0 && <instancedMesh ref={set('seed')} args={[SEED, mats.glow, of.seed.length]} frustumCulled={false} />}
      {of.valve.length > 0 && (
        <>
          <instancedMesh ref={set('valve')} args={[VALVE_BASE, mats.painted, of.valve.length]} frustumCulled={false} castShadow />
          <instancedMesh ref={set('wheel')} args={[VALVE_WHEEL, mats.painted, of.valve.length]} frustumCulled={false} />
          <instancedMesh ref={set('sap')} args={[SAP, mats.glow, of.valve.length]} frustumCulled={false} />
        </>
      )}
      {of.plate && (
        <>
          <group ref={plate} position={[of.plate.x, floorAt(of.plate.x, of.plate.z) + 0.02, of.plate.z]}>
            {RINGS.map((g, i) => (
              <group key={i}>
                <mesh geometry={g} material={mats.painted} receiveShadow />
                <mesh geometry={LEAVES[i]} material={mats.leaf[i]} />
              </group>
            ))}
            <mesh geometry={RING_HUB} material={mats.painted} receiveShadow />
          </group>
          <instancedMesh ref={set('turn')} args={[TURN_POST, mats.painted, 3]} frustumCulled={false} castShadow />
          <instancedMesh ref={set('knob')} args={[KNOB, mats.knob, 3]} frustumCulled={false} />
          <mesh ref={flies} geometry={KNOB} material={mats.fly} position={[of.hint.x, 1, of.hint.z]} visible={false} />
        </>
      )}
      {l.goal.type === 'defend' && <mesh ref={sprout} geometry={SPROUT} material={mats.glow} position={[fin.x, floorAt(fin.x, fin.z), fin.z]} castShadow />}
      {disc && <mesh geometry={FLOOR_DISC} material={mats.rings} position={[disc.x, floorAt(disc.x, disc.z) + 0.045, disc.z]} scale={disc.hw * 0.86} renderOrder={0} />}
    </>
  )
}
