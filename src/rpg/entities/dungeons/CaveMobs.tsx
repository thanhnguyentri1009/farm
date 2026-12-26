import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { MONSTERS } from '../../data/monsters'
import { ELITE_RING, merge, paint } from '../../world/dungeons/caveModels'
import { slimeBodyMaterial, slimeTime } from '../../world/dungeons/slimeMaterial'
import { noise } from '../../systems/dungeons/floorShape'
import type { SceneRuntime } from '../../world/runtime'
import { battle, type Mob } from '../battle'
import { sim } from '../playerState'

/*
 * Hình quái Hang Nhầy bằng InstancedMesh: mọi slime trong tầng chỉ tốn 3 lượt vẽ (vỏ trong mờ, nhân, vỏ đá),
 * dơi 1 lượt. Phồng xẹp, nhảy, bẹp khi chết đều là phép co giãn ma trận nên không cần xương.
 */

const MAX = 32
/** Thân: bán cầu dẹt đáy phẳng, bán kính 0.5, cao ~0.75 */
const BODY = (() => {
  const g = new THREE.SphereGeometry(0.5, 26, 16)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    let y = p.getY(i) + 0.28
    // đáy bè ra như giọt nước nằm trên đất
    const low = Math.max(0, 0.3 - y)
    const k = 1 + low * 0.5
    if (y < 0) y *= 0.12
    p.setXYZ(i, p.getX(i) * k, y, p.getZ(i) * k)
  }
  g.computeVertexNormals()
  return g
})()
/** Nhân bên trong: khối sẫm, hai "mắt" lơ lửng phía trước, bọt khí */
const CORE = merge([
  paint(new THREE.IcosahedronGeometry(0.17, 2).scale(1.1, 0.8, 1).translate(0, 0.24, -0.06), '#5a5a5a'),
  ...[-1, 1].map((s) => paint(new THREE.SphereGeometry(0.062, 10, 8).scale(1, 1.35, 0.8).translate(s * 0.15, 0.38, 0.45), '#0d0f0c')),
  ...[-1, 1].map((s) => paint(new THREE.SphereGeometry(0.02, 6, 5).translate(s * 0.15 + 0.02, 0.42, 0.5), '#ffffff')),
  ...[[0.22, 0.5, 0.05, 0.03], [-0.2, 0.55, -0.1, 0.04], [0.05, 0.62, 0.1, 0.025], [0.25, 0.2, -0.2, 0.035]].map(([x, y, z, r]) => paint(new THREE.SphereGeometry(r, 6, 5).translate(x, y, z), '#e8ffe8')),
])
/** Vỏ đá của Slime đá: các phiến xếp quanh lưng */
const SHELL = merge(
  Array.from({ length: 9 }, (_, i) => {
    const a = i * 2.4
    const u = 0.2 + (i / 9) * 0.75
    const g = new THREE.DodecahedronGeometry(0.2, 0)
    const p = g.getAttribute('position')
    for (let k = 0; k < p.count; k++) p.setXYZ(k, p.getX(k) * (1 + noise(k, i) * 0.12), p.getY(k), p.getZ(k))
    const r = Math.cos(u * 1.35) * 0.47
    g.scale(1, 0.55, 1).rotateX(0.9 - u).rotateY(a).translate(Math.sin(a) * r, Math.sin(u * 1.35) * 0.62 + 0.12, Math.cos(a) * r)
    g.computeVertexNormals()
    return paint(g, i % 3 ? '#7a8274' : '#666e62')
  }),
)
const CROWN = merge([
  paint(new THREE.CylinderGeometry(0.2, 0.17, 0.09, 16, 1, true), '#e8b83a'),
  ...Array.from({ length: 6 }, (_, i) => paint(new THREE.ConeGeometry(0.045, 0.13, 4).translate(Math.sin((i / 6) * 6.283) * 0.19, 0.1, Math.cos((i / 6) * 6.283) * 0.19), '#f6cf5a')),
  ...Array.from({ length: 3 }, (_, i) => paint(new THREE.OctahedronGeometry(0.03).translate(Math.sin((i / 3) * 6.283) * 0.2, 0, Math.cos((i / 3) * 6.283) * 0.2), '#e0457a')),
])
/** Dơi: thân lông, tai, hai cánh màng; aWing = khoảng cách ra đầu cánh (đập cánh trong shader) */
const BAT = (() => {
  const wing = (s: number) => {
    const pts = [[0.06, 0.02], [0.35, 0.16], [0.75, 0.12], [0.95, -0.02], [0.72, -0.1], [0.62, -0.2], [0.42, -0.14], [0.3, -0.22], [0.08, -0.12]]
    const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x * s, y)))
    return paint(new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2), '#59633f', (x) => 1.1 - Math.abs(x) * 0.45)
  }
  const parts = [
    paint(new THREE.IcosahedronGeometry(0.13, 2).scale(0.9, 0.9, 1.35), '#4a4a34'),
    paint(new THREE.IcosahedronGeometry(0.1, 2).translate(0, 0.06, 0.19), '#55553c'),
    ...[-1, 1].map((s) => paint(new THREE.ConeGeometry(0.04, 0.12, 5).translate(s * 0.055, 0.18, 0.19), '#6a6848')),
    ...[-1, 1].map((s) => paint(new THREE.SphereGeometry(0.018, 6, 5).translate(s * 0.045, 0.08, 0.28), '#ffb03a')),
    paint(new THREE.IcosahedronGeometry(0.07, 0).scale(1.4, 0.4, 1.4).translate(0, 0.12, -0.04), '#6f9a3a'),
    wing(1),
    wing(-1),
  ]
  for (const g of parts) g.deleteAttribute('uv')
  return merge(parts)
})()
const batMaterial = () => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = slimeTime
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace(
      '#include <begin_vertex>',
      /* glsl */ `#include <begin_vertex>
      float wx = max(0., abs(position.x) - .1);
      float ph = instanceMatrix[3][0] + instanceMatrix[3][2] * .7;
      transformed.y += wx * sin(uTime * 17. + ph - wx * 1.4) * .5;`,
    )
  }
  m.customProgramCacheKey = () => 'cave-bat'
  return m
}

const COLORS: Record<string, THREE.Color> = Object.fromEntries(Object.values(MONSTERS).map((m) => [m.id, new THREE.Color(m.color)]))
const WHITE = new THREE.Color('#ffffff')
const DEATH = 0.55

type Vis = { dead: number; yaw: number }

export function CaveMobs({ floorAt }: { floorAt: SceneRuntime['floorAt'] }) {
  const body = useRef<THREE.InstancedMesh>(null)
  const core = useRef<THREE.InstancedMesh>(null)
  const shell = useRef<THREE.InstancedMesh>(null)
  const bats = useRef<THREE.InstancedMesh>(null)
  const rings = useRef<THREE.InstancedMesh>(null)
  const crown = useRef<THREE.Mesh>(null)
  const mats = useMemo(
    () => ({
      body: slimeBodyMaterial(),
      core: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 }),
      shell: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true }),
      bat: batMaterial(),
      crown: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.7, emissive: '#5a3a00', emissiveIntensity: 0.5, side: THREE.DoubleSide }),
      ring: new THREE.MeshBasicMaterial({ color: '#ffcf4a', transparent: true, opacity: 0.75, depthWrite: false }),
    }),
    [],
  )
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats])
  // màu theo instance phải có từ khung đầu, nếu không shader biên dịch lại giữa trận
  useEffect(() => void body.current?.setColorAt(0, WHITE), [])
  const t = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), p: new THREE.Vector3(), s: new THREE.Vector3(), c: new THREE.Color() }), [])
  const vis = useRef(new WeakMap<Mob, Vis>())

  useFrame(({ clock }, dt) => {
    slimeTime.value = clock.elapsedTime
    const B = body.current
    const C = core.current
    const S = shell.current
    const W = bats.current
    const R = rings.current
    if (!B || !C || !S || !W || !R) return
    let nb = 0
    let ns = 0
    let nw = 0
    let nr = 0
    let king: Mob | null = null
    const time = clock.elapsedTime
    for (const mob of battle.mobs) {
      if (!mob.brain) continue
      let v = vis.current.get(mob)
      if (!v) vis.current.set(mob, (v = { dead: 0, yaw: mob.facing }))
      if (mob.state === 'dead') {
        v.dead += dt
        if (v.dead > DEATH) continue
      }
      const x = mob.px + (mob.x - mob.px) * sim.alpha
      const z = mob.pz + (mob.z - mob.pz) * sim.alpha
      const y = floorAt(x, z, 0) + mob.y
      v.yaw += Math.atan2(Math.sin(mob.facing - v.yaw), Math.cos(mob.facing - v.yaw)) * Math.min(1, dt * 12)
      const size = MONSTERS[mob.id].size * mob.scale * (mob.elite ? 1.2 : 1)
      const die = Math.min(1, v.dead / DEATH)
      if (mob.elite && !die && nr < MAX) R.setMatrixAt(nr++, t.m.compose(t.p.set(x, y - mob.y + 0.05, z), t.q.identity(), t.s.setScalar(size)))
      if (mob.id === 'moss-bat') {
        if (nw >= MAX) continue
        t.e.set(mob.brain.act && mob.brain.t > 0.5 ? 0.5 : -0.1 + die * 2, v.yaw, die * 1.5, 'YXZ')
        W.setMatrixAt(nw++, t.m.compose(t.p.set(x, y + 0.75 - die * 0.6, z), t.q.setFromEuler(t.e), t.s.setScalar(size * 1.9 * (1 - die * 0.4))))
        continue
      }
      if (nb >= MAX) continue
      // phồng xẹp: đứng yên thở nhẹ, báo đòn thì nén xuống, bay lên thì dài ra, chết thì bẹp thành vũng
      let sy = 1 + Math.sin(time * 3.2 + mob.uid) * 0.05
      if (mob.id === 'cocoon') sy = 1.65 + Math.sin(time * 2 + mob.uid) * (mob.brain.t2 < 2 ? 0.16 : 0.05)
      else if (mob.state === 'windup' && mob.timer > 0.05) sy = 0.68
      else if (mob.y > 0.05) sy = 1.2
      else if (mob.brain.openUntil > battle.time) sy = 0.5
      else if (mob.stunUntil > battle.time) sy = 0.75
      if (die) sy *= 1 - die * 0.92
      const wide = (1 / Math.sqrt(Math.max(0.3, sy))) * (mob.id === 'cocoon' ? 1.1 : 1) * (1 + die * 0.4)
      t.q.setFromEuler(t.e.set(0, v.yaw, 0, 'YXZ'))
      t.m.compose(t.p.set(x, y, z), t.q, t.s.set(size * wide, size * sy, size * wide))
      B.setMatrixAt(nb, t.m)
      C.setMatrixAt(nb, t.m)
      t.c.copy(COLORS[mob.id])
      if (mob.brain.openUntil > battle.time) t.c.lerp(WHITE, 0.25 + Math.sin(time * 12) * 0.15)
      if (mob.brain.shield > 0 || mob.brain.immuneUntil > battle.time) t.c.lerp(SHIELD, 0.6)
      if (mob.flash > 0) t.c.lerp(WHITE, 0.7)
      B.setColorAt(nb, t.c)
      nb++
      if (mob.id === 'stone-slime') S.setMatrixAt(ns++, t.m)
      if (mob.id === 'slime-king' && !die) {
        king = mob
        const cr = crown.current!
        cr.position.set(x, y + 0.73 * size * sy, z)
        cr.rotation.set(Math.sin(time * 2) * 0.05, v.yaw, 0.12)
        cr.scale.setScalar(size * 1.15)
      }
    }
    if (crown.current) crown.current.visible = !!king
    for (const [mesh, n] of [[B, nb], [C, nb], [S, ns], [W, nw], [R, nr]] as const) {
      mesh.count = n
      mesh.visible = n > 0
      mesh.instanceMatrix.needsUpdate = true
    }
    if (B.instanceColor) B.instanceColor.needsUpdate = true
  })

  return (
    <>
      <instancedMesh ref={core} args={[CORE, mats.core, MAX]} frustumCulled={false} />
      <instancedMesh ref={shell} args={[SHELL, mats.shell, MAX]} frustumCulled={false} castShadow />
      <instancedMesh ref={bats} args={[BAT, mats.bat, MAX]} frustumCulled={false} castShadow />
      <instancedMesh ref={body} args={[BODY, mats.body, MAX]} frustumCulled={false} castShadow renderOrder={2} />
      <instancedMesh ref={rings} args={[ELITE_RING, mats.ring, MAX]} frustumCulled={false} renderOrder={1} />
      <mesh ref={crown} geometry={CROWN} material={mats.crown} visible={false} castShadow />
    </>
  )
}
const SHIELD = new THREE.Color('#8fd0ff')
