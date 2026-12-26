import * as THREE from 'three'
import type { Collider } from '../../../shared/engine/colliders'
import { type GeoKit, at, tubeBetween } from '../../../shared/engine/geoKit'
import { rng } from '../../core/rng'
import { dungeonOf } from '../../data/dungeons'
import type { Mouth } from '../../data/dungeons/forest'
import { heightAt } from '../../data/world'
import { noise } from '../../systems/dungeons/floorShape'
import { GLOW_SHROOM, boulderGeometry, merge, paint } from '../dungeons/caveModels'
import { limb } from '../dungeons/rootKit'
import { crag } from '../crag'

/*
 * Hình bốn kiểu cửa hầm ngoài rừng: hang đá, cây cổ thụ rỗng, cổng cọc goblin, khe phủ tơ.
 * Vách đá ghép từ ít tảng lớn có mặt gãy sắc (crag) thay cho đống đá tròn: giống vách thật hơn mà ít tam giác hơn.
 */

export type Key = 'rock' | 'wood' | 'bark' | 'paint' | 'glow' | 'dark'
export type Put = (key: Key, g: THREE.BufferGeometry, c: string | null, local: THREE.Matrix4) => void
/** Đặt khối theo toạ độ cục bộ của cửa */
const putter = (kit: GeoKit<Key>, base: THREE.Matrix4): Put => (key, g, c, local) => void kit.add(key, g, c, base.clone().multiply(local))

export const WOOD = '#b0895f'
const boulder = (seed: number) => boulderGeometry(seed, 2)
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)

const CRAGS = Array.from({ length: 7 }, (_, i) => crag(i + 1))

/** [x, y, z, bán kính x, y, z, góc xoay] */
type Slab = [number, number, number, number, number, number, number]
function wall(put: Put, slabs: Slab[], tints: string[], seed: number) {
  slabs.forEach(([x, y, z, sx, sy, sz, ry], i) => put('rock', CRAGS[(i + seed) % CRAGS.length], tints[i % tints.length], at(x, y, z, 0, ry, 0, sx, sy, sz)))
}
/** Sườn đồi quanh cửa rộng 2×half, vòm cao `top`: hai vách xếp bậc, đá bắc ngang, lưng đồi thoải về sau */
function cliffs(put: Put, half: number, tints: string[], seed: number, top = 4.1) {
  const slabs: Slab[] = []
  for (const s of [-1, 1] as const) {
    slabs.push(
      [s * (half + 1.25), 0.9, -0.5, 1.55, 2.5, 1.6, s * 0.5 + seed],
      [s * (half + 1.35), 3.2, -1.3, 1.7, 1.9, 1.8, s * 1.9 + seed],
      [s * (half + 3.3), 0.8, -1.9, 2.1, 2.3, 2.1, s * 2.7],
      [s * (half + 3.0), 2.9, -3.4, 2.3, 2.1, 2.4, s * 0.9],
      [s * (half + 5.2), 0.2, -3.9, 2.4, 1.6, 2.4, s * 1.4],
      [s * (half + 2.6), 1.5, -7.0, 3.2, 3.0, 3.2, s * 2.2],
    )
  }
  slabs.push([0, top + 0.75, -1.35, half + 1.5, 1.25, 1.7, 0.3 + seed], [-0.8, top + 1.7, -3.4, half + 1.9, 1.7, 2.3, 1.2], [0.6, 3.0, -8.2, 4.2, 3.6, 3.3, 2.1])
  wall(put, slabs, tints, seed)
  // đá vụn lăn quanh chân vách
  const r = rng(seed)
  for (let i = 0; i < 14; i++) {
    const s = i % 2 ? 1 : -1
    const k = 0.14 + r() * r() * 0.55
    put('rock', CRAGS[i % 7], tints[i % tints.length], at(s * (half + 0.3 + r() * 3.6), k * 0.25, 0.9 + r() * 1.9, r(), r() * 6, r(), k, k * 0.75, k))
  }
  put('dark', new THREE.CylinderGeometry(half * 1.15, half * 0.7, 5, 14, 1, true).rotateX(Math.PI / 2).scale(-1, 1, 1), '#ffffff', at(0, 1.75, -3.1, 0, 0, 0, 1, 1.35, 1))
  put('dark', new THREE.CircleGeometry(half * 0.95, 14), '#ffffff', at(0, 1.7, -5.4, 0, 0, 0, 1, 1.35, 1))
}

/** Miệng hang: vách đá phủ rêu, rễ cây thõng qua cửa, nấm sáng hai bên, biển gỗ */
function caveMouthParts(kit: GeoKit<Key>, m: Mouth, solids: Collider[]) {
  const put = putter(kit, at(m.x, heightAt(m.x, m.z), m.z, 0, m.facing, 0))
  cliffs(put, 1.8, ['#b9b6a8', '#a5a496', '#c4c1b3'], 3)
  cliffSolids(m, 1.8, solids)
  const r = rng(77)
  // rễ thõng từ mép vòm
  for (let i = 0; i < 9; i++) {
    const x = -1.7 + i * 0.42 + r() * 0.15
    const len = 0.6 + r() * 1.1 + Math.abs(x) * 0.5
    put('bark', limb([[x, 4.5, -0.6], [x + 0.1, 4.2, 0.15], [x + r() * 0.3, 4.1 - len * 0.5, 0.3], [x + r() * 0.4 - 0.1, 4.0 - len, 0.2]], 0.09, 0.015, 7, 5), '#a59683', at(0, 0, 0))
  }
  // nấm sáng hai bên cửa: dấu hiệu nhìn thấy từ 40 m
  for (let i = 0; i < 13; i++) {
    const s = i % 2 ? 1 : -1
    const k = 0.3 + r() * 0.6
    put('glow', GLOW_SHROOM, null, at(s * (1.5 + r() * 1.5), -0.05, 1.0 + r() * 1.2 - (i > 8 ? 2.6 : 0), 0, r() * 6, (r() - 0.5) * 0.3, k, k * 1.2, k))
  }
  // biển gỗ chỉ đường: cọc, hai ván đầu nhọn, vạch sơn cùng màu cọc dẫn đường
  put('wood', new THREE.CylinderGeometry(0.075, 0.09, 1.9, 7), WOOD, at(3.5, 0.85, 2.3, 0.03, 0, 0.04))
  put('wood', box(1.45, 0.3, 0.06), '#c79f73', at(3.45, 1.55, 2.39, 0, 0, 0.05))
  put('wood', box(1.15, 0.24, 0.06), '#b48d63', at(3.6, 1.2, 2.39, 0, 0, -0.06))
  put('paint', box(1.1, 0.06, 0.02), '#4a86c4', at(3.45, 1.55, 2.43, 0, 0, 0.05))
}

/** Cây cổ thụ rỗng ruột: thân phình, rễ nổi, hốc tối ở gốc; cửa bị rễ và ván bịt khi hầm chưa mở */
function hollowTreeParts(kit: GeoKit<Key>, m: Mouth, solids: Collider[]) {
  const y = heightAt(m.x, m.z)
  const base = at(m.x, y, m.z, 0, m.facing, 0)
  const put = putter(kit, base)
  const trunk = new THREE.CylinderGeometry(1.35, 2.7, 9.5, 28, 14).translate(0, 4.2, -2.4)
  const p = trunk.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getX(i), p.getZ(i) + 2.4)
    // sống vỏ chạy dọc thân
    // chân thân loe mạnh thành bạnh vè
    const low = Math.max(0, 1 - p.getY(i) / 3.2) ** 2
    const k = 1 + Math.sin(a * 9 + p.getY(i) * 0.3) * (0.06 + low * 0.14) + noise(a * 3, p.getY(i) * 0.7) * 0.14 + low * 0.18
    p.setX(i, p.getX(i) * k)
    p.setZ(i, (p.getZ(i) + 2.4) * k - 2.4)
  }
  trunk.computeVertexNormals()
  put('bark', trunk, '#cfc4b6', at(0, 0, 0))
  const r = rng(91)
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.35
    if (Math.cos(a) > 0.85) continue
    const e = 4 + r() * 1.6
    put('bark', limb([[Math.sin(a) * 1.9, 2.3, -2.4 + Math.cos(a) * 1.9], [Math.sin(a) * 2.7, 0.9, -2.4 + Math.cos(a) * 2.7], [Math.sin(a + 0.12) * e, 0.12, -2.4 + Math.cos(a + 0.12) * e], [Math.sin(a + 0.3) * (e + 1.6), -0.35, -2.4 + Math.cos(a + 0.3) * (e + 1.6)]], 0.62, 0.12, 9, 8), '#c4b8a8', at(0, 0, 0))
  }
  for (let i = 0; i < 6; i++) {
    const a = r() * 6.28
    const h = 5.6 + r() * 2.6
    put('bark', limb([[Math.sin(a) * 0.9, h, -2.4 + Math.cos(a) * 0.9], [Math.sin(a) * 2.6, h + 0.9, -2.4 + Math.cos(a) * 2.6], [Math.sin(a + 0.3) * (4 + r() * 2), h + 2.6 + r() * 2, -2.4 + Math.cos(a + 0.3) * (4 + r() * 2)]], 0.42, 0.07, 8, 7), '#c4b8a8', at(0, 0, 0))
  }
  // hốc tối + mép hốc
  put('dark', new THREE.CircleGeometry(1.15, 18), '#ffffff', at(0, 1.35, 0.98, -0.1, 0, 0, 1, 1.35, 1))
  put('bark', new THREE.TorusGeometry(1.2, 0.26, 8, 22), '#d8ccbb', at(0, 1.35, 0.94, -0.1, 0, 0, 1, 1.35, 1))
  if (!dungeonOf(m.dungeon).open) for (const [i, z] of [-0.5, 0.15, 0.75].entries()) put('wood', box(2.9, 0.32, 0.1), '#b8946c', at(0, 0.75 + i * 0.62, 1.2, 0, 0, z * 0.35))
  for (let i = 0; i < 7; i++) put('glow', GLOW_SHROOM, null, at((i % 2 ? 1 : -1) * (1.5 + r() * 0.9), 0.1, 0.7 + r() * 0.6, 0, r() * 6, 0, 0.5 + r() * 0.4))
  solids.push({ kind: 'circle', x: m.x - Math.sin(m.facing) * 2.4, z: m.z - Math.cos(m.facing) * 2.4, r: 3 })
}

/** Va chạm chung của hai kiểu cửa trên */
function cliffSolids(m: Mouth, half: number, solids: Collider[]) {
  const c = Math.cos(m.facing)
  const n = Math.sin(m.facing)
  for (const [x, z, r] of [[-half - 1.4, -0.9, 1.7], [half + 1.4, -0.9, 1.7], [-half - 3.4, -2.6, 2.1], [half + 3.4, -2.6, 2.1], [0, -6.6, 4.8]]) solids.push({ kind: 'circle', x: m.x + x * c + z * n, z: m.z - x * n + z * c, r })
}
const STAKE = (h: number) => merge([new THREE.CylinderGeometry(0.17, 0.2, h, 8).translate(0, h / 2, 0), new THREE.ConeGeometry(0.17, 0.5, 8).translate(0, h + 0.25, 0)].map((g) => paint(g, '#ffffff')))

/** Cổng cọc nhọn chẹn giữa hai vách đá, chòi canh bỏ trống bên phải */
function goblinGateParts(kit: GeoKit<Key>, m: Mouth, solids: Collider[]) {
  const base = at(m.x, heightAt(m.x, m.z), m.z, 0, m.facing, 0)
  const put = putter(kit, base)
  cliffs(put, 2.2, ['#b8b2a5', '#a69f92', '#c2bcae'], 131)
  cliffSolids(m, 2.2, solids)
  const r = rng(17)
  const wood = () => ['#a5825e', '#b8946c', '#8f6e4e'][Math.floor(r() * 3)]
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) put('wood', STAKE(3 + r() * 0.8), wood(), at(s * (1.75 + i * 0.4), -0.2, 0.15 + i * 0.12, (r() - 0.5) * 0.1, r(), -s * 0.03 * i))
    // sọ thú trên trụ cổng
    put('paint', boulder(3), '#e4dac0', at(s * 1.75, 3.75, 0.2, 0.3, 0, 0, 0.27, 0.27, 0.32))
    put('paint', limb([[s * 0.1, 0, 0], [s * 0.42, 0.22, 0], [s * 0.4, 0.6, 0.05]], 0.07, 0.012, 7, 6), '#d8cba4', at(s * 1.75, 3.85, 0.2))
  }
  put('wood', box(4.1, 0.26, 0.26), '#8f6e4e', at(0, 3.25, 0.2, 0, 0, 0.02))
  put('paint', box(1.3, 0.75, 0.05), '#9a4030', at(0, 2.85, 0.36, 0.05))
  // chòi canh: bốn chân choãi, sàn, lan can, mái lệch
  const tx = 4.6
  const tz = 2.1
  for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) put('wood', tubeBetween({ x: tx + x * 1.3, y: -0.2, z: tz + z * 1.3 }, { x: tx + x, y: 5.4, z: tz + z }, 0.11, 7), wood(), at(0, 0, 0))
  put('wood', box(2.2, 0.12, 2.2), '#b8946c', at(tx, 3.5, tz))
  for (const [x, z, ry] of [[0, 1, 0], [0, -1, 0], [1, 0, Math.PI / 2], [-1, 0, Math.PI / 2]]) for (const y of [3.95, 4.3]) put('wood', box(2.1, 0.09, 0.07), wood(), at(tx + x, y, tz + z, 0, ry, (r() - 0.5) * 0.06))
  for (const s of [-1, 1]) put('wood', box(1.5, 0.08, 2.7), '#c09c72', at(tx + s * 0.62, 5.6, tz, 0, 0, -s * 0.5))
  put('paint', new THREE.ConeGeometry(0.2, 0.55, 9), '#c9a24a', at(tx + 0.3, 3.85, tz - 0.4, 1.4, 0.6))
  for (let i = 0; i < 8; i++) put('wood', box(0.6, 0.06, 0.08), wood(), at(tx, 0.4 + i * 0.4, tz + 1.12 - i * 0.03))
  for (const s of [-1, 1]) put('wood', box(0.07, 3.6, 0.07), WOOD, at(tx + s * 0.28, 1.7, tz + 1.1, -0.06))
  // phế liệu vứt cạnh đường
  put('wood', new THREE.TorusGeometry(0.5, 0.07, 7, 18), '#a07c58', at(-3.6, 0.45, 1.6, 0.3, 0.5))
  put('wood', box(0.8, 0.7, 0.8), '#b8946c', at(-4.6, 0.35, 1.9, 0, 0.4))
  const c = Math.cos(m.facing)
  const n = Math.sin(m.facing)
  for (const [x, z, rr] of [[tx, tz, 1.4], [-4.2, 1.8, 0.9]]) solids.push({ kind: 'circle', x: m.x + x * c + z * n, z: m.z - x * n + z * c, r: rr })
}

/** Khe đá phủ tơ trắng, còn đóng: màn tơ căng ngang và các búi kén */
function silkCleftParts(kit: GeoKit<Key>, m: Mouth, solids: Collider[]) {
  const base = at(m.x, heightAt(m.x, m.z), m.z, 0, m.facing, 0)
  const put = putter(kit, base)
  cliffs(put, 1.7, ['#b3b0bf', '#a19eae', '#c0bdca'], 207)
  cliffSolids(m, 1.7, solids)
  const r = rng(29)
  const silk = '#eeedf6'
  // tơ toả từ giữa khe + các vòng nối
  const hub = { x: 0.1, y: 2.1, z: 0.35 }
  const ends = Array.from({ length: 13 }, (_, i) => {
    const a = (i / 13) * Math.PI * 2 + 0.1
    return { x: Math.cos(a) * 2.5, y: Math.max(0.05, 2.1 + Math.sin(a) * 2.6), z: 0.35 + Math.cos(a * 3) * 0.3 }
  })
  const on = (i: number, k: number) => ({ x: hub.x + (ends[i % 13].x - hub.x) * k, y: hub.y + (ends[i % 13].y - hub.y) * k, z: hub.z + (ends[i % 13].z - hub.z) * k })
  ends.forEach((b, i) => {
    put('paint', tubeBetween(hub, b, 0.03, 4), silk, at(0, 0, 0))
    for (const k of [0.22, 0.4, 0.58, 0.78]) put('paint', tubeBetween(on(i, k), on(i + 1, k), 0.018, 4), silk, at(0, 0, 0))
  })
  // màng tơ dày bịt khe
  put('paint', new THREE.CircleGeometry(2.1, 20), '#cfcddc', at(0, 1.9, -0.25, 0, 0, 0, 1, 1.35, 1))
  for (let i = 0; i < 9; i++) {
    const s = i % 2 ? 1 : -1
    put('paint', boulder(i), silk, at(s * (1.7 + r() * 2.4), 0.3 + r() * 3.4, 0.4 + r() * 0.5, 0, r() * 6, 0, 0.35 + r() * 0.3, 0.6 + r() * 0.4, 0.35))
  }
  solids.push({ kind: 'circle', x: m.x - Math.sin(m.facing) * 1.4, z: m.z - Math.cos(m.facing) * 1.4, r: 1.6 })
}

export const MOUTHS: Record<Mouth['kind'], (kit: GeoKit<Key>, m: Mouth, solids: Collider[]) => void> = { cave: caveMouthParts, tree: hollowTreeParts, camp: goblinGateParts, silk: silkCleftParts }

/** Rêu và cỏ non phủ mặt đá ngửa lên trời */
export function mossTop(g: THREE.BufferGeometry) {
  const n = g.getAttribute('normal')
  const p = g.getAttribute('position')
  const c = g.getAttribute('color')
  for (let i = 0; i < n.count; i++) {
    const k = Math.min(1, Math.max(0, (n.getY(i) - 0.15) * 2 + noise(p.getX(i) * 0.9, p.getZ(i) * 0.9 + p.getY(i) * 0.6) * 1.1)) * 0.85
    c.setXYZ(i, c.getX(i) * (1 - k * 0.62), c.getY(i) * (1 - k * 0.38), c.getZ(i) * (1 - k * 0.78))
  }
  return g
}
