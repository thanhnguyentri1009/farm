import { useLayoutEffect, useMemo, useRef } from 'react'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { SEED } from '../game/config'
import { FIELD_HALF_D, FIELD_HALF_W, getHeight, mulberry32, roadDistance } from '../game/terrain'

const MODELS = '/assets/models'

/** Đá thật (scan từ Poly Haven) rải quanh đảo */
type Kind = { url: string; count: number; scale: [number, number]; sink: number }

const KINDS: Kind[] = [
  { url: `${MODELS}/boulder_01.glb`, count: 7, scale: [0.6, 1.4], sink: 0.2 },
  { url: `${MODELS}/rock_07.glb`, count: 22, scale: [3, 9], sink: 0.03 },
]

function placeRocks() {
  const rand = mulberry32(SEED + 3)
  return KINDS.map((kind) => {
    const list: THREE.Matrix4[] = []
    let tries = 0
    while (list.length < kind.count && tries < 3000) {
      tries++
      const angle = rand() * Math.PI * 2
      const dist = 9 + rand() * 60
      const x = Math.cos(angle) * dist
      const z = Math.sin(angle) * dist
      if (Math.abs(x) < FIELD_HALF_W + 1 && Math.abs(z) < FIELD_HALF_D + 1) continue
      if (roadDistance(x, z) < 2) continue
      const y = getHeight(x, z)
      const s = kind.scale[0] + rand() * (kind.scale[1] - kind.scale[0])
      list.push(
        new THREE.Matrix4().compose(
          new THREE.Vector3(x, y - kind.sink * s, z),
          new THREE.Quaternion().setFromEuler(new THREE.Euler((rand() - 0.5) * 0.3, rand() * Math.PI * 2, 0)),
          new THREE.Vector3(s, s * (0.7 + rand() * 0.4), s),
        ),
      )
    }
    return list
  })
}

function InstancedModel({ url, matrices }: { url: string; matrices: THREE.Matrix4[] }) {
  const { scene } = useGLTF(url)
  const parts = useMemo(() => {
    scene.updateMatrixWorld(true)
    const out: { geometry: THREE.BufferGeometry; material: THREE.Material }[] = []
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (mesh.isMesh) out.push({ geometry: mesh.geometry.clone().applyMatrix4(mesh.matrixWorld), material: mesh.material as THREE.Material })
    })
    return out
  }, [scene])

  return (
    <>
      {parts.map((p, i) => (
        <InstancedRocks key={i} geometry={p.geometry} material={p.material} matrices={matrices} />
      ))}
    </>
  )
}

function InstancedRocks({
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

export function Rocks() {
  const placements = useMemo(() => placeRocks(), [])
  return (
    <group>
      {KINDS.map((k, i) => (
        <InstancedModel key={k.url} url={k.url} matrices={placements[i]} />
      ))}
    </group>
  )
}

for (const k of KINDS) useGLTF.preload(k.url)
