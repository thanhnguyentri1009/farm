import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { PIER, RIVER, riverCenterX } from '../world/river'
import { coastDistance } from '../world/island'
import { getHeight } from '../world/terrain'
import { mulberry32 } from '../../shared/engine/random'
import { usePbr } from '../../shared/engine/usePbr'
import { board } from '../../shared/engine/meshUtils'
import { StaticMerge } from '../../shared/engine/StaticMerge'

/*
 * Dòng sông sau nhà: mặt nước trôi chậm theo dòng (normal map), bờ có lau sậy và đá, lá súng sát mép,
 * và một cầu câu bằng gỗ đâm ra giữa dòng ngay trước cổng tây. Sông chảy ra biển ở hai đầu đảo.
 */

const WATER_HALF = RIVER.halfWidth + 3 // mặt nước rộng hơn lòng sông, phần thừa nằm dưới bờ đất
const STEP = 2

function waterGeometry() {
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  // mặt sông chỉ trong đảo: ra tới biển thì mặt biển (thấp hơn chút) tiếp nối
  let z0 = 0
  while (coastDistance(riverCenterX(z0 - STEP), z0 - STEP) < -1) z0 -= STEP
  let z1 = 0
  while (coastDistance(riverCenterX(z1 + STEP), z1 + STEP) < -1) z1 += STEP
  let i = 0
  for (let z = z0; z <= z1; z += STEP, i++) {
    const c = riverCenterX(z)
    for (const s of [-1, 1]) {
      pos.push(c + s * WATER_HALF, RIVER.waterY, z)
      uv.push((s * WATER_HALF) / 6, z / 6)
    }
    if (i > 0) {
      const a = (i - 1) * 2
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) // mặt quay lên trên
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

type Inst = { m: THREE.Matrix4; c: THREE.Color }

/** Lau sậy, đá ven bờ và lá súng trong vùng chơi */
function bankDetails() {
  const rand = mulberry32(5150)
  const r = (a: number, b: number) => a + rand() * (b - a)
  const reeds: Inst[] = []
  const rocks: Inst[] = []
  const pads: Inst[] = []
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  // gần cầu câu hoặc đã ra tới bãi biển thì không mọc
  const skip = (x: number, z: number) => (Math.abs(z - PIER.z) < 2.2 && x > PIER.x0 - 1.5) || coastDistance(x, z) > -4
  for (let z = -60; z <= 60; z += r(0.6, 1.6)) {
    const c = riverCenterX(z)
    for (const side of [-1, 1]) {
      // cụm lau sậy mọc ngay mép nước
      if (rand() < 0.55) {
        const n = 3 + Math.floor(rand() * 6)
        const bx = c + side * (RIVER.halfWidth + r(-0.4, 0.5))
        const bz = z + r(-0.4, 0.4)
        if (skip(bx, bz)) continue
        for (let k = 0; k < n; k++) {
          const x = bx + r(-0.35, 0.35)
          const zz = bz + r(-0.35, 0.35)
          const h = r(0.7, 1.5)
          e.set(r(-0.15, 0.15), r(0, 6.28), r(-0.15, 0.15))
          const y = Math.max(getHeight(x, zz), RIVER.waterY - 0.3)
          reeds.push({
            m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, zz), q.setFromEuler(e), new THREE.Vector3(1, h, 1)),
            c: new THREE.Color().setHSL(r(0.17, 0.26), r(0.35, 0.55), r(0.25, 0.4)),
          })
        }
      }
      // đá cuội ven bờ
      if (rand() < 0.12) {
        const x = c + side * (RIVER.halfWidth + r(0, 1.4))
        const zz = z + r(-0.5, 0.5)
        if (skip(x, zz)) continue
        const s = r(0.15, 0.45)
        e.set(r(0, 3), r(0, 6.28), r(0, 3))
        rocks.push({
          m: new THREE.Matrix4().compose(new THREE.Vector3(x, getHeight(x, zz) + s * 0.2, zz), q.setFromEuler(e), new THREE.Vector3(s, s * r(0.5, 0.8), s * r(0.8, 1.2))),
          c: new THREE.Color().setHSL(0.08, 0.05, r(0.35, 0.55)),
        })
      }
      // lá súng sát mép
      if (rand() < 0.18) {
        const x = c + side * r(RIVER.halfWidth - 1.6, RIVER.halfWidth - 0.4)
        const zz = z + r(-0.5, 0.5)
        if (skip(x, zz)) continue
        const s = r(0.18, 0.32)
        e.set(0, r(0, 6.28), 0)
        pads.push({
          m: new THREE.Matrix4().compose(new THREE.Vector3(x, RIVER.waterY + 0.012, zz), q.setFromEuler(e), new THREE.Vector3(s, 1, s)),
          c: new THREE.Color().setHSL(r(0.25, 0.32), 0.5, r(0.25, 0.35)),
        })
      }
    }
  }
  return { reeds, rocks, pads }
}

function Instanced({ geometry, material, list, shadow = true }: { geometry: THREE.BufferGeometry; material: THREE.Material; list: Inst[]; shadow?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current!
    list.forEach((p, i) => {
      mesh.setMatrixAt(i, p.m)
      mesh.setColorAt(i, p.c)
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [list])
  return <instancedMesh ref={ref} args={[geometry, material, list.length]} castShadow={shadow} receiveShadow />
}

// lá lau: hình nón mảnh; đá: khối nhiều mặt; lá súng: đĩa có khía
const REED_GEO = (() => {
  const g = new THREE.ConeGeometry(0.025, 1, 4, 1)
  g.translate(0, 0.5, 0)
  return g
})()
const ROCK_GEO = new THREE.IcosahedronGeometry(1, 0)
const PAD_GEO = (() => {
  const g = new THREE.CircleGeometry(1, 14, 0.3, Math.PI * 2 - 0.6)
  g.rotateX(-Math.PI / 2)
  return g
})()

// ─── Thác nước ở đầu bắc dòng sông ──────────────────────────────────────────
const FALL_Z  = -38
const FALL_X  = riverCenterX(FALL_Z)
const FALL_W  = RIVER.halfWidth * 2 + 0.5

const FALL_Y0 = RIVER.waterY + 0.1
const FALL_Y1 = getHeight(FALL_X, FALL_Z - 3) + 0.4

// Mặt thác: 10 đốt dọc × 4 đốt ngang, cong về phía sông ở giữa tạo hình parabol
const FALL_GEO = (() => {
  const SH = 10, SW = 4
  const H = FALL_Y1 - FALL_Y0
  const pos: number[] = [], uv: number[] = [], idx: number[] = []
  for (let j = 0; j <= SH; j++) {
    const t  = j / SH
    const y  = FALL_Y1 - t * H
    const bz = Math.sin(t * Math.PI) * 0.8  // cong về phía nam (vào sông)
    for (let i = 0; i <= SW; i++) {
      pos.push(FALL_X + (i / SW - 0.5) * FALL_W, y, FALL_Z + bz)
      uv.push(i / SW, (1 - t) * 2)  // lặp 2× dọc → texture tạo cảm giác dày hơn
    }
  }
  for (let j = 0; j < SH; j++)
    for (let i = 0; i < SW; i++) {
      const a = j * (SW + 1) + i
      idx.push(a, a + SW + 1, a + 1,  a + 1, a + SW + 1, a + SW + 2)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv',       new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
})()

// Bọt chân thác: hình tròn dẹt nằm ngang tại mặt nước
const FOAM_GEO = (() => {
  const g = new THREE.CircleGeometry(1, 20)
  g.rotateX(-Math.PI / 2)
  return g
})()

// Đá tảng vây quanh chân thác (seeded để giống nhau mỗi lần)
const FALL_BOULDERS: [number, number, number, number][] = (() => {
  const rand = mulberry32(2727)
  const list: [number, number, number, number][] = []
  for (let i = 0; i < 9; i++) {
    const side = i % 2 === 0 ? -1 : 1
    const x = FALL_X + side * (RIVER.halfWidth + 0.3 + rand() * 1.4)
    const z = FALL_Z + 0.8 + rand() * 4.0
    const s = 0.28 + rand() * 0.42
    const r = rand() * Math.PI * 2
    list.push([x, z, s, r])
  }
  return list
})()

export function River() {
  const normals = useTexture('/assets/textures/water/waternormals.jpg', (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
  })

  // Clone riêng cho thác: cần UV offset khác (nhanh hơn, hướng dọc)
  const fallNormals = useMemo(() => {
    const t = normals.clone()
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    return t
  }, [normals])

  const wood = usePbr('weathered_planks', 1)

  const water = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#2f6f73',
        roughness: 0.08,
        metalness: 0.05,
        normalMap: normals,
        normalScale: new THREE.Vector2(0.45, 0.45),
        envMapIntensity: 1.1,
        transparent: true,
        opacity: 0.88,
      }),
    [normals],
  )

  // Chất liệu mặt thác: sáng hơn, gợn mạnh hơn, cuộn UV nhanh
  const fallMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#5fbdd9',
        roughness: 0.05,
        metalness: 0.1,
        normalMap: fallNormals,
        normalScale: new THREE.Vector2(1.1, 1.1),
        envMapIntensity: 1.3,
        transparent: true,
        opacity: 0.84,
        side: THREE.DoubleSide,
      }),
    [fallNormals],
  )

  // Bọt chân thác: trắng mờ, không ghi depth
  const foamMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#d6f3ff',
        roughness: 0.5,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      }),
    [],
  )

  const mats = useMemo(
    () => ({
      deck: new THREE.MeshStandardMaterial({ map: wood.diff, normalMap: wood.nor, roughnessMap: wood.arm, color: '#c8a27a' }),
      post: new THREE.MeshStandardMaterial({ map: wood.diff, normalMap: wood.nor, roughnessMap: wood.arm, color: '#8a6a4c' }),
      reed: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 }),
      rock: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true }),
      pad: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, side: THREE.DoubleSide }),
      bucket: new THREE.MeshStandardMaterial({ color: '#9aa3a8', metalness: 0.6, roughness: 0.4 }),
      rope: new THREE.MeshStandardMaterial({ color: '#d8c08a', roughness: 1 }),
    }),
    [wood],
  )

  const geometry = useMemo(() => waterGeometry(), [])
  const details = useMemo(() => bankDetails(), [])

  // nước trôi theo dòng; thác cuộn nhanh hơn 10× và theo hướng dọc
  useFrame((_, dt) => {
    normals.offset.y -= dt * 0.05
    normals.offset.x += dt * 0.008
    fallNormals.offset.y -= dt * 0.55
    fallNormals.offset.x += dt * 0.04
  })

  // cầu câu: ván ngang, dầm dọc, cọc chôn xuống lòng sông
  const pier = useMemo(() => {
    const len = PIER.x1 - PIER.x0
    const planks: { x: number; geo: THREE.BufferGeometry }[] = []
    for (let x = PIER.x0 + 0.12; x < PIER.x1; x += 0.25) planks.push({ x, geo: board(0.22, 0.05, PIER.halfW * 2, 'z') })
    // cọc cắm từ mặt ván xuống tận đất / lòng sông (dài ngắn theo chỗ đứng)
    const posts: [number, number, number][] = []
    for (let x = PIER.x0 + 0.1; x < PIER.x1 - 0.3; x += 1.2)
      for (const s of [-1, 1]) {
        const z = PIER.z + s * (PIER.halfW - 0.08)
        posts.push([x, z, PIER.deckY - getHeight(x, z) + 0.3])
      }
    // dầm gỗ kê đầu bến nằm trên mặt đất
    const sillY = getHeight(PIER.x1 - 0.15, PIER.z) - PIER.deckY
    return { len, planks, posts, sillY, beam: board(len, 0.1, 0.1, 'x') }
  }, [])

  return (
    <>
      <mesh geometry={geometry} material={water} receiveShadow renderOrder={1} />

      {/* Thác nước phía bắc: mặt đứng cuộn UV nhanh, cong nhẹ ra phía sông */}
      <mesh geometry={FALL_GEO} material={fallMat} renderOrder={1} />

      {/* Bọt chân thác */}
      <mesh
        geometry={FOAM_GEO}
        material={foamMat}
        position={[FALL_X, RIVER.waterY + 0.06, FALL_Z + 1.3]}
        scale={[FALL_W * 0.62, 1, 2.5]}
        renderOrder={2}
      />

      <Instanced geometry={REED_GEO} material={mats.reed} list={details.reeds} />
      <Instanced geometry={ROCK_GEO} material={mats.rock} list={details.rocks} />
      <Instanced geometry={PAD_GEO} material={mats.pad} list={details.pads} shadow={false} />

      {/* Đá tảng vây quanh chân thác */}
      <StaticMerge>
        {FALL_BOULDERS.map(([x, z, s, r], i) => (
          <mesh key={i} geometry={ROCK_GEO} material={mats.rock}
            position={[x, getHeight(x, z) + s * 0.28, z]}
            scale={[s, s * 0.6, s * 0.9]}
            rotation-y={r}
            castShadow receiveShadow
          />
        ))}
      </StaticMerge>

      {/* cầu câu và cầu đường làng: gộp mesh để đỡ tốn lệnh vẽ */}
      <StaticMerge>
      {/* cầu câu */}
      <group position={[0, PIER.deckY, 0]}>
        {pier.planks.map((p, i) => (
          <mesh key={i} geometry={p.geo} material={mats.deck} position={[p.x, -0.025, PIER.z]} rotation-y={(i % 3) * 0.01 - 0.01} castShadow receiveShadow />
        ))}
        {[-1, 1].map((s) => (
          <mesh key={s} geometry={pier.beam} material={mats.post} position={[(PIER.x0 + PIER.x1) / 2, -0.1, PIER.z + s * (PIER.halfW - 0.1)]} castShadow />
        ))}
        <mesh material={mats.post} position={[PIER.x1 - 0.15, Math.min(-0.08, pier.sillY + 0.02), PIER.z]} castShadow receiveShadow>
          <boxGeometry args={[0.22, Math.max(0.12, -pier.sillY + 0.06), PIER.halfW * 2 + 0.1]} />
        </mesh>
        {pier.posts.map(([x, z, len], i) => (
          <group key={i} position={[x, 0, z]}>
            <mesh material={mats.post} position-y={-len / 2} castShadow>
              <cylinderGeometry args={[0.07, 0.08, len, 8]} />
            </mesh>
            {/* cọc đầu bến nhô cao lên một chút, quấn dây thừng */}
            {x < PIER.x0 + 0.5 && (
              <>
                <mesh material={mats.post} position-y={0.3}>
                  <cylinderGeometry args={[0.07, 0.07, 0.6, 8]} />
                </mesh>
                <mesh material={mats.rope} position-y={0.4} rotation-x={Math.PI / 2}>
                  <torusGeometry args={[0.08, 0.02, 6, 12]} />
                </mesh>
              </>
            )}
          </group>
        ))}
        {/* xô đựng cá và cái ghế đẩu nhỏ */}
        <group position={[PIER.x0 + 1.1, 0, PIER.z + 0.5]}>
          <mesh material={mats.bucket} position-y={0.13} castShadow>
            <cylinderGeometry args={[0.15, 0.12, 0.26, 14, 1, true]} />
          </mesh>
          <mesh material={mats.bucket} position-y={0.005}>
            <cylinderGeometry args={[0.12, 0.12, 0.01, 14]} />
          </mesh>
        </group>
        <group position={[PIER.x0 + 1.7, 0, PIER.z - 0.45]}>
          <mesh material={mats.deck} position-y={0.3} castShadow>
            <cylinderGeometry args={[0.18, 0.18, 0.05, 12]} />
          </mesh>
          {[0, 1, 2].map((k) => (
            <mesh key={k} material={mats.post} position={[Math.cos(k * 2.1) * 0.12, 0.14, Math.sin(k * 2.1) * 0.12]} castShadow>
              <cylinderGeometry args={[0.02, 0.02, 0.28, 5]} />
            </mesh>
          ))}
        </group>
      </group>

      </StaticMerge>
    </>
  )
}
