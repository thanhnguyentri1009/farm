import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { noise } from '../../systems/dungeons/floorShape'

/*
 * Hình khối dùng chung trong hang (dựng một lần ở cấp module): măng đá, nấm, chấn song, rương, bệ, cần gạt, chìa.
 * Màu theo đỉnh để mỗi món chỉ một vật liệu.
 */

export const paint = (g: THREE.BufferGeometry, hex: string, shade?: (x: number, y: number, z: number) => number) => {
  const c = new THREE.Color(hex)
  const p = g.getAttribute('position')
  const a = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const k = shade ? shade(p.getX(i), p.getY(i), p.getZ(i)) : 1
    a[i * 3] = c.r * k
    a[i * 3 + 1] = c.g * k
    a[i * 3 + 2] = c.b * k
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3))
  return g.index ? g.toNonIndexed() : g
}
export const merge = (list: THREE.BufferGeometry[]) => {
  const g = mergeGeometries(list)!
  g.computeBoundingSphere()
  return g
}

/** UV theo hộp: mỗi tam giác chiếu lên trục nó quay về nhất, texture đá không bị kéo dãn. `size` = mét mỗi lần lặp */
export function boxUv(g: THREE.BufferGeometry, size: number) {
  const p = g.getAttribute('position')
  const uv = new Float32Array(p.count * 2)
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const n = new THREE.Vector3()
  for (let i = 0; i < p.count; i += 3) {
    for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p as THREE.BufferAttribute, i + k)
    n.subVectors(v[1], v[0]).cross(v[2].clone().sub(v[0]))
    const ax = Math.abs(n.x)
    const ay = Math.abs(n.y)
    const az = Math.abs(n.z)
    for (let k = 0; k < 3; k++) {
      const q = v[k]
      uv[(i + k) * 2] = (ax > ay && ax > az ? q.z : q.x) / size
      uv[(i + k) * 2 + 1] = (ay >= ax && ay >= az ? q.z : q.y) / size
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return g
}

/** Tảng đá thật: khối tròn đẽo bằng nhiễu nhiều lớp và vài mặt gãy phẳng, pháp tuyến mượt, bán kính ~0.6 */
export function boulderGeometry(seed: number, detail = 4) {
  const g = new THREE.IcosahedronGeometry(1, detail)
  g.deleteAttribute('uv')
  g.deleteAttribute('normal')
  const m = mergeVertices(g, 1e-4)
  const p = m.getAttribute('position')
  // mặt gãy: cắt bớt phần nhô ra quá một mặt phẳng
  const cuts = Array.from({ length: 5 }, (_, i) => {
    const a = seed * 1.7 + i * 2.4
    const y = Math.sin(seed * 2.3 + i * 1.9) * 0.8
    const r = Math.sqrt(1 - y * y)
    return { x: Math.cos(a) * r, y, z: Math.sin(a) * r, d: 0.66 + ((i * 7 + seed) % 5) * 0.05 }
  })
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    let k = 0.95 + noise(x * 1.6 + seed * 3.1, z * 1.6 + y * 2.1) * 0.3 + noise(x * 4.5 + y * 3, z * 4.5 - seed) * 0.09
    for (const c of cuts) {
      const d = (x * c.x + y * c.y + z * c.z) * k
      if (d > c.d) k *= c.d / d
    }
    p.setXYZ(i, x * k * 0.62, y * k * 0.62, z * k * 0.62)
  }
  m.computeVertexNormals()
  return boxUv(m.toNonIndexed(), 0.9)
}

/** Măng đá cao 1, chân rộng 1: các đốt phình nhẹ như đá vôi nhỏ giọt thật */
export const SPIKE_GEO = (() => {
  const pts = Array.from({ length: 9 }, (_, i) => {
    const t = i / 8
    return new THREE.Vector2(Math.max(0.02, (1 - t) ** 0.8 * (1 + Math.sin(t * 19) * 0.09)), t)
  })
  const g = new THREE.LatheGeometry(pts, 7)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const k = 1 + noise(p.getX(i) * 2.2 + 5, p.getZ(i) * 2.2 + p.getY(i) * 4) * 0.22
    p.setX(i, p.getX(i) * k)
    p.setZ(i, p.getZ(i) * k)
  }
  g.computeVertexNormals()
  return g
})()

/** Nấm cao ~1: thân cong, mũ vòm có viền cụp; mũ và thân tách màu, phiến dưới mũ sáng */
const capProfile = [[0.02, 0.98], [0.22, 0.95], [0.4, 0.84], [0.5, 0.7], [0.47, 0.64], [0.3, 0.68], [0.06, 0.7]].map(([x, y]) => new THREE.Vector2(x, y))
const stemProfile = [[0.13, 0], [0.08, 0.15], [0.065, 0.45], [0.08, 0.72]].map(([x, y]) => new THREE.Vector2(x, y))
const shroom = (cap: string, stem: string, seg = 9) => {
  const c = paint(new THREE.LatheGeometry(capProfile, seg), cap, (_x, y) => 0.55 + (y - 0.6) * 1.2)
  const s = paint(new THREE.LatheGeometry(stemProfile, 6), stem)
  return merge([c, s])
}
export const GLOW_SHROOM = shroom('#79ffc0', '#4a7a66')
export const LAMP_SHROOM = shroom('#ffd98a', '#8a7a58', 14)
/** Nấm nổ: mũ đỏ phồng đốm trắng */
export const BOOM_SHROOM = (() => {
  const body = shroom('#ff5a3c', '#e8d2b0', 12)
  const dots = [[0, 0.3], [1.6, 0.5], [3.1, 0.35], [4.6, 0.55], [2.3, 0.15]].map(([a, d]) =>
    paint(new THREE.SphereGeometry(0.055, 6, 4).scale(1, 0.5, 1).translate(Math.sin(a) * d * 0.8, 0.98 - d * d * 0.75, Math.cos(a) * d * 0.8), '#fff2d8'),
  )
  return merge([body, ...dots])
})()

/** Cọc đá nhọn của cửa chặn (cao 1, đứng từ y = 0) */
export const BAR_GEO = (() => {
  const g = new THREE.CylinderGeometry(0.16, 0.3, 1, 6, 4).translate(0, 0.5, 0)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i)
    const k = y > 0.95 ? 0.3 : 1 + noise(p.getX(i) * 6 + y * 3, p.getZ(i) * 6) * 0.25
    p.setX(i, p.getX(i) * k)
    p.setZ(i, p.getZ(i) * k)
  }
  g.computeVertexNormals()
  return g
})()

const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: string, rz = 0, rx = 0) => paint(new THREE.BoxGeometry(w, h, d).rotateZ(rz).rotateX(rx).translate(x, y, z), c)

/** Rương gỗ nẹp sắt: thân và nắp vòm riêng (nắp xoay quanh bản lề sau, gốc tại bản lề) */
const WOOD = '#8b5e34'
const IRON = '#7c7f86'
export const CHEST_BODY = merge([
  ...[-0.24, 0, 0.24].map((y) => box(1.1, 0.2, 0.7, 0, 0.36 + y * 0.92, 0, y === 0 ? '#7f5530' : WOOD)),
  ...[-0.5, 0, 0.5].map((x) => box(0.09, 0.72, 0.76, x, 0.36, 0, IRON)),
  box(1.2, 0.07, 0.78, 0, 0.7, 0, IRON),
  box(1.2, 0.08, 0.78, 0, 0.04, 0, '#55575c'),
  box(0.2, 0.22, 0.06, 0, 0.62, 0.39, '#d8b14a'),
])
export const CHEST_LID = (() => {
  const vault = (w: number, r: number, x: number, c: string) => paint(new THREE.CylinderGeometry(r, r, w, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(x, 0, 0.35), c)
  const g = merge([vault(1.1, 0.35, 0, WOOD), ...[-0.5, 0, 0.5].map((x) => vault(0.09, 0.385, x, IRON)), box(0.14, 0.12, 0.05, 0, 0.02, 0.74, '#d8b14a')])
  return g
})()
/** Vòng vàng dưới chân quái tinh anh */
export const ELITE_RING = new THREE.RingGeometry(0.62, 0.78, 28).rotateX(-Math.PI / 2)
/** Bệ đá tròn dưới rương / cổng */
export const PEDESTAL = (() => {
  const pts = [[0, 0.22], [1.15, 0.22], [1.25, 0.12], [1.2, 0], [1.4, -0.1]].reverse().map(([x, y]) => new THREE.Vector2(x, y))
  return new THREE.LatheGeometry(pts, 18)
})()
/** Dây xích quanh rương còn khoá (vỡ khi xong tầng) */
export const CHAINS = merge(
  Array.from({ length: 18 }, (_, i) => {
    const s = i < 9 ? 1 : -1
    const t = (i % 9) / 8 - 0.5
    return paint(new THREE.TorusGeometry(0.07, 0.02, 5, 8).scale(1, 1.4, 1).rotateY(i % 2 ? 1.4 : 0).rotateZ(s * 0.9).translate(t * 1.25, 0.5 + s * t * 0.75, 0.46), '#a9b0ba')
  }),
)

/** Cần gạt: đế đá, trục sắt, tay gỗ (tay riêng để xoay) */
export const LEVER_BASE = merge([box(0.5, 0.5, 0.4, 0, 0.25, 0, '#6d7468'), box(0.6, 0.12, 0.5, 0, 0.06, 0, '#565c52'), paint(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 8).rotateZ(Math.PI / 2).translate(0, 0.5, 0), IRON)])
export const LEVER_ARM = merge([paint(new THREE.CylinderGeometry(0.035, 0.045, 0.9, 6).translate(0, 0.45, 0), '#6b4a2a'), paint(new THREE.SphereGeometry(0.09, 8, 6).translate(0, 0.92, 0), '#d8b14a')])
export const KEY_GEO = merge([
  paint(new THREE.TorusGeometry(0.14, 0.04, 8, 16).translate(0, 0.32, 0), '#ffd45a'),
  paint(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 8).translate(0, -0.05, 0), '#ffd45a'),
  box(0.14, 0.05, 0.05, 0.07, -0.2, 0, '#ffd45a'), box(0.1, 0.05, 0.05, 0.05, -0.1, 0, '#ffd45a'),
])
/** Bồn suối: vành đá tự nhiên quanh mặt nước */
export const BASIN = (() => {
  const g = new THREE.TorusGeometry(1.15, 0.28, 7, 20).rotateX(-Math.PI / 2).scale(1, 0.9, 1)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const k = 1 + noise(p.getX(i) * 2.4, p.getZ(i) * 2.4) * 0.14
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * (1 + noise(p.getX(i) * 3, p.getZ(i) * 3 + 9) * 0.5) + 0.12, p.getZ(i) * k)
  }
  g.computeVertexNormals()
  return g
})()
/** Cột sáng (lối ra, cổng xuống tầng): hình nón cụt mở */
export const SHAFT = (() => {
  const g = new THREE.CylinderGeometry(0.75, 1.25, 6, 20, 1, true).translate(0, 3, 0)
  return g
})()
/** Ánh sáng xuyên bụi: sáng ở giữa, tan dần ra mép và lên cao nên không thấy cạnh hình trụ */
export const shaftMaterial = (color: string, power: number) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(color) }, uPower: { value: power } },
    vertexShader: /* glsl */ `varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -mv.xyz; vY = position.y / 6.; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `uniform vec3 uColor; uniform float uPower; varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){
        float d = abs(dot(normalize(vN), normalize(vV)));
        float near = smoothstep(1.5, 4.5, length(vV));
        gl_FragColor = vec4(uColor, pow(d, 2.2) * (1. - vY) * smoothstep(0., .04, vY) * uPower * near);
      }`,
  })
