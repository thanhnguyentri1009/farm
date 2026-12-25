import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { buildTreeTemplate, tickWind } from '../../shared/engine/ezTree'
import { FLAT_RADIUS, IS_MOBILE, PLAY_RADIUS, SEED } from '../../shared/engine/config'
import { FENCE_HALF_D, FENCE_HALF_W, getHeight, pathDistance } from '../world/terrain'
import { mulberry32 } from '../../shared/engine/random'

/** Các mẫu cây sinh bằng ez-tree (cây thật theo thủ tục, có vỏ cây và lá PBR) */
type Variant = { preset: string; seed: number; height: [number, number]; count: number; radius: number }

const VARIANTS: Variant[] = [
  { preset: 'Oak Medium', seed: 11, height: [7, 10], count: 9, radius: 3 },
  { preset: 'Oak Large', seed: 12, height: [10, 13], count: 5, radius: 4 },
  { preset: 'Ash Medium', seed: 21, height: [8, 11], count: 8, radius: 3 },
  { preset: 'Aspen Medium', seed: 31, height: [9, 12], count: 8, radius: 2.5 },
  { preset: 'Pine Medium', seed: 41, height: [9, 13], count: 10, radius: 2.5 },
  { preset: 'Bush 1', seed: 51, height: [1.2, 1.8], count: 16, radius: 1 },
  { preset: 'Bush 2', seed: 52, height: [1.0, 1.6], count: 16, radius: 1 },
]

type Template = { parts: { geometry: THREE.BufferGeometry; material: THREE.Material }[]; height: number }

function buildTemplate(v: Variant): Template {
  const t = buildTreeTemplate(v.preset, v.seed)
  return { height: t.height, parts: [t.branches, t.leaves] }
}

/** Vị trí cây cố định theo seed; tránh nông trại, lối đi, bãi cát và tránh chồng lên nhau */
function placeTrees(templates: Template[]) {
  const rand = mulberry32(SEED + 20)
  const taken: [number, number, number][] = []
  return VARIANTS.map((v, vi) => {
    const list: THREE.Matrix4[] = []
    const count = IS_MOBILE ? Math.ceil(v.count * 0.6) : v.count
    let tries = 0
    while (list.length < count && tries < 4000) {
      tries++
      const angle = rand() * Math.PI * 2
      const dist = FLAT_RADIUS + 2 + rand() * (PLAY_RADIUS - 8 - FLAT_RADIUS)
      const x = Math.cos(angle) * dist
      const z = Math.sin(angle) * dist
      if (Math.abs(x) < FENCE_HALF_W + 3 && Math.abs(z) < FENCE_HALF_D + 3) continue
      if (pathDistance(x, z) < 2.5) continue
      const y = getHeight(x, z)
      if (taken.some(([tx, tz, tr]) => Math.hypot(tx - x, tz - z) < tr + v.radius)) continue
      taken.push([x, z, v.radius])

      const target = v.height[0] + rand() * (v.height[1] - v.height[0])
      const s = target / templates[vi].height
      list.push(
        new THREE.Matrix4().compose(
          new THREE.Vector3(x, y - 0.1, z),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rand() * Math.PI * 2, 0)),
          new THREE.Vector3(s, s, s),
        ),
      )
    }
    return list
  })
}

function InstancedPart({
  geometry,
  material,
  matrices,
}: {
  geometry: THREE.BufferGeometry
  material: THREE.Material
  matrices: THREE.Matrix4[]
}) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current!
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m))
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [matrices])
  return <instancedMesh ref={ref} args={[geometry, material, matrices.length]} castShadow receiveShadow />
}

export function Trees() {
  const templates = useMemo(() => VARIANTS.map(buildTemplate), [])
  const placements = useMemo(() => placeTrees(templates), [templates])

  useFrame(({ clock }) => tickWind(clock.elapsedTime))

  return (
    <group>
      {templates.map((t, vi) =>
        t.parts.map((p, pi) => (
          <InstancedPart key={`${vi}-${pi}`} geometry={p.geometry} material={p.material} matrices={placements[vi]} />
        )),
      )}
    </group>
  )
}
