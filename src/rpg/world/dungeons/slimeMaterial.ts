import * as THREE from 'three'

/*
 * Chất nhầy: bề mặt ướt bóng, rung nhẹ, viền sáng (fresnel) như thạch thật. Hai biến thể cùng công thức:
 * thân slime (InstancedMesh, phồng xẹp) và vũng nhầy (đĩa phẳng, mép lượn, sóng lăn tăn).
 */

export const slimeTime = { value: 0 }

export const NOISE = /* glsl */ `
  float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
    return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }`

/** Vật liệu thân slime: trong mờ, viền sáng theo màu của từng con */
export function slimeBodyMaterial() {
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.07, metalness: 0, transparent: true, opacity: 0.8 })
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = slimeTime
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime; varying vec3 vL;\n${NOISE}`)
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        vL = position;
        #ifdef USE_INSTANCING
          float ph = instanceMatrix[3][0] * 1.7 + instanceMatrix[3][2];
        #else
          float ph = 0.;
        #endif
        float w = vn(position * 2.6 + vec3(0., uTime * .9, ph)) - .5;
        transformed += normal * w * .17 * smoothstep(-.02, .25, position.y);`,
      )
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime; varying vec3 vL;\n${NOISE}`)
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `#include <emissivemap_fragment>
        float fr = pow(1. - saturate(dot(normalize(normal), normalize(vViewPosition))), 2.2);
        // thạch đục không đều: chỗ dày sẫm và đục, cặn lắng dưới đáy, mép mỏng để ánh sáng xuyên qua
        float cloud = vn(vL * 5. + vec3(0., uTime * .12, 0.)) * .6 + vn(vL * 13.) * .4;
        float silt = smoothstep(.22, 0., vL.y);
        diffuseColor.rgb *= mix(1., .42, silt * .8) * (.62 + cloud * .6);
        totalEmissiveRadiance += diffuseColor.rgb * (.07 + fr * .5);
        diffuseColor.a = clamp(mix(.42, .95, fr) + (cloud - .5) * .35 + silt * .35, .3, .97);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
        // da nhầy lồi lõm li ti nên vệt bóng vỡ ra như bề mặt ướt thật
        vec3 lq = vL * 16. + vec3(0., uTime * .25, 0.); float l0 = vn(lq);
        normal = normalize(normal + (vec3(vn(lq + vec3(.3, 0., 0.)), vn(lq + vec3(0., .3, 0.)), vn(lq + vec3(0., 0., .3))) - l0) * .55);`,
      )
  }
  mat.customProgramCacheKey = () => 'slime-body'
  return mat
}

/** Vũng nhầy: đĩa bán kính 1, mép lượn theo từng vũng, sóng nhỏ và bọt */
export function slimePoolMaterial(color: string, glow: string) {
  const mat = new THREE.MeshStandardMaterial({ color, emissive: glow, emissiveIntensity: 0.28, roughness: 0.1, metalness: 0, transparent: true, opacity: 0.9, depthWrite: false })
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = slimeTime
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime;\nvarying vec3 vW;\nvarying float vEdge;\n${NOISE}`)
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 o = instanceMatrix[3].xyz;
        #else
          vec3 o = vec3(0.);
        #endif
        float rr = length(position.xz);
        vec2 dir = rr > 0. ? position.xz / rr : vec2(0.);
        float k = 1. + (vn(vec3(dir * 1.4, o.x + o.z)) - .5) * .5 * rr;
        transformed.xz *= k;
        transformed.y += (1. - rr * rr) * .06;
        vEdge = rr;
        vW = (modelMatrix * vec4(transformed + o, 1.)).xyz;`,
      )
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime;\nvarying vec3 vW;\nvarying float vEdge;\n${NOISE}`)
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
        vec3 q = vec3(vW.xz * 1.6, uTime * .35);
        float e = .12, a0 = vn(q);
        vec2 gr = vec2(vn(q + vec3(e,0,0)) - a0, vn(q + vec3(0,e,0)) - a0) / e;
        normal = normalize(normal + (viewMatrix * vec4(-gr.x * .45, 0., -gr.y * .45, 0.)).xyz);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `#include <emissivemap_fragment>
        float bub = smoothstep(.78, .84, vn(vec3(vW.xz * 4.5, floor(uTime * .8 + vW.x) )));
        totalEmissiveRadiance *= 1. + bub * 1.6 + smoothstep(.7, 1., vEdge) * .9;
        diffuseColor.a *= 1. - smoothstep(.93, 1., vEdge) * .8;`,
      )
  }
  mat.customProgramCacheKey = () => 'slime-pool'
  return mat
}

/** Đĩa nhiều vòng để mép lượn mượt */
export const POOL_GEO = new THREE.RingGeometry(0.001, 1, 28, 4).rotateX(-Math.PI / 2)
