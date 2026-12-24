import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { usePbr } from '../../shared/engine/usePbr'
import { addColliders, type Collider } from '../../shared/engine/colliders'
import { DUNGEON } from '../../shared/engine/config'
import { StaticMerge } from '../../shared/engine/StaticMerge'

/*
 * Hầm ngục Phase 1: 1 phòng hình chữ nhật, tối om, có đuốc lung linh và vòm thoát.
 * - Floor + walls dựng từ BoxGeometry với PBR rocky_terrain_02
 * - Đuốc load từ KayKit (torch.gltf.glb) + point light màu cam có flicker
 * - Vòm exit: lỗ cắt ở tường nam (ExtrudeGeometry) + plane đen portal
 */

const TORCH_URL = '/assets/models/dungeon/kaykit_dungeon/Models/gltf/torch.gltf.glb'
const PILLAR_URL = '/assets/models/dungeon/kaykit_dungeon/Models/gltf/pillar.gltf.glb'
useGLTF.preload(TORCH_URL)
useGLTF.preload(PILLAR_URL)

// ─── Thông số ─────────────────────────────────────────────────────────────

const W = DUNGEON.width         // 20 m
const L = DUNGEON.length        // 15 m
const H = DUNGEON.height        // 3.6 m
const WALL_THICK = 0.5
const EXIT_W = 2.4
const EXIT_H = 3.0

// ─── Floor + 4 walls ──────────────────────────────────────────────────────

// Sàn dày 0.3 m
const GEO_FLOOR = (() => {
  const g = new THREE.BoxGeometry(W, 0.3, L)
  g.translate(0, -0.15, 0)
  return g
})()

// Trần (tuỳ chọn — làm cảm giác trong hang kín)
const GEO_CEIL = (() => {
  const g = new THREE.BoxGeometry(W, 0.3, L)
  g.translate(0, H + 0.15, 0)
  return g
})()

// Tường bắc (-z): toàn kín
const GEO_WALL_N = (() => {
  const g = new THREE.BoxGeometry(W, H, WALL_THICK)
  g.translate(0, H / 2, -L / 2 - WALL_THICK / 2)
  return g
})()
// Tường đông (+x): toàn kín
const GEO_WALL_E = (() => {
  const g = new THREE.BoxGeometry(WALL_THICK, H, L)
  g.translate(W / 2 + WALL_THICK / 2, H / 2, 0)
  return g
})()
// Tường tây (-x): toàn kín
const GEO_WALL_W = (() => {
  const g = new THREE.BoxGeometry(WALL_THICK, H, L)
  g.translate(-W / 2 - WALL_THICK / 2, H / 2, 0)
  return g
})()
// Tường nam (+z): CÓ LỖ VÒM (ExtrudeGeometry với Shape + hole)
const GEO_WALL_S = (() => {
  const shape = new THREE.Shape()
  shape.moveTo(-W / 2, 0)
  shape.lineTo(-W / 2, H)
  shape.lineTo(W / 2, H)
  shape.lineTo(W / 2, 0)
  shape.lineTo(-W / 2, 0)

  const hole = new THREE.Path()
  hole.moveTo(-EXIT_W / 2, 0)
  hole.lineTo(-EXIT_W / 2, EXIT_H - 0.6)
  hole.quadraticCurveTo(-EXIT_W / 2, EXIT_H, 0, EXIT_H)
  hole.quadraticCurveTo(EXIT_W / 2, EXIT_H, EXIT_W / 2, EXIT_H - 0.6)
  hole.lineTo(EXIT_W / 2, 0)
  hole.lineTo(-EXIT_W / 2, 0)
  shape.holes.push(hole)

  const g = new THREE.ExtrudeGeometry(shape, { depth: WALL_THICK, bevelEnabled: false, curveSegments: 14 })
  // Extrude đi theo +z; dời để trọng tâm nằm đúng mặt tường nam
  g.translate(0, 0, L / 2)
  return g
})()

// Portal đen sau lỗ vòm (dùng ShapeGeometry khớp hình như CaveEntrance)
const GEO_EXIT_VOID = (() => {
  const shape = new THREE.Shape()
  const w = (EXIT_W / 2) * 1.02
  const peak = EXIT_H * 1.015
  shape.moveTo(-w, 0)
  shape.lineTo(-w, EXIT_H - 0.6)
  shape.quadraticCurveTo(-w, peak, 0, peak)
  shape.quadraticCurveTo(w, peak, w, EXIT_H - 0.6)
  shape.lineTo(w, 0)
  shape.lineTo(-w, 0)
  const g = new THREE.ShapeGeometry(shape, 16)
  // Đặt sát mép sau tường nam (z = L/2 + WALL_THICK - 0.02)
  g.translate(0, 0, L / 2 + WALL_THICK - 0.02)
  return g
})()
const EXIT_VOID_MAT = new THREE.MeshBasicMaterial({
  color: 0x000000,
  side: THREE.DoubleSide,
  toneMapped: false,
  fog: false,
})

// ─── Colliders (toạ độ world; dungeon ở DUNGEON.cx, DUNGEON.cz) ───────────

const COLLIDERS: Collider[] = [
  // Tường bắc
  { kind: 'box', x: DUNGEON.cx, z: DUNGEON.cz - L / 2 - WALL_THICK / 2, rotY: 0, hw: W / 2 + WALL_THICK, hd: WALL_THICK / 2 },
  // Tường đông
  { kind: 'box', x: DUNGEON.cx + W / 2 + WALL_THICK / 2, z: DUNGEON.cz, rotY: 0, hw: WALL_THICK / 2, hd: L / 2 },
  // Tường tây
  { kind: 'box', x: DUNGEON.cx - W / 2 - WALL_THICK / 2, z: DUNGEON.cz, rotY: 0, hw: WALL_THICK / 2, hd: L / 2 },
  // Tường nam trái (từ -W/2 đến -EXIT_W/2)
  { kind: 'box', x: DUNGEON.cx - (W + EXIT_W) / 4, z: DUNGEON.cz + L / 2 + WALL_THICK / 2, rotY: 0, hw: (W - EXIT_W) / 4, hd: WALL_THICK / 2 },
  // Tường nam phải
  { kind: 'box', x: DUNGEON.cx + (W + EXIT_W) / 4, z: DUNGEON.cz + L / 2 + WALL_THICK / 2, rotY: 0, hw: (W - EXIT_W) / 4, hd: WALL_THICK / 2 },
]

// ─── Vị trí đuốc trên tường (local, trước rotate) ─────────────────────────

type TorchSpot = { x: number; z: number; rotY: number }
const TORCH_SPOTS: TorchSpot[] = [
  // 3 cái tường bắc (-z)
  { x: -10, z: -L / 2 + 0.3, rotY: 0 },
  { x: 0, z: -L / 2 + 0.3, rotY: 0 },
  { x: 10, z: -L / 2 + 0.3, rotY: 0 },
  // 4 cái tường đông (+x), mặt quay vào trong
  { x: W / 2 - 0.3, z: -9, rotY: -Math.PI / 2 },
  { x: W / 2 - 0.3, z: -3, rotY: -Math.PI / 2 },
  { x: W / 2 - 0.3, z: 3, rotY: -Math.PI / 2 },
  { x: W / 2 - 0.3, z: 9, rotY: -Math.PI / 2 },
  // 4 cái tường tây (-x)
  { x: -W / 2 + 0.3, z: -9, rotY: Math.PI / 2 },
  { x: -W / 2 + 0.3, z: -3, rotY: Math.PI / 2 },
  { x: -W / 2 + 0.3, z: 3, rotY: Math.PI / 2 },
  { x: -W / 2 + 0.3, z: 9, rotY: Math.PI / 2 },
  // 2 cái cạnh exit (+z, nam)
  { x: -EXIT_W / 2 - 2, z: L / 2 - 0.3, rotY: Math.PI },
  { x: EXIT_W / 2 + 2, z: L / 2 - 0.3, rotY: Math.PI },
]

// ─── Trích mesh đầu tiên từ GLB (bake transform) ──────────────────────────

function extractFirstMesh(scene: THREE.Object3D): { geometry: THREE.BufferGeometry; material: THREE.Material } | null {
  scene.updateMatrixWorld(true)
  let found: THREE.Mesh | null = null
  scene.traverse((obj) => {
    if (!found && obj instanceof THREE.Mesh) found = obj
  })
  if (!found) return null
  const srcMesh = found as THREE.Mesh
  const geo = srcMesh.geometry.clone()
  geo.applyMatrix4(srcMesh.matrixWorld)
  const material = Array.isArray(srcMesh.material) ? srcMesh.material[0] : srcMesh.material
  return { geometry: geo, material }
}

/** InstancedMesh cho 8 cây đuốc */
function Torches() {
  const { scene } = useGLTF(TORCH_URL)
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  const extracted = useMemo(() => extractFirstMesh(scene), [scene])

  useEffect(() => {
    const inst = meshRef.current
    if (!inst || !extracted) return
    for (let i = 0; i < TORCH_SPOTS.length; i++) {
      const s = TORCH_SPOTS[i]
      dummy.position.set(s.x, 1.6, s.z)   // gắn ở độ cao 1.6 m
      dummy.rotation.set(0, s.rotY, 0)
      dummy.scale.setScalar(1.3)
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    }
    inst.instanceMatrix.needsUpdate = true
  }, [extracted, dummy])

  if (!extracted) return null
  return (
    <instancedMesh
      ref={meshRef}
      args={[extracted.geometry, extracted.material, TORCH_SPOTS.length]}
      castShadow
    />
  )
}

/** Point light cam từ mỗi đuốc, có flicker nhẹ */
function TorchLights() {
  const refs = useRef<(THREE.PointLight | null)[]>([])

  useFrame(({ clock }) => {
    for (let i = 0; i < TORCH_SPOTS.length; i++) {
      const light = refs.current[i]
      if (!light) continue
      // Flicker giả ngẫu nhiên nhưng mịn (noise sin lồng nhau)
      const t = clock.elapsedTime + i * 1.37
      const flicker = 0.88 + Math.sin(t * 7.3) * 0.08 + Math.sin(t * 13.1 + i) * 0.05
      light.intensity = 7 * flicker
    }
  })

  return (
    <>
      {TORCH_SPOTS.map((s, i) => (
        <pointLight
          key={i}
          ref={(el) => {
            refs.current[i] = el
          }}
          position={[s.x, 2.0, s.z]}
          color={0xffa060}
          intensity={7}
          distance={22}
          decay={1.3}
        />
      ))}
    </>
  )
}

/** Dungeon root — chỉ render khi scene='dungeon' */
export function Dungeon() {
  const rock = usePbr('rocky_terrain_02', 2)
  const rockMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: rock.diff,
        normalMap: rock.nor,
        roughnessMap: rock.arm,
        aoMap: rock.arm,
        roughness: 0.88,
        color: 0xb09a80,  // tường sáng rõ để nhìn được chi tiết ở mọi góc
      }),
    [rock],
  )
  const floorMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: rock.diff,
        normalMap: rock.nor,
        roughnessMap: rock.arm,
        aoMap: rock.arm,
        roughness: 0.92,
        color: 0x8c7866,
      }),
    [rock],
  )

  useEffect(() => addColliders(COLLIDERS), [])

  return (
    <group position={[DUNGEON.cx, 0, DUNGEON.cz]}>
      {/* Ambient MẠNH cho phòng to: nhìn rõ mọi góc */}
      <ambientLight intensity={2.2} color={0xa08a70} />
      <hemisphereLight intensity={1.8} args={[0xffd090, 0x403028, 1]} />
      {/* 6 đèn trần dàn đều toàn phòng (lưới 3×2) */}
      <pointLight position={[-12, 4.5, -7]} color={0xffd090} intensity={4.5} distance={22} decay={1.3} />
      <pointLight position={[0, 4.5, -7]}   color={0xffd090} intensity={4.5} distance={22} decay={1.3} />
      <pointLight position={[12, 4.5, -7]}  color={0xffd090} intensity={4.5} distance={22} decay={1.3} />
      <pointLight position={[-12, 4.5, 7]}  color={0xffd090} intensity={4.5} distance={22} decay={1.3} />
      <pointLight position={[0, 4.5, 7]}    color={0xffd090} intensity={4.5} distance={22} decay={1.3} />
      <pointLight position={[12, 4.5, 7]}   color={0xffd090} intensity={4.5} distance={22} decay={1.3} />
      <TorchLights />

      <StaticMerge>
        <mesh geometry={GEO_FLOOR} material={floorMat} receiveShadow />
        <mesh geometry={GEO_CEIL} material={rockMat} receiveShadow />
        <mesh geometry={GEO_WALL_N} material={rockMat} receiveShadow />
        <mesh geometry={GEO_WALL_E} material={rockMat} receiveShadow />
        <mesh geometry={GEO_WALL_W} material={rockMat} receiveShadow />
        <mesh geometry={GEO_WALL_S} material={rockMat} receiveShadow />
      </StaticMerge>

      {/* Portal thoát đen kịt sau lỗ vòm (geometry đã dời đến đúng tường nam) */}
      <mesh geometry={GEO_EXIT_VOID} material={EXIT_VOID_MAT} />

      <Torches />
    </group>
  )
}
