import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { MONSTERS, type MonsterShape } from '../data/monsters'

/*
 * Mô hình quái dựng từ khối cơ bản, gộp thành MỘT geometry màu đỉnh cho mỗi loại quái (1 mesh = 2 draw call).
 * Cao khoảng 1 m ở size = 1; component nhân với `size`.
 */

type Part = { g: THREE.BufferGeometry; color: string }

function colored(g: THREE.BufferGeometry, color: string) {
  const geo = g.index ? g.toNonIndexed() : g
  const c = new THREE.Color(color)
  const n = geo.attributes.position.count
  const arr = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r
    arr[i * 3 + 1] = c.g
    arr[i * 3 + 2] = c.b
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3))
  if (geo.attributes.uv) geo.deleteAttribute('uv')
  return geo
}

const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
  g.rotateX(rx).rotateY(ry).rotateZ(rz)
  return g.translate(x, y, z)
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => at(new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz)
const ball = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 12, 9).scale(sx, sy, sz).translate(x, y, z)
const cyl = (r0: number, r1: number, h: number, x: number, y: number, z: number, rx = 0, rz = 0, seg = 8) => at(new THREE.CylinderGeometry(r0, r1, h, seg), x, y, z, rx, 0, rz)
const cone = (r: number, h: number, x: number, y: number, z: number, rx = 0, rz = 0) => at(new THREE.ConeGeometry(r, h, 8), x, y, z, rx, 0, rz)

const darker = (hex: string, k: number) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString()
const EYE = '#f5f2e8'
const PUPIL = '#1d1a18'

function eyes(y: number, z: number, gap: number, r = 0.07): Part[] {
  return [
    { g: ball(r, -gap, y, z), color: EYE },
    { g: ball(r, gap, y, z), color: EYE },
    { g: ball(r * 0.55, -gap, y, z + r * 0.6), color: PUPIL },
    { g: ball(r * 0.55, gap, y, z + r * 0.6), color: PUPIL },
  ]
}

const SHAPES: Record<MonsterShape, (c: string, id: string) => Part[]> = {
  slime: (c, id) => [
    { g: ball(0.5, 0, 0.36, 0, 1, 0.72, 1), color: c },
    { g: ball(0.3, 0.12, 0.55, 0.1, 1, 0.6, 1), color: darker(c, 1.25) },
    ...eyes(0.45, 0.4, 0.15, 0.08),
    ...(id === 'slime-king' ? [{ g: cyl(0.22, 0.26, 0.18, 0, 0.78, 0, 0, 0, 6), color: '#e8c04a' }] : []),
    ...(id === 'poison-frog' ? [{ g: ball(0.14, -0.2, 0.62, 0.22), color: EYE }, { g: ball(0.14, 0.2, 0.62, 0.22), color: EYE }] : []),
  ],
  beast: (c, id) => [
    { g: box(0.45, 0.4, 0.85, 0, 0.45, 0), color: c },
    { g: box(0.36, 0.34, 0.36, 0, 0.62, 0.5), color: c },
    { g: box(0.18, 0.12, 0.18, 0, 0.56, 0.72), color: darker(c, 0.8) },
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ g: box(0.11, 0.3, 0.11, sx * 0.15, 0.15, sz * 0.3), color: darker(c, 0.75) }))),
    { g: box(0.08, 0.2, 0.06, -0.11, 0.85, 0.48), color: darker(c, 0.85) },
    { g: box(0.08, 0.2, 0.06, 0.11, 0.85, 0.48), color: darker(c, 0.85) },
    { g: box(0.1, 0.1, 0.35, 0, 0.55, -0.55, -0.6), color: darker(c, 0.9) },
    ...(id === 'horn-rabbit' ? [{ g: cone(0.05, 0.3, 0, 0.86, 0.62, 0.5), color: '#efe6cf' }] : []),
    ...(id === 'fire-salamander' ? [{ g: box(0.08, 0.14, 0.7, 0, 0.72, 0, 0), color: '#ffb02e' }] : []),
    ...eyes(0.68, 0.68, 0.1, 0.05),
  ],
  humanoid: (c, id) => [
    { g: cyl(0.2, 0.26, 0.55, 0, 0.62, 0), color: c },
    { g: ball(0.22, 0, 1.08, 0), color: id === 'bone-miner' ? '#efe8d6' : darker(c, 1.15) },
    { g: box(0.11, 0.42, 0.11, -0.3, 0.68, 0, 0, 0, 0.2), color: darker(c, 0.9) },
    { g: box(0.11, 0.42, 0.11, 0.3, 0.68, 0, 0, 0, -0.2), color: darker(c, 0.9) },
    { g: box(0.13, 0.36, 0.13, -0.1, 0.18, 0), color: darker(c, 0.7) },
    { g: box(0.13, 0.36, 0.13, 0.1, 0.18, 0), color: darker(c, 0.7) },
    { g: box(0.05, 0.6, 0.05, 0.36, 0.7, 0.2, 0.9), color: '#8a8a90' },
    ...(id.startsWith('goblin') ? [{ g: cone(0.06, 0.24, -0.25, 1.1, 0, 0, 1.4), color: darker(c, 1.1) }, { g: cone(0.06, 0.24, 0.25, 1.1, 0, 0, -1.4), color: darker(c, 1.1) }] : []),
    ...(id === 'horned-demon' ? [{ g: cone(0.06, 0.3, -0.12, 1.32, 0, 0, 0.3), color: '#2a1a1a' }, { g: cone(0.06, 0.3, 0.12, 1.32, 0, 0, -0.3), color: '#2a1a1a' }] : []),
    ...(id === 'hollow-knight' ? [{ g: box(0.5, 0.1, 0.5, 0, 1.22, 0), color: '#3d454d' }] : []),
    ...eyes(1.1, 0.18, 0.08, 0.05),
  ],
  flyer: (c) => [
    { g: ball(0.25, 0, 0.9, 0), color: c },
    { g: box(0.6, 0.04, 0.35, -0.38, 0.95, 0, 0, 0, 0.3), color: darker(c, 0.7) },
    { g: box(0.6, 0.04, 0.35, 0.38, 0.95, 0, 0, 0, -0.3), color: darker(c, 0.7) },
    { g: cone(0.06, 0.15, -0.1, 1.15, 0), color: c },
    { g: cone(0.06, 0.15, 0.1, 1.15, 0), color: c },
    ...eyes(0.95, 0.2, 0.08, 0.05),
  ],
  golem: (c, id) => [
    { g: box(0.75, 0.7, 0.5, 0, 0.85, 0), color: c },
    { g: box(0.38, 0.32, 0.36, 0, 1.38, 0.02), color: darker(c, 1.1) },
    { g: box(0.26, 0.7, 0.26, -0.55, 0.7, 0), color: darker(c, 0.85) },
    { g: box(0.26, 0.7, 0.26, 0.55, 0.7, 0), color: darker(c, 0.85) },
    { g: box(0.25, 0.5, 0.28, -0.2, 0.25, 0), color: darker(c, 0.75) },
    { g: box(0.25, 0.5, 0.28, 0.2, 0.25, 0), color: darker(c, 0.75) },
    { g: box(0.2, 0.2, 0.06, 0, 0.9, 0.26), color: id === 'lava-warden' ? '#ff7a1e' : '#7fd8ff' },
    { g: box(0.25, 0.05, 0.04, 0, 1.4, 0.2), color: id === 'lava-warden' ? '#ff9a2e' : '#9fe6ff' },
  ],
  dragon: (c) => [
    { g: ball(0.5, 0, 0.75, 0, 0.9, 0.8, 1.5), color: c },
    { g: cyl(0.14, 0.2, 0.6, 0, 1.05, 0.65, 0.8), color: c },
    { g: box(0.3, 0.26, 0.5, 0, 1.3, 0.95), color: darker(c, 1.2) },
    { g: box(1.1, 0.04, 0.6, -0.8, 1.1, 0, 0, 0, 0.35), color: '#6a1e2a' },
    { g: box(1.1, 0.04, 0.6, 0.8, 1.1, 0, 0, 0, -0.35), color: '#6a1e2a' },
    { g: cone(0.15, 1, 0, 0.6, -0.95, -1.4), color: c },
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ g: box(0.16, 0.4, 0.16, sx * 0.3, 0.2, sz * 0.35), color: darker(c, 0.8) }))),
    { g: cone(0.05, 0.22, -0.1, 1.5, 0.9), color: '#d8c8a0' },
    { g: cone(0.05, 0.22, 0.1, 1.5, 0.9), color: '#d8c8a0' },
    { g: box(0.22, 0.05, 0.05, 0, 1.36, 1.2), color: '#ff7a1e' },
  ],
  spider: (c) => [
    { g: ball(0.32, 0, 0.4, -0.2, 1, 0.8, 1.2), color: c },
    { g: ball(0.2, 0, 0.36, 0.25), color: darker(c, 1.2) },
    ...[-1, 1].flatMap((sx) => [0, 1, 2, 3].map((k) => ({ g: box(0.5, 0.05, 0.05, sx * 0.4, 0.3, 0.15 - k * 0.15, 0, (k - 1.5) * 0.25 * sx, sx * 0.45), color: darker(c, 0.7) }))),
    { g: ball(0.05, -0.07, 0.45, 0.42), color: '#d8322a' },
    { g: ball(0.05, 0.07, 0.45, 0.42), color: '#d8322a' },
  ],
  ghost: (c, id) => [
    { g: cone(0.42, 1.0, 0, 0.6, 0, Math.PI), color: c },
    { g: ball(0.3, 0, 1.15, 0), color: darker(c, 1.1) },
    { g: box(0.08, 0.35, 0.08, -0.38, 0.85, 0.05, 0, 0, 0.8), color: c },
    { g: box(0.08, 0.35, 0.08, 0.38, 0.85, 0.05, 0, 0, -0.8), color: c },
    ...(id === 'swamp-witch' ? [{ g: cone(0.3, 0.5, 0, 1.55, 0), color: '#2a3a24' }, { g: cyl(0.42, 0.42, 0.03, 0, 1.33, 0, 0, 0, 12), color: '#2a3a24' }] : []),
    { g: ball(0.06, -0.1, 1.17, 0.26), color: '#202830' },
    { g: ball(0.06, 0.1, 1.17, 0.26), color: '#202830' },
  ],
}

const cache = new Map<string, THREE.BufferGeometry>()
export function monsterGeometry(id: string) {
  let g = cache.get(id)
  if (!g) {
    const m = MONSTERS[id]
    const parts = SHAPES[m.shape](m.color, id).map((p) => colored(p.g, p.color))
    g = mergeGeometries(parts)!
    for (const p of parts) p.dispose()
    cache.set(id, g)
  }
  return g
}

export const MONSTER_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 })
