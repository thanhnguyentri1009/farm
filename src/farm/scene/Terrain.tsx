import { useMemo } from 'react'
import * as THREE from 'three'
import { FAR_SEGMENTS, FAR_SIZE, WORLD_SEGMENTS, WORLD_SIZE } from '../../shared/engine/config'
import { getGroundWeights, getHeight, lawnAmount } from '../world/terrain'
import { usePbr } from '../../shared/engine/usePbr'

const TILE_METERS = 4 // mỗi ô texture phủ 4m

/**
 * Lưới mặt đất cạnh `size` mét. UV được giãn theo kích thước thật để texture có cùng mật độ ở mọi lưới.
 * `hideInside` > 0: đỉnh nằm trong hình vuông bán cạnh đó bị hạ thấp, giấu dưới lưới chi tiết.
 */
function buildGround(size: number, segments: number, hideInside: number) {
  const geo = new THREE.PlaneGeometry(size, size, segments, segments)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.attributes.position
  const uv = geo.attributes.uv as THREE.BufferAttribute
  const k = size / WORLD_SIZE
  const splat = new Float32Array(pos.count * 3)
  const lawn = new Float32Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const h = getHeight(x, z)
    const hidden = hideInside > 0 && Math.max(Math.abs(x), Math.abs(z)) < hideInside
    pos.setY(i, hidden ? h - 3 : h)
    uv.setXY(i, uv.getX(i) * k, uv.getY(i) * k)
    splat.set(getGroundWeights(x, z, h), i * 3)
    lawn[i] = lawnAmount(x, z)
  }
  geo.setAttribute('splat', new THREE.BufferAttribute(splat, 3))
  geo.setAttribute('lawn', new THREE.BufferAttribute(lawn, 1))
  geo.computeVertexNormals()
  return geo
}

export function Terrain() {
  const repeat = WORLD_SIZE / TILE_METERS
  const grass = usePbr('leafy_grass', repeat)
  const dirt = usePbr('forest_ground_04', repeat)
  const sand = usePbr('coast_sand_01', repeat)

  // lưới chi tiết cho vùng chơi + lưới thưa cho phần còn lại của đảo và đáy biển
  const geometry = useMemo(() => buildGround(WORLD_SIZE, WORLD_SEGMENTS, 0), [])
  const farGeometry = useMemo(() => buildGround(FAR_SIZE, FAR_SEGMENTS, WORLD_SIZE / 2 - 4), [])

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
        tDirt: { value: dirt.diff },
        tSand: { value: sand.diff },
      })
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 splat;\nattribute float lawn;\nvarying vec3 vSplat;\nvarying float vLawn;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = splat;\nvLawn = lawn;')

      // Mở sẵn chunk cần sửa: lúc onBeforeCompile shader vẫn còn dòng #include chưa thay.
      // Chỉ trộn màu (3 lần lấy mẫu); normal / roughness dùng của cỏ cho nhẹ máy yếu
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <map_fragment>', THREE.ShaderChunk.map_fragment)
        .replace(
          '#include <common>',
          /* glsl */ `#include <common>
          uniform sampler2D tDirt, tSand;
          varying vec3 vSplat;
          varying float vLawn;
          vec3 splatW() {
            vec3 w = max(vSplat, 0.0);
            return w / (w.x + w.y + w.z + 1e-4);
          }
          vec4 splat3(sampler2D a, sampler2D b, sampler2D c, vec2 uv) {
            vec3 w = splatW();
            return texture2D(a, uv) * w.x + texture2D(b, uv) * w.y + texture2D(c, uv) * w.z;
          }`,
        )
        .replace(
          'vec4 sampledDiffuseColor = texture2D( map, vMapUv );',
          /* glsl */ `vec4 sampledDiffuseColor = splat3(map, tDirt, tSand, vMapUv);
          // Nền dưới gốc cỏ: xanh sẫm như lớp cỏ dày bị che bóng
          float luma = dot(sampledDiffuseColor.rgb, vec3(0.333));
          sampledDiffuseColor.rgb *= mix(vec3(1.0), vec3(0.5, 0.72, 0.3), splatW().x * (1.0 - vLawn));
          // Ngoài vùng chơi: bãi cỏ xén xanh (giữ vân sáng tối của texture)
          sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, vec3(0.36, 0.46, 0.18) * (0.65 + 0.8 * luma), vLawn * splatW().x);
          // Bãi biển quanh đảo: cát sáng màu (bờ sông trong vùng chơi giữ cát ướt sẫm)
          sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, vec3(0.93, 0.82, 0.62) * (0.6 + 0.6 * luma), vLawn * splatW().z * 0.85);`,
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
