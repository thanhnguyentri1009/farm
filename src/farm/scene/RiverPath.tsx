import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { BACK_PATH, backPathZ } from '../world/river'
import { getHeight } from '../world/terrain'
import { mulberry32 } from '../../shared/engine/random'
import { addColliders } from '../../shared/engine/colliders'
import { usePbr } from '../../shared/engine/usePbr'
import { board } from '../../shared/engine/meshUtils'
import { StaticMerge } from '../../shared/engine/StaticMerge'

/*
 * Lối đi nhỏ sau nhà ra bờ sông: đá phiến lát so le trên nền đất mòn, đi qua cổng sau ở hàng rào tây.
 * Cuối đường, sát mép nước, có băng ghế gỗ nhìn ra sông và một cột đèn lồng.
 */

const STONE_GEO = (() => {
  const g = new THREE.CylinderGeometry(1, 1, 1, 7, 1)
  // méo nhẹ cho viên đá trông tự nhiên
  const pos = g.attributes.position as THREE.BufferAttribute
  const rand = mulberry32(31)
  const jitter = new Map<string, number>()
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`
    if (!jitter.has(key)) jitter.set(key, 0.8 + rand() * 0.35)
    const k = jitter.get(key)!
    pos.setX(i, pos.getX(i) * k)
    pos.setZ(i, pos.getZ(i) * k)
  }
  g.computeVertexNormals()
  return g
})()

function stones() {
  const rand = mulberry32(808)
  const list: { m: THREE.Matrix4; c: THREE.Color }[] = []
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  let side = 1
  for (let x = BACK_PATH.start - 0.2; x > BACK_PATH.end + 0.2; x -= 0.48 + rand() * 0.1) {
    side = -side
    const z = backPathZ(x) + side * (0.12 + rand() * 0.1)
    const w = 0.3 + rand() * 0.08
    const d = 0.26 + rand() * 0.07
    e.set((rand() - 0.5) * 0.06, rand() * Math.PI, (rand() - 0.5) * 0.06)
    list.push({
      m: new THREE.Matrix4().compose(new THREE.Vector3(x, getHeight(x, z) + 0.015, z), q.setFromEuler(e), new THREE.Vector3(w, 0.06, d)),
      c: new THREE.Color().setHSL(0.09 + rand() * 0.03, 0.08 + rand() * 0.08, 0.5 + rand() * 0.15),
    })
  }
  return list
}

// băng ghế và cột đèn: cạnh cuối lối đi, trên bờ sông
const BENCH = { x: BACK_PATH.end + 0.6, z: BACK_PATH.z + 1.3 }
const LAMP = { x: BACK_PATH.end + 0.7, z: BACK_PATH.z - 1.1 }

export function RiverPath() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const list = useMemo(() => stones(), [])
  const wood = usePbr('weathered_planks', 1)
  const mats = useMemo(
    () => ({
      stone: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, flatShading: true }),
      seat: new THREE.MeshStandardMaterial({ map: wood.diff, normalMap: wood.nor, roughnessMap: wood.arm, color: '#c79a6c' }),
      frame: new THREE.MeshStandardMaterial({ map: wood.diff, normalMap: wood.nor, roughnessMap: wood.arm, color: '#7a5a40' }),
      iron: new THREE.MeshStandardMaterial({ color: '#2d2a28', metalness: 0.5, roughness: 0.5 }),
      glow: new THREE.MeshStandardMaterial({ color: '#ffd9a0', emissive: '#ffb050', emissiveIntensity: 1.6, roughness: 0.4 }),
    }),
    [wood],
  )
  const geo = useMemo(() => ({ slat: board(1.3, 0.04, 0.11, 'x', 1.4), back: board(1.3, 0.1, 0.035, 'x', 1.4) }), [])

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

  useEffect(
    () =>
      addColliders([
        { kind: 'box', x: BENCH.x, z: BENCH.z, rotY: Math.PI / 2, hw: 0.7, hd: 0.3 },
        { kind: 'circle', x: LAMP.x, z: LAMP.z, r: 0.15 },
      ]),
    [],
  )

  const benchY = getHeight(BENCH.x, BENCH.z)
  const lampY = getHeight(LAMP.x, LAMP.z)

  return (
    <>
      <instancedMesh ref={ref} args={[STONE_GEO, mats.stone, list.length]} receiveShadow />

      <StaticMerge>
      {/* băng ghế quay mặt ra sông (phía tây) */}
      <group position={[BENCH.x, benchY, BENCH.z]} rotation-y={-Math.PI / 2}>
        {[-0.12, 0, 0.12].map((z) => (
          <mesh key={z} geometry={geo.slat} material={mats.seat} position={[0, 0.45, z]} castShadow receiveShadow />
        ))}
        {[0.62, 0.76].map((y) => (
          <mesh key={y} geometry={geo.back} material={mats.seat} position={[0, y, -0.21]} rotation-x={-0.12} castShadow />
        ))}
        {[-0.55, 0.55].map((x) => (
          <group key={x} position-x={x}>
            <mesh material={mats.frame} position={[0, 0.22, 0.12]} castShadow>
              <boxGeometry args={[0.06, 0.44, 0.06]} />
            </mesh>
            <mesh material={mats.frame} position={[0, 0.42, -0.2]} rotation-x={-0.12} castShadow>
              <boxGeometry args={[0.06, 0.84, 0.06]} />
            </mesh>
            <mesh material={mats.frame} position={[0, 0.58, -0.02]} castShadow>
              <boxGeometry args={[0.05, 0.04, 0.36]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* cột đèn lồng */}
      <group position={[LAMP.x, lampY, LAMP.z]}>
        <mesh material={mats.frame} position-y={0.8} castShadow>
          <boxGeometry args={[0.1, 1.6, 0.1]} />
        </mesh>
        <mesh material={mats.frame} position={[-0.18, 1.55, 0]} castShadow>
          <boxGeometry args={[0.42, 0.06, 0.06]} />
        </mesh>
        <group position={[-0.34, 1.33, 0]}>
          <mesh material={mats.iron} position-y={0.16}>
            <coneGeometry args={[0.1, 0.08, 4]} />
          </mesh>
          <mesh material={mats.glow}>
            <boxGeometry args={[0.12, 0.2, 0.12]} />
          </mesh>
          <mesh material={mats.iron} position-y={-0.11}>
            <boxGeometry args={[0.14, 0.02, 0.14]} />
          </mesh>
        </group>
      </group>
      </StaticMerge>
    </>
  )
}
