import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { IS_MOBILE } from '../../../shared/engine/config'
import { tickWind, windTime } from '../../../shared/engine/ezTree'
import { cloudNoise } from '../../../shared/engine/cloudNoise'
import { grassGeometry } from './blades'

/*
 * Cỏ thật quanh người chơi: MỘT draw call cho cả bãi. Mỗi bụi có chỗ cố định trong ô vuông SPAN m, shader cuộn ô đó
 * theo camera nên đi tới đâu cỏ có tới đó mà CPU không phải ghi lại ma trận nào.
 * Độ cao đất và mật độ cỏ nằm trong một ảnh CELLS² cũng cuộn vòng: đi thêm một bước chỉ tính vài chục điểm mới.
 */

/** Ghi vào out: [cao độ, mật độ 0..1, độ khô 0..1] */
export type GrassSample = (x: number, z: number, out: number[]) => void

const SPAN = IS_MOBILE ? 20 : 30
const COUNT = IS_MOBILE ? 2200 : 7600
/** Bãi cỏ nằm lệch về phía trước camera: sau lưng không ai thấy */
const AHEAD = SPAN * 0.27
const CELLS = 64
const BUDGET = 192

export function GrassField({ sample, tint, step }: { sample: GrassSample; tint: string; step: number }) {
  const geo = useMemo(() => grassGeometry(COUNT, SPAN), [])
  const field = useMemo(() => {
    const data = new Float32Array(CELLS * CELLS * 4)
    const tex = new THREE.DataTexture(data, CELLS, CELLS, THREE.RGBAFormat, THREE.FloatType)
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.minFilter = tex.magFilter = THREE.LinearFilter
    // ô nào đang giữ dữ liệu của điểm lưới thế giới nào
    return { data, tex, own: new Int32Array(CELLS * CELLS * 2).fill(1 << 30), out: [0, 0, 0], ahead: new THREE.Vector3() }
  }, [])
  const uniforms = useMemo(
    () => ({ uField: { value: field.tex }, uCenter: { value: new THREE.Vector2() }, uTime: windTime, uNoise: { value: cloudNoise() }, uTint: { value: new THREE.Color() } }),
    [field],
  )
  useEffect(() => void uniforms.uTint.value.set(tint), [uniforms, tint])
  const mat = useMemo(() => {
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms)
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          /* glsl */ `#include <common>
          attribute float aTip; attribute vec4 aSeat;
          uniform sampler2D uField; uniform sampler2D uNoise; uniform vec2 uCenter; uniform float uTime;
          varying vec3 vBlade;`,
        )
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          vec2 seat = aSeat.xy + floor((uCenter - aSeat.xy) / ${SPAN.toFixed(1)} + 0.5) * ${SPAN.toFixed(1)};
          vec4 land = texture2D(uField, (seat / ${step.toFixed(3)} + 0.5) / ${CELLS.toFixed(1)});
          float patchy = texture2D(uNoise, seat * 0.013).r;
          float edge = 1.0 - smoothstep(${(SPAN * 0.36).toFixed(1)}, ${(SPAN * 0.5).toFixed(1)}, distance(seat, uCenter));
          // sát ống kính thì ẩn: lá cỏ to đùng che màn hình
          float near = smoothstep(0.9, 2.4, distance(vec3(seat.x, land.r, seat.y), cameraPosition));
          float grow = near * smoothstep(aSeat.z * 0.85, aSeat.z * 0.85 + 0.15, land.g) * edge * (0.55 + patchy * 0.75) * (0.75 + aSeat.w * 0.5);
          float ca = cos(aSeat.w * 6.283), sa = sin(aSeat.w * 6.283);
          vec3 transformed = vec3(position.x * ca - position.z * sa, position.y, position.x * sa + position.z * ca) * vec3(sqrt(grow), grow, sqrt(grow));
          float gust = texture2D(uNoise, seat * 0.011 - uTime * vec2(0.021, 0.012)).r;
          float push = aTip * aTip * ((gust - 0.38) * 0.42 + sin(uTime * 2.6 + seat.x * 1.7 + seat.y * 1.3) * 0.02);
          transformed.xz += vec2(0.85, 0.5) * push * grow;
          transformed += vec3(seat.x, land.r - 0.03, seat.y);
          vBlade = vec3(aTip, land.b, patchy * 0.6 + aSeat.z * 0.4);`,
        )
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBlade; uniform vec3 uTint;')
        .replace(
          '#include <color_fragment>',
          /* glsl */ `
          vec3 fresh = mix(vec3(0.040, 0.068, 0.018), vec3(0.150, 0.222, 0.062), vBlade.x);
          vec3 dry = mix(vec3(0.080, 0.064, 0.026), vec3(0.330, 0.270, 0.120), vBlade.x);
          diffuseColor.rgb = mix(fresh, dry, clamp(vBlade.y + smoothstep(0.5, 0.85, vBlade.z) * 0.45, 0.0, 1.0)) * uTint;`,
        )
        // hai mặt lá cùng một pháp tuyến: lá nào cũng sáng như nắng xuyên qua
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
    }
    m.customProgramCacheKey = () => `rpg-grass-${step}`
    return m
  }, [uniforms, step])
  useEffect(
    () => () => {
      geo.dispose()
      mat.dispose()
      field.tex.dispose()
    },
    [geo, mat, field],
  )

  useFrame(({ camera, clock }) => {
    tickWind(clock.elapsedTime)
    const { own, data, out, ahead, tex } = field
    camera.getWorldDirection(ahead)
    const l = Math.hypot(ahead.x, ahead.z) || 1
    const cx = camera.position.x + (ahead.x / l) * AHEAD
    const cz = camera.position.z + (ahead.z / l) * AHEAD
    uniforms.uCenter.value.set(cx, cz)
    const i0 = Math.round(cx / step) - CELLS / 2
    const j0 = Math.round(cz / step) - CELLS / 2
    // vừa dịch chuyển (điểm giữa còn cũ): tính nhanh hơn để cỏ không hiện sai chỗ
    const mid = (((j0 + CELLS / 2) & (CELLS - 1)) * CELLS + ((i0 + CELLS / 2) & (CELLS - 1))) * 2
    let left = own[mid] === i0 + CELLS / 2 && own[mid + 1] === j0 + CELLS / 2 ? BUDGET : 1400
    let touched = false
    for (let j = j0; j < j0 + CELLS && left > 0; j++)
      for (let i = i0; i < i0 + CELLS && left > 0; i++) {
        const k = (j & (CELLS - 1)) * CELLS + (i & (CELLS - 1))
        if (own[k * 2] === i && own[k * 2 + 1] === j) continue
        own[k * 2] = i
        own[k * 2 + 1] = j
        sample(i * step, j * step, out)
        data[k * 4] = out[0]
        data[k * 4 + 1] = out[1]
        data[k * 4 + 2] = out[2]
        left--
        touched = true
      }
    if (touched) tex.needsUpdate = true
  })
  return <mesh geometry={geo} material={mat} frustumCulled={false} receiveShadow />
}
