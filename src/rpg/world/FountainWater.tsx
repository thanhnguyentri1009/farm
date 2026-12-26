import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { cloudNoise } from '../../shared/engine/cloudNoise'
import { FOUNTAIN } from '../data/town'
import { JETS, POOL } from './fountainShape'

/*
 * Nước đài phun: mặt bể, mặt hai chậu và hai màn nước tràn, gộp một mesh trong suốt (1 draw call, không đổ bóng).
 * Gợn sóng, vệt nước rơi và bọt đều tính trong shader từ ảnh nhiễu dùng chung.
 */

/** aFall: 0 = mặt nước nằm, 1 = màn nước rơi */
function mark(g: THREE.BufferGeometry, fall: number) {
  g.setAttribute('aFall', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(fall), 1))
  return g
}

function geometry() {
  const disc = (r: number, y: number) => mark(new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2).translate(0, y, 0), 0)
  const list = [disc(POOL.r, POOL.y), ...JETS.map((j) => disc(j.r - 0.07, j.y))]
  for (const j of JETS) {
    // màn nước: vọt nhẹ khỏi miệng chậu rồi rơi theo parabol
    const pts = Array.from({ length: 9 }, (_, i) => {
      const u = i / 8
      return new THREE.Vector2(j.r + 0.05 + j.out * u, j.y + 0.05 - (j.y + 0.05 - j.to) * u * u)
    })
    list.push(mark(new THREE.LatheGeometry(pts, 48), 1))
  }
  return mergeGeometries(list)!
}

export function FountainWater() {
  const geo = useMemo(() => geometry(), [])
  const { mat, time } = useMemo(() => {
    const time = { value: 0 }
    const mat = new THREE.MeshStandardMaterial({ color: '#2f6f78', roughness: 0.08, metalness: 0, transparent: true, side: THREE.DoubleSide, depthWrite: false })
    mat.onBeforeCompile = (s) => {
      s.uniforms.uT = time
      s.uniforms.uN = { value: cloudNoise() }
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aFall; varying float vFall; varying vec2 vUvW; varying vec3 vP;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFall = aFall; vUvW = uv; vP = position;')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vFall; varying vec2 vUvW; varying vec3 vP; uniform float uT; uniform sampler2D uN;')
        .replace(
          '#include <color_fragment>',
          /* glsl */ `#include <color_fragment>
          float rad = length(vP.xz);
          if (vFall > 0.5) {
            float n = texture2D(uN, vec2(vUvW.x * 7.0, vUvW.y * 0.22 - uT * 0.5)).r;
            float m = texture2D(uN, vec2(vUvW.x * 19.0 + 0.3, vUvW.y * 0.5 - uT * 0.9)).r;
            float streak = smoothstep(0.4, 0.62, n * 0.55 + m * 0.45);
            diffuseColor.rgb = mix(vec3(0.45, 0.66, 0.70), vec3(0.95), streak);
            diffuseColor.a = mix(0.10, 0.62, streak) * (0.65 + 0.35 * vUvW.y);
          } else {
            float n = texture2D(uN, vP.xz * 0.45 + vec2(uT * 0.05, -uT * 0.04)).r;
            // vòng bọt chỗ nước rơi xuống bể
            float foam = vP.y < 1.0 ? smoothstep(0.42, 0.0, abs(rad - ${(JETS[0].r + JETS[0].out + 0.05).toFixed(2)})) * smoothstep(0.38, 0.6, texture2D(uN, vP.xz * 1.6 - uT * 0.12).r) : 0.0;
            diffuseColor.rgb = mix(diffuseColor.rgb * (0.7 + n * 0.7), vec3(0.92, 0.97, 0.97), foam);
            diffuseColor.a = 0.78 + foam * 0.2;
          }`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          /* glsl */ `#include <normal_fragment_maps>
          if (vFall < 0.5) {
            // gợn vòng tròn lan ra từ chỗ nước rơi + sóng lăn tăn
            float w = sin(rad * 16.0 - uT * 7.0) * 0.05;
            vec2 r2 = vP.xz / max(rad, 0.05);
            float a = texture2D(uN, vP.xz * 0.9 + uT * 0.07).r - texture2D(uN, vP.xz * 0.9 + vec2(0.03, 0.0) + uT * 0.07).r;
            float b = texture2D(uN, vP.zx * 0.9 - uT * 0.06).r - texture2D(uN, vP.zx * 0.9 + vec2(0.03, 0.0) - uT * 0.06).r;
            normal = normalize(normal + (viewMatrix * vec4(r2.x * w + a * 2.2, 0.0, r2.y * w + b * 2.2, 0.0)).xyz);
          }`,
        )
    }
    return { mat, time }
  }, [])
  useEffect(
    () => () => {
      geo.dispose()
      mat.dispose()
    },
    [geo, mat],
  )
  useFrame((_, dt) => {
    time.value = (time.value + Math.min(dt, 0.1)) % 200
  })
  return <mesh geometry={geo} material={mat} position={[FOUNTAIN.x, 0, FOUNTAIN.z]} renderOrder={1} />
}
