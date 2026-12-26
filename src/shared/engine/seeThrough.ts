import type * as THREE from 'three'

/*
 * Cây che nhân vật thì tan dần kiểu chấm lưới: vật liệu bọc `seeThrough` tự bỏ các điểm ảnh nằm giữa camera và người chơi.
 * Camera luôn nhìn thẳng vào nhân vật nên chỉ cần so toạ độ trong khung nhìn; không dò va chạm, không thêm lượt vẽ, bóng đổ giữ nguyên.
 * (Kéo camera lại gần mỗi khi vướng thân cây thì trong rừng sẽ giật liên tục.)
 */

/** Khoảng cách camera → nhân vật (m); 0 = tắt */
export const viewGap = { value: 0 }

export function seeThrough<T extends THREE.Material>(mat: T): T {
  if (mat.userData.seeThrough) return mat
  mat.userData.seeThrough = true
  const before = mat.onBeforeCompile
  const key = mat.customProgramCacheKey.bind(mat)
  mat.onBeforeCompile = (s, r) => {
    before.call(mat, s, r)
    s.uniforms.uViewGap = viewGap
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uViewGap;').replace(
      '#include <clipping_planes_fragment>',
      /* glsl */ `#include <clipping_planes_fragment>
      if (uViewGap > 0.0 && vViewPosition.z < uViewGap - 0.45) {
        // chiếu điểm ảnh lên mặt phẳng của nhân vật: trong khung bầu dục quanh người thì trong suốt, sát ống kính thì luôn trong suốt
        vec2 q = vViewPosition.xy * (uViewGap / max(vViewPosition.z, 0.05)) / vec2(1.15, 1.6);
        float show = max(smoothstep(0.75, 1.5, length(q)), smoothstep(uViewGap - 1.1, uViewGap - 0.45, vViewPosition.z));
        show = min(show, smoothstep(0.7, 2.0, vViewPosition.z));
        float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        if (show < grain + 0.02) discard;
      }`,
    )
  }
  mat.customProgramCacheKey = () => `${key()}|see`
  return mat
}
