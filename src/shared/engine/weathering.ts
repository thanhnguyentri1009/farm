import type * as THREE from 'three'
import { cloudNoise } from './cloudNoise'

/*
 * Phong hoá cho tường, nền đá, gỗ: loang màu theo toạ độ thế giới (hết cảm giác giấy dán lặp lại), chân tường ẩm sẫm và
 * bám rêu, vệt nước chảy dọc. Chỉ thêm hai lần đọc một ảnh nhiễu dùng chung, không thêm vật liệu hay draw call.
 */
export function weathered<T extends THREE.MeshStandardMaterial>(mat: T, { moss = 0.5, stain = 0.5 }: { moss?: number; stain?: number } = {}): T {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uGrime = { value: cloudNoise() }
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWNor;').replace(
      '#include <begin_vertex>',
      /* glsl */ `#include <begin_vertex>
      mat4 wm = modelMatrix;
      #ifdef USE_INSTANCING
        wm = modelMatrix * instanceMatrix;
      #endif
      vWPos = (wm * vec4(position, 1.0)).xyz; vWNor = mat3(wm) * normal;`,
    )
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWNor; uniform sampler2D uGrime;')
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        vec3 wn = abs(normalize(vWNor));
        vec2 wuv = wn.y > 0.6 ? vWPos.xz : vec2(vWPos.x + vWPos.z, vWPos.y * 0.45);
        float g1 = texture2D(uGrime, wuv * 0.055).r, g2 = texture2D(uGrime, wuv * 0.31 + 0.37).r;
        float grime = smoothstep(0.38, 0.66, g1 * 0.6 + g2 * 0.4);
        diffuseColor.rgb *= mix(1.0 - ${stain.toFixed(2)} * 0.55, 1.08, grime);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(1.05, 1.0, 0.91), g2);
        // chân tường: ẩm sẫm rồi tới rêu; mặt nằm ngang thì rêu mọc thành đám
        float foot = wn.y > 0.6 ? smoothstep(0.56, 0.72, g1) * 0.7 : (1.0 - smoothstep(0.0, 1.1, vWPos.y + g2 * 0.9 - 0.45));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.62, 0.40), foot * ${moss.toFixed(2)});`,
      )
      // mặt đứng khuất nắng vẫn được sân và trời hắt sáng: tăng phần ánh sáng gián tiếp (nhân, nên đêm vẫn tối)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= 1.0 + 0.6 * (1.0 - wn.y);')
  }
  mat.customProgramCacheKey = () => `weathered-${moss}-${stain}`
  return mat
}
