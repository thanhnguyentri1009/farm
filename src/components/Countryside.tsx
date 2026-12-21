import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { LAND } from '../game/config'
import { CELLS, EXTENT, FIELDS, ROAD_HALF, ROAD_Z, southRoadX, type Field } from '../game/countryside'
import { canvasTexture } from '../game/meshUtils'
import { getHeight, mulberry32 } from '../game/terrain'
import { RIVER, inWater } from '../game/river'
import { usePbr } from '../game/usePbr'
import { StaticMerge } from './StaticMerge'

/*
 * Countryside around the farm: a patchwork of neighbours' fields (wheat, vegetable rows, fresh ploughed soil,
 * pasture with round bales), hedgerow trees along every field edge, a gravel lane with power poles,
 * the dirt road heading south from our gate, and a few farmsteads (house, red barn, silo) in the distance.
 */

const rand = mulberry32(9001)
const r = (a: number, b: number) => a + rand() * (b - a)

// ---------- field textures ----------

// Ripe wheat: golden with thin stalk strokes (one repeat = 6 m)
const wheatTex = canvasTexture(
  256,
  256,
  (g) => {
    g.fillStyle = '#c9a046'
    g.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * 256
      const y = Math.random() * 256
      g.strokeStyle = Math.random() < 0.5 ? `rgba(240,210,120,${0.2 + Math.random() * 0.3})` : `rgba(120,85,30,${0.15 + Math.random() * 0.25})`
      g.lineWidth = 1
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + (Math.random() - 0.5) * 2, y - 6 - Math.random() * 6)
      g.stroke()
    }
  },
  true,
)

// Vegetable rows: green leafy bands on brown soil (one repeat = 3 m, four rows)
const rowsTex = canvasTexture(
  256,
  256,
  (g) => {
    g.fillStyle = '#5b4230'
    g.fillRect(0, 0, 256, 256)
    for (let row = 0; row < 4; row++) {
      const cx = row * 64 + 32
      for (let i = 0; i < 260; i++) {
        const y = Math.random() * 256
        const x = cx + (Math.random() - 0.5) * 30
        const l = 30 + Math.random() * 18
        g.fillStyle = `hsl(${95 + Math.random() * 25}, 45%, ${l}%)`
        g.beginPath()
        g.ellipse(x, y, 4 + Math.random() * 5, 3 + Math.random() * 4, Math.random() * 3, 0, Math.PI * 2)
        g.fill()
      }
    }
  },
  true,
)

// Round bale straw
const strawTex = canvasTexture(
  128,
  128,
  (g) => {
    g.fillStyle = '#c9a552'
    g.fillRect(0, 0, 128, 128)
    for (let i = 0; i < 500; i++) {
      g.strokeStyle = Math.random() < 0.5 ? 'rgba(240,215,140,0.5)' : 'rgba(110,80,30,0.35)'
      const x = Math.random() * 128
      const y = Math.random() * 128
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + 14, y + (Math.random() - 0.5) * 3)
      g.stroke()
    }
  },
  true,
)

/** Field rectangles of one kind merged into a single mesh that hugs the ground; UVs in metres */
function fieldGeometry(fields: Field[], tile: number) {
  const parts = fields.map((f) => {
    const w = f.x1 - f.x0
    const d = f.z1 - f.z0
    const g = new THREE.PlaneGeometry(w, d, Math.ceil(w / 6), Math.ceil(d / 6))
    g.rotateX(-Math.PI / 2)
    g.translate((f.x0 + f.x1) / 2, 0, (f.z0 + f.z1) / 2)
    const p = g.attributes.position as THREE.BufferAttribute
    const uv = g.attributes.uv as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      const z = p.getZ(i)
      p.setY(i, getHeight(x, z) + 0.06)
      uv.setXY(i, (f.dir ? z : x) / tile, (f.dir ? x : z) / tile)
    }
    g.computeVertexNormals()
    return g
  })
  return mergeGeometries(parts)!
}

/** A ribbon of road following points along the ground */
function roadGeometry(points: [number, number][], width: number, tile: number) {
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  let along = 0
  points.forEach(([x, z], i) => {
    const [nx2, nz2] = points[Math.min(points.length - 1, i + 1)]
    const [px, pz] = points[Math.max(0, i - 1)]
    const dx = nx2 - px
    const dz = nz2 - pz
    const len = Math.hypot(dx, dz) || 1
    const sx = (-dz / len) * (width / 2)
    const sz = (dx / len) * (width / 2)
    if (i > 0) along += Math.hypot(x - points[i - 1][0], z - points[i - 1][1])
    for (const s of [-1, 1]) {
      const vx = x + sx * s
      const vz = z + sz * s
      pos.push(vx, getHeight(vx, vz) + 0.08, vz)
      uv.push((s * width) / 2 / tile, along / tile)
    }
    if (i > 0) {
      const a = (i - 1) * 2
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

// ---------- trees ----------

function treeGeometries() {
  const round = new THREE.IcosahedronGeometry(1, 1)
  const pine = new THREE.ConeGeometry(0.8, 2.6, 7, 3)
  for (const [g, lift] of [
    [round, 1.9],
    [pine, 2.1],
  ] as const) {
    g.translate(0, lift, 0)
    const p = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const k = 1 + Math.sin(p.getX(i) * 9.1 + p.getZ(i) * 7.3 + p.getY(i) * 5.7) * 0.12
      p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k)
    }
    g.computeVertexNormals()
  }
  const trunk = new THREE.CylinderGeometry(0.1, 0.16, 1.4, 5)
  trunk.translate(0, 0.7, 0)
  return { round, pine, trunk }
}

const TREE = treeGeometries()

type Placed = { m: THREE.Matrix4; c: THREE.Color }

function tree(x: number, z: number, scale: number, pine: boolean, out: { round: Placed[]; pine: Placed[] }) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r(0, 6.28), 0))
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, getHeight(x, z) - 0.1, z), q, new THREE.Vector3(scale, scale * r(0.85, 1.25), scale))
  const c = pine ? new THREE.Color().setHSL(r(0.3, 0.36), 0.42, r(0.13, 0.19)) : new THREE.Color().setHSL(r(0.2, 0.29), r(0.4, 0.55), r(0.18, 0.28))
  ;(pine ? out.pine : out.round).push({ m, c })
}

/** Hedgerow trees along field edges plus a few small woods */
function placeTrees() {
  const out = { round: [] as Placed[], pine: [] as Placed[] }
  for (const cell of CELLS) {
    const edges: [number, number, number, number][] = [
      [cell.x0, cell.z0, cell.x1, cell.z0],
      [cell.x1, cell.z0, cell.x1, cell.z1],
    ]
    for (const [ax, az, bx, bz] of edges) {
      if (rand() < 0.3) continue // some field edges have no hedge
      const len = Math.hypot(bx - ax, bz - az)
      let t = r(0, 6)
      while (t < len) {
        const x = ax + ((bx - ax) * t) / len + r(-0.6, 0.6)
        const z = az + ((bz - az) * t) / len + r(-0.6, 0.6)
        if (Math.abs(z - ROAD_Z) > ROAD_HALF + 1.5 && Math.abs(x - southRoadX(z)) > 3 && !inWater(x, z, RIVER.bank)) tree(x, z, r(1.4, 2.8), rand() < 0.15, out)
        t += r(3.5, 9)
      }
    }
  }
  // a few small woods
  for (let k = 0; k < 14; k++) {
    const a = r(0, 6.28)
    const d = r(140, EXTENT - 30)
    const cx = Math.cos(a) * d
    const cz = Math.sin(a) * d
    for (let i = 0; i < 28; i++) {
      const x = cx + r(-18, 18)
      const z = cz + r(-14, 14)
      if (Math.abs(z - ROAD_Z) < 6 || inWater(x, z, RIVER.bank)) continue
      tree(x, z, r(2, 3.4), rand() < 0.5, out)
    }
  }
  return out
}

function Instanced({ geometry, material, list, colored = true }: { geometry: THREE.BufferGeometry; material: THREE.Material; list: Placed[]; colored?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current!
    list.forEach((p, i) => {
      mesh.setMatrixAt(i, p.m)
      if (colored) mesh.setColorAt(i, p.c)
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [list, colored])
  return <instancedMesh ref={ref} args={[geometry, material, list.length]} castShadow={false} receiveShadow />
}

// ---------- farmsteads ----------

const FM = {
  white: new THREE.MeshStandardMaterial({ color: '#ece4d6', roughness: 0.8 }),
  red: new THREE.MeshStandardMaterial({ color: '#9e3328', roughness: 0.8 }),
  roofGrey: new THREE.MeshStandardMaterial({ color: '#4a4a50', roughness: 0.7 }),
  roofRed: new THREE.MeshStandardMaterial({ color: '#8a3a2a', roughness: 0.7 }),
  metal: new THREE.MeshStandardMaterial({ color: '#b8bcc0', metalness: 0.6, roughness: 0.4 }),
  window: new THREE.MeshStandardMaterial({ color: '#2a3036', roughness: 0.2 }),
}

/** Gable roof prism: width across x, length along z, ridge height h */
function gableGeometry(w: number, l: number, h: number) {
  const s = new THREE.Shape([new THREE.Vector2(-w / 2 - 0.3, 0), new THREE.Vector2(w / 2 + 0.3, 0), new THREE.Vector2(0, h)])
  const g = new THREE.ExtrudeGeometry(s, { depth: l + 0.6, bevelEnabled: false })
  g.translate(0, 0, -(l + 0.6) / 2)
  return g
}

function Farmstead({ x, z, rot }: { x: number; z: number; rot: number }) {
  const y = getHeight(x, z)
  return (
    <group position={[x, y, z]} rotation-y={rot}>
      {/* house */}
      <group position={[-7, 0, 0]}>
        <mesh material={FM.white} position-y={1.7} castShadow receiveShadow>
          <boxGeometry args={[6, 3.4, 8]} />
        </mesh>
        <mesh geometry={gableGeometry(6, 8, 2.4)} material={FM.roofGrey} position-y={3.4} castShadow />
        <mesh material={FM.roofGrey} position={[1.2, 5, 1.5]} castShadow>
          <boxGeometry args={[0.6, 1.6, 0.6]} />
        </mesh>
        {[-2, 0, 2].map((zz) => (
          <mesh key={zz} material={FM.window} position={[3.01, 2, zz]} rotation-y={Math.PI / 2}>
            <planeGeometry args={[0.9, 1.1]} />
          </mesh>
        ))}
      </group>
      {/* red barn */}
      <group position={[5, 0, -2]}>
        <mesh material={FM.red} position-y={2.6} castShadow receiveShadow>
          <boxGeometry args={[8, 5.2, 11]} />
        </mesh>
        <mesh geometry={gableGeometry(8, 11, 3.4)} material={FM.roofRed} position-y={5.2} castShadow />
        <mesh material={FM.white} position={[0, 1.8, 5.51]}>
          <planeGeometry args={[3.2, 3.6]} />
        </mesh>
      </group>
      {/* silo */}
      <group position={[11, 0, 4]}>
        <mesh material={FM.metal} position-y={5} castShadow receiveShadow>
          <cylinderGeometry args={[2, 2, 10, 20]} />
        </mesh>
        <mesh material={FM.metal} position-y={10}>
          <sphereGeometry args={[2, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      </group>
    </group>
  )
}

// ---------- power line along the lane ----------

function powerLine() {
  const poles: Placed[] = []
  const wire: number[] = []
  const zPole = ROAD_Z + ROAD_HALF + 1.4
  const tops: THREE.Vector3[] = []
  for (let x = -EXTENT; x <= EXTENT; x += 42) {
    if (Math.abs(x - southRoadX(zPole)) < 4 || inWater(x, zPole, RIVER.bank)) continue
    const y = getHeight(x, zPole)
    poles.push({ m: new THREE.Matrix4().makeTranslation(x, y, zPole), c: new THREE.Color() })
    tops.push(new THREE.Vector3(x, y + 7.6, zPole))
  }
  for (let i = 0; i < tops.length - 1; i++) {
    for (const off of [-0.7, 0, 0.7]) {
      const a = tops[i].clone().add(new THREE.Vector3(0, 0, off))
      const b = tops[i + 1].clone().add(new THREE.Vector3(0, 0, off))
      const n = 8
      for (let k = 0; k < n; k++) {
        for (const t of [k / n, (k + 1) / n]) {
          const p = a.clone().lerp(b, t)
          p.y -= Math.sin(t * Math.PI) * 0.9 // sag
          wire.push(p.x, p.y, p.z)
        }
      }
    }
  }
  const pole = (() => {
    const post = new THREE.CylinderGeometry(0.12, 0.16, 8, 6)
    post.translate(0, 4, 0)
    const arm = new THREE.BoxGeometry(0.12, 0.12, 1.8)
    arm.translate(0, 7.7, 0)
    return mergeGeometries([post.toNonIndexed(), arm.toNonIndexed()])!
  })()
  const wireGeo = new THREE.BufferGeometry()
  wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3))
  return { poles, pole, wireGeo }
}

// ---------- round bales on some pastures ----------

function bales() {
  const list: Placed[] = []
  const pastures = FIELDS.filter((f) => f.kind === 'pasture')
  pastures.slice(0, 10).forEach((f) => {
    const n = 4 + Math.floor(rand() * 8)
    for (let i = 0; i < n; i++) {
      const x = r(f.x0 + 4, f.x1 - 4)
      const z = r(f.z0 + 4, f.z1 - 4)
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r(0, 6.28), Math.PI / 2, 'YXZ'))
      list.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, getHeight(x, z) + 0.65, z), q, new THREE.Vector3(1, 1, 1)), c: new THREE.Color() })
    }
  })
  return list
}

export function Countryside() {
  const soil = usePbr('farm_soil', 1)
  const gravel = usePbr('gravel_road', 1)

  const mats = useMemo(() => {
    const ground = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 1 }
    return {
      wheat: new THREE.MeshStandardMaterial({ map: wheatTex, ...ground }),
      rows: new THREE.MeshStandardMaterial({ map: rowsTex, ...ground }),
      plowed: new THREE.MeshStandardMaterial({ map: soil.diff, normalMap: soil.nor, roughnessMap: soil.arm, color: '#c8b0a0', ...ground }),
      road: new THREE.MeshStandardMaterial({ map: gravel.diff, normalMap: gravel.nor, roughnessMap: gravel.arm, color: '#d8c8b0', ...ground, polygonOffsetFactor: -4 }),
      leaf: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, flatShading: true }),
      bark: new THREE.MeshStandardMaterial({ color: '#3b2a1e', roughness: 1 }),
      pole: new THREE.MeshStandardMaterial({ color: '#5a4636', roughness: 0.9 }),
      wire: new THREE.LineBasicMaterial({ color: '#2a2622' }),
      straw: new THREE.MeshStandardMaterial({ map: strawTex, roughness: 1 }),
    }
  }, [soil, gravel])

  const geo = useMemo(() => {
    const by = (k: Field['kind']) => FIELDS.filter((f) => f.kind === k)
    // the lane across, and the dirt road from our gate heading south
    const lane: [number, number][] = []
    for (let x = -EXTENT; x <= EXTENT; x += 8) lane.push([x, ROAD_Z])
    const south: [number, number][] = []
    for (let z = LAND.z1 + 0.5; z <= EXTENT; z += 2) south.push([southRoadX(z), z])
    return {
      wheat: fieldGeometry(by('wheat'), 6),
      rows: fieldGeometry(by('rows'), 3),
      plowed: fieldGeometry(by('plowed'), 4),
      lane: roadGeometry(lane, ROAD_HALF * 2, 4),
      south: roadGeometry(south, 3, 4),
    }
  }, [])

  const trees = useMemo(() => placeTrees(), [])
  const trunks = useMemo(() => [...trees.round, ...trees.pine], [trees])
  const power = useMemo(() => powerLine(), [])
  const baleList = useMemo(() => bales(), [])

  // farmsteads on some pastures, away from us
  const farms = useMemo(
    () =>
      FIELDS.filter((f) => f.kind === 'pasture' && Math.hypot((f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2) > 110)
        .slice(0, 7)
        .map((f) => ({ x: (f.x0 + f.x1) / 2, z: (f.z0 + f.z1) / 2, rot: Math.floor(rand() * 4) * (Math.PI / 2) })),
    [],
  )

  return (
    <>
      <mesh geometry={geo.wheat} material={mats.wheat} receiveShadow />
      <mesh geometry={geo.rows} material={mats.rows} receiveShadow />
      <mesh geometry={geo.plowed} material={mats.plowed} receiveShadow />
      <mesh geometry={geo.lane} material={mats.road} receiveShadow />
      <mesh geometry={geo.south} material={mats.road} receiveShadow />

      <Instanced geometry={TREE.round} material={mats.leaf} list={trees.round} />
      <Instanced geometry={TREE.pine} material={mats.leaf} list={trees.pine} />
      <Instanced geometry={TREE.trunk} material={mats.bark} list={trunks} colored={false} />

      <Instanced geometry={power.pole} material={mats.pole} list={power.poles} colored={false} />
      <lineSegments geometry={power.wireGeo} material={mats.wire} />

      <Instanced geometry={BALE_GEO} material={mats.straw} list={baleList} colored={false} />

      <StaticMerge>
        {farms.map((f, i) => (
          <Farmstead key={i} {...f} />
        ))}
      </StaticMerge>
    </>
  )
}

const BALE_GEO = new THREE.CylinderGeometry(0.65, 0.65, 1.2, 16)
