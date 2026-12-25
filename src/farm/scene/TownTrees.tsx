import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { buildTreeTemplate, tickWind } from '../../shared/engine/ezTree'
import { STREET_TREES, TOWN } from '../world/town'

export function TownTrees() {
  const data = useMemo(() => {
    const t = buildTreeTemplate('Ash Medium', 88, 0.8)
    return { branchGeo: t.branches.geometry, leafGeo: t.leaves.geometry, branchMat: t.branches.material, leafMat: t.leaves.material, treeH: t.height }
  }, [])

  const branchRef = useRef<THREE.InstancedMesh>(null)
  const leafRef = useRef<THREE.InstancedMesh>(null)
  const n = STREET_TREES.length

  useLayoutEffect(() => {
    const s = 4.2 / data.treeH
    STREET_TREES.forEach((p, i) => {
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(p.x, TOWN.ground, p.z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, i * 1.4, 0)),
        new THREE.Vector3(s, s, s),
      )
      branchRef.current!.setMatrixAt(i, m)
      leafRef.current!.setMatrixAt(i, m)
    })
    branchRef.current!.instanceMatrix.needsUpdate = true
    leafRef.current!.instanceMatrix.needsUpdate = true
    branchRef.current!.computeBoundingSphere()
    leafRef.current!.computeBoundingSphere()
  }, [data])

  useFrame(({ clock }) => tickWind(clock.elapsedTime))

  return (
    <group>
      <instancedMesh ref={branchRef} args={[data.branchGeo, data.branchMat, n]} castShadow receiveShadow />
      <instancedMesh ref={leafRef} args={[data.leafGeo, data.leafMat, n]} castShadow receiveShadow />
    </group>
  )
}
