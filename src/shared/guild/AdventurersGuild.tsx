import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { ADVENTURERS_GUILD as G } from '../engine/config'
import { GUILD_FLOOR_Y } from '../../farm/world/terrain'
import { addColliders } from '../engine/colliders'
import { GeoKit, at } from '../engine/geoKit'
import { board } from '../engine/meshUtils'
import { GUILD, guildColliders, guildDistance } from './layout'
import { buildGuildExterior } from './exterior'
import { buildGuildInterior } from './interior'
import { C, type GuildMat } from './kit'
import { DOORS, attachDoorColliders, doorAngle, stepDoors } from './doors'
import { smokeTex } from './textures'
import { COURTYARD_TREES } from './courtyard'
import { EzTrees } from '../engine/EzTrees'
import { useGuildMaterials } from './materials'

/*
 * Hội Mạo Hiểm Giả: tòa nhà hai tầng + tháp chuông ở cuối đường chợ, đi bộ vào thẳng (không đổi scene).
 * Ngoại thất luôn hiện (~10 lệnh vẽ). Nội thất chỉ bật khi camera ở gần, nên đứng xa không tốn gì thêm.
 */

const CAST: Partial<Record<GuildMat, boolean>> = { stone: true, plaster: true, wood: true, roof: true, paint: true }
/** Camera cách khối nhà bao nhiêu mét thì bật nội thất (cửa sổ, cửa mở nhìn vào được) */
const INTERIOR_RANGE = 9

// Cánh cửa: ván gỗ + hai nẹp sắt + vòng nắm, dựng trong khung 1×1 (bản lề ở x = 0) rồi co giãn theo từng cửa
const DOOR_GEO = (() => {
  const k = new GeoKit<'door'>()
  k.add('door', board(1, 1, 0.07, 'y', 2, false), C.midWood, at(0.5, 0.5, 0))
  for (const y of [0.18, 0.82]) k.add('door', new THREE.BoxGeometry(0.92, 0.05, 0.09), C.iron, at(0.5, y, 0))
  k.add('door', new THREE.BoxGeometry(0.05, 0.08, 0.12), C.brass, at(0.88, 0.48, 0))
  return k.build().door!
})()

const SMOKE_N = 14
const SMOKE_ORIGIN = new THREE.Vector3(-GUILD.hx - 0.55, 17.1, GUILD.chimneyZ)
const tmpM = new THREE.Matrix4()
const tmpQ = new THREE.Quaternion()
const tmpP = new THREE.Vector3()
const tmpS = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)

/** `floorY` = cao độ thế giới của sàn tầng 1 (mặc định: nền đã san trong thế giới nông trại) */
const COURTYARD_TREE_H: [number, number] = [4.8, 5.8]

export function AdventurersGuild({ floorY = GUILD_FLOOR_Y }: { floorY?: number }) {
  const outside = useMemo(() => buildGuildExterior(), [])
  const inside = useMemo(() => buildGuildInterior(), [])
  const mats = useGuildMaterials()

  // Va chạm: tường, đồ đạc, sân; cửa đóng tự thêm / gỡ khối chặn
  useEffect(() => {
    const off = addColliders(guildColliders(floorY, [...outside.blocks, ...inside.blocks]))
    const offDoors = attachDoorColliders(floorY)
    return () => {
      off()
      offDoors()
    }
  }, [outside, inside, floorY])

  const interior = useRef<THREE.Group>(null)
  const doors = useRef<THREE.InstancedMesh>(null)
  const hearth = useRef<THREE.PointLight>(null)
  const chandelier = useRef<THREE.PointLight>(null)
  const smoke = useRef<THREE.Points>(null)
  const smokeLife = useMemo(() => Float32Array.from({ length: SMOKE_N }, (_, i) => i / SMOKE_N), [])
  const smokePos = useMemo(() => new Float32Array(SMOKE_N * 3), [])

  /** Ghi ma trận cho mọi cánh cửa theo góc hiện tại */
  const placeDoors = () => {
    const m = doors.current
    if (!m) return
    DOORS.forEach((d, i) => {
      tmpQ.setFromAxisAngle(UP, doorAngle[i])
      m.setMatrixAt(i, tmpM.compose(tmpP.set(d.hx, d.y, d.hz), tmpQ, tmpS.set(d.w, d.h, 1)))
    })
    m.instanceMatrix.needsUpdate = true
  }
  useEffect(placeDoors, [])

  useFrame(({ camera, clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    if (stepDoors(dt)) placeDoors()

    const near = guildDistance(camera.position.x, camera.position.z) < INTERIOR_RANGE
    if (interior.current && interior.current.visible !== near) interior.current.visible = near

    // lửa chập chờn: chỉ đổi số trên vật liệu / đèn, không tạo object mới
    const t = clock.elapsedTime
    const flick = 0.85 + Math.sin(t * 11) * 0.06 + Math.sin(t * 23.7) * 0.05
    ;(mats.fire as THREE.MeshBasicMaterial).color.setScalar(flick)
    if (hearth.current) hearth.current.intensity = near ? 7 * flick : 0
    if (chandelier.current) chandelier.current.intensity = near ? 16 : 0

    // khói ống khói: hạt bay lên, trôi theo gió rồi quay lại từ đầu
    const pts = smoke.current
    if (pts) {
      for (let i = 0; i < SMOKE_N; i++) {
        let life = smokeLife[i] + dt * 0.18
        if (life > 1) life -= 1
        smokeLife[i] = life
        smokePos[i * 3] = SMOKE_ORIGIN.x - life * 1.6 + Math.sin(i * 1.7 + t * 0.6) * 0.25 * life
        smokePos[i * 3 + 1] = SMOKE_ORIGIN.y + life * 4.5
        smokePos[i * 3 + 2] = SMOKE_ORIGIN.z + Math.cos(i * 2.3) * 0.3 * life
      }
      pts.geometry.attributes.position.needsUpdate = true
    }
  })

  return (
    <group position={[G.x, floorY, G.z]} rotation-y={G.rotY}>
      {(Object.keys(outside.geos) as GuildMat[]).map((key) => (
        <mesh key={key} geometry={outside.geos[key]} material={mats[key]} castShadow={CAST[key] ?? false} receiveShadow />
      ))}
      <EzTrees preset="Ash Medium" seed={61} spots={COURTYARD_TREES} y={GUILD.ground} height={COURTYARD_TREE_H} />
      <group ref={interior} visible={false}>
        {(Object.keys(inside.geos) as GuildMat[]).map((key) => (
          <mesh key={key} geometry={inside.geos[key]} material={mats[key]} receiveShadow />
        ))}
      </group>
      {/* đèn để ngoài group nội thất: ẩn group sẽ đổi số đèn → mọi shader biên dịch lại; chỉ hạ cường độ về 0 */}
      <pointLight ref={chandelier} position={[0, 6.2, 1]} color={C.fire} intensity={0} distance={18} decay={1.3} />
      <pointLight ref={hearth} position={[-8.6, 0.9, GUILD.chimneyZ]} color="#ff9a4a" intensity={0} distance={9} decay={1.4} />
      <instancedMesh ref={doors} args={[DOOR_GEO, mats.wood, DOORS.length]} castShadow receiveShadow />
      <points ref={smoke} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[smokePos, 3]} />
        </bufferGeometry>
        <pointsMaterial map={smokeTex} size={1.8} transparent opacity={0.5} depthWrite={false} sizeAttenuation />
      </points>
    </group>
  )
}
