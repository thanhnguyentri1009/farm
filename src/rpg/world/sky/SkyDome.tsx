import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { IS_MOBILE } from '../../../shared/engine/config'
import { cloudNoise } from '../../../shared/engine/cloudNoise'
import { skyLight } from '../skyLight'

/*
 * Vòm trời vẽ bằng shader: dải màu theo giờ, mặt trời / trăng có quầng, mây trôi được nắng rọi một bên.
 * Một draw call, nằm ở mặt phẳng xa và vẽ sau cùng nên chỉ tốn những điểm ảnh thật sự thấy trời.
 * Chân trời dùng đúng màu sương nên núi gần tan vào trời; hai dãy núi xa (nhạt dần, đỉnh có tuyết) vẽ luôn trong shader.
 */

const GEO = new THREE.SphereGeometry(1, 24, 12)

function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    fog: false,
    defines: IS_MOBILE ? { LITE: '' } : {},
    uniforms: {
      uZenith: { value: skyLight.zenith },
      uHorizon: { value: skyLight.fog },
      uSun: { value: skyLight.color },
      uDir: { value: new THREE.Vector3() },
      uNight: { value: 0 },
      uWarm: { value: 0 },
      uTime: { value: 0 },
      uNoise: { value: cloudNoise() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uSun; uniform vec3 uDir;
      uniform float uNight; uniform float uWarm; uniform float uTime;
      uniform sampler2D uNoise;
      vec3 srgb(vec3 c) { return pow(max(c, 0.0), vec3(1.0 / 2.2)); }
      float cloud(vec2 p) {
        float n = texture2D(uNoise, p * 0.045 + uTime * vec2(0.0011, 0.0004)).r;
        #ifndef LITE
          n = n * 0.72 + texture2D(uNoise, p * 0.17 - uTime * vec2(0.0007, 0.0013)).r * 0.28;
        #endif
        return n;
      }
      // sống núi theo hướng nhìn (vòng tròn trên ảnh nhiễu nên hai đầu khớp nhau): đỉnh lớn + khía nhỏ
      float ridge(vec2 a, float r, float seed) {
        vec2 p = a * r + seed;
        float big = 1.0 - abs(texture2D(uNoise, p).r * 2.0 - 1.0) * 1.7;
        float cut = texture2D(uNoise, p * 3.7).r;
        #ifndef LITE
          cut = cut * 0.7 + texture2D(uNoise, p * 11.0).r * 0.3;
        #endif
        return max(0.0, big * 0.72 + cut * 0.5);
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = max(0.0, d.y);
        vec3 hor = srgb(uHorizon), zen = srgb(uZenith), sun = srgb(uSun);
        float s = max(0.0, dot(d, uDir));
        vec3 col = mix(hor, zen, 1.0 - exp(-h * 3.4));
        // chân trời rực phía mặt trời (cùng công thức với sương trong film.ts)
        col += sun * vec3(0.30, 0.22, 0.12) * pow(s, 5.0) * exp(-h * 3.0) * (1.0 - uNight * 0.6);
        col += sun * (0.16 * pow(s, 60.0) + 0.28 * pow(s, 500.0)) * (1.0 - uNight * 0.45);
        float disc = smoothstep(mix(0.99955, 0.99975, uNight), 0.99985, s);
        col = mix(col, mix(vec3(1.0, 0.97, 0.88), vec3(0.93, 0.95, 1.0), uNight), disc);
        // mây: chiếu lên trần phẳng, càng gần chân trời càng dẹt rồi tan vào sương
        if (d.y > 0.015) {
          vec2 p = d.xz / (d.y + 0.16) * 3.0;
          float n = cloud(p);
          float a = smoothstep(0.43, 0.62, n);
          float lit = clamp((n - cloud(p + uDir.xz * 0.55)) * 3.2 + 0.62, 0.0, 1.0);
          vec3 shade = mix(zen * 0.55 + hor * 0.40, vec3(0.10, 0.12, 0.19), uNight);
          vec3 bright = mix(mix(vec3(1.0, 0.985, 0.95), vec3(1.0, 0.76, 0.56), uWarm), vec3(0.24, 0.28, 0.40), uNight);
          vec3 c = mix(shade, bright, lit) + sun * pow(s, 8.0) * 0.18 * (1.0 - a) * (1.0 - uNight);
          col = mix(col, c, a * smoothstep(0.015, 0.16, d.y) * 0.92);
        }
        if (d.y < 0.24) {
          vec2 a = normalize(d.xz);
          float side = 0.5 + 0.5 * dot(a, normalize(uDir.xz + 1e-4));
          for (int i = 0; i < 2; i++) {
            float k = float(i);
            float top = 0.03 + ridge(a, 0.19 + k * 0.11, 0.31 + k * 0.4) * mix(0.17, 0.1, k);
            float inside = smoothstep(0.0, 0.0022, top - d.y);
            // sườn: vệt sáng tối theo khe núi, tuyết trên đỉnh cao; chân núi chìm trong sương
            float rib = texture2D(uNoise, vec2(a.x * 2.1 + a.y * 1.7, d.y * 2.6 + k) + a.yx * 0.9).r;
            vec3 rock = mix(zen * 0.5 + hor * 0.33, hor * 0.92, 0.42 - k * 0.2) * (0.86 + rib * 0.3);
            float snow = (1.0 - k) * smoothstep(0.1, 0.135, d.y + (rib - 0.5) * 0.05);
            rock = mix(rock, hor * 1.04 + sun * 0.05, snow * 0.55 * (1.0 - uNight));
            rock += sun * 0.05 * side * (1.0 - uNight);
            float mist = 1.0 - smoothstep(0.0, mix(0.085, 0.055, k), d.y);
            col = mix(col, mix(rock, hor, mist), inside);
          }
        }
        // nhiễu li ti chống vệt dải màu
        col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
        gl_FragColor = vec4(col, 1.0);
      }`,
  })
}

export function SkyDome() {
  const mat = useMemo(() => skyMaterial(), [])
  useEffect(() => () => mat.dispose(), [mat])
  useFrame((_, dt) => {
    const u = mat.uniforms
    u.uDir.value.fromArray(skyLight.dir)
    u.uNight.value = skyLight.night
    u.uWarm.value = skyLight.warm
    u.uTime.value += dt
  })
  return <mesh geometry={GEO} material={mat} frustumCulled={false} renderOrder={5} />
}
