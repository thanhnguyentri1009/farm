import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { addColliders } from '../../shared/engine/colliders'
import type { GuildMat } from '../../shared/guild/kit'
import { usePbr } from '../../shared/engine/usePbr'
import { useGuildMaterials } from '../../shared/guild/materials'
import { PLAZA } from '../data/town'
import { cityOf } from '../data/cities'
import { useRpg } from '../systems/rpgStore'
import { buildTown, townColliders } from './townLayout'
import { townSignTex } from './townSigns'

/** Vật liệu nào đổ bóng (nền lát, kính, biển hiệu thì không) */
const CAST: Partial<Record<GuildMat, boolean>> = { stone: true, plaster: true, wood: true, roof: true, paint: true, brass: true }
const SIGN = new THREE.MeshStandardMaterial({ map: townSignTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 })
/** Bãi cỏ phẳng dưới cả thị trấn (một mesh, texture lặp) */
const GROUND_SIZE = 240
const GROUND_GEO = new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE).rotateX(-Math.PI / 2)

/** Toàn bộ phần tĩnh của thị trấn Deerbrook + va chạm */
export function Town() {
  const town = useMemo(() => buildTown(), [])
  const mats = useGuildMaterials()
  const grass = usePbr('leafy_grass', GROUND_SIZE / 4)
  // mỗi thành phố dùng chung bố cục, khác màu cỏ (bảng màu trong cities.ts)
  const tint = useRpg((s) => cityOf(s.game.city).palette.grass)
  const groundMat = useMemo(
    () => new THREE.MeshStandardMaterial({ map: grass.diff, normalMap: grass.nor, roughnessMap: grass.arm, color: tint }),
    [grass, tint],
  )

  useEffect(() => addColliders(townColliders(town)), [town])

  return (
    <>
      <mesh geometry={GROUND_GEO} material={groundMat} position={[PLAZA.cx, -0.06, PLAZA.cz - 10]} receiveShadow />
      {(Object.keys(town.geos) as GuildMat[]).map((key) => (
        <mesh key={key} geometry={town.geos[key]} material={key === 'sign' ? SIGN : mats[key]} castShadow={CAST[key] ?? false} receiveShadow />
      ))}
    </>
  )
}
