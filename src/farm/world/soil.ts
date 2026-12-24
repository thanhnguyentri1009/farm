import { createNoise2D } from 'simplex-noise'
import * as THREE from 'three'
import { SEED, TILE_SIZE } from '../../shared/engine/config'
import { smoothstep } from './terrain'
import { mulberry32 } from '../../shared/engine/random'

/**
 * Hình dáng một ô đất trồng: mô đất tơi cao ~16cm, viền hơi méo như đắp bằng tay,
 * mặt trên hơi vồng, có 2 rãnh nông chia 3 hàng gieo hạt, bề mặt lổn nhổn hạt đất.
 * Dùng chung cho mô hình đất, cục đất vụn và vị trí đặt cây.
 */
export const SOIL_HALF = TILE_SIZE * 0.45 // nửa cạnh mô đất
export const SOIL_HEIGHT = 0.16
export const SOIL_VARIANTS = 3
/** Ba hàng gieo hạt (toạ độ z trong ô) */
export const SOIL_ROWS = [-0.27, 0, 0.27]
const GROOVES = [-0.135, 0.135]

const noise = createNoise2D(mulberry32(SEED + 300))

export function soilShape(x: number, z: number, variant = 0) {
  const o = variant * 17.3
  // khoảng cách "vuông bo tròn" tới tâm (1 = mép mô đất), viền méo theo góc
  const n = 4
  const ang = Math.atan2(z, x)
  let r = Math.pow(Math.pow(Math.abs(x) / SOIL_HALF, n) + Math.pow(Math.abs(z) / SOIL_HALF, n), 1 / n)
  r += noise(Math.cos(ang) * 1.4 + o, Math.sin(ang) * 1.4) * 0.045
  const body = 1 - smoothstep(0.68, 1.05, r) // thân mô đất, thành thoải cong
  const top = 1 - smoothstep(0.5, 0.82, r) // mặt trên
  let groove = 0
  for (const g of GROOVES) groove += Math.exp(-(((z - g) / 0.045) ** 2))
  groove *= top
  const crumbs = noise(x * 11 + o, z * 11) * 0.009 + noise(x * 27, z * 27 + o) * 0.005 + noise(x * 60 + o, z * 60) * 0.0025
  const h = -0.04 + body * (SOIL_HEIGHT + 0.04) + (1 - r * r) * 0.025 * top - groove * 0.035 + crumbs * body
  return { h, body, top, groove }
}

/** Màu nhân thêm lên texture đất: mặt trên tơi khô, thành và rãnh ẩm sẫm */
const TOP = new THREE.Color('#f0cdb0')
const SIDE = new THREE.Color('#a07a62')
const GROOVE = new THREE.Color('#7a5946')

export function soilGeometry(variant: number) {
  const size = SOIL_HALF * 2 * 1.22
  const seg = 36 // vân hạt đất nhỏ đã có normal map lo, lưới thưa hơn cho nhẹ
  const g = new THREE.PlaneGeometry(size, size, seg, seg)
  g.rotateX(-Math.PI / 2)
  const pos = g.attributes.position
  const uv = g.attributes.uv
  const col = new Float32Array(pos.count * 3)
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const s = soilShape(x, z, variant)
    pos.setY(i, s.h)
    // UV kéo giãn theo độ dốc để texture không bị kéo dài trên thành mô đất
    uv.setXY(i, x / TILE_SIZE + 0.5 + variant * 0.31, z / TILE_SIZE + 0.5 + s.h * 0.8)
    c.copy(SIDE).lerp(TOP, s.top).lerp(GROOVE, Math.min(1, s.groove) * 0.75)
    c.multiplyScalar(0.92 + noise(x * 3 + 50, z * 3) * 0.08)
    col.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}

/** Cục đất vụn méo mó */
export function clodGeometry() {
  const n2 = createNoise2D(mulberry32(SEED + 301))
  const g = new THREE.IcosahedronGeometry(1, 0)
  const pos = g.attributes.position
  const p = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i)
    const k = 1 + n2(p.x * 1.6 + p.y, p.z * 1.6 - p.y) * 0.35
    pos.setXYZ(i, p.x * k, p.y * k * 0.7, p.z * k)
  }
  g.computeVertexNormals()
  return g
}
