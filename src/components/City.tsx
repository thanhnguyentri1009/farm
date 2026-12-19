import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { SEED, ZONES } from '../game/config'
import { getHeight, mulberry32, roadDistance } from '../game/terrain'

/**
 * Thành phố ở xa (phía bắc): các toà nhà cao tầng nhìn thấy mờ mờ qua sương,
 * cho cảm giác nông trại nằm ở ngoại ô. Mặt tiền (cửa kính, các tầng) vẽ bằng shader nên rất nhẹ.
 */
const COUNT = 170

function placeBuildings() {
  const rand = mulberry32(SEED + 40)
  const out: { m: THREE.Matrix4; c: THREE.Color }[] = []
  const palette = ['#b9b6ae', '#a7adb3', '#d2cbbd', '#8f969d', '#c4c0b6', '#9fa7ad', '#d9d4c8']
  const q = new THREE.Quaternion()
  let tries = 0
  while (out.length < COUNT && tries < 5000) {
    tries++
    // phân bố quanh trung tâm thành phố, dày ở giữa
    const r = Math.pow(rand(), 0.7) * 95
    const a = rand() * Math.PI * 2
    const x = ZONES.city.x + Math.cos(a) * r * 1.4
    const z = ZONES.city.z + Math.sin(a) * r
    if (roadDistance(x, z) < 6) continue
    const center = 1 - r / 95
    const w = 14 + rand() * 18
    const d = 14 + rand() * 18
    const h = 14 + Math.pow(rand(), 1.6) * 70 * (0.4 + center) + center * 40
    const y = Math.min(getHeight(x - w / 2, z - d / 2), getHeight(x + w / 2, z + d / 2), getHeight(x, z)) - 2
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (Math.round(rand() * 3) * Math.PI) / 2 + (rand() - 0.5) * 0.3)
    out.push({
      m: new THREE.Matrix4().compose(new THREE.Vector3(x, y + h / 2, z), q, new THREE.Vector3(w, h, d)),
      c: new THREE.Color(palette[Math.floor(rand() * palette.length)]),
    })
  }
  return out
}

export function City() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const buildings = useMemo(() => placeBuildings(), [])

  const material = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.85 })
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNrm;')
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `#include <begin_vertex>
          #ifdef USE_INSTANCING
            vWPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
            vWNrm = normalize(mat3(modelMatrix * instanceMatrix) * objectNormal);
          #endif`,
        )
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          /* glsl */ `#include <common>
          varying vec3 vWPos;
          varying vec3 vWNrm;
          float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`,
        )
        .replace(
          '#include <color_fragment>',
          /* glsl */ `#include <color_fragment>
          if (abs(vWNrm.y) < 0.5) {
            // Mặt đứng: lưới cửa sổ theo tầng (3.4m) và ô cửa (3m)
            vec2 side = abs(vWNrm.x) > abs(vWNrm.z) ? vWPos.zy : vWPos.xy;
            vec2 cell = side / vec2(3.0, 3.4);
            vec2 f = fract(cell);
            float win = step(0.12, f.x) * step(f.x, 0.88) * step(0.22, f.y) * step(f.y, 0.86);
            float rnd = hash(floor(cell) + floor(vWPos.xz * 0.01));
            vec3 glass = mix(vec3(0.10, 0.13, 0.16), vec3(0.32, 0.38, 0.44), rnd);
            diffuseColor.rgb = mix(diffuseColor.rgb, glass, win * 0.85);
          } else {
            diffuseColor.rgb *= 0.55; // mái bằng màu tối
          }`,
        )
    }
    return mat
  }, [])

  useLayoutEffect(() => {
    const mesh = ref.current!
    buildings.forEach((b, i) => {
      mesh.setMatrixAt(i, b.m)
      mesh.setColorAt(i, b.c)
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [buildings])

  return (
    <instancedMesh ref={ref} args={[undefined, material, buildings.length]} castShadow receiveShadow>
      <boxGeometry />
    </instancedMesh>
  )
}
