import { useMemo, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { BIKE_MATERIAL, CRANK, FRONT_Z, REAR_Z, WHEEL_R, bikeGeos } from '../world/bikeModel'
import type { BikeMotion } from '../../shared/character/ChibiFarmer'

/**
 * Xe đạp dưới chân nhân vật khi đang cầm xe trên tay. Bánh xe và giò đạp quay theo quãng đường đã đi.
 * Chỉ 4 mesh (thân, 2 bánh, giò đạp); ẩn hẳn khi không đạp xe.
 */
export function Bicycle({ motion }: { motion: RefObject<BikeMotion> }) {
  const geos = useMemo(() => bikeGeos(), [])
  const root = useRef<THREE.Group>(null)
  const body = useRef<THREE.Mesh>(null)
  const rear = useRef<THREE.Mesh>(null)
  const front = useRef<THREE.Mesh>(null)
  const crank = useRef<THREE.Mesh>(null)

  useFrame(() => {
    const m = motion.current
    const g = root.current
    if (!g) return
    g.visible = !!m.riding
    if (!m.riding) return
    const want = geos.body[m.riding]
    if (body.current && body.current.geometry !== want) body.current.geometry = want
    rear.current!.rotation.x = m.wheel
    front.current!.rotation.x = m.wheel
    crank.current!.rotation.x = m.pedal
  })

  return (
    <group ref={root} visible={false}>
      <mesh ref={body} geometry={geos.body.oldbike} material={BIKE_MATERIAL} castShadow />
      <mesh ref={rear} geometry={geos.wheel} material={BIKE_MATERIAL} position={[0, WHEEL_R, REAR_Z]} castShadow />
      <mesh ref={front} geometry={geos.wheel} material={BIKE_MATERIAL} position={[0, WHEEL_R, FRONT_Z]} castShadow />
      <mesh ref={crank} geometry={geos.crank} material={BIKE_MATERIAL} position={[0, CRANK.y, CRANK.z]} castShadow />
    </group>
  )
}
