import * as THREE from 'three'

/*
 * Một vật liệu cho cả người + vũ khí: màu đỉnh, độ nhám / kim loại đọc từ thuộc tính aPbr của từng đỉnh
 * (vải nhám, da bóng vừa, giáp kim loại phản chiếu môi trường trong cùng một draw call),
 * thêm viền sáng nhẹ ở rìa để nhân vật tách khỏi nền cỏ / rừng.
 */

function pbrMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 })
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aPbr;\nvarying vec2 vPbr;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPbr = aPbr;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPbr;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vPbr.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vPbr.y;')
      .replace(
        '#include <opaque_fragment>',
        'float rimK = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.0);\noutgoingLight += diffuseColor.rgb * rimK * 0.18;\n#include <opaque_fragment>',
      )
  }
  m.customProgramCacheKey = () => 'rig-pbr-v1'
  return m
}

/** Vật liệu thân (SkinnedMesh) và vũ khí (Mesh thường) dùng chung một đối tượng */
export const RIG_MATERIAL = pbrMaterial()

/** Độ đậm của nhân vật khi ẩn thân */
export const GHOST_OPACITY = 0.45
/** Bản trong suốt của RIG_MATERIAL (ẩn thân), dùng chung mọi nhân vật */
export const RIG_GHOST_MATERIAL = pbrMaterial()
RIG_GHOST_MATERIAL.transparent = true
RIG_GHOST_MATERIAL.opacity = GHOST_OPACITY

/** Vật liệu mặt mẫu: mỗi nhân vật clone (để chớp mắt riêng) */
export function faceMaterial(map: THREE.Texture) {
  return new THREE.MeshStandardMaterial({
    map,
    transparent: true,
    depthWrite: false,
    roughness: 0.6,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
}
