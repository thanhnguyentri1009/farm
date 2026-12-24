import { useMemo } from 'react'
import * as THREE from 'three'
import type { AnimalKind } from '../data/animals'
import type { LocalCollider } from '../../shared/engine/colliders'
import { board, canvasTexture } from '../../shared/engine/meshUtils'
import { PENS, usePlacement } from '../state/placement'
import { usePbr } from '../../shared/engine/usePbr'
import { Placed } from './Placed'

/*
 * Chuồng nuôi: hàng rào gỗ cột – hai thanh ngang bao quanh, cổng mở ở giữa mặt trước (+z) có biển tên.
 * Bên trong có đồ theo loại: chuồng gà có nhà gà nhỏ + khay thóc; chuồng cừu có máng rơm;
 * chuồng bò có giá cỏ khô và máng nước.
 */

const GATE = 1.4 // bề rộng cổng
const POST_GAP = 1.15 // khoảng cách tối đa giữa hai cột
const rand = (a: number, b: number) => a + Math.random() * (b - a)

const SIGN: Record<AnimalKind, string> = { chicken: 'CHICKENS', sheep: 'SHEEP', cow: 'COWS' }
const signTex = Object.fromEntries(
  (Object.keys(SIGN) as AnimalKind[]).map((k) => [
    k,
    canvasTexture(512, 128, (g) => {
      g.fillStyle = '#7a5532'
      g.fillRect(0, 0, 512, 128)
      for (let i = 0; i < 40; i++) {
        g.strokeStyle = `rgba(${Math.random() < 0.5 ? '40,20,8' : '190,140,90'},${rand(0.08, 0.2)})`
        g.lineWidth = rand(1, 3)
        const y = rand(0, 128)
        g.beginPath()
        g.moveTo(0, y)
        g.lineTo(512, y + rand(-6, 6))
        g.stroke()
      }
      g.font = 'bold 74px Georgia, "Times New Roman", serif'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.lineWidth = 8
      g.strokeStyle = '#3b2010'
      g.strokeText(SIGN[k], 256, 68)
      g.fillStyle = '#f6e7b4'
      g.fillText(SIGN[k], 256, 68)
    }),
  ]),
) as unknown as Record<AnimalKind, THREE.Texture>

const strawTex = canvasTexture(128, 128, (g) => {
  g.fillStyle = '#d2b35c'
  g.fillRect(0, 0, 128, 128)
  for (let i = 0; i < 300; i++) {
    const x = rand(0, 128)
    const y = rand(0, 128)
    const a = rand(-0.6, 0.6)
    g.strokeStyle = Math.random() < 0.5 ? 'rgba(250,225,140,0.55)' : 'rgba(120,90,30,0.35)'
    g.lineWidth = rand(0.8, 1.8)
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + Math.cos(a) * 14, y + Math.sin(a) * 14)
    g.stroke()
  }
})

const M = {
  straw: new THREE.MeshStandardMaterial({ map: strawTex, roughness: 1 }),
  grain: new THREE.MeshStandardMaterial({ color: '#e2bf55', roughness: 0.9 }),
  water: new THREE.MeshStandardMaterial({ color: '#5f8fa8', roughness: 0.1, metalness: 0.1 }),
  tin: new THREE.MeshStandardMaterial({ color: '#a9aeb4', metalness: 0.7, roughness: 0.4 }),
  coop: new THREE.MeshStandardMaterial({ color: '#b5452f', roughness: 0.85 }),
  trim: new THREE.MeshStandardMaterial({ color: '#f3ead8', roughness: 0.8 }),
  hole: new THREE.MeshStandardMaterial({ color: '#2a2018', roughness: 1 }),
}

/** Khối va chạm của chuồng (hàng rào bốn phía, chừa cổng) + đồ bên trong */
function collidersFor(kind: AnimalKind): LocalCollider[] {
  const { w, d } = PENS[kind]
  const t = 0.16
  const side = (w - GATE) / 2
  const list: LocalCollider[] = [
    { box: [0, -d / 2, w + t, t] },
    { box: [-w / 2, 0, t, d] },
    { box: [w / 2, 0, t, d] },
    { box: [-(GATE / 2 + side / 2), d / 2, side + t, t] },
    { box: [GATE / 2 + side / 2, d / 2, side + t, t] },
  ]
  if (kind === 'chicken') list.push({ box: [-1.35, -1.2, 0.85, 1.05] })
  if (kind === 'sheep') list.push({ box: [0, -1.85, 1.1, 0.45] })
  if (kind === 'cow') list.push({ box: [0, -2.55, 1.7, 0.7] }, { box: [2.8, -2.45, 1.1, 0.5] })
  return list
}
const PEN_COLLIDERS = Object.fromEntries((Object.keys(PENS) as AnimalKind[]).map((k) => [k, collidersFor(k)])) as Record<
  AnimalKind,
  LocalCollider[]
>

type Mats = { rail: THREE.Material; post: THREE.Material; plank: THREE.Material }

/** Một cạnh hàng rào từ (x0, z0) tới (x1, z1): cột cách đều, hai thanh ngang */
function FenceRun({ a, b, mats, posts = true }: { a: [number, number]; b: [number, number]; mats: Mats; posts?: boolean }) {
  const parts = useMemo(() => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const n = Math.max(1, Math.ceil(len / POST_GAP))
    return {
      len,
      n,
      rot: Math.atan2(b[0] - a[0], b[1] - a[1]) - Math.PI / 2,
      rails: [0.4, 0.78].map((y) => ({ y, geo: board(len + 0.12, 0.09, 0.045, 'x', 1.6) })),
      post: board(0.11, 1.0, 0.11, 'y', 1.6),
      tilts: Array.from({ length: n + 1 }, () => [rand(-0.03, 0.03), rand(-0.03, 0.03)] as const),
    }
  }, [a, b])
  const mx = (a[0] + b[0]) / 2
  const mz = (a[1] + b[1]) / 2
  return (
    <group>
      {posts &&
        parts.tilts.map(([tx, tz], i) => {
          const t = i / parts.n
          return (
            <mesh
              key={i}
              geometry={parts.post}
              material={mats.post}
              position={[a[0] + (b[0] - a[0]) * t, 0.47, a[1] + (b[1] - a[1]) * t]}
              rotation={[tx, 0, tz]}
              castShadow
              receiveShadow
            />
          )
        })}
      <group position={[mx, 0, mz]} rotation-y={parts.rot}>
        {parts.rails.map((r) => (
          <mesh key={r.y} geometry={r.geo} material={mats.rail} position={[0, r.y, 0.07]} castShadow receiveShadow />
        ))}
      </group>
    </group>
  )
}

/** Nhà gà nhỏ mái chữ A có cầu thang */
function Coop({ roof }: { roof: THREE.Material }) {
  return (
    <group>
      <mesh material={M.coop} position-y={0.4} castShadow receiveShadow>
        <boxGeometry args={[0.8, 0.55, 0.7]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} material={roof} position={[s * 0.23, 0.84, 0]} rotation-z={s * -0.75} castShadow>
          <boxGeometry args={[0.6, 0.04, 0.84]} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={s} material={M.coop} position={[0, 0.68, s * 0.34]}>
          <coneGeometry args={[0.41, 0.33, 3]} />
        </mesh>
      ))}
      <mesh material={M.hole} position={[0, 0.36, 0.352]}>
        <circleGeometry args={[0.11, 16]} />
      </mesh>
      <mesh material={M.trim} position={[0, 0.36, 0.351]}>
        <ringGeometry args={[0.11, 0.14, 18]} />
      </mesh>
      {[-0.34, 0.34].flatMap((x) =>
        [-0.3, 0.3].map((z) => (
          <mesh key={`${x}${z}`} material={M.hole} position={[x, 0.06, z]} castShadow>
            <boxGeometry args={[0.05, 0.12, 0.05]} />
          </mesh>
        )),
      )}
      <mesh material={roof} position={[0, 0.14, 0.6]} rotation-x={0.75} castShadow>
        <boxGeometry args={[0.22, 0.02, 0.46]} />
      </mesh>
    </group>
  )
}

/** Máng gỗ có rơm (hoặc nước) */
function Trough({ len, mats, fill }: { len: number; mats: Mats; fill: THREE.Material }) {
  const g = useMemo(
    () => ({ bottom: board(len, 0.05, 0.36, 'x', 1.2), side: board(len, 0.24, 0.04, 'x', 1.2), end: board(0.04, 0.24, 0.36, 'y', 1.2) }),
    [len],
  )
  return (
    <group>
      <mesh geometry={g.bottom} material={mats.plank} position-y={0.1} castShadow receiveShadow />
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={g.side} material={mats.rail} position={[0, 0.2, s * 0.18]} rotation-x={s * 0.12} castShadow />
      ))}
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={g.end} material={mats.rail} position={[s * len * 0.5, 0.2, 0]} castShadow />
      ))}
      {[-1, 1].map((s) => (
        <mesh key={s} material={mats.post} position={[s * len * 0.38, 0.04, 0]} castShadow>
          <boxGeometry args={[0.06, 0.08, 0.44]} />
        </mesh>
      ))}
      <mesh material={fill} position-y={0.27} scale={[len * 0.46, 0.05, 0.15]} castShadow>
        <sphereGeometry args={[1, 14, 8]} />
      </mesh>
    </group>
  )
}

/** Giá cỏ khô cho bò: khung gỗ đứng, đầy rơm */
function HayRack({ mats }: { mats: Mats }) {
  return (
    <group>
      {[-0.75, 0.75].map((x) => (
        <mesh key={x} material={mats.post} position={[x, 0.55, 0]} castShadow>
          <boxGeometry args={[0.1, 1.1, 0.1]} />
        </mesh>
      ))}
      <mesh material={M.straw} position-y={0.62} castShadow receiveShadow>
        <boxGeometry args={[1.4, 0.7, 0.5]} />
      </mesh>
      {[-0.55, -0.27, 0, 0.27, 0.55].map((x) => (
        <mesh key={x} material={mats.rail} position={[x, 0.62, 0.27]} castShadow>
          <boxGeometry args={[0.05, 0.78, 0.04]} />
        </mesh>
      ))}
      {[0.25, 1.0].map((y) => (
        <mesh key={y} material={mats.rail} position={[0, y, 0.27]} castShadow>
          <boxGeometry args={[1.55, 0.08, 0.05]} />
        </mesh>
      ))}
      <mesh material={mats.plank} position={[0, 1.08, 0]} rotation-x={-0.2} castShadow>
        <boxGeometry args={[1.7, 0.05, 0.7]} />
      </mesh>
    </group>
  )
}

function PenModel({ kind }: { kind: AnimalKind }) {
  const wood = usePbr('weathered_planks', 1)
  const mats = useMemo<Mats>(() => {
    const m = (color: string) => new THREE.MeshStandardMaterial({ map: wood.diff, normalMap: wood.nor, roughnessMap: wood.arm, color })
    return { rail: m('#d9b58a'), post: m('#a98258'), plank: m('#b48d63') }
  }, [wood])
  const signMat = useMemo(() => new THREE.MeshStandardMaterial({ map: signTex[kind], roughness: 0.8 }), [kind])
  const { w, d } = PENS[kind]
  const hw = w / 2
  const hd = d / 2
  const g = GATE / 2
  const runs = useMemo(
    () =>
      [
        [[-hw, -hd], [hw, -hd]],
        [[-hw, -hd], [-hw, hd]],
        [[hw, -hd], [hw, hd]],
        [[-hw, hd], [-g, hd]],
        [[g, hd], [hw, hd]],
      ] as [number, number][][],
    [hw, hd, g],
  )

  return (
    <group>
      {runs.map(([a, b], i) => (
        <FenceRun key={i} a={a} b={b} mats={mats} />
      ))}

      {/* cổng: hai cột cao + biển tên trên đầu */}
      {[-g, g].map((x) => (
        <mesh key={x} material={mats.post} position={[x, 0.75, hd]} castShadow>
          <boxGeometry args={[0.14, 1.5, 0.14]} />
        </mesh>
      ))}
      <mesh material={mats.post} position={[0, 1.5, hd]} castShadow>
        <boxGeometry args={[GATE + 0.3, 0.1, 0.12]} />
      </mesh>
      <mesh material={[mats.post, mats.post, mats.post, mats.post, signMat, mats.post]} position={[0, 1.33, hd + 0.075]} castShadow>
        <boxGeometry args={[1.05, 0.26, 0.03]} />
      </mesh>

      {kind === 'chicken' && (
        <>
          <group position={[-1.35, 0, -1.25]}>
            <Coop roof={mats.plank} />
          </group>
          {/* khay thóc và đĩa nước */}
          <group position={[1.2, 0, -1.15]}>
            <mesh material={M.tin} position-y={0.04} castShadow>
              <cylinderGeometry args={[0.26, 0.22, 0.08, 18]} />
            </mesh>
            <mesh material={M.grain} position-y={0.085} rotation-x={-Math.PI / 2}>
              <circleGeometry args={[0.23, 18]} />
            </mesh>
          </group>
          <group position={[0.4, 0, -1.3]}>
            <mesh material={M.tin} position-y={0.03} castShadow>
              <cylinderGeometry args={[0.18, 0.16, 0.06, 16]} />
            </mesh>
            <mesh material={M.water} position-y={0.062} rotation-x={-Math.PI / 2}>
              <circleGeometry args={[0.16, 16]} />
            </mesh>
          </group>
        </>
      )}

      {kind === 'sheep' && (
        <>
          <group position={[0, 0, -1.85]}>
            <Trough len={1.0} mats={mats} fill={M.straw} />
          </group>
          <group position={[2.2, 0, -1.75]}>
            <mesh material={M.tin} position-y={0.17} castShadow>
              <cylinderGeometry args={[0.17, 0.14, 0.34, 16, 1, true]} />
            </mesh>
            <mesh material={M.water} position-y={0.3} rotation-x={-Math.PI / 2}>
              <circleGeometry args={[0.165, 16]} />
            </mesh>
          </group>
        </>
      )}

      {kind === 'cow' && (
        <>
          <group position={[0, 0, -2.6]}>
            <HayRack mats={mats} />
          </group>
          <group position={[2.8, 0, -2.45]}>
            <Trough len={1.0} mats={mats} fill={M.water} />
          </group>
        </>
      )}
    </group>
  )
}

/** Tất cả chuồng đã mua (mỗi chuồng dời được bằng G như công trình khác) */
export function Pens() {
  const pens = usePlacement((s) => s.pens)
  return (
    <>
      {Object.entries(pens).map(([id, kind]) => (
        <Placed key={id} id={id} colliders={PEN_COLLIDERS[kind]}>
          <PenModel kind={kind} />
        </Placed>
      ))}
    </>
  )
}
