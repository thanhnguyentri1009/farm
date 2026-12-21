import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { LAND } from '../game/config'
import { GATE_X } from '../game/fence'
import { addColliders, type Collider } from '../game/colliders'
import { canvasTexture } from '../game/meshUtils'
import { getHeight, mulberry32 } from '../game/terrain'
import { WEST_GATES } from '../game/river'
import { StaticMerge } from './StaticMerge'

/*
 * Cartoon picket fence around our land: chunky cream pickets with soft pointed tops, posts with little
 * pyramid caps, everything a bit wobbly like it was drawn by hand. A wooden arch with a sign marks the
 * gate where the dirt road leaves the farm; the two gate leaves stand swung open.
 */

const PICKET_W = 0.13
const PICKET_H = 0.95
const PICKET_STEP = 0.2
const POST_STEP = 2.2
const RAIL_Y = [0.3, 0.68]

function picketGeometry() {
  const w = PICKET_W / 2
  const s = new THREE.Shape()
  s.moveTo(-w, 0)
  s.lineTo(-w, PICKET_H - 0.14)
  s.quadraticCurveTo(-w, PICKET_H - 0.03, 0, PICKET_H)
  s.quadraticCurveTo(w, PICKET_H - 0.03, w, PICKET_H - 0.14)
  s.lineTo(w, 0)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.014, bevelSegments: 3, curveSegments: 8 })
  g.translate(0, 0, -0.0175)
  g.deleteAttribute('uv')
  return g
}

function postGeometry() {
  const body = new THREE.BoxGeometry(0.17, 1.15, 0.17, 1, 1, 1)
  body.translate(0, 1.15 / 2, 0)
  const cap = new THREE.ConeGeometry(0.15, 0.17, 4, 1)
  cap.rotateY(Math.PI / 4)
  cap.translate(0, 1.15 + 0.085, 0)
  const band = new THREE.BoxGeometry(0.2, 0.05, 0.2)
  band.translate(0, 1.12, 0)
  const parts = [body, cap, band].map((g) => {
    g.deleteAttribute('uv')
    return g.index ? g.toNonIndexed() : g
  })
  const out = mergeGeometries(parts)!
  out.computeVertexNormals()
  return out
}

const RAIL_GEO = (() => {
  const g = new THREE.BoxGeometry(1, 0.075, 0.05)
  g.deleteAttribute('uv')
  return g
})()

// Hand-painted sign for the gate arch
const signTex = canvasTexture(512, 160, (g) => {
  const grad = g.createLinearGradient(0, 0, 0, 160)
  grad.addColorStop(0, '#f3c27a')
  grad.addColorStop(1, '#d99a52')
  g.fillStyle = grad
  g.beginPath()
  g.roundRect(6, 6, 500, 148, 40)
  g.fill()
  g.lineWidth = 10
  g.strokeStyle = '#7a4520'
  g.stroke()
  g.fillStyle = '#5a2f14'
  g.font = 'bold 78px "Trebuchet MS", "Comic Sans MS", sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('SUNNY FARM', 256, 84)
})

const M = {
  paint: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 }),
  wood: new THREE.MeshStandardMaterial({ color: '#b8743c', roughness: 0.6 }),
  sign: new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.6 }),
}

type Run = { ax: number; az: number; bx: number; bz: number }

/** The fence lines around the land, with a gap on the south side for the gate */
function runs(): Run[] {
  const { x0, x1, z0, z1, gateWidth } = LAND
  const g0 = GATE_X - gateWidth / 2
  const g1 = GATE_X + gateWidth / 2
  return [
    { ax: g1, az: z1, bx: x1, bz: z1 },
    { ax: x1, az: z1, bx: x1, bz: z0 },
    { ax: x1, az: z0, bx: x0, bz: z0 },
    // cạnh tây: chừa các cổng nhỏ (ra bến câu, ra bờ sông sau nhà)
    ...westRuns(x0, z0, z1),
    { ax: x0, az: z1, bx: g0, bz: z1 },
  ]
}

/** Cạnh tây từ z0 tới z1, ngắt ở chỗ các cổng */
function westRuns(x: number, z0: number, z1: number): Run[] {
  const out: Run[] = []
  let from = z0
  for (const g of [...WEST_GATES].sort((a, b) => a.z - b.z)) {
    out.push({ ax: x, az: from, bx: x, bz: g.z - g.width / 2 })
    from = g.z + g.width / 2
  }
  out.push({ ax: x, az: from, bx: x, bz: z1 })
  return out
}

const PICKET_GEO = picketGeometry()
const POST_GEO = postGeometry()

/** Gate leaf: a short run of pickets on two rails with a diagonal brace, hinged at x = 0, extending along +x */
function GateLeaf({ width }: { width: number }) {
  const n = Math.floor(width / PICKET_STEP)
  const brace = Math.hypot(width - 0.1, RAIL_Y[1] - RAIL_Y[0])
  return (
    <group>
      {Array.from({ length: n }, (_, i) => (
        <mesh key={i} geometry={PICKET_GEO} material={M.paint} position-x={0.12 + i * ((width - 0.2) / Math.max(1, n - 1))} castShadow />
      ))}
      {RAIL_Y.map((y) => (
        <mesh key={y} geometry={RAIL_GEO} material={M.paint} position={[width / 2, y, -0.05]} scale-x={width} castShadow />
      ))}
      <mesh
        geometry={RAIL_GEO}
        material={M.paint}
        position={[width / 2, (RAIL_Y[0] + RAIL_Y[1]) / 2, -0.05]}
        rotation-z={Math.atan2(RAIL_Y[1] - RAIL_Y[0], width - 0.1)}
        scale-x={brace}
        castShadow
      />
    </group>
  )
}

export function Fence() {
  const picketRef = useRef<THREE.InstancedMesh>(null)
  const postRef = useRef<THREE.InstancedMesh>(null)
  const railRef = useRef<THREE.InstancedMesh>(null)

  const layout = useMemo(() => {
    const rand = mulberry32(77)
    const pickets: THREE.Matrix4[] = []
    const colors: THREE.Color[] = []
    const posts: THREE.Matrix4[] = []
    const rails: THREE.Matrix4[] = []
    const colliders: Collider[] = []
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    for (const r of runs()) {
      const dx = r.bx - r.ax
      const dz = r.bz - r.az
      const len = Math.hypot(dx, dz)
      const ux = dx / len
      const uz = dz / len
      const angle = Math.atan2(-dz, dx)
      // inward offset for rails (local -z of the run)
      const nx = -Math.sin(angle) * 0.06
      const nz = -Math.cos(angle) * 0.06
      const bays = Math.max(1, Math.round(len / POST_STEP))
      const bay = len / bays
      for (let b = 0; b <= bays; b++) {
        const px = r.ax + ux * b * bay
        const pz = r.az + uz * b * bay
        e.set((rand() - 0.5) * 0.06, angle + (rand() - 0.5) * 0.1, (rand() - 0.5) * 0.06)
        posts.push(new THREE.Matrix4().compose(new THREE.Vector3(px, getHeight(px, pz) - 0.08, pz), q.setFromEuler(e), new THREE.Vector3(1, 0.95 + rand() * 0.1, 1)))
        if (b === bays) break
        // pickets in this bay
        const n = Math.max(1, Math.floor((bay - 0.2) / PICKET_STEP))
        for (let i = 0; i < n; i++) {
          const t = b * bay + 0.1 + (i + 0.5) * ((bay - 0.2) / n)
          const x = r.ax + ux * t
          const z = r.az + uz * t
          e.set((rand() - 0.5) * 0.05, angle + (rand() - 0.5) * 0.06, (rand() - 0.5) * 0.09)
          pickets.push(new THREE.Matrix4().compose(new THREE.Vector3(x, getHeight(x, z) - 0.06, z), q.setFromEuler(e), new THREE.Vector3(1, 0.9 + rand() * 0.18, 1)))
          const v = 0.93 + rand() * 0.07
          colors.push(new THREE.Color(v, v * 0.97, v * 0.9))
        }
        // two rails per bay, following the slope
        const ax = r.ax + ux * b * bay
        const az = r.az + uz * b * bay
        const bx = ax + ux * bay
        const bz = az + uz * bay
        const ha = getHeight(ax, az)
        const hb = getHeight(bx, bz)
        const slope = Math.atan2(hb - ha, bay)
        for (const y of RAIL_Y) {
          e.set(0, angle, slope, 'YXZ')
          rails.push(
            new THREE.Matrix4().compose(new THREE.Vector3((ax + bx) / 2 + nx, (ha + hb) / 2 + y + (rand() - 0.5) * 0.03, (az + bz) / 2 + nz), q.setFromEuler(e), new THREE.Vector3(bay, 1, 1)),
          )
        }
      }
      colliders.push({ kind: 'box', x: (r.ax + r.bx) / 2, z: (r.az + r.bz) / 2, rotY: angle, hw: len / 2, hd: 0.12 })
    }
    return { pickets, colors, posts, rails, colliders }
  }, [])

  useLayoutEffect(() => {
    const set = (mesh: THREE.InstancedMesh, list: THREE.Matrix4[], colors?: THREE.Color[]) => {
      list.forEach((m, i) => {
        mesh.setMatrixAt(i, m)
        if (colors) mesh.setColorAt(i, colors[i])
      })
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      mesh.computeBoundingSphere()
    }
    set(picketRef.current!, layout.pickets, layout.colors)
    set(postRef.current!, layout.posts)
    set(railRef.current!, layout.rails)
  }, [layout])

  // gate posts block too; the gap between them stays open
  const gate = useMemo(() => {
    const z = LAND.z1
    const half = LAND.gateWidth / 2
    return { z, half, y: getHeight(GATE_X, z) }
  }, [])
  useEffect(
    () =>
      addColliders([
        ...layout.colliders,
        { kind: 'circle', x: GATE_X - gate.half - 0.1, z: gate.z, r: 0.25 },
        { kind: 'circle', x: GATE_X + gate.half + 0.1, z: gate.z, r: 0.25 },
        ...WEST_GATES.flatMap((g): Collider[] => [-1, 1].map((s) => ({ kind: 'circle', x: LAND.x0, z: g.z + s * (g.width / 2 + 0.1), r: 0.2 }))),
      ]),
    [layout, gate],
  )

  const leaf = LAND.gateWidth / 2 - 0.05
  return (
    <>
      <instancedMesh ref={picketRef} args={[PICKET_GEO, M.paint, layout.pickets.length]} castShadow receiveShadow />
      <instancedMesh ref={postRef} args={[POST_GEO, M.paint, layout.posts.length]} castShadow receiveShadow />
      <instancedMesh ref={railRef} args={[RAIL_GEO, M.paint, layout.rails.length]} castShadow receiveShadow />

      {/* gates are static: merge their meshes to save draw calls */}
      <StaticMerge>
      {/* gate: wooden arch with a sign, two leaves swung open inward */}
      <group position={[GATE_X, gate.y, gate.z]}>
        {[-1, 1].map((s) => (
          <group key={s} position-x={s * (gate.half + 0.1)}>
            <mesh material={M.wood} position-y={1.4} castShadow receiveShadow>
              <boxGeometry args={[0.24, 2.9, 0.24]} />
            </mesh>
            <mesh material={M.wood} position-y={2.95} rotation-y={Math.PI / 4} castShadow>
              <coneGeometry args={[0.22, 0.26, 4]} />
            </mesh>
            <mesh material={M.paint} position-y={2.82}>
              <sphereGeometry args={[0.07, 12, 8]} />
            </mesh>
          </group>
        ))}
        <mesh material={M.wood} position-y={2.55} castShadow>
          <boxGeometry args={[LAND.gateWidth + 0.9, 0.2, 0.22]} />
        </mesh>
        {/* sign hanging on two little chains */}
        <group position={[0, 2.1, 0.14]} rotation-z={0.03}>
          <mesh material={M.sign} castShadow>
            <boxGeometry args={[1.9, 0.6, 0.06]} />
          </mesh>
          {[-0.6, 0.6].map((x) => (
            <mesh key={x} material={M.wood} position={[x, 0.35, 0]}>
              <cylinderGeometry args={[0.015, 0.015, 0.2, 5]} />
            </mesh>
          ))}
        </group>
        <group position-x={-gate.half} rotation-y={1.9}>
          <GateLeaf width={leaf} />
        </group>
        <group position-x={gate.half} rotation-y={Math.PI - 1.9}>
          <GateLeaf width={leaf} />
        </group>
      </group>

      {/* west gates (fishing pier, river path behind the house): two posts, leaves swung open inward */}
      {WEST_GATES.map((g) => (
        <WestGate key={g.z} z={g.z} width={g.width} />
      ))}
      </StaticMerge>
    </>
  )
}

/** Small gate in the west fence: two capped posts, leaves swung open into the garden */
function WestGate({ z, width }: { z: number; width: number }) {
  const leaf = width / 2 - 0.05
  return (
    <group position={[LAND.x0, getHeight(LAND.x0, z), z]} rotation-y={Math.PI / 2}>
      {[-1, 1].map((s) => (
        <group key={s} position-x={s * (width / 2 + 0.1)}>
          <mesh material={M.wood} position-y={0.75} castShadow receiveShadow>
            <boxGeometry args={[0.2, 1.5, 0.2]} />
          </mesh>
          <mesh material={M.wood} position-y={1.58} rotation-y={Math.PI / 4} castShadow>
            <coneGeometry args={[0.18, 0.2, 4]} />
          </mesh>
        </group>
      ))}
      <group position-x={-width / 2} rotation-y={-1.9}>
        <GateLeaf width={leaf} />
      </group>
      <group position-x={width / 2} rotation-y={Math.PI + 1.9}>
        <GateLeaf width={leaf} />
      </group>
    </group>
  )
}
