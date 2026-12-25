import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { TOWN_TREE_DETAIL, buildTreeTemplate, tickWind, type TreeTemplate } from './ezTree'
import { mulberry32 } from './random'

/*
 * Một nhóm cây ez-tree cùng mẫu đặt ở các vị trí cho sẵn (toạ độ trong group cha).
 * Mỗi nhóm = 2 InstancedMesh (cành + lá). Chiều cao / hướng ngẫu nhiên theo seed nên lần nào cũng như nhau.
 */

type Props = {
  preset: string
  seed: number
  /** [x, z] trên mặt đất cao `y` */
  spots: readonly (readonly [number, number])[]
  y: number
  height: [number, number]
  detail?: number
}

function Instanced({ part, matrices }: { part: TreeTemplate['leaves']; matrices: THREE.Matrix4[] }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current!
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m))
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [matrices])
  return <instancedMesh ref={ref} args={[part.geometry, part.material, matrices.length]} castShadow receiveShadow />
}

export function EzTrees({ preset, seed, spots, y, height, detail = TOWN_TREE_DETAIL }: Props) {
  const { t, matrices } = useMemo(() => {
    const t = buildTreeTemplate(preset, seed, 0.8, detail)
    const rand = mulberry32(seed * 7 + spots.length)
    const q = new THREE.Quaternion()
    const up = new THREE.Vector3(0, 1, 0)
    const matrices = spots.map(([x, z]) => {
      const s = (height[0] + rand() * (height[1] - height[0])) / t.height
      q.setFromAxisAngle(up, rand() * Math.PI * 2)
      return new THREE.Matrix4().compose(new THREE.Vector3(x, y - 0.05, z), q, new THREE.Vector3(s, s, s))
    })
    return { t, matrices }
    // spots / height là hằng số module ở nơi gọi
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, seed, y, detail])
  useFrame(({ clock }) => tickWind(clock.elapsedTime))
  return (
    <group>
      <Instanced part={t.branches} matrices={matrices} />
      <Instanced part={t.leaves} matrices={matrices} />
    </group>
  )
}
