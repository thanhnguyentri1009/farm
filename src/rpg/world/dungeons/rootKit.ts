import * as THREE from 'three'
import { noise } from '../../systems/dungeons/floorShape'
import { NOISE, slimeTime } from './slimeMaterial'
import { merge, paint } from './caveModels'

/*
 * Đồ nghề dựng hình hữu cơ của hầm rễ: ống thuôn cong, khối tròn sần, và "khớp" để quái vung chân tay ngay trong shader.
 * Mỗi đỉnh nhớ trục bản lề của phần thân chứa nó nên cả con quái vẫn chỉ là một InstancedMesh.
 */

type P3 = [number, number, number]
/** Ống cong thuôn từ r0 tới r1 đi qua các điểm; mặt sần nhẹ như vỏ cây */
export function limb(pts: P3[], r0: number, r1: number, seg = 10, sides = 7, rough = 0.16) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)))
  const g = new THREE.TubeGeometry(curve, seg, 1, sides)
  const p = g.getAttribute('position')
  const c = new THREE.Vector3()
  for (let i = 0; i <= seg; i++) {
    const t = i / seg
    curve.getPointAt(t, c)
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j
      const a = (j % sides) * 1.9
      const r = (r0 + (r1 - r0) * t) * (1 + noise(a + pts[0][0] * 3, t * 5 + a) * rough * 2)
      p.setXYZ(k, c.x + (p.getX(k) - c.x) * r, c.y + (p.getY(k) - c.y) * r, c.z + (p.getZ(k) - c.z) * r)
    }
  }
  g.computeVertexNormals()
  return g
}
/** Khối tròn sần */
export function blob(sx: number, sy: number, sz: number, rough = 0.1, detail = 2, seed = 0) {
  const g = new THREE.IcosahedronGeometry(1, detail)
  g.deleteAttribute('uv')
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    const k = 1 + noise(x * 2.1 + seed + y, z * 2.1 - y * 1.7) * rough * 2
    p.setXYZ(i, x * k * sx, y * k * sy, z * k * sz)
    // pháp tuyến mượt của khối elip
    const n = new THREE.Vector3(x / sx, y / sy, z / sz).normalize()
    g.getAttribute('normal').setXYZ(i, n.x, n.y, n.z)
  }
  return g
}

/** Khớp xoay quanh trục ngang: cao độ và độ sâu của trục, biên độ theo bước chân (dấu = lệch pha), theo đòn đánh */
export type Hinge = { y: number; z?: number; walk?: number; hit?: number; sway?: number }
export function part(g: THREE.BufferGeometry, color: string, h?: Hinge, shade?: (x: number, y: number, z: number) => number) {
  const out = paint(g, color, shade)
  for (const k of ['uv', 'uv1']) out.deleteAttribute(k)
  const n = out.getAttribute('position').count
  const pivot = new Float32Array(n * 2)
  const gain = new Float32Array(n * 3)
  if (h)
    for (let i = 0; i < n; i++) {
      pivot.set([h.y, h.z ?? 0], i * 2)
      gain.set([h.walk ?? 0, h.hit ?? 0, h.sway ?? 0], i * 3)
    }
  out.setAttribute('aPivot', new THREE.BufferAttribute(pivot, 2))
  out.setAttribute('aGain', new THREE.BufferAttribute(gain, 3))
  return out
}
export const build = (list: THREE.BufferGeometry[]) => merge(list)

/** Vật liệu quái: iAnim = (pha bước, mức đi, mức vung đòn, sáng loá). Màu đỉnh vượt 1 thì tự phát sáng (mắt, nhựa) */
export function creatureMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide })
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = slimeTime
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        uniform float uTime; attribute vec2 aPivot; attribute vec3 aGain; attribute vec4 iAnim; varying float vFlash; varying vec3 vHot; varying vec3 vO;
        float hinge(){ return aGain.x * sin(iAnim.x) * iAnim.y + aGain.y * iAnim.z + aGain.z * sin(uTime * 1.7 + iAnim.x * .1 + position.y * 2.); }
        vec3 bend(vec3 v, float a){ float c = cos(a), s = sin(a); return vec3(v.x, v.y * c - v.z * s, v.y * s + v.z * c); }`,
      )
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nfloat ang = hinge(); objectNormal = bend(objectNormal, ang);')
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        vO = position; vec3 pv = vec3(0., aPivot); transformed = bend(transformed - pv, hinge()) + pv;
        vFlash = iAnim.w; vHot = max(color.rgb - 1., 0.);`,
      )
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vFlash; varying vec3 vHot; varying vec3 vO;\n${NOISE}\nfloat hide(vec3 p){ return vn(p * vec3(26., 11., 26.)) * .5 + vn(p * 58.) * .32 + vn(p * 130.) * .18; }`)
      // vân da / vỏ / rêu theo toạ độ của chính con quái (không cần uv, không thêm texture): loang màu, sần, rãnh sẫm
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        float hd = hide(vO); float blot = vn(vO * 6.5 + 3.);
        float cool = step(max(vHot.r, max(vHot.g, vHot.b)), .001);
        diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.52, .47, .42), vec3(1.22, 1.18, 1.1), smoothstep(.22, .72, hd)) * (.78 + blot * .42), cool);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (.5 - hd) * .5, .3, 1.);',
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
        vec3 hx = dFdx(vViewPosition), hy = dFdy(vViewPosition);
        vec3 r1 = cross(hy, normal), r2 = cross(normal, hx); float det = dot(hx, r1);
        vec3 hg = sign(det) * (dFdx(hd) * r1 + dFdy(hd) * r2);
        normal = normalize(abs(det) * normal + hg * .011 * cool);`,
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vHot * 1.4 + diffuseColor.rgb * vFlash;')
  }
  m.customProgramCacheKey = () => 'root-creature-2'
  return m
}

/** Bản riêng của một hình dùng chung, thêm thuộc tính iAnim cho `n` con */
export function rigged(g: THREE.BufferGeometry, n: number) {
  const c = new THREE.BufferGeometry()
  for (const k of Object.keys(g.attributes)) c.setAttribute(k, g.getAttribute(k))
  c.setAttribute('iAnim', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4))
  return c
}
