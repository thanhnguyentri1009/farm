import { useMemo } from 'react'
import * as THREE from 'three'
import { usePbr } from '../engine/usePbr'
import { nightGlow } from '../engine/nightGlow'
import { C, type GuildMat } from './kit'
import { glassTex, guildAtlasTex, masonryTex, plasterTex } from './textures'

type Mats = Record<GuildMat, THREE.Material>
type Pbr = ReturnType<typeof usePbr>
/** Dùng chung giữa mọi nơi gọi hook (hội + thị trấn): một bộ vật liệu, lửa chập chờn đồng bộ */
const cache = new WeakMap<Pbr, Mats>()

/** Vật liệu cho khối hình dựng bằng guildKit (hội mạo hiểm, thị trấn RPG): mỗi khoá một vật liệu, màu trong màu đỉnh */
export function useGuildMaterials(): Mats {
  const wood = usePbr('weathered_planks', 1)
  const roof = usePbr('grey_roof_tiles', 1)
  return useMemo(() => {
    const hit = cache.get(wood)
    if (hit) return hit
    const stone = new THREE.MeshStandardMaterial({ vertexColors: true, map: masonryTex, roughness: 0.95 })
    const mats: Mats = {
      stone,
      ground: stone,
      plaster: new THREE.MeshStandardMaterial({ vertexColors: true, map: plasterTex, roughness: 0.9 }),
      wood: new THREE.MeshStandardMaterial({ vertexColors: true, map: wood.diff, normalMap: wood.nor, roughnessMap: wood.arm }),
      roof: new THREE.MeshStandardMaterial({ vertexColors: true, map: roof.diff, normalMap: roof.nor, roughnessMap: roof.arm }),
      glass: new THREE.MeshStandardMaterial({ map: glassTex, emissive: C.fire, emissiveMap: glassTex, emissiveIntensity: 0.45, roughness: 0.25, side: THREE.DoubleSide }),
      cloth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }),
      brass: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.7, roughness: 0.38 }),
      sign: new THREE.MeshStandardMaterial({ map: guildAtlasTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 }),
      paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
      fire: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    }
    // cửa sổ sáng đèn khi trời tối
    nightGlow.set(mats.glass as THREE.MeshStandardMaterial, [0.45, 1.9])
    cache.set(wood, mats)
    return mats
  }, [wood, roof])
}
