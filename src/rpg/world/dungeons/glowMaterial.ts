import * as THREE from 'three'

/** Vật liệu tự phát sáng theo màu đỉnh (nấm) */
export function glowMaterial(k: number) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide })
  const uGlow = { value: k }
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlow = uGlow
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * diffuseColor.rgb * uGlow;')
  }
  m.customProgramCacheKey = () => 'cave-glow'
  return m
}
