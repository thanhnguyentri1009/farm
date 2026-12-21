import { useMemo } from 'react'
import * as THREE from 'three'
import { FAR_SEGMENTS, FAR_SIZE, WORLD_SEGMENTS, WORLD_SIZE } from '../game/config'
import { getGroundWeights, getHeight } from '../game/terrain'
import { usePbr } from '../game/usePbr'

const TILE_METERS = 4 // mỗi ô texture phủ 4m

/**
 * Lưới mặt đất cạnh `size` mét. UV được giãn theo kích thước thật để texture có cùng mật độ ở mọi lưới.
 * `hideInside` > 0: đỉnh nằm trong hình vuông bán cạnh đó bị hạ thấp, giấu dưới lưới chi tiết.
 */
function buildGround(size: number, segments: number, hideInside: number, coarse = false) {
  const geo = new THREE.PlaneGeometry(size, size, segments, segments)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.attributes.position
  const uv = geo.attributes.uv as THREE.BufferAttribute
  const k = size / WORLD_SIZE
  const splat = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const h = getHeight(x, z, coarse)
    const hidden = hideInside > 0 && Math.max(Math.abs(x), Math.abs(z)) < hideInside
    pos.setY(i, hidden ? h - 3 : h)
    uv.setXY(i, uv.getX(i) * k, uv.getY(i) * k)
    splat.set(getGroundWeights(x, z, h), i * 3)
  }
  geo.setAttribute('splat', new THREE.BufferAttribute(splat, 3))
  geo.computeVertexNormals()
  return geo
}

export function Terrain() {
  const repeat = WORLD_SIZE / TILE_METERS
  const grass = usePbr('leafy_grass', repeat)
  const dirt = usePbr('forest_ground_04', repeat)
  const sand = usePbr('coast_sand_01', repeat)

  // lưới chi tiết cho vùng chơi + lưới thưa cho đồi núi xa tới chân trời
  const geometry = useMemo(() => buildGround(WORLD_SIZE, WORLD_SEGMENTS, 0), [])
  const farGeometry = useMemo(() => buildGround(FAR_SIZE, FAR_SEGMENTS, WORLD_SIZE / 2 - 4, true), [])

  const material = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      map: grass.diff,
      normalMap: grass.nor,
      roughnessMap: grass.arm,
      roughness: 1,
      normalScale: new THREE.Vector2(1.2, 1.2),
    })

    // Shader trộn 3 lớp đất (cỏ / đất / cát) theo thuộc tính "splat" của từng đỉnh
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        tDirt: { value: dirt.diff }, nDirt: { value: dirt.nor }, rDirt: { value: dirt.arm },
        tSand: { value: sand.diff }, nSand: { value: sand.nor }, rSand: { value: sand.arm },
      })
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 splat;\nvarying vec3 vSplat;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = splat;')

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          /* glsl */ `#include <common>
          uniform sampler2D tDirt, nDirt, rDirt, tSand, nSand, rSand;
          varying vec3 vSplat;
          vec3 splatW() {
            vec3 w = max(vSplat, 0.0);
            return w / (w.x + w.y + w.z + 1e-4);
          }
          vec4 splat3(sampler2D a, sampler2D b, sampler2D c, vec2 uv) {
            vec3 w = splatW();
            // Trộn thêm một lần lấy mẫu ở tỉ lệ khác để giảm cảm giác lặp texture
            vec2 uv2 = uv * 0.27 + vec2(0.37, 0.11);
            vec4 s1 = texture2D(a, uv) * w.x + texture2D(b, uv) * w.y + texture2D(c, uv) * w.z;
            vec4 s2 = texture2D(a, uv2) * w.x + texture2D(b, uv2) * w.y + texture2D(c, uv2) * w.z;
            return mix(s1, s2, 0.35);
          }`,
        )
        .replace(
          'vec4 sampledDiffuseColor = texture2D( map, vMapUv );',
          /* glsl */ `vec4 sampledDiffuseColor = splat3(map, tDirt, tSand, vMapUv);
          // Nền dưới gốc cỏ: xanh sẫm như lớp cỏ dày bị che bóng
          sampledDiffuseColor.rgb *= mix(vec3(1.0), vec3(0.5, 0.72, 0.3), splatW().x);`,
        )
        .replace(
          'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',
          'vec3 mapN = splat3(normalMap, nDirt, nSand, vNormalMapUv).xyz * 2.0 - 1.0;',
        )
        .replace(
          'vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );',
          'vec4 texelRoughness = splat3(roughnessMap, rDirt, rSand, vRoughnessMapUv);',
        )
    }
    return mat
  }, [grass, dirt, sand])

  return (
    <>
      <mesh geometry={geometry} material={material} receiveShadow />
      <mesh geometry={farGeometry} material={material} receiveShadow />
    </>
  )
}
