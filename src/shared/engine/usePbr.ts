import { useMemo } from 'react'
import * as THREE from 'three'
import { useTexture } from '@react-three/drei'

const TEX = '/assets/textures'

/** Tải bộ texture PBR (màu, normal, AO/roughness/metal) của Poly Haven và đặt lặp lại */
export function usePbr(name: string, repeat: number) {
  const [diff, nor, arm] = useTexture(
    [`${TEX}/${name}/diff.jpg`, `${TEX}/${name}/nor.jpg`, `${TEX}/${name}/arm.jpg`],
    (textures) => {
      for (const t of textures) {
        t.wrapS = t.wrapT = THREE.RepeatWrapping
        t.repeat.set(repeat, repeat)
        t.anisotropy = 8
      }
      textures[0].colorSpace = THREE.SRGBColorSpace
    },
  )
  // Giữ nguyên object giữa các lần render để vật liệu dùng nó không bị tạo lại
  return useMemo(() => ({ diff, nor, arm }), [diff, nor, arm])
}
