import { useMemo } from 'react'
import * as THREE from 'three'
import { WORLD_HALF, WORLD_SEGMENTS } from '../game/config'
import { getGroundWeights, getHeight, smoothstep } from '../game/terrain'
import { usePbr } from '../game/usePbr'

const TILE_METERS = 4 // mỗi ô texture phủ 4m

/**
 * Giãn lưới: ô nhỏ (~1.5m) ở giữa nơi người chơi đi lại, to dần (~20m) ở dãy núi xa.
 * t trong [-1, 1] -> toạ độ thế giới.
 */
const WARP_A = 0.2
const warp = (t: number) => (WARP_A * t + (1 - WARP_A) * t * t * t) * WORLD_HALF

export function Terrain() {
  const grass = usePbr('leafy_grass', 1)
  const dirt = usePbr('forest_ground_04', 1)
  const gravel = usePbr('gravel_road', 1)
  const rock = usePbr('rocky_terrain_02', 1)

  const geometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(2, 2, WORLD_SEGMENTS, WORLD_SEGMENTS)
    geo.rotateX(-Math.PI / 2)
    const pos = geo.attributes.position
    const uv = geo.attributes.uv
    const splat = new Float32Array(pos.count * 4)
    for (let i = 0; i < pos.count; i++) {
      const x = warp(pos.getX(i))
      const z = warp(pos.getZ(i))
      pos.setXYZ(i, x, getHeight(x, z), z)
      // UV theo mét để texture không bị kéo giãn khi lưới thưa
      uv.setXY(i, x / TILE_METERS, z / TILE_METERS)
    }
    geo.computeVertexNormals()

    // Lớp đá: sườn dốc và vùng cao
    const nrm = geo.attributes.normal
    for (let i = 0; i < pos.count; i++) {
      const [g, d, gr] = getGroundWeights(pos.getX(i), pos.getZ(i))
      const slope = 1 - nrm.getY(i)
      const rockW = Math.min(1, smoothstep(0.12, 0.3, slope) + smoothstep(80, 200, pos.getY(i)) * 0.8)
      const k = 1 - rockW
      splat.set([g * k, d * k, gr * k, rockW], i * 4)
    }
    geo.setAttribute('splat', new THREE.BufferAttribute(splat, 4))
    geo.computeBoundingSphere()
    return geo
  }, [])

  const material = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      map: grass.diff,
      normalMap: grass.nor,
      roughnessMap: grass.arm,
      roughness: 1,
      normalScale: new THREE.Vector2(1.2, 1.2),
    })

    // Shader trộn 4 lớp đất (cỏ / đất / sỏi / đá) theo thuộc tính "splat" của từng đỉnh.
    // Lưu ý: lúc này các #include chưa được bung ra, nên phải thay nguyên dòng #include.
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        tDirt: { value: dirt.diff }, nDirt: { value: dirt.nor }, rDirt: { value: dirt.arm },
        tGravel: { value: gravel.diff }, nGravel: { value: gravel.nor }, rGravel: { value: gravel.arm },
        tRock: { value: rock.diff }, nRock: { value: rock.nor }, rRock: { value: rock.arm },
      })
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 splat;\nvarying vec4 vSplat;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = splat;')

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          /* glsl */ `#include <common>
          uniform sampler2D tDirt, nDirt, rDirt, tGravel, nGravel, rGravel, tRock, nRock, rRock;
          varying vec4 vSplat;
          vec4 splatW() {
            vec4 w = max(vSplat, 0.0);
            return w / (w.x + w.y + w.z + w.w + 1e-4);
          }
          // Lấy mẫu hai tỉ lệ để giảm cảm giác lặp texture; đá dùng tỉ lệ to hơn cho núi
          vec4 tex2(sampler2D t, vec2 uv) {
            return mix(texture2D(t, uv), texture2D(t, uv * 0.27 + vec2(0.37, 0.11)), 0.35);
          }
          vec4 splat4(sampler2D a, sampler2D b, sampler2D c, sampler2D d, vec2 uv) {
            vec4 w = splatW();
            return tex2(a, uv) * w.x + tex2(b, uv) * w.y + tex2(c, uv) * w.z + tex2(d, uv * 0.12) * w.w;
          }`,
        )
        .replace(
          '#include <map_fragment>',
          /* glsl */ `
          vec4 sw = splatW();
          // Lớp cỏ: lấy độ sáng của texture (giữ chi tiết) rồi tô lại thành màu cỏ xanh
          float lum = dot(tex2(map, vMapUv).rgb, vec3(0.299, 0.587, 0.114));
          float patchy = texture2D(map, vMapUv * 0.023).g; // loang lổ ở tầm xa
          vec3 grassCol = mix(vec3(0.028, 0.06, 0.008), vec3(0.19, 0.31, 0.05), clamp(lum * 3.2, 0.0, 1.0));
          grassCol *= mix(0.75, 1.2, clamp(patchy * 3.0, 0.0, 1.0));
          vec3 dirtCol = tex2(tDirt, vMapUv).rgb * vec3(0.72, 0.6, 0.48);
          vec3 gravelCol = tex2(tGravel, vMapUv).rgb * 0.9;
          vec3 rockCol = tex2(tRock, vMapUv * 0.12).rgb * vec3(0.85, 0.85, 0.8);
          diffuseColor.rgb *= grassCol * sw.x + dirtCol * sw.y + gravelCol * sw.z + rockCol * sw.w;`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          /* glsl */ `
          vec3 mapN = splat4(normalMap, nDirt, nGravel, nRock, vNormalMapUv).xyz * 2.0 - 1.0;
          mapN.xy *= normalScale;
          normal = normalize(tbn * mapN);`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          /* glsl */ `
          float roughnessFactor = roughness * splat4(roughnessMap, rDirt, rGravel, rRock, vRoughnessMapUv).g;`,
        )
    }
    return mat
  }, [grass, dirt, gravel, rock])

  return <mesh geometry={geometry} material={material} receiveShadow />
}
