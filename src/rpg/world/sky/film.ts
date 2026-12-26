import * as THREE from 'three'
import { leafSun } from '../../../shared/engine/ezTree'

/*
 * "Màu phim" và sương có chiều sâu cho chế độ RPG, sửa thẳng trong shader chunk của three nên KHÔNG tốn thêm lượt vẽ
 * hậu kỳ nào (điện thoại chạy được). Phải import trước khi vật liệu đầu tiên biên dịch (RpgApp import ở đầu file).
 *  - Tone mapping: đường cong phim, vùng tối ngả lạnh, vùng sáng ngả ấm, màu đậm hơn một chút.
 *  - Sương ngoài trời: rực lên phía mặt trời và đọng dày ở chỗ thấp. Hang (fogFar nhỏ) giữ sương thường.
 */

leafSun.value = 1

THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  /* glsl */ `vec3 CustomToneMapping( vec3 color ) {
    color *= toneMappingExposure * 0.8;
    color = (color * (2.51 * color + 0.03)) / (color * (2.43 * color + 0.59) + 0.14);
    float l = dot(color, vec3(0.2126, 0.7152, 0.0722));
    color = mix(vec3(l), color, 1.14);
    color *= mix(vec3(0.93, 0.99, 1.09), vec3(1.035, 1.0, 0.95), smoothstep(0.02, 0.5, l));
    return clamp(color, 0.0, 1.0);
  }`,
)

THREE.ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
    vec3 fogTint = fogColor;
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
    vec3 fogTint = fogColor;
    #if ( defined( STANDARD ) || defined( LAMBERT ) ) && NUM_DIR_LIGHTS > 0
      if (fogFar > 60.0) {
        vec3 fogRay = normalize(-vViewPosition);
        float toSun = max(0.0, dot(fogRay, directionalLights[0].direction));
        vec3 sunTint = directionalLights[0].color / max(0.6, max(directionalLights[0].color.r, directionalLights[0].color.b));
        fogTint += sunTint * vec3(0.30, 0.22, 0.12) * pow(toSun, 5.0);
        float worldY = (vec4(-vViewPosition, 0.0) * viewMatrix).y + cameraPosition.y;
        float low = exp(-max(0.0, worldY) * 0.14);
        // không khí: ở tầm trung đã hơi nhạt đi, gần chân thì trong
        fogFactor = clamp(fogFactor + (1.0 - exp(-max(0.0, vFogDepth - 12.0) / (fogFar * 0.75))) * (0.16 + 0.2 * low), 0.0, 1.0);
      }
    #endif
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogTint, fogFactor );
#endif
`

/** Dùng cho mọi <Canvas> của RPG */
export const FILM = { toneMapping: THREE.CustomToneMapping, toneMappingExposure: 1.05 }
