import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { HOUSE } from '../../shared/engine/config'
import type { LocalCollider } from '../../shared/engine/colliders'
import { board, canvasTexture } from '../../shared/engine/meshUtils'
import { usePbr } from '../../shared/engine/usePbr'
import { geranium, leafyPlant, plantMaterials } from '../world/plants'
import { lapSiding, stoneWall, tileGeometry, tileLayout, CAP_R, PAN_R, type Opening } from '../world/houseParts'

/*
 * Farmhouse built from real parts: fieldstone base and chimney laid stone by stone, overlapping lap-siding boards,
 * a roof of clay barrel tiles (alternating pan and cap rows), windows set deep into the wall,
 * a plank porch with a railing, lantern, bench and pots, plus firewood and a chopping block.
 * Front (porch) faces local +z; the origin is the centre of house + porch.
 */

const W = 6.0 // house width (local x)
const D = 4.6 // house depth (local z), without the porch
const BODY_Z = -HOUSE.length / 2 + D / 2 // centre of the house body
const FRONT = BODY_Z + D / 2 // front wall plane
const BACK = BODY_Z - D / 2
const PORCH = 1.7
const H = 2.6 // wall height above the floor
const STONE_H = 0.7 // top of the stone base above the floor
const RISE = 1.8 // roof height above the walls
const BASE = 0.35 // floor height above the ground
const OVER = 0.45 // roof overhang
const BURY = 0.6 // how deep stone walls reach below the floor
const SIDING_OUT = 0.045 // outer face of the siding in front of the wall plane

const WIN = { w: 0.85, h: 0.95, y: 1.6 }
const SIDE_WIN = { w: 0.75, h: 0.85, y: 1.6 }
const DOOR = { w: 0.9, h: 2.05 }

const rand = (a: number, b: number) => a + Math.random() * (b - a)

// Warm room seen through the windows
const roomTex = canvasTexture(128, 128, (g) => {
  const grad = g.createRadialGradient(64, 45, 5, 64, 64, 95)
  grad.addColorStop(0, '#ffe2b0')
  grad.addColorStop(0.55, '#c27a40')
  grad.addColorStop(1, '#4a2816')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
})

const M = {
  room: new THREE.MeshStandardMaterial({ map: roomTex, emissive: '#ffb066', emissiveMap: roomTex, emissiveIntensity: 0.6 }),
  glass: new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.04, transparent: true, opacity: 0.16, clearcoat: 1, depthWrite: false }),
  curtain: new THREE.MeshStandardMaterial({ color: '#e9dcc0', roughness: 1, side: THREE.DoubleSide }),
  mortar: new THREE.MeshStandardMaterial({ color: '#7d7469', roughness: 1 }),
  tile: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.72, side: THREE.DoubleSide }),
  iron: new THREE.MeshStandardMaterial({ color: '#2b2a28', metalness: 0.6, roughness: 0.6 }),
  rope: new THREE.MeshStandardMaterial({ color: '#a88a5a', roughness: 1 }),
  log: new THREE.MeshStandardMaterial({ color: '#8a6440', roughness: 0.95 }),
  logEnd: new THREE.MeshStandardMaterial({ color: '#c9a271', roughness: 0.9 }),
  water: new THREE.MeshStandardMaterial({ color: '#3a5a60', roughness: 0.1, metalness: 0.2 }),
  lamp: new THREE.MeshStandardMaterial({ color: '#ffe0a8', emissive: '#ffb050', emissiveIntensity: 1.8 }),
  soil: new THREE.MeshStandardMaterial({ color: '#4a3020', roughness: 1 }),
  leaf: new THREE.MeshStandardMaterial({ color: '#4c8a36', roughness: 0.8 }),
  pot: new THREE.MeshStandardMaterial({ color: '#b5603a', roughness: 0.85 }),
  terracotta: new THREE.MeshStandardMaterial({ color: '#9c4f30', roughness: 0.8 }),
  flowers: ['#e84a5f', '#f7d046', '#ffffff', '#c05ad8', '#ff8c42'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 })),
}

const PAN_GEO = tileGeometry(PAN_R)
const CAP_GEO = tileGeometry(CAP_R)
const RIDGE_GEO = tileGeometry(0.13)

type Mats = { wood: THREE.Material; paint: THREE.Material }

/** Many copies of one mesh (roof tiles) in a single draw call */
function InstancedSet({ geometry, matrices, colors }: { geometry: THREE.BufferGeometry; matrices: THREE.Matrix4[]; colors: THREE.Color[] }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current!
    matrices.forEach((m, i) => {
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, colors[i])
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [matrices, colors])
  return <instancedMesh ref={ref} args={[geometry, M.tile, matrices.length]} castShadow receiveShadow />
}

/** Clay barrel tiles covering one roof slope (slope frame: x along the ridge, z down the slope, y up from the deck) */
function Tiles({ width, slopeLen, seed }: { width: number; slopeLen: number; seed: number }) {
  const t = useMemo(() => tileLayout(width, slopeLen, seed), [width, slopeLen, seed])
  return (
    <>
      <InstancedSet geometry={PAN_GEO} matrices={t.pans} colors={t.panColors} />
      <InstancedSet geometry={CAP_GEO} matrices={t.caps} colors={t.capColors} />
    </>
  )
}

/** Window set deep into the wall: reveal, small panes, curtains, open shutters and an optional flower box. Faces +z. */
function Window({ w, h, mats, flowers = false }: { w: number; h: number; mats: Mats; flowers?: boolean }) {
  const t = 0.08
  const depth = 0.2
  const parts = useMemo(
    () => ({
      frame: [
        [0, h / 2 + t / 2, w + 2 * t, t],
        [-w / 2 - t / 2, 0, t, h],
        [w / 2 + t / 2, 0, t, h],
      ].map(([x, y, bw, bh]) => ({ x, y, g: board(bw, bh, 0.05, bw > bh ? 'x' : 'y', 1.5) })),
      reveal: [
        [0, h / 2, w, 0.02],
        [0, -h / 2, w, 0.02],
        [-w / 2, 0, 0.02, h],
        [w / 2, 0, 0.02, h],
      ].map(([x, y, bw, bh]) => ({ x, y, g: board(bw, bh, depth, bw > bh ? 'x' : 'y', 1.5) })),
      sash: [
        [0, h / 2 - 0.03, w, 0.06],
        [0, -h / 2 + 0.03, w, 0.06],
        [-w / 2 + 0.03, 0, 0.06, h],
        [w / 2 - 0.03, 0, 0.06, h],
        [0, 0, 0.035, h],
        [0, 0, w, 0.035],
      ].map(([x, y, bw, bh]) => ({ x, y, g: board(bw, bh, 0.04, bw > bh ? 'x' : 'y', 1.5) })),
      sill: board(w + 0.3, 0.05, depth + 0.12, 'x', 1.5),
      shutter: [0, 1, 2, 3].map(() => board((w / 2 + 0.04) / 4 - 0.006, h + 0.06, 0.035, 'y', 1.5)),
      shutterBar: board(w / 2 - 0.04, 0.07, 0.025, 'x', 1.5),
      box: board(w + 0.1, 0.2, 0.22, 'x', 1),
      blooms: Array.from({ length: Math.round(w / 0.14) }, (_, i) => ({
        x: -w / 2 + 0.07 + (i * (w - 0.14)) / (Math.round(w / 0.14) - 1),
        z: rand(-0.04, 0.04),
        rot: rand(0, 6),
        plant: geranium(Math.floor(rand(0, 1e6)), FLOWER_COLORS[Math.floor(rand(0, FLOWER_COLORS.length))]),
      })),
    }),
    [w, h],
  )
  const sw = (w / 2 + 0.04) / 4
  return (
    <group>
      {/* the room behind, seen through the opening */}
      <mesh material={M.room} position-z={-depth - 0.05}>
        <planeGeometry args={[w, h]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} material={M.curtain} position={[s * (w / 2 - 0.1), 0.02, -depth + 0.02]}>
          <planeGeometry args={[0.18, h - 0.05]} />
        </mesh>
      ))}
      {parts.reveal.map((r, i) => (
        <mesh key={i} geometry={r.g} material={mats.wood} position={[r.x, r.y, -depth / 2]} receiveShadow />
      ))}
      {/* sash with four panes, set back in the opening */}
      <group position-z={-0.09}>
        {parts.sash.map((r, i) => (
          <mesh key={i} geometry={r.g} material={mats.paint} position={[r.x, r.y, 0]} castShadow receiveShadow />
        ))}
        <mesh material={M.glass}>
          <planeGeometry args={[w, h]} />
        </mesh>
      </group>
      {/* outer trim and sill */}
      {parts.frame.map((f, i) => (
        <mesh key={i} geometry={f.g} material={mats.wood} position={[f.x, f.y, 0.025]} castShadow receiveShadow />
      ))}
      <mesh geometry={parts.sill} material={mats.wood} position={[0, -h / 2 - 0.025, -depth / 2 + 0.06]} rotation-x={0.06} castShadow receiveShadow />
      {/* board-and-batten shutters swung open against the wall */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * (w / 2 + t + sw * 2 + 0.03), 0, 0.03]} rotation-y={s * 0.1}>
          {parts.shutter.map((g, i) => (
            <mesh key={i} geometry={g} material={mats.paint} position-x={(i - 1.5) * sw} castShadow receiveShadow />
          ))}
          {[-0.3, 0.3].map((dy) => (
            <mesh key={dy} geometry={parts.shutterBar} material={mats.paint} position={[0, dy * h, 0.03]} castShadow />
          ))}
        </group>
      ))}
      {flowers && (
        <group position={[0, -h / 2 - 0.2, 0.15]}>
          <mesh geometry={parts.box} material={mats.wood} castShadow receiveShadow />
          <mesh material={M.soil} position-y={0.1}>
            <boxGeometry args={[w, 0.02, 0.18]} />
          </mesh>
          {parts.blooms.map((b, i) => (
            <group key={i} position={[b.x, 0.1, b.z]} rotation-y={b.rot}>
              <mesh geometry={b.plant.leaves} material={plantMaterials.leaf} castShadow />
              <mesh geometry={b.plant.blooms} material={plantMaterials.bloom} castShadow />
            </group>
          ))}
        </group>
      )}
    </group>
  )
}

const FLOWER_COLORS = ['#d8243c', '#e84a6f', '#f2f0ea', '#c43a8a', '#ff6a3d']

/** Terracotta pot with a rim, soil and a leafy plant */
function PottedPlant({ position, size = 1, seed }: { position: [number, number, number]; size?: number; seed: number }) {
  const leaves = useMemo(() => leafyPlant(seed, 1.1), [seed])
  return (
    <group position={position} scale={size}>
      <mesh material={M.pot} position-y={0.13} castShadow receiveShadow>
        <cylinderGeometry args={[0.16, 0.12, 0.26, 18]} />
      </mesh>
      <mesh material={M.pot} position-y={0.28} castShadow receiveShadow>
        <cylinderGeometry args={[0.18, 0.17, 0.05, 18]} />
      </mesh>
      <mesh material={M.soil} position-y={0.295} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.155, 16]} />
      </mesh>
      <mesh geometry={leaves} material={plantMaterials.leaf} position-y={0.29} castShadow />
    </group>
  )
}

/** Opening rectangle in wall coordinates for a window centred at (x, y) */
const winHole = (x: number, y: number, w: number, h: number): Opening => ({ x0: x - w / 2 - 0.01, x1: x + w / 2 + 0.01, y0: y - h / 2 - 0.01, y1: y + h / 2 + 0.01 })

/** Collision shapes in the building's own frame (thân nhà, hiên và bậc, ống khói, đống củi, gốc chặt củi) */
export const HOUSE_COLLIDERS: LocalCollider[] = [
    { box: [0, BODY_Z, W + 0.3, D + 0.3] },
    { box: [0, FRONT + PORCH / 2 + 0.2, W, PORCH + 0.4] },
    { box: [-W / 2 - 0.45, BODY_Z - 0.7, 0.95, 0.95] },
    { box: [W / 2 + 0.35, BACK + 0.95, 0.6, 1.0] },
    { circle: [W / 2 + 0.25, FRONT + 0.6, 0.3] },
]

/** Farmhouse to the south-west of the field. */
export function House() {
  const stoneTex = usePbr('rocky_terrain_02', 1)
  const woodTex = usePbr('weathered_planks', 1)

  const mats = useMemo(() => {
    const pbr = (t: typeof woodTex, color: string, vertexColors = false) =>
      new THREE.MeshStandardMaterial({ map: t.diff, normalMap: t.nor, roughnessMap: t.arm, color, vertexColors })
    return {
      sheath: pbr(woodTex, '#5e4634'),
      stone: pbr(stoneTex, '#b0b4bc', true),
      siding: pbr(woodTex, '#f6cc96', true),
      wood: pbr(woodTex, '#c49a70'),
      deck: pbr(woodTex, '#e8cca6'),
      paint: pbr(woodTex, '#7aa070'),
    }
  }, [stoneTex, woodTex])

  const geo = useMemo(() => {
    const slopeLen = Math.hypot(D / 2 + OVER, RISE + (OVER * RISE) / (D / 2)) + 0.05
    const gable = { eave: H, ridge: H + RISE }
    const doorFrame = [
      [0, DOOR.h + 0.06, DOOR.w + 0.24, 0.12],
      [-DOOR.w / 2 - 0.06, DOOR.h / 2, 0.12, DOOR.h],
      [DOOR.w / 2 + 0.06, DOOR.h / 2, 0.12, DOOR.h],
    ].map(([x, y, w, h]) => ({ x, y, g: board(w, h, 0.05, w > h ? 'x' : 'y', 1.5) }))
    // chimney: four stone faces around a mortar core
    const chimH = H + RISE + 1.0 + BURY
    const chim = [0, 1, 2, 3].map((i) => stoneWall(0.82, chimH, 700 + i, 0.12))
    return {
      slopeLen,
      pitch: Math.atan2(RISE, D / 2),
      front: lapSiding({
        width: W,
        y0: STONE_H,
        y1: H,
        openings: [winHole(-1.85, WIN.y, WIN.w, WIN.h), winHole(1.85, WIN.y, WIN.w, WIN.h), { x0: -DOOR.w / 2 - 0.01, x1: DOOR.w / 2 + 0.01, y0: 0, y1: DOOR.h + 0.01 }],
        seed: 11,
      }),
      back: lapSiding({ width: W, y0: STONE_H, y1: H, openings: [winHole(-1.5, SIDE_WIN.y, SIDE_WIN.w, SIDE_WIN.h), winHole(1.5, SIDE_WIN.y, SIDE_WIN.w, SIDE_WIN.h)], seed: 12 }),
      sideE: lapSiding({
        width: D,
        y0: STONE_H,
        y1: H,
        gable,
        openings: [winHole(0, SIDE_WIN.y, SIDE_WIN.w, SIDE_WIN.h), winHole(0, H + 0.7, 0.45, 0.45)],
        seed: 13,
      }),
      sideW: lapSiding({ width: D, y0: STONE_H, y1: H, gable, openings: [winHole(0.7, SIDE_WIN.y, SIDE_WIN.w, SIDE_WIN.h)], seed: 14 }),
      stoneFB: stoneWall(W + 0.28, STONE_H + BURY, 101),
      stoneBack: stoneWall(W + 0.28, STONE_H + BURY, 102),
      stoneSide: [stoneWall(D + 0.28, STONE_H + BURY, 103), stoneWall(D + 0.28, STONE_H + BURY, 104)],
      porchStone: stoneWall(W - 0.2, BASE + 0.45, 105, 0.12),
      porchStoneSide: stoneWall(PORCH - 0.1, BASE + 0.45, 106, 0.12),
      chim,
      chimH,
      core: board(0.7, chimH, 0.7, 'y', 1.2, false),
      sheath: board(W + 2 * OVER, 0.04, slopeLen, 'z', 2),
      fascia: board(W + 2 * OVER + 0.06, 0.16, 0.04, 'x', 1.5),
      barge: board(0.05, 0.16, slopeLen + 0.02, 'z', 1.5),
      rafter: board(0.07, 0.1, OVER + 0.1, 'z', 1.5),
      waterTable: board(W + 0.1, 0.05, 0.12, 'x', 1.5),
      waterTableSide: board(0.12, 0.05, D + 0.1, 'z', 1.5),
      porchPlank: board(0.135, 0.045, PORCH, 'z', 1.6),
      porchSheath: board(W + 0.1, 0.04, PORCH + 0.45, 'z', 2),
      post: board(0.15, 2.25, 0.15, 'y', 1.4),
      beam: board(W - 0.1, 0.16, 0.15, 'x', 1.4),
      rail: board(1, 0.07, 0.08, 'x', 1.4),
      baluster: board(0.045, 0.62, 0.045, 'y', 1.4),
      corner: board(0.16, H - STONE_H + 0.05, 0.16, 'y', 1.4),
      door: [0, 1, 2, 3, 4].map(() => board(DOOR.w / 5 - 0.006, DOOR.h, 0.045, 'y', 1.5)),
      doorRail: board(DOOR.w - 0.06, 0.12, 0.03, 'x', 1.5),
      doorReveal: board(0.02, DOOR.h, 0.2, 'y', 1.5),
      doorFrame,
      bench: board(1.2, 0.06, 0.36, 'x', 1.4),
      benchBack: board(1.2, 0.3, 0.04, 'x', 1.4),
      leg: board(0.06, 0.42, 0.32, 'y', 1.4),
      step: board(1.2, 0.12, 0.34, 'x', 1.4),
    }
  }, [])

  // ridge cap tiles along the top of the roof
  const ridge = useMemo(() => {
    const matrices: THREE.Matrix4[] = []
    const colors: THREE.Color[] = []
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0))
    for (let x = -W / 2 - OVER + 0.2; x < W / 2 + OVER; x += 0.34) {
      matrices.push(new THREE.Matrix4().compose(new THREE.Vector3(x, H + RISE + 0.11, BODY_Z), q, new THREE.Vector3(1, 1, 1)))
      colors.push(new THREE.Color().setHSL(0.035, 0.55, rand(0.24, 0.3)))
    }
    return { matrices, colors }
  }, [])

  const logs = useMemo(
    () =>
      Array.from({ length: 13 }, (_, i) => {
        const row = i < 5 ? 0 : i < 9 ? 1 : i < 12 ? 2 : 3
        const first = [0, 5, 9, 12][row]
        return { x: -0.38 + (i - first) * 0.19 + row * 0.095, y: 0.09 + row * 0.155, r: rand(0.07, 0.085), len: rand(0.5, 0.6), rot: rand(0, 6) }
      }),
    [],
  )

  // centre of a slope, measured from the ridge line
  const slopeZ = Math.cos(geo.pitch) * (geo.slopeLen / 2) - OVER
  const slopeY = H + RISE - Math.sin(geo.pitch) * (geo.slopeLen / 2) + 0.06
  const railLen = (W - 0.3) / 2 - 0.75

  const stone = (g: { stones: THREE.BufferGeometry; mortar: THREE.BufferGeometry }) => (
    <>
      <mesh geometry={g.stones} material={mats.stone} castShadow receiveShadow />
      <mesh geometry={g.mortar} material={M.mortar} receiveShadow />
    </>
  )

  return (
    <group>
      <group position-y={BASE}>
        {/* fieldstone base, stone by stone */}
        <group position={[0, -BURY, FRONT]}>{stone(geo.stoneFB)}</group>
        <group position={[0, -BURY, BACK]} rotation-y={Math.PI}>
          {stone(geo.stoneBack)}
        </group>
        {[1, -1].map((s, i) => (
          <group key={s} position={[(s * W) / 2, -BURY, BODY_Z]} rotation-y={(s * Math.PI) / 2}>
            {stone(geo.stoneSide[i])}
          </group>
        ))}
        {/* water table board where the siding starts */}
        <mesh geometry={geo.waterTable} material={mats.wood} position={[0, STONE_H + 0.02, FRONT + 0.05]} castShadow receiveShadow />
        <mesh geometry={geo.waterTable} material={mats.wood} position={[0, STONE_H + 0.02, BACK - 0.05]} castShadow receiveShadow />
        {[1, -1].map((s) => (
          <mesh key={s} geometry={geo.waterTableSide} material={mats.wood} position={[s * (W / 2 + 0.05), STONE_H + 0.02, BODY_Z]} castShadow receiveShadow />
        ))}

        {/* lap siding, board by board, with an inner wall behind it */}
        <mesh material={mats.sheath} position={[0, (H + STONE_H) / 2, BODY_Z]}>
          <boxGeometry args={[W - 0.5, H - STONE_H, D - 0.5]} />
        </mesh>
        <mesh geometry={geo.front} material={mats.siding} position-z={FRONT} castShadow receiveShadow />
        <mesh geometry={geo.back} material={mats.siding} position-z={BACK} rotation-y={Math.PI} castShadow receiveShadow />
        <mesh geometry={geo.sideE} material={mats.siding} position={[W / 2, 0, BODY_Z]} rotation-y={Math.PI / 2} castShadow receiveShadow />
        <mesh geometry={geo.sideW} material={mats.siding} position={[-W / 2, 0, BODY_Z]} rotation-y={-Math.PI / 2} castShadow receiveShadow />
        {[
          [W / 2, FRONT],
          [-W / 2, FRONT],
          [W / 2, BACK],
          [-W / 2, BACK],
        ].map(([x, z], i) => (
          <mesh key={i} geometry={geo.corner} material={mats.wood} position={[x, (H + STONE_H) / 2, z]} castShadow receiveShadow />
        ))}

        {/* roof: deck, clay barrel tiles, fascia, barge boards and rafter tails, for each slope */}
        {[1, -1].map((s) => (
          <group key={s} position-z={BODY_Z} rotation-y={s > 0 ? 0 : Math.PI}>
            <group position={[0, slopeY, slopeZ]} rotation-x={geo.pitch}>
              <mesh geometry={geo.sheath} material={mats.sheath} position-y={-0.02} castShadow receiveShadow />
              <Tiles width={W + 2 * OVER} slopeLen={geo.slopeLen} seed={s > 0 ? 21 : 22} />
              <mesh geometry={geo.fascia} material={mats.wood} position={[0, -0.06, geo.slopeLen / 2 + 0.02]} castShadow />
              {[1, -1].map((side) => (
                <mesh key={side} geometry={geo.barge} material={mats.wood} position={[side * (W / 2 + OVER + 0.025), 0.02, 0]} castShadow />
              ))}
              {Array.from({ length: 11 }, (_, i) => (
                <mesh
                  key={i}
                  geometry={geo.rafter}
                  material={mats.wood}
                  position={[-W / 2 + 0.1 + (i * (W - 0.2)) / 10, -0.09, geo.slopeLen / 2 - (OVER + 0.1) / 2]}
                  castShadow
                />
              ))}
            </group>
          </group>
        ))}
        <InstancedSet geometry={RIDGE_GEO} matrices={ridge.matrices} colors={ridge.colors} />
        {/* triangle of dark boarding closing the space under the ridge tiles */}
        <mesh material={mats.sheath} position={[0, H + RISE + 0.02, BODY_Z]}>
          <boxGeometry args={[W + 2 * OVER, 0.1, 0.2]} />
        </mesh>

        {/* fieldstone chimney against the west gable */}
        <group position={[-W / 2 - 0.45, -BURY, BODY_Z - 0.7]}>
          <mesh geometry={geo.core} material={M.mortar} position-y={geo.chimH / 2} castShadow />
          {geo.chim.map((g, i) => (
            <group key={i} rotation-y={(i * Math.PI) / 2}>
              <group position-z={0.36}>{stone(g)}</group>
            </group>
          ))}
          <mesh material={mats.stone} position-y={geo.chimH + 0.05} castShadow>
            <boxGeometry args={[0.95, 0.1, 0.95]} />
          </mesh>
          <mesh material={M.terracotta} position-y={geo.chimH + 0.25} castShadow>
            <cylinderGeometry args={[0.11, 0.14, 0.32, 12, 1, true]} />
          </mesh>
        </group>

        {/* plank door set into the wall */}
        <group position-z={FRONT + SIDING_OUT}>
          <group position={[0, 0, -0.14]}>
            {geo.door.map((g, i) => (
              <mesh key={i} geometry={g} material={mats.paint} position={[(i - 2) * (DOOR.w / 5), DOOR.h / 2, 0]} castShadow receiveShadow />
            ))}
            {[0.35, 1.7].map((h) => (
              <mesh key={h} geometry={geo.doorRail} material={mats.paint} position={[0, h, 0.035]} castShadow />
            ))}
            <mesh material={M.iron} position={[0.33, 1.0, 0.06]}>
              <sphereGeometry args={[0.035, 10, 8]} />
            </mesh>
            {[0.35, 1.7].map((h) => (
              <mesh key={h} material={M.iron} position={[-0.25, h, 0.055]}>
                <boxGeometry args={[0.36, 0.035, 0.01]} />
              </mesh>
            ))}
          </group>
          {[-1, 1].map((s) => (
            <mesh key={s} geometry={geo.doorReveal} material={mats.wood} position={[(s * DOOR.w) / 2, DOOR.h / 2, -0.1]} />
          ))}
          {geo.doorFrame.map((f, i) => (
            <mesh key={i} geometry={f.g} material={mats.wood} position={[f.x, f.y, 0.02]} castShadow receiveShadow />
          ))}
        </group>

        {/* windows */}
        {[-1.85, 1.85].map((x) => (
          <group key={x} position={[x, WIN.y, FRONT + SIDING_OUT]}>
            <Window w={WIN.w} h={WIN.h} mats={mats} flowers />
          </group>
        ))}
        <group position={[W / 2 + SIDING_OUT, SIDE_WIN.y, BODY_Z]} rotation-y={Math.PI / 2}>
          <Window w={SIDE_WIN.w} h={SIDE_WIN.h} mats={mats} flowers />
        </group>
        <group position={[-W / 2 - SIDING_OUT, SIDE_WIN.y, BODY_Z + 0.7]} rotation-y={-Math.PI / 2}>
          <Window w={SIDE_WIN.w} h={SIDE_WIN.h} mats={mats} />
        </group>
        {[-1.5, 1.5].map((x) => (
          <group key={x} position={[x, SIDE_WIN.y, BACK - SIDING_OUT]} rotation-y={Math.PI}>
            <Window w={SIDE_WIN.w} h={SIDE_WIN.h} mats={mats} />
          </group>
        ))}
        <group position={[W / 2 + SIDING_OUT, H + 0.7, BODY_Z]} rotation-y={Math.PI / 2}>
          <Window w={0.45} h={0.45} mats={mats} />
        </group>

        {/* porch */}
        <group position-z={FRONT + PORCH / 2}>
          <group position={[0, -BURY - 0.05, PORCH / 2 - 0.08]}>{stone(geo.porchStone)}</group>
          {[1, -1].map((s) => (
            <group key={s} position={[s * (W / 2 - 0.16), -BURY - 0.05, 0]} rotation-y={(s * Math.PI) / 2}>
              {stone(geo.porchStoneSide)}
            </group>
          ))}
          {Array.from({ length: 41 }, (_, i) => (
            <mesh key={i} geometry={geo.porchPlank} material={mats.deck} position={[-W / 2 + 0.17 + i * 0.1415, -0.025, 0]} castShadow receiveShadow />
          ))}
          {[-(W / 2 - 0.2), -0.75, 0.75, W / 2 - 0.2].map((x) => (
            <mesh key={x} geometry={geo.post} material={mats.wood} position={[x, 1.12, PORCH / 2 - 0.12]} castShadow receiveShadow />
          ))}
          <mesh geometry={geo.beam} material={mats.wood} position={[0, 2.2, PORCH / 2 - 0.12]} castShadow receiveShadow />
          <group position={[0, 2.42, 0.1]} rotation-x={0.25}>
            <mesh geometry={geo.porchSheath} material={mats.sheath} position-y={-0.02} castShadow receiveShadow />
            <Tiles width={W + 0.1} slopeLen={PORCH + 0.45} seed={23} />
          </group>
          {[-1, 1].map((s) => (
            <group key={s} position={[s * (0.75 + railLen / 2), 0, PORCH / 2 - 0.12]}>
              <mesh geometry={geo.rail} material={mats.wood} position-y={0.82} scale-x={railLen} castShadow receiveShadow />
              <mesh geometry={geo.rail} material={mats.wood} position-y={0.12} scale-x={railLen} castShadow />
              {Array.from({ length: 9 }, (_, i) => (
                <mesh key={i} geometry={geo.baluster} material={mats.wood} position={[-railLen / 2 + 0.1 + (i * (railLen - 0.2)) / 8, 0.47, 0]} castShadow />
              ))}
            </group>
          ))}
          {[0, 1].map((i) => (
            <mesh key={i} geometry={geo.step} material={mats.wood} position={[0, -0.14 - i * 0.14, PORCH / 2 + 0.17 + i * 0.3]} castShadow receiveShadow />
          ))}
          {/* bench under the left window */}
          <group position={[-1.85, 0, -PORCH / 2 + 0.3]}>
            <mesh geometry={geo.bench} material={mats.wood} position-y={0.44} castShadow receiveShadow />
            <mesh geometry={geo.benchBack} material={mats.wood} position={[0, 0.75, -0.17]} castShadow />
            {[-0.48, 0.48].map((x) => (
              <mesh key={x} geometry={geo.leg} material={mats.wood} position={[x, 0.21, 0]} castShadow />
            ))}
          </group>
          {/* lantern beside the door */}
          <group position={[0.75, 1.85, -PORCH / 2 + 0.1]}>
            <mesh material={M.iron} position-y={0.17}>
              <coneGeometry args={[0.1, 0.1, 4]} />
            </mesh>
            <mesh material={M.lamp}>
              <cylinderGeometry args={[0.06, 0.06, 0.2, 8]} />
            </mesh>
            <mesh material={M.iron} position-y={-0.11}>
              <cylinderGeometry args={[0.08, 0.08, 0.03, 8]} />
            </mesh>
          </group>
          <PottedPlant position={[-0.55, 0, PORCH / 2 - 0.35]} seed={31} />
          <PottedPlant position={[0.55, 0, PORCH / 2 - 0.35]} seed={32} />
          {/* water bucket */}
          <group position={[2.2, 0, -0.1]}>
            <mesh material={mats.wood} position-y={0.17} castShadow receiveShadow>
              <cylinderGeometry args={[0.17, 0.14, 0.34, 12, 1, true]} />
            </mesh>
            <mesh material={M.water} position-y={0.28} rotation-x={-Math.PI / 2}>
              <circleGeometry args={[0.16, 12]} />
            </mesh>
            {[0.06, 0.28].map((h) => (
              <mesh key={h} material={M.iron} position-y={h} rotation-x={Math.PI / 2}>
                <torusGeometry args={[0.145 + h * 0.08, 0.008, 4, 16]} />
              </mesh>
            ))}
            <mesh material={M.rope} position-y={0.34}>
              <torusGeometry args={[0.17, 0.008, 4, 16, Math.PI]} />
            </mesh>
          </group>
        </group>
      </group>

      {/* firewood stack under the side eave */}
      <group position={[W / 2 + 0.35, 0, BACK + 0.9]} rotation-y={Math.PI / 2}>
        {logs.map((l, i) => (
          <mesh key={i} material={[M.log, M.logEnd, M.logEnd]} position={[l.x, l.y, 0]} rotation={[Math.PI / 2, l.rot, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[l.r, l.r, l.len, 7]} />
          </mesh>
        ))}
      </group>
      {/* chopping block with an axe */}
      <group position={[W / 2 + 0.25, 0, FRONT + 0.6]}>
        <mesh material={[M.log, M.logEnd, M.logEnd]} position-y={0.22} castShadow receiveShadow>
          <cylinderGeometry args={[0.24, 0.27, 0.44, 10]} />
        </mesh>
        <group position={[0.05, 0.46, 0]} rotation={[0, 0.5, -0.5]}>
          <mesh material={M.log} position-y={0.3}>
            <cylinderGeometry args={[0.018, 0.022, 0.6, 6]} />
          </mesh>
          <mesh material={M.iron} position={[0.05, 0.02, 0]}>
            <boxGeometry args={[0.14, 0.09, 0.02]} />
          </mesh>
        </group>
      </group>
    </group>
  )
}
