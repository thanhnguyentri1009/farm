import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { battle } from '../../entities/battle'
import { JET_LEN, SPIKE_DELAY, SPIKE_UP, bombAt, den } from '../../entities/dungeons/denHazards'
import { FUSE, hazards } from '../../entities/dungeons/hazards'
import type { FloorLayout, PoiKind } from '../../systems/dungeons/layout'
import { live } from './caveRooms'
import { freed, hex } from './denGoals'
import { AXE_GEO, BARRICADE, BOMB_GEO, CAGE, CAGE_DOOR, CAULDRON, CRATE, HEX_BOARD, KEG, SIGNS, THRONE, TRAP_PLATE, TRAP_SPIKES, VILLAGER } from './denProps'
import type { Prop } from './caveGeometry'
import { creatureMaterial, rigged } from './rootKit'
import { FIRE } from './rootProps'
import { POOL_GEO, slimePoolMaterial } from './slimeMaterial'
import { roots } from '../../entities/dungeons/rootHazards'

/*
 * Đồ có trạng thái của tổ goblin: chông, rào gỗ, thùng thuốc, vạc, thùng tiếp tế, lồng giam, bảng bùa, rìu và bom đang bay.
 * Vật chỉ có ở một tầng thì chỉ dựng ở tầng đó. Mọi ngọn lửa dùng chung một InstancedMesh.
 */

const m = new THREE.Matrix4()
const q = new THREE.Quaternion()
const e = new THREE.Euler()
const p = new THREE.Vector3()
const s = new THREE.Vector3()
const put = (x: number, y: number, z: number, rx: number, ry: number, rz: number, sx: number, sy = sx, sz = sx) => m.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), s.set(sx, sy, sz))
type Mesh = THREE.InstancedMesh | null
const done = (mesh: Mesh, n: number) => {
  if (!mesh) return
  mesh.count = n
  mesh.visible = n > 0
  mesh.instanceMatrix.needsUpdate = true
}
/** mỗi vệt lửa của lò vẽ bằng bấy nhiêu ngọn */
const JET_FLAMES = 9
const WALK_OUT = 6
/** tấm bẫy nhô khỏi nền gồ ghề */
const FLOOR_LIFT = 0.04

export function DenFittings({ l, torches, floorAt }: { l: FloorLayout; /** đuốc cắm đất quanh phòng */ torches: Prop[]; floorAt: (x: number, z: number) => number }) {
  const refs = useRef<Record<string, Mesh>>({})
  const set = (k: string) => (x: Mesh) => void (refs.current[k] = x)
  const axe = useRef<THREE.Mesh>(null)
  const bomb = useRef<THREE.Mesh>(null)
  const soup = useRef<THREE.Mesh>(null)
  const mats = useMemo(
    () => ({
      painted: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }),
      metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.35 }),
      fire: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
      sign: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
      soup: slimePoolMaterial('#c8702a', '#b8501a'),
      body: creatureMaterial(),
    }),
    [],
  )
  useEffect(() => () => Object.values(mats).forEach((x) => x.dispose()), [mats])
  const folk = useMemo(() => rigged(VILLAGER, 3), [])
  useEffect(() => () => folk.dispose(), [folk])

  const of = useMemo(() => {
    const by = (k: PoiKind) => l.pois.filter((x) => x.kind === k).map((x) => ({ ...x, yaw: Math.atan2(l.rooms[x.room].x - x.x, l.rooms[x.room].z - x.z) }))
    return { crate: by('crate'), cage: by('cage'), hex: by('hex')[0], flames: torches.map((t) => ({ room: t.room, x: t.m.elements[12], y: t.m.elements[13], z: t.m.elements[14] })) }
  }, [l, torches])
  const fin = l.rooms[l.final]
  const throne = l.dungeon === 'goblin_den' && l.goal.type === 'boss' && !l.cauldron
  const doors = useRef<number[]>([])
  const wallV = useRef('')

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    const R = refs.current
    let n = 0
    if (R.spike) {
      for (const a of den.spikes) {
        if (!live.visible.includes(a.room)) continue
        // giẫm: tấm lún nhẹ, rồi chông vọt lên và rút chậm
        const u = a.t - SPIKE_DELAY
        const up = u < 0 ? (a.t >= 0 ? 0.1 : 0) : u < 0.08 ? u / 0.08 : u < SPIKE_UP ? 1 : Math.max(0, 1 - (u - SPIKE_UP) * 2.5)
        const y = floorAt(a.x, a.z) + FLOOR_LIFT
        R.plate?.setMatrixAt(n, put(a.x, y - (a.off ? 0.03 : 0), a.z, 0, a.x * 1.7, 0, 1))
        R.spike.setMatrixAt(n++, put(a.x, y + 0.02, a.z, 0, a.x * 1.7, 0, 1, a.off ? 0.001 : Math.max(0.09, up), 1))
      }
      done(R.plate, n)
      done(R.spike, n)
    }
    if (R.wall) {
      const key = den.walls.map((w) => (w.flash > 0 ? 'f' : w.hp)).join()
      if (key !== wallV.current || den.walls.some((w) => w.flash > 0)) {
        wallV.current = key
        // gãy thì đổ rạp xuống nền
        den.walls.forEach((w, i) => R.wall!.setMatrixAt(i, w.hp > 0 ? put(w.x, floorAt(w.x, w.z), w.z, Math.sin(w.flash * 60) * 0.06, w.rotY, 0, 1) : put(w.x, floorAt(w.x, w.z) + 0.04, w.z, 1.5, w.rotY, 0.1, 1, 0.8, 0.5)))
        done(R.wall, den.walls.length)
      }
    }
    if (R.keg) {
      n = 0
      for (const b of hazards.shrooms) {
        if (b.goneUntil > battle.time || !live.visible.includes(b.room)) continue
        const k = b.fuse >= 0 ? 1 + Math.sin(t * 45) * 0.06 : 1
        R.keg.setMatrixAt(n++, put(b.x, floorAt(b.x, b.z), b.z, 0, b.x * 3, 0, 1.1 * k))
      }
      // thùng Thủ Lĩnh ném: bay vòng cung tới chỗ đánh dấu
      for (const a of roots.strikes) if (a.live && a.boom && !a.hit) {
        const u = Math.min(1, a.t / a.warn)
        R.keg.setMatrixAt(n++, put(a.x + (fin.x - a.x) * (1 - u), floorAt(a.x, a.z) + 1.6 * (1 - u) + Math.sin(u * Math.PI) * 4.5, a.z + (fin.z - a.z) * (1 - u), u * 9, a.x, 0, 0.9))
      }
      done(R.keg, n)
    }

    if (R.fire) {
      n = 0
      for (const a of of.flames) if (live.visible.includes(a.room)) R.fire.setMatrixAt(n++, put(a.x, a.y + 1.8, a.z, 0, t * 2 + a.x, 0, 1.25, 1.3 * (1 + Math.sin(t * 13 + a.x) * 0.14), 1.25))
      if (l.cauldron) for (let i = 0; i < 5; i++) R.fire.setMatrixAt(n++, put(l.cauldron.x + Math.sin(i * 1.257) * 0.62, floorAt(l.cauldron.x, l.cauldron.z) + 0.05, l.cauldron.z + Math.cos(i * 1.257) * 0.62, 0, t + i, 0, 2.2, 1.7 + Math.sin(t * 11 + i * 2) * 0.35, 2.2))
      for (const b of hazards.shrooms) if (b.fuse >= 0) R.fire.setMatrixAt(n++, put(b.x, floorAt(b.x, b.z) + 1.1, b.z, 0, t * 9, 0, 0.9 + (b.fuse / FUSE) * 0.9))
      for (const j of den.jets) {
        if (!j.live || j.t < 1) continue
        const u = (j.t - 1) / 0.6
        for (let i = 0; i < JET_FLAMES; i++) {
          const d = 0.8 + ((i + ((t * 5) % 1)) / JET_FLAMES) * (JET_LEN - 0.8)
          R.fire.setMatrixAt(n++, put(j.x + j.dx * d, floorAt(j.x, j.z) + 0.55 + d * 0.03, j.z + j.dz * d, 1.35, Math.atan2(j.dx, j.dz), 0, (2.6 + d * 0.6) * (1 - u * 0.7), 3.4, (2.6 + d * 0.6) * (1 - u * 0.7)))
        }
      }
      done(R.fire, n)
    }

    if (R.door) {
      n = 0
      of.cage.forEach((a, i) => {
        const at = freed.get(a.id)
        const y = floorAt(a.x, a.z)
        const k = (doors.current[i] = (doors.current[i] ?? 0) + ((at === undefined ? 0 : 1) - (doors.current[i] ?? 0)) * Math.min(1, dt * 4))
        const c = Math.cos(a.yaw)
        const o = Math.sin(a.yaw)
        R.door!.setMatrixAt(i, put(a.x - 0.6 * c + 0.78 * o, y, a.z + 0.6 * o + 0.78 * c, 0, a.yaw - k * 1.9, 0, 1))
        // dân làng: vẫy tay trong lồng, được thả thì chạy ra giữa phòng rồi nhỏ dần
        const since = at === undefined ? 0 : battle.time - at
        if (since > WALK_OUT) return
        const d = Math.max(0, since - 0.5) * 2.6
        const fade = Math.min(1, (WALK_OUT - since) * 1.2)
        folk.getAttribute('iAnim').setXYZW(n, t * 9, d > 0 ? 1 : 0, at === undefined ? 0.75 + Math.sin(t * 7 + i) * 0.25 : d > 0 ? 0 : 1, 0)
        R.folk?.setMatrixAt(n++, put(a.x + o * d, floorAt(a.x + o * d, a.z + c * d) + (d ? 0 : 0.14), a.z + c * d, 0, a.yaw, 0, fade))
      })
      done(R.door, of.cage.length)
      done(R.folk, n)
      folk.getAttribute('iAnim').needsUpdate = true
    }

    if (R.sign0 && of.hex) {
      const a = of.hex
      const y = floorAt(a.x, a.z) + 1.45
      hex.order.forEach((hue, i) => {
        const x = (i - 1) * 0.56
        const lit = hex.solved || i < hex.step
        done(R[`sign${hue}`], 1)
        R[`sign${hue}`]?.setMatrixAt(0, put(a.x + Math.cos(a.yaw) * x + Math.sin(a.yaw) * 0.05, y, a.z - Math.sin(a.yaw) * x + Math.cos(a.yaw) * 0.05, 0, a.yaw, 0, lit ? 1.15 + Math.sin(t * 5) * 0.08 : 0.95))
      })
    }

    if (axe.current) {
      axe.current.visible = den.axe.live
      if (den.axe.live) {
        axe.current.position.set(den.axe.x, floorAt(den.axe.x, den.axe.z) + 1.1, den.axe.z)
        axe.current.rotation.set(Math.PI / 2, 0, t * 22)
      }
    }
    if (bomb.current) {
      const u = bombAt()
      const on = u >= 0
      bomb.current.visible = on
      const b = den.bomb
      if (on) bomb.current.position.set(b.x0 + (b.x - b.x0) * u, floorAt(b.x, b.z) + 1.2 * (1 - u) + Math.sin(u * Math.PI) * 1.8, b.z0 + (b.z - b.z0) * u)
    }
    if (soup.current) soup.current.position.y = (l.cauldron ? floorAt(l.cauldron.x, l.cauldron.z) : 0) + 1.3 + Math.sin(t * 3) * 0.02
  })

  useEffect(() => {
    const R = refs.current
    of.crate.forEach((a, i) => R.crate?.setMatrixAt(i, put(a.x, floorAt(a.x, a.z), a.z, 0, a.yaw + 0.2, 0, 1.05)))
    done(R.crate, of.crate.length)
    of.cage.forEach((a, i) => R.cage?.setMatrixAt(i, put(a.x, floorAt(a.x, a.z), a.z, 0, a.yaw, 0, 1)))
    done(R.cage, of.cage.length)
  }, [of, floorAt])

  const flames = of.flames.length + 5 + l.shrooms.length + den.jets.length * JET_FLAMES
  const cy = l.cauldron ? floorAt(l.cauldron.x, l.cauldron.z) : 0
  return (
    <>
      <instancedMesh ref={set('fire')} args={[FIRE, mats.fire, flames]} frustumCulled={false} renderOrder={3} />
      {l.spikes.length > 0 && (
        <>
          <instancedMesh ref={set('plate')} args={[TRAP_PLATE, mats.painted, l.spikes.length]} frustumCulled={false} receiveShadow />
          <instancedMesh ref={set('spike')} args={[TRAP_SPIKES, mats.metal, l.spikes.length]} frustumCulled={false} />
        </>
      )}
      {l.walls.length > 0 && <instancedMesh ref={set('wall')} args={[BARRICADE, mats.painted, l.walls.length]} frustumCulled={false} castShadow receiveShadow />}
      {(l.shrooms.length > 0 || throne) && <instancedMesh ref={set('keg')} args={[KEG, mats.painted, l.shrooms.length + 8]} frustumCulled={false} castShadow />}
      {of.crate.length > 0 && <instancedMesh ref={set('crate')} args={[CRATE, mats.painted, of.crate.length]} frustumCulled={false} castShadow />}
      {of.cage.length > 0 && (
        <>
          <instancedMesh ref={set('cage')} args={[CAGE, mats.painted, of.cage.length]} frustumCulled={false} castShadow />
          <instancedMesh ref={set('door')} args={[CAGE_DOOR, mats.painted, of.cage.length]} frustumCulled={false} />
          <instancedMesh ref={set('folk')} args={[folk, mats.body, 3]} frustumCulled={false} castShadow />
        </>
      )}
      {of.hex && (
        <>
          <mesh geometry={HEX_BOARD} material={mats.painted} position={[of.hex.x, floorAt(of.hex.x, of.hex.z), of.hex.z]} rotation-y={of.hex.yaw} castShadow />
          {SIGNS.map((g, i) => <instancedMesh key={i} ref={set(`sign${i}`)} args={[g, mats.sign, 1]} frustumCulled={false} />)}
        </>
      )}
      {l.cauldron && (
        <group position={[l.cauldron.x, 0, l.cauldron.z]}>
          <mesh geometry={CAULDRON} material={mats.painted} position-y={cy} castShadow />
          <mesh ref={soup} geometry={POOL_GEO} material={mats.soup} scale={[0.98, 0.5, 0.98]} />
        </group>
      )}
      {throne && (
        <>
          <mesh geometry={THRONE} material={mats.painted} position={[fin.x, floorAt(fin.x, fin.z + 13.5), fin.z + fin.hd - 2.2]} rotation-y={Math.PI} castShadow />
          <mesh ref={axe} geometry={AXE_GEO} material={mats.metal} scale={2.2} visible={false} castShadow />
        </>
      )}
      <mesh ref={bomb} geometry={BOMB_GEO} material={mats.metal} visible={false} />
    </>
  )
}
