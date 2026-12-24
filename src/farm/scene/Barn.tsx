import { useMemo } from 'react'
import * as THREE from 'three'
import { BARN } from '../../shared/engine/config'
import { board, canvasTexture } from '../../shared/engine/meshUtils'
import type { LocalCollider } from '../../shared/engine/colliders'
import { usePbr } from '../../shared/engine/usePbr'

/*
 * Classic red farm barn: board-and-batten walls on a stone foundation, gambrel roof with grey tiles,
 * white trim, sliding X-braced doors on an iron track, hayloft door with hoist beam, side windows,
 * louvered cupola with a weathervane, plus hay bales, a barrel, a pitchfork and a lantern outside.
 * Gable end with the doors faces local +z.
 */

const W = BARN.width
const L = BARN.length
const EAVE = 3.0 // wall height at the eaves
const KNEE = { x: 2.05, y: 4.55 } // where the steep lower roof meets the shallow upper roof
const RIDGE = 5.35
const FOUND = 0.4 // foundation height above the ground

// Gambrel profile (x, y) of the gable ends, counter-clockwise
const PROFILE: [number, number][] = [
  [-W / 2, 0],
  [W / 2, 0],
  [W / 2, EAVE],
  [KNEE.x, KNEE.y],
  [0, RIDGE],
  [-KNEE.x, KNEE.y],
  [-W / 2, EAVE],
]

const rand = (a: number, b: number) => a + Math.random() * (b - a)

// ---------- Painted textures (one repeat = 2 m) ----------

const BOARD_PX = 128 // one 25 cm board on a 1024 px / 2 m texture

// Red painted vertical boards with battens over the seams, faded and chipped paint
const redBoards = canvasTexture(
  1024,
  1024,
  (g) => {
    for (let b = 0; b < 8; b++) {
      const x = b * BOARD_PX
      const l = rand(-8, 8)
      g.fillStyle = `rgb(${150 + l}, ${44 + l * 0.4}, ${36 + l * 0.3})`
      g.fillRect(x, 0, BOARD_PX, 1024)
      // grain streaks
      for (let i = 0; i < 26; i++) {
        g.strokeStyle = `rgba(${Math.random() < 0.5 ? '60,10,8' : '210,120,100'},${rand(0.05, 0.14)})`
        g.lineWidth = rand(1, 3)
        const sx = x + rand(4, BOARD_PX - 4)
        g.beginPath()
        g.moveTo(sx, 0)
        g.bezierCurveTo(sx + rand(-6, 6), 340, sx + rand(-6, 6), 680, sx + rand(-4, 4), 1024)
        g.stroke()
      }
    }
    // sun-faded top, dirtier bottom
    const fade = g.createLinearGradient(0, 0, 0, 1024)
    fade.addColorStop(0, 'rgba(255,220,200,0.10)')
    fade.addColorStop(0.7, 'rgba(0,0,0,0)')
    fade.addColorStop(1, 'rgba(50,30,15,0.25)')
    g.fillStyle = fade
    g.fillRect(0, 0, 1024, 1024)
    // chipped paint showing grey wood
    for (let i = 0; i < 160; i++) {
      g.fillStyle = `rgba(150,140,125,${rand(0.4, 0.8)})`
      g.beginPath()
      g.ellipse(rand(0, 1024), rand(0, 1024), rand(2, 10), rand(1, 4), rand(0, 3), 0, Math.PI * 2)
      g.fill()
    }
    // battens: raised strips over each seam with a soft shadow on one side
    for (let b = 0; b <= 8; b++) {
      const x = b * BOARD_PX
      g.fillStyle = 'rgba(0,0,0,0.35)'
      g.fillRect(x + 12, 0, 6, 1024)
      g.fillStyle = '#a23a2e'
      g.fillRect(x - 12, 0, 24, 1024)
      g.fillStyle = 'rgba(255,200,180,0.12)'
      g.fillRect(x - 12, 0, 4, 1024)
    }
  },
  true,
)

// Matching height map so battens catch the light
const redBump = canvasTexture(
  256,
  16,
  (g) => {
    g.fillStyle = '#606060'
    g.fillRect(0, 0, 256, 16)
    for (let b = 0; b <= 8; b++) {
      g.fillStyle = '#d0d0d0'
      g.fillRect(b * 32 - 3, 0, 6, 16)
      g.fillStyle = '#202020'
      g.fillRect(b * 32 + 3, 0, 1, 16)
    }
  },
  true,
)
redBump.colorSpace = THREE.NoColorSpace

// Straw for the hay bales
const strawTex = canvasTexture(
  256,
  256,
  (g) => {
    g.fillStyle = '#cfae58'
    g.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 900; i++) {
      const x = rand(0, 256)
      const y = rand(0, 256)
      const a = rand(-0.4, 0.4)
      g.strokeStyle = Math.random() < 0.5 ? 'rgba(250,225,140,0.5)' : 'rgba(120,90,30,0.35)'
      g.lineWidth = rand(0.8, 2)
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + Math.cos(a) * 26, y + Math.sin(a) * 26)
      g.stroke()
    }
  },
  true,
)

// End of a round bale: rolled spiral
const baleEndTex = canvasTexture(256, 256, (g) => {
  g.fillStyle = '#c9a552'
  g.fillRect(0, 0, 256, 256)
  for (let r = 4; r < 128; r += 3) {
    g.strokeStyle = r % 2 ? 'rgba(110,80,25,0.45)' : 'rgba(245,220,140,0.4)'
    g.lineWidth = rand(1, 2.5)
    g.beginPath()
    g.arc(128 + rand(-2, 2), 128 + rand(-2, 2), r, 0, Math.PI * 2)
    g.stroke()
  }
})

// ---------- Materials ----------

const M = {
  red: new THREE.MeshStandardMaterial({ map: redBoards, bumpMap: redBump, bumpScale: 2, roughness: 0.85 }),
  trim: new THREE.MeshStandardMaterial({ color: '#ece6da', roughness: 0.7 }),
  glass: new THREE.MeshPhysicalMaterial({ color: '#1d2a30', roughness: 0.08, metalness: 0.1, clearcoat: 1 }),
  iron: new THREE.MeshStandardMaterial({ color: '#2f2d2b', metalness: 0.75, roughness: 0.45 }),
  louver: new THREE.MeshStandardMaterial({ color: '#2a2320', roughness: 0.9 }),
  straw: new THREE.MeshStandardMaterial({ map: strawTex, roughness: 1 }),
  baleEnd: new THREE.MeshStandardMaterial({ map: baleEndTex, roughness: 1 }),
  copper: new THREE.MeshStandardMaterial({ color: '#3f7a64', metalness: 0.6, roughness: 0.5 }),
  lanternGlass: new THREE.MeshStandardMaterial({ color: '#ffd9a0', emissive: '#ffb050', emissiveIntensity: 1.6 }),
}

/** Scale ShapeGeometry / ExtrudeGeometry UVs (which are in metres) to the 2 m texture repeat */
function metresUV(g: THREE.BufferGeometry, tile = 2) {
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tile, uv.getY(i) / tile)
  return g
}

/** A thin box laid from point a to point b in the XY plane (trim boards, roof slopes) */
function segment(a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  return { len: Math.hypot(dx, dy), angle: Math.atan2(dy, dx), mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as [number, number] }
}

/** White-framed door / window with an X brace (doors) or a cross (windows) */
function Framed({ w, h, kind, fill }: { w: number; h: number; kind: 'x' | 'cross'; fill: THREE.Material }) {
  const t = 0.09
  const diag = Math.hypot(w - 2 * t, h - 2 * t)
  const ang = Math.atan2(h - 2 * t, w - 2 * t)
  return (
    <group>
      <mesh material={fill} receiveShadow castShadow>
        <boxGeometry args={[w, h, 0.05]} />
      </mesh>
      {[
        [0, h / 2 - t / 2, w, t],
        [0, -h / 2 + t / 2, w, t],
        [w / 2 - t / 2, 0, t, h],
        [-w / 2 + t / 2, 0, t, h],
      ].map(([x, y, bw, bh], i) => (
        <mesh key={i} material={M.trim} position={[x, y, 0.035]} castShadow>
          <boxGeometry args={[bw, bh, 0.03]} />
        </mesh>
      ))}
      {kind === 'x'
        ? [ang, -ang].map((a) => (
            <mesh key={a} material={M.trim} position-z={0.035} rotation-z={a} castShadow>
              <boxGeometry args={[diag, t * 0.9, 0.03]} />
            </mesh>
          ))
        : [
            [w, t * 0.6],
            [t * 0.6, h],
          ].map(([bw, bh], i) => (
            <mesh key={i} material={M.trim} position-z={0.035}>
              <boxGeometry args={[bw, bh, 0.03]} />
            </mesh>
          ))}
    </group>
  )
}

function RoundBale({ position, rotation }: { position: [number, number, number]; rotation: number }) {
  return (
    <group position={position} rotation-y={rotation}>
      <mesh rotation-z={Math.PI / 2} position-y={0.6} material={[M.straw, M.baleEnd, M.baleEnd]} castShadow receiveShadow>
        <cylinderGeometry args={[0.6, 0.6, 1.1, 28]} />
      </mesh>
    </group>
  )
}

/** Collision shapes in the building's own frame (tường nhà kho (gồm móng đá), cuộn rơm, chồng rơm, thùng gỗ, chĩa) */
export const BARN_COLLIDERS: LocalCollider[] = [
    { box: [0, 0, W + 0.3, L + 0.3] },
    { circle: [3.9, 2.6, 0.62] },
    { circle: [4.3, 1.0, 0.62] },
    { circle: [4.1, 1.8, 0.5] },
    { box: [-3.88, 2.72, 0.5, 1.45] },
    { circle: [-2.3, L / 2 + 0.7, 0.33] },
    { circle: [-1.75, L / 2 + 0.25, 0.1] },
]

/** Red barn to the north of the field. */
export function Barn() {
  const roofTex = usePbr('grey_roof_tiles', 1)
  const stoneTex = usePbr('rocky_terrain_02', 1)
  const woodTex = usePbr('weathered_planks', 1)

  const mats = useMemo(
    () => ({
      roof: new THREE.MeshStandardMaterial({ map: roofTex.diff, normalMap: roofTex.nor, roughnessMap: roofTex.arm, color: '#d8d4cc' }),
      stone: new THREE.MeshStandardMaterial({ map: stoneTex.diff, normalMap: stoneTex.nor, roughnessMap: stoneTex.arm, color: '#c9c2b8' }),
      wood: new THREE.MeshStandardMaterial({ map: woodTex.diff, normalMap: woodTex.nor, roughnessMap: woodTex.arm, color: '#e6cfb2' }),
    }),
    [roofTex, stoneTex, woodTex],
  )

  const geo = useMemo(() => {
    const shape = new THREE.Shape(PROFILE.map(([x, y]) => new THREE.Vector2(x, y)))
    const gable = metresUV(new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false }))
    const half = PROFILE.slice(2, 5) as [number, number][] // eave → knee → ridge (right side)
    return {
      gable,
      side: board(0.12, EAVE, L, 'y'),
      foundation: board(W + 0.3, FOUND + 0.8, L + 0.3, 'x', 1.5),
      roofLower: board(segment(half[0], half[1]).len + 0.4, 0.07, L + 0.7, 'x', 2),
      roofUpper: board(segment(half[1], half[2]).len + 0.06, 0.07, L + 0.7, 'x', 2),
      lower: segment(half[0], half[1]),
      upper: segment(half[1], half[2]),
      barrel: (() => {
        const pts: THREE.Vector2[] = []
        for (let i = 0; i <= 12; i++) {
          const t = i / 12
          pts.push(new THREE.Vector2(0.28 + Math.sin(t * Math.PI) * 0.05, t * 0.85))
        }
        return new THREE.LatheGeometry(pts, 20)
      })(),
    }
  }, [])

  // Sit on the highest corner; the foundation reaches below the ground on the low side

  // Roof slopes and gable trim for one side (mirrored for the other)
  const halfRoof = (side: 1 | -1) => {
    const { lower, upper } = geo
    // outward normal of a slope in the XY plane
    const out = (angle: number) => [Math.sin(angle) * -1, Math.cos(angle)] as const
    const place = (seg: typeof lower, extra: number) => {
      const [nx, ny] = out(seg.angle + Math.PI)
      return {
        x: (seg.mid[0] + nx * 0.06 + Math.cos(seg.angle) * extra) * side,
        y: seg.mid[1] + ny * 0.06 + Math.sin(seg.angle) * extra,
        rz: side * seg.angle,
      }
    }
    const lo = place(lower, -0.2) // 40 cm overhang past the eave
    const up = place(upper, 0.03)
    return (
      <group key={side}>
        <mesh geometry={geo.roofLower} material={mats.roof} position={[lo.x, lo.y, 0]} rotation-z={lo.rz} castShadow receiveShadow />
        <mesh geometry={geo.roofUpper} material={mats.roof} position={[up.x, up.y, 0]} rotation-z={up.rz} castShadow receiveShadow />
        {/* white fascia boards along the gable edges, front and back */}
        {[L / 2 + 0.36, -L / 2 - 0.36].map((z) =>
          [lower, upper].map((s, i) => (
            <mesh key={`${z}${i}`} material={M.trim} position={[s.mid[0] * side, s.mid[1] + 0.02, z]} rotation-z={side * s.angle} castShadow>
              <boxGeometry args={[s.len + 0.12, 0.16, 0.05]} />
            </mesh>
          )),
        )}
        {/* corner boards */}
        {[L / 2 + 0.07, -L / 2 - 0.07].map((z) => (
          <mesh key={z} material={M.trim} position={[side * (W / 2 + 0.02), EAVE / 2, z]} castShadow>
            <boxGeometry args={[0.18, EAVE, 0.05]} />
          </mesh>
        ))}
        {/* side windows */}
        {[-1.6, 1.6].map((z) => (
          <group key={z} position={[side * (W / 2 + 0.07), 1.75, z]} rotation-y={(side * Math.PI) / 2}>
            <Framed w={0.75} h={0.75} kind="cross" fill={M.glass} />
          </group>
        ))}
      </group>
    )
  }

  return (
    <group>
      {/* stone foundation, partly buried */}
      <mesh geometry={geo.foundation} material={mats.stone} position-y={FOUND - (FOUND + 0.8) / 2} castShadow receiveShadow />

      <group position-y={FOUND}>
        {/* walls */}
        {[1, -1].map((s) => (
          <mesh key={s} geometry={geo.side} material={M.red} position={[s * (W / 2 - 0.06), EAVE / 2, 0]} castShadow receiveShadow />
        ))}
        <mesh geometry={geo.gable} material={M.red} position-z={L / 2 - 0.12} castShadow receiveShadow />
        <mesh geometry={geo.gable} material={M.red} position-z={-L / 2} castShadow receiveShadow />

        {/* roof */}
        {halfRoof(1)}
        {halfRoof(-1)}
        <mesh material={mats.roof} position-y={RIDGE + 0.1} rotation-y={Math.PI / 2} castShadow>
          <boxGeometry args={[L + 0.7, 0.06, 0.22]} />
        </mesh>

        {/* front: sliding doors on an iron track */}
        <group position-z={L / 2 + 0.06}>
          <mesh material={M.iron} position={[0, 2.78, 0.02]} castShadow>
            <boxGeometry args={[5.4, 0.08, 0.06]} />
          </mesh>
          {[-0.73, 0.73].map((x) => (
            <group key={x} position={[x, 1.33, 0.06]}>
              <Framed w={1.42} h={2.62} kind="x" fill={M.red} />
              {[-0.5, 0.5].map((rx) => (
                <mesh key={rx} material={M.iron} position={[rx, 1.38, 0]} rotation-x={Math.PI / 2}>
                  <cylinderGeometry args={[0.05, 0.05, 0.05, 10]} />
                </mesh>
              ))}
              <mesh material={M.iron} position={[x > 0 ? -0.6 : 0.6, 0, 0.06]}>
                <boxGeometry args={[0.04, 0.3, 0.04]} />
              </mesh>
            </group>
          ))}
          {/* hayloft door + hoist beam */}
          <group position={[0, 3.85, 0.02]}>
            <Framed w={1.05} h={1.15} kind="x" fill={M.red} />
          </group>
          <mesh geometry={board(0.14, 0.16, 0.9, 'z')} material={mats.wood} position={[0, 4.95, 0.35]} castShadow />
          <mesh material={M.iron} position={[0, 4.78, 0.72]}>
            <torusGeometry args={[0.07, 0.015, 6, 14]} />
          </mesh>
          <mesh material={M.trim} position={[0, 0.04, 0.03]} castShadow>
            <boxGeometry args={[3.0, 0.08, 0.1]} />
          </mesh>
          {/* lantern beside the doors */}
          <group position={[1.85, 2.15, 0.12]}>
            <mesh material={M.iron} position-y={0.17}>
              <coneGeometry args={[0.1, 0.1, 4]} />
            </mesh>
            <mesh material={M.lanternGlass}>
              <cylinderGeometry args={[0.06, 0.06, 0.2, 8]} />
            </mesh>
            <mesh material={M.iron} position-y={-0.11}>
              <cylinderGeometry args={[0.08, 0.08, 0.03, 8]} />
            </mesh>
          </group>
        </group>

        {/* cupola with louvers and a weathervane */}
        <group position-y={RIDGE + 0.05}>
          <mesh material={M.trim} position-y={0.4} castShadow>
            <boxGeometry args={[0.85, 0.8, 0.85]} />
          </mesh>
          {[0, 1, 2, 3].map((i) => (
            <group key={i} rotation-y={(i * Math.PI) / 2}>
              <mesh material={M.louver} position={[0, 0.45, 0.43]}>
                <planeGeometry args={[0.55, 0.45]} />
              </mesh>
              {[0.3, 0.4, 0.5, 0.6].map((h) => (
                <mesh key={h} material={M.trim} position={[0, h, 0.45]} rotation-x={0.6}>
                  <boxGeometry args={[0.55, 0.02, 0.06]} />
                </mesh>
              ))}
            </group>
          ))}
          <mesh material={mats.roof} position-y={1.08} rotation-y={Math.PI / 4} castShadow>
            <coneGeometry args={[0.75, 0.6, 4]} />
          </mesh>
          <group position-y={1.38} rotation-y={0.6}>
            <mesh material={M.iron} position-y={0.3}>
              <cylinderGeometry args={[0.012, 0.012, 0.6, 6]} />
            </mesh>
            <mesh material={M.copper} position-y={0.5} rotation-z={Math.PI / 2}>
              <coneGeometry args={[0.04, 0.12, 4]} />
            </mesh>
            <mesh material={M.copper} position={[-0.17, 0.5, 0]}>
              <boxGeometry args={[0.3, 0.015, 0.015]} />
            </mesh>
            <mesh material={M.copper} position={[-0.33, 0.5, 0]}>
              <boxGeometry args={[0.06, 0.1, 0.01]} />
            </mesh>
            {[0, Math.PI / 2].map((a) => (
              <mesh key={a} material={M.iron} position-y={0.3} rotation-y={a}>
                <boxGeometry args={[0.36, 0.012, 0.012]} />
              </mesh>
            ))}
          </group>
        </group>
      </group>

      {/* yard props in front of the barn */}
      <RoundBale position={[3.9, 0, 2.6]} rotation={0.4} />
      <RoundBale position={[4.3, 0, 1.0]} rotation={-0.2} />
      <RoundBale position={[4.1, 0.9, 1.8]} rotation={0.1} />
      {[
        [-3.9, 0.22, 3.0, 0.2],
        [-3.85, 0.22, 2.45, -0.1],
        [-3.85, 0.66, 2.72, 0.05],
      ].map(([x, h, z, r], i) => (
        <mesh key={i} material={M.straw} position={[x, h, z]} rotation-y={r} castShadow receiveShadow>
          <boxGeometry args={[0.48, 0.44, 0.85]} />
        </mesh>
      ))}
      <group position={[-2.3, 0, L / 2 + 0.7]}>
        <mesh geometry={geo.barrel} material={mats.wood} castShadow receiveShadow />
        {[0.12, 0.73].map((h) => (
          <mesh key={h} material={M.iron} position-y={h} rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.305, 0.012, 6, 24]} />
          </mesh>
        ))}
        <mesh material={mats.wood} position-y={0.84}>
          <cylinderGeometry args={[0.28, 0.28, 0.02, 20]} />
        </mesh>
      </group>
      {/* pitchfork leaning on the wall */}
      <group position={[-1.75, 0, L / 2 + 0.25]} rotation={[-0.2, 0, 0.08]}>
        <mesh material={mats.wood} position-y={0.75}>
          <cylinderGeometry args={[0.018, 0.018, 1.5, 6]} />
        </mesh>
        <mesh material={M.iron} position-y={1.52}>
          <boxGeometry args={[0.2, 0.025, 0.02]} />
        </mesh>
        {[-0.09, -0.03, 0.03, 0.09].map((x) => (
          <mesh key={x} material={M.iron} position={[x, 1.7, 0]}>
            <cylinderGeometry args={[0.006, 0.004, 0.35, 4]} />
          </mesh>
        ))}
      </group>
    </group>
  )
}
