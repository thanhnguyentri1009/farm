import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { getHeight } from '../world/terrain'
import { mulberry32 } from '../../shared/engine/random'
import { canvasTexture } from '../../shared/engine/meshUtils'
import { STREET_WIDTH, SIDEWALK_W, STREET_START_Z } from './MainStreet'
import { POST_GEO, RAIL_GEO, PAINT_MAT } from './fenceShared'

// ─── Layout ───────────────────────────────────────────────────────────────────
const LOT_W        = 20     // frontage along road (z), m
const LOT_D        = 30     // depth away from road (x), m
const LOT_GAP      = 2      // gap between lots (z), m
const NUM_LOTS     = 5      // per side
const GATE_W       = 2.8    // entrance opening (z), m
const POST_STEP    = 2.2    // same as farm fence
const PICKET_STEP  = 0.4    // lighter than farm's 0.2 — these lots are farther away
const RAIL_Y       = [0.3, 0.68] as const   // same as farm fence
const FIRST_Z      = STREET_START_Z + 4     // = 24

// front fence sits at the outer edge of the sidewalk
const LOT_FRONT_X  = STREET_WIDTH / 2 + SIDEWALK_W + 0.14 + 0.5  // ≈ 6.44

// ─── Grass lot texture ────────────────────────────────────────────────────────
const groundTex = canvasTexture(256, 256, (g) => {
  g.fillStyle = '#7a9e5e'
  g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 2200; i++) {
    const x = Math.random() * 256, y = Math.random() * 256
    g.beginPath()
    g.arc(x, y, 0.5 + Math.random() * 1.8, 0, Math.PI * 2)
    g.fillStyle = Math.random() < 0.5
      ? `rgba(55,38,18,${0.07 + Math.random() * 0.14})`
      : `rgba(145,185,105,${0.08 + Math.random() * 0.14})`
    g.fill()
  }
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * 256, y = Math.random() * 256
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + (Math.random() - 0.5) * 2, y - 3 - Math.random() * 4)
    g.strokeStyle = `rgba(55,95,38,${0.25 + Math.random() * 0.3})`
    g.lineWidth = 0.9
    g.stroke()
  }
}, true)
groundTex.repeat.set(LOT_W / 4, LOT_D / 4)

// ─── Materials ────────────────────────────────────────────────────────────────
const matGround = new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.95 })

// ─── Geometries ───────────────────────────────────────────────────────────────
const GEO_GROUND = (() => {
  const g = new THREE.PlaneGeometry(LOT_W, LOT_D)
  g.rotateX(-Math.PI / 2)
  return g
})()

// Picket: flat body + 4-sided pyramid tip — lighter than the farm's ExtrudeGeometry,
// still reads as a pointed white picket from walking distance.
const LOT_PICKET_GEO = (() => {
  const body = new THREE.BoxGeometry(0.13, 0.78, 0.04)
  body.translate(0, 0.39, 0)
  body.deleteAttribute('uv')
  const tip = new THREE.ConeGeometry(0.095, 0.21, 4)
  tip.rotateY(Math.PI / 4)
  tip.translate(0, 0.78 + 0.105, 0)
  tip.deleteAttribute('uv')
  const merged = mergeGeometries([body.toNonIndexed(), tip.toNonIndexed()])!
  merged.computeVertexNormals()
  return merged
})()

// ─── Fence run type ───────────────────────────────────────────────────────────
type Run = { ax: number; az: number; bx: number; bz: number }

function lotRuns(side: 1 | -1, z0: number, z1: number): Run[] {
  const cz     = (z0 + z1) / 2
  const xFront = side * LOT_FRONT_X
  const xBack  = side * (LOT_FRONT_X + LOT_D)
  return [
    // front fence — gate gap at centre
    { ax: xFront, az: z0,              bx: xFront, bz: cz - GATE_W / 2 },
    { ax: xFront, az: cz + GATE_W / 2, bx: xFront, bz: z1              },
    // back fence
    { ax: xBack,  az: z0, bx: xBack,  bz: z1 },
    // north side
    { ax: xFront, az: z0, bx: xBack,  bz: z0 },
    // south side
    { ax: xFront, az: z1, bx: xBack,  bz: z1 },
  ]
}

function buildLayout() {
  const rand = mulberry32(5555)
  const pickets: THREE.Matrix4[] = []
  const picketColors: THREE.Color[] = []
  const posts:   THREE.Matrix4[] = []
  const rails:   THREE.Matrix4[] = []
  const grounds: THREE.Matrix4[] = []
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()

  for (const side of [1, -1] as const) {
    for (let i = 0; i < NUM_LOTS; i++) {
      const z0 = FIRST_Z + i * (LOT_W + LOT_GAP)
      const z1 = z0 + LOT_W
      const cz = (z0 + z1) / 2
      const cx = side * (LOT_FRONT_X + LOT_D / 2)

      grounds.push(new THREE.Matrix4().makeTranslation(cx, getHeight(cx, cz) + 0.06, cz))

      for (const run of lotRuns(side, z0, z1)) {
        const dx  = run.bx - run.ax
        const dz  = run.bz - run.az
        const len = Math.hypot(dx, dz)
        if (len < 0.1) continue
        const ux    = dx / len
        const uz    = dz / len
        const angle = Math.atan2(-dz, dx)
        const bays  = Math.max(1, Math.round(len / POST_STEP))
        const bay   = len / bays

        for (let b = 0; b <= bays; b++) {
          const px = run.ax + ux * b * bay
          const pz = run.az + uz * b * bay
          const py = getHeight(px, pz)
          e.set((rand() - 0.5) * 0.05, angle + (rand() - 0.5) * 0.08, (rand() - 0.5) * 0.05)
          posts.push(
            new THREE.Matrix4().compose(
              new THREE.Vector3(px, py - 0.08, pz),
              q.setFromEuler(e),
              new THREE.Vector3(1, 0.95 + rand() * 0.1, 1),
            ),
          )
          if (b === bays) break

          // Pickets in this bay (same logic as Fence.tsx)
          const ax = run.ax + ux * b * bay
          const az = run.az + uz * b * bay
          const bx = ax + ux * bay
          const bz = az + uz * bay
          const ha = getHeight(ax, az)
          const hb = getHeight(bx, bz)
          const n  = Math.max(1, Math.floor((bay - 0.2) / PICKET_STEP))
          for (let k = 0; k < n; k++) {
            const t = b * bay + 0.1 + (k + 0.5) * ((bay - 0.2) / n)
            const kx = run.ax + ux * t
            const kz = run.az + uz * t
            e.set((rand() - 0.5) * 0.04, angle + (rand() - 0.5) * 0.05, (rand() - 0.5) * 0.08)
            pickets.push(
              new THREE.Matrix4().compose(
                new THREE.Vector3(kx, getHeight(kx, kz) - 0.06, kz),
                q.setFromEuler(e),
                new THREE.Vector3(1, 0.9 + rand() * 0.18, 1),
              ),
            )
            const v = 0.93 + rand() * 0.07
            picketColors.push(new THREE.Color(v, v * 0.97, v * 0.9))
          }

          // Two rails per bay
          const slope = Math.atan2(hb - ha, bay)
          const nx = -Math.sin(angle) * 0.06
          const nz = -Math.cos(angle) * 0.06
          for (const ry of RAIL_Y) {
            e.set(0, angle, slope, 'YXZ')
            rails.push(
              new THREE.Matrix4().compose(
                new THREE.Vector3((ax + bx) / 2 + nx, (ha + hb) / 2 + ry + (rand() - 0.5) * 0.03, (az + bz) / 2 + nz),
                q.setFromEuler(e),
                new THREE.Vector3(bay, 1, 1),
              ),
            )
          }
        }
      }
    }
  }

  return { grounds, pickets, picketColors, posts, rails }
}

// ─── Component ────────────────────────────────────────────────────────────────
export function StreetFarms() {
  const groundRef  = useRef<THREE.InstancedMesh>(null)
  const picketRef  = useRef<THREE.InstancedMesh>(null)
  const postRef    = useRef<THREE.InstancedMesh>(null)
  const railRef    = useRef<THREE.InstancedMesh>(null)

  const layout = useMemo(() => buildLayout(), [])

  useLayoutEffect(() => {
    const set = (mesh: THREE.InstancedMesh, mats: THREE.Matrix4[], colors?: THREE.Color[]) => {
      mats.forEach((m, i) => {
        mesh.setMatrixAt(i, m)
        if (colors) mesh.setColorAt(i, colors[i])
      })
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      mesh.computeBoundingSphere()
    }
    set(groundRef.current!,  layout.grounds)
    set(picketRef.current!,  layout.pickets, layout.picketColors)
    set(postRef.current!,    layout.posts)
    set(railRef.current!,    layout.rails)
  }, [layout])

  return (
    <>
      <instancedMesh ref={groundRef} args={[GEO_GROUND,       matGround,  layout.grounds.length]}  receiveShadow />
      <instancedMesh ref={picketRef} args={[LOT_PICKET_GEO,   PAINT_MAT,  layout.pickets.length]}  castShadow receiveShadow />
      <instancedMesh ref={postRef}   args={[POST_GEO,         PAINT_MAT,  layout.posts.length]}    castShadow receiveShadow />
      <instancedMesh ref={railRef}   args={[RAIL_GEO,         PAINT_MAT,  layout.rails.length]}    castShadow receiveShadow />
    </>
  )
}
