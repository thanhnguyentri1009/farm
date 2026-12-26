import { useMemo } from 'react'
import * as THREE from 'three'
import { usePbr } from '../engine/usePbr'
import { weathered } from '../engine/weathering'
import { nightGlow } from '../engine/nightGlow'
import { C, type GuildMat } from './kit'
import { glassGlowTex, glassTex, guildAtlasTex } from './textures'

type Mats = Record<GuildMat, THREE.Material>
type Pbr = ReturnType<typeof usePbr>
/** Dùng chung giữa mọi nơi gọi hook (hội + thị trấn): một bộ vật liệu, lửa chập chờn đồng bộ */
const cache = new WeakMap<Pbr, Mats>()

/** Vật liệu cho khối hình dựng bằng guildKit (hội mạo hiểm, thị trấn RPG): mỗi khoá một vật liệu, màu trong màu đỉnh */
export function useGuildMaterials(): Mats {
  const wood = usePbr('weathered_planks', 1)
  const roof = usePbr('grey_roof_tiles', 1)
  // khối hình khai báo UV 1 = 2 m: hệ số lặp đưa viên đá về cỡ thật (hàng tường ~25 cm, viên lát ~25 cm)
  const blocks = usePbr('castle_blocks', 0.68)
  const cobbles = usePbr('town_cobbles', 0.8)
  const plaster = usePbr('white_plaster_02', 1)
  const cliff = usePbr('cliff_rock', 1)
  return useMemo(() => {
    const hit = cache.get(wood)
    if (hit) return hit
    const mats: Mats = {
      stone: weathered(new THREE.MeshStandardMaterial({ vertexColors: true, map: blocks.diff, normalMap: blocks.nor, roughness: 0.92 }), { moss: 0.6, stain: 0.5 }),
      ground: weathered(new THREE.MeshStandardMaterial({ vertexColors: true, map: cobbles.diff, normalMap: cobbles.nor, roughness: 0.85 }), { moss: 0.5, stain: 0.45 }),
      rock: weathered(new THREE.MeshStandardMaterial({ vertexColors: true, map: cliff.diff, normalMap: cliff.nor, roughness: 0.93 }), { moss: 0.9, stain: 0.45 }),
      plaster: weathered(new THREE.MeshStandardMaterial({ vertexColors: true, map: plaster.diff, normalMap: plaster.nor, roughness: 0.94 }), { moss: 0.45, stain: 0.55 }),
      wood: weathered(new THREE.MeshStandardMaterial({ vertexColors: true, map: wood.diff, normalMap: wood.nor, roughnessMap: wood.arm }), { moss: 0.3, stain: 0.35 }),
      roof: weathered(new THREE.MeshStandardMaterial({ vertexColors: true, map: roof.diff, normalMap: roof.nor, roughnessMap: roof.arm }), { moss: 0.5, stain: 0.7 }),
      glass: new THREE.MeshStandardMaterial({ map: glassTex, emissive: C.fire, emissiveMap: glassGlowTex, emissiveIntensity: 0.45, roughness: 0.12, metalness: 0.35, side: THREE.DoubleSide }),
      cloth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }),
      brass: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.7, roughness: 0.38 }),
      sign: new THREE.MeshStandardMaterial({ map: guildAtlasTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 }),
      paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
      fire: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    }
    // cửa sổ sáng đèn khi trời tối
    nightGlow.set(mats.glass as THREE.MeshStandardMaterial, [0.06, 1.9])
    cache.set(wood, mats)
    return mats
  }, [wood, roof, blocks, cobbles, plaster, cliff])
}
