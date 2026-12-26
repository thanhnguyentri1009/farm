import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { addColliders } from '../../shared/engine/colliders'
import type { GuildMat } from '../../shared/guild/kit'
import { usePbr } from '../../shared/engine/usePbr'
import { nightGlow } from '../../shared/engine/nightGlow'
import { canvasTexture } from '../../shared/engine/meshUtils'
import { useGuildMaterials } from '../../shared/guild/materials'
import { PLAZA } from '../data/town'
import { cityOf } from '../data/cities'
import { useRpg } from '../systems/rpgStore'
import { GrassField } from './grass/GrassField'
import { FountainWater } from './FountainWater'
import { townGrass } from './grass/townGrass'
import { buildTown, townColliders } from './townLayout'
import { townSignTex } from './townSigns'

/** Vật liệu nào đổ bóng (nền lát, kính, biển hiệu thì không) */
const CAST: Partial<Record<GuildMat, boolean>> = { stone: true, plaster: true, wood: true, roof: true, paint: true, brass: true, rock: true }
const SIGN = new THREE.MeshStandardMaterial({ map: townSignTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 })
/** Quầng sáng đèn đường hắt xuống nền: cộng màu lên nền đá, chỉ sáng khi trời tối (thay cho đèn thật tốn hiệu năng) */
const POOL_MAT = new THREE.MeshStandardMaterial({
  color: '#000000',
  roughness: 1,
  emissive: '#ff9a45',
  emissiveMap: canvasTexture(64, 64, (g) => {
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    grd.addColorStop(0, '#ffffff')
    grd.addColorStop(0.35, '#7a7a7a')
    grd.addColorStop(1, '#000000')
    g.fillStyle = grd
    g.fillRect(0, 0, 64, 64)
  }),
  blending: THREE.AdditiveBlending,
  transparent: true,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -2,
})
nightGlow.set(POOL_MAT, [0, 0.55])
/** Bãi cỏ phẳng dưới cả thị trấn (một mesh, texture lặp) */
/** Ảnh cỏ gốc ngả vàng: kéo về xanh cho khớp cỏ mọc bên trên */
const LAWN = new THREE.Color(0.5, 0.64, 0.34)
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
    () => new THREE.MeshStandardMaterial({ map: grass.diff, normalMap: grass.nor, roughnessMap: grass.arm, color: new THREE.Color(tint).multiply(LAWN) }),
    [grass, tint],
  )

  const lawn = useMemo(() => townGrass(Object.values(town.geos)), [town])

  useEffect(() => addColliders(townColliders(town)), [town])

  return (
    <>
      <mesh geometry={GROUND_GEO} material={groundMat} position={[PLAZA.cx, -0.06, PLAZA.cz - 10]} receiveShadow />
      <FountainWater />
      <mesh geometry={town.pools} material={POOL_MAT} />
      <GrassField sample={lawn} tint={tint} step={0.6} />
      {(Object.keys(town.geos) as GuildMat[]).map((key) => (
        <mesh key={key} geometry={town.geos[key]} material={key === 'sign' ? SIGN : mats[key]} castShadow={CAST[key] ?? false} receiveShadow />
      ))}
    </>
  )
}
