import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { addColliders } from '../../shared/engine/colliders'

const MILL_WALL = new THREE.MeshStandardMaterial({ color: '#d9cfbd', roughness: 0.9 })
const MILL_BLADE = new THREE.MeshStandardMaterial({ color: '#7a5a3a', roughness: 0.9 })

/** Cối xay gió (mốc cánh đồng của thành; nhiệm vụ "gói đồ thất lạc" nằm cạnh đây) */
export function Windmill({ x, y = 0, z, roof }: { x: number; y?: number; z: number; roof: string }) {
  const blades = useRef<THREE.Group>(null)
  const roofMat = useMemo(() => new THREE.MeshStandardMaterial({ color: roof, roughness: 0.8 }), [roof])
  useEffect(() => () => roofMat.dispose(), [roofMat])
  useEffect(() => addColliders([{ kind: 'circle', x, z, r: 2.4 }]), [x, z])
  useFrame((_, dt) => {
    if (blades.current) blades.current.rotation.z += dt * 0.6
  })
  return (
    <group position={[x, y, z]}>
      {/* chân tường thụt xuống đất để sườn dốc không lộ khe */}
      <mesh position-y={3} material={MILL_WALL} castShadow receiveShadow>
        <cylinderGeometry args={[1.6, 2.2, 8, 10]} />
      </mesh>
      <mesh position-y={8} material={roofMat} castShadow>
        <coneGeometry args={[2, 2.2, 10]} />
      </mesh>
      <group ref={blades} position={[0, 6.6, 2]}>
        {[0, 1].map((i) => (
          <mesh key={i} rotation-z={(i * Math.PI) / 2} material={MILL_BLADE} castShadow>
            <boxGeometry args={[0.5, 7, 0.08]} />
          </mesh>
        ))}
      </group>
    </group>
  )
}
