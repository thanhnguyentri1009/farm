import * as THREE from 'three'
import { Tree } from '@dgreenheck/ez-tree'
import { IS_MOBILE } from './config'
import { seeThrough } from './seeThrough'

/*
 * Cây thật sinh bằng ez-tree (cành có vỏ, lá PBR) dùng chung cho nông trại và thị trấn RPG.
 * Mỗi mẫu cây = 2 InstancedMesh (cành + lá) nên vẽ nhiều cây vẫn chỉ tốn vài draw call.
 */

/** Mức chi tiết cho cây trong thành / sân: 0.5 ≈ một nửa số tam giác của bản đầy đủ, lá to hơn bù lại */
export const TOWN_TREE_DETAIL = IS_MOBILE ? 0.35 : 0.5

/** Đồng hồ gió dùng chung (uniform của mọi vật liệu lá) */
export const windTime = { value: 0 }

/** Gọi trong useFrame của mỗi component vẽ cây: gán theo đồng hồ R3F nên nhiều component gọi cùng lúc cũng không nhanh gấp đôi */
export function tickWind(elapsed: number) {
  windTime.value = elapsed
}

/** Nắng xuyên lá (0 = tắt). RPG bật trong world/sky/film.ts; nông trại giữ nguyên màu lá đã cân sẵn */
export const leafSun = { value: 0 }

/** Vật liệu lá có gió, hỗ trợ instancing (bản gốc của ez-tree bỏ qua instanceMatrix) */
export function leafMaterial(src: THREE.MeshPhongMaterial, roughness = 0.75) {
  const mat = new THREE.MeshStandardMaterial({
    map: src.map,
    color: src.color,
    alphaTest: src.alphaTest || 0.5,
    side: THREE.DoubleSide,
    roughness,
  })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windTime
    shader.uniforms.uLeafSun = leafSun
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLeafSun;').replace(
      '#include <lights_fragment_end>',
      /* glsl */ `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        float thru = pow(max(0.0, dot(-normalize(vViewPosition), directionalLights[0].direction)), 2.0);
        reflectedLight.indirectDiffuse += directionalLights[0].color * diffuseColor.rgb * vec3(1.0, 1.05, 0.6) * (0.055 + 0.16 * thru) * uLeafSun;
      #endif`,
    )
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <project_vertex>',
        /* glsl */ `
        vec4 mvPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
        #endif
        float ph = mvPosition.x * 0.21 + mvPosition.z * 0.17 + mvPosition.y * 0.4;
        float k = clamp(mvPosition.y * 0.04, 0.0, 1.0); // càng cao càng lay nhiều
        vec3 sway = vec3(
          sin(uTime * 1.1 + ph) * 0.6 + sin(uTime * 2.7 + ph * 1.9) * 0.25,
          sin(uTime * 3.3 + ph * 2.3) * 0.15,
          cos(uTime * 0.9 + ph) * 0.4
        ) * (0.06 + 0.12 * k);
        mvPosition.xyz += sway;
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`,
      )
  }
  return mat
}

export type TreeTemplate = {
  branches: { geometry: THREE.BufferGeometry; material: THREE.Material }
  leaves: { geometry: THREE.BufferGeometry; material: THREE.Material }
  height: number
}

/**
 * Sinh một mẫu cây (nặng: gọi một lần trong useMemo / ở module).
 * `detail` < 1 giảm số mặt cành và số lá (lá to ra bù lại cho tán vẫn dày) — dùng cho cây nhìn gần ít / số lượng nhiều.
 */
export function buildTreeTemplate(preset: string, seed: number, leafRoughness?: number, detail = 1): TreeTemplate {
  const tree = new Tree()
  tree.loadPreset(preset)
  tree.options.seed = seed
  if (detail < 1) {
    const b = tree.options.branch
    for (const i of [0, 1, 2, 3] as const) {
      b.segments[i] = Math.max(3, Math.round(b.segments[i] * detail))
      b.sections[i] = Math.max(2, Math.round(b.sections[i] * detail))
    }
    const l = tree.options.leaves
    l.count = Math.max(1, Math.round(l.count * detail))
    l.size *= 1 / Math.sqrt(detail)
  }
  tree.generate()
  const box = new THREE.Box3().setFromObject(tree)
  return {
    height: box.max.y - box.min.y,
    branches: { geometry: tree.branchesMesh.geometry, material: seeThrough(tree.branchesMesh.material as THREE.Material) },
    leaves: { geometry: tree.leavesMesh.geometry, material: seeThrough(leafMaterial(tree.leavesMesh.material as THREE.MeshPhongMaterial, leafRoughness)) },
  }
}

const templates = new Map<string, TreeTemplate>()
/** Như buildTreeTemplate nhưng giữ lại theo (preset, seed, detail): vào lại scene không phải sinh cây lần nữa */
export function cachedTreeTemplate(preset: string, seed: number, detail: number, leafRoughness = 0.8): TreeTemplate {
  const key = `${preset}|${seed}|${detail}|${leafRoughness}`
  let t = templates.get(key)
  if (!t) templates.set(key, (t = buildTreeTemplate(preset, seed, leafRoughness, detail)))
  return t
}
