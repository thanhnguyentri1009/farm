import * as THREE from 'three'
import type { Collider } from '../../../shared/engine/colliders'
import { type GeoKit, at, tubeBetween } from '../../../shared/engine/geoKit'
import { trailDist, type DungeonForest } from '../../data/dungeons/forest'
import { heightAt } from '../../data/world'
import { boulderGeometry, CHEST_BODY, CHEST_LID } from '../dungeons/caveModels'
import { type Key, WOOD, box } from './mouthParts'

/** Trại nghỉ giữa rừng (lều, bếp lửa, sạp hàng, kho) và cọc sơn dẫn đường */

/** Vải lều chữ A căng trên cọc: võng giữa, nhăn toả từ chỗ buộc dây, gấu lượn; đường may, vết ố và mảnh vá nằm ở màu đỉnh */
function tentCloth(len: number, half: number, h: number) {
  const g = new THREE.PlaneGeometry(len, 2, 38, 36)
  const p = g.getAttribute('position')
  const col = new Float32Array(p.count * 3)
  const base = new THREE.Color('#a8946c')
  const seam = new THREE.Color('#62523a')
  const damp = new THREE.Color('#54462f')
  const patch = new THREE.Color('#7d5a3e')
  const c = new THREE.Color()
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const u = p.getY(i) // -1..1: chân này → nóc → chân kia
    const a = Math.abs(u)
    const e = Math.abs(x) / (len / 2)
    const side = Math.sign(u) || 1
    const sag = Math.sin(a * Math.PI) * 0.13 + (1 - e * e) * 0.12
    // nếp nhăn chéo từ góc buộc dây lên nóc, mờ dần về giữa tấm
    const fold = Math.sin((x * 1.3 + side * a * 1.1) * 9) * 0.022 * a * (0.35 + e * 0.65) + Math.sin(x * 23 + a * 5) * 0.007 * a
    const hem = a > 0.93 ? Math.abs(Math.sin(x * 3.3)) * 0.07 : 0
    p.setXYZ(i, x, h * (1 - a) - sag * (1 - a * 0.8) + fold * 0.7 + hem, u * half * (1 - Math.sin(a * Math.PI) * 0.06) + side * fold)
    const mottled = 0.5 + 0.5 * Math.sin(x * 4.1 + u * 7.3) * Math.sin(x * 1.7 - u * 3.9)
    c.copy(base).multiplyScalar(0.9 + mottled * 0.13 - Math.max(0, -fold) * 5)
    if (Math.abs(((x / len) * 4 + 8.5) % 1 - 0.5) > 0.45 || Math.abs(a - 0.52) < 0.028) c.lerp(seam, 0.8)
    c.lerp(damp, Math.min(1, Math.max(0, (a - 0.72) / 0.28)) ** 1.5 * (0.45 + mottled * 0.35))
    if (Math.abs(x - 0.75) < 0.26 && Math.abs(u - 0.7) < 0.1) c.lerp(patch, 0.7)
    if (Math.abs(x + 0.5) < 0.2 && Math.abs(u + 0.36) < 0.08) c.lerp(patch, 0.55)
    c.toArray(col, i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}

export function campParts(kit: GeoKit<Key>, f: DungeonForest, solids: Collider[]) {
  const c = f.camp
  const put = (key: Key, g: THREE.BufferGeometry, color: string | null, x: number, z: number, y = 0, rx = 0, ry = 0, rz = 0, s = 1) => kit.add(key, g, color, at(c.x + x, heightAt(c.x + x, c.z + z) + y, c.z + z, rx, ry, rz, s, s, s))
  /** Cụm có gốc riêng: chi tiết đặt theo toạ độ của cụm */
  const group = (x: number, z: number, ry: number) => {
    const base = at(c.x + x, heightAt(c.x + x, c.z + z), c.z + z, 0, ry, 0)
    return (key: Key, g: THREE.BufferGeometry, color: string | null, m: THREE.Matrix4) => kit.add(key, g, color, base.clone().multiply(m))
  }

  // lều chữ A quay cửa ra bếp lửa: vải võng, chạc cột chéo hai đầu, dây chằng, chăn nệm bên trong
  const t = group(-5.0, 2.5, Math.PI / 2 - 1.05)
  t('paint', tentCloth(3.8, 1.55, 2.3), null, at(0, 0, 0))
  t('paint', new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-1.5, 0), new THREE.Vector2(1.5, 0), new THREE.Vector2(0, 2.15)])), '#a8946c', at(-1.75, 0, 0, 0, Math.PI / 2, 0))
  t('wood', new THREE.CylinderGeometry(0.05, 0.05, 4.4, 7).rotateZ(Math.PI / 2), WOOD, at(0, 2.27, 0))
  for (const x of [-1.95, 1.95])
    for (const s of [-1, 1]) {
      t('wood', tubeBetween({ x, y: -0.1, z: s * 1.5 }, { x, y: 2.55, z: -s * 0.2 }, 0.045, 6), WOOD, at(0, 0, 0))
      t('paint', tubeBetween({ x: x * 0.95, y: 0.95, z: s * 0.95 }, { x: x * 1.15, y: 0, z: s * 2.3 }, 0.012, 4), '#d8ccb0', at(0, 0, 0))
      t('wood', new THREE.CylinderGeometry(0.03, 0.02, 0.3, 5), WOOD, at(x * 1.15, 0.08, s * 2.3, s * 0.5))
    }
  // hai vạt cửa vén sang hai bên, buộc bằng dây; dây thừng chạy dọc gấu lều
  for (const s of [-1, 1]) {
    t('paint', new THREE.LatheGeometry([[0.03, 0], [0.13, 0.12], [0.09, 0.62], [0.12, 0.95], [0.05, 1.5]].map(([a, b]) => new THREE.Vector2(a, b)), 9), '#b39d73', at(1.8, 0.02, s * 1.32, -s * 0.52))
    t('paint', new THREE.TorusGeometry(0.1, 0.02, 5, 10).rotateX(Math.PI / 2), '#7d6844', at(1.8, 0.62, s * 1.0, -s * 0.52))
    t('paint', tubeBetween({ x: -1.9, y: 0.05, z: s * 1.56 }, { x: 1.9, y: 0.05, z: s * 1.56 }, 0.018, 4), '#a08a60', at(0, 0, 0))
  }
  t('paint', box(2.4, 0.14, 0.85), '#7a5a44', at(-0.2, 0.09, 0.35))
  t('paint', box(1.5, 0.08, 0.9), '#8a3d34', at(0.25, 0.18, 0.35, 0, 0.04))
  t('paint', new THREE.CylinderGeometry(0.14, 0.14, 0.75, 9).rotateX(Math.PI / 2), '#d8cbae', at(-1.15, 0.24, 0.35))

  // bếp lửa: vòng đá, củi chụm, kiềng ba chân treo nồi
  for (let i = 0; i < 11; i++) put('rock', boulderGeometry(i % 5, 1), i % 2 ? '#cfcabd' : '#b5b0a4', Math.sin(i * 0.571) * 0.82, Math.cos(i * 0.571) * 0.82, 0.05, i, i * 2, 0, 0.3)
  for (let i = 0; i < 6; i++) put('wood', new THREE.CylinderGeometry(0.06, 0.08, 1.05, 6).rotateZ(1.2), '#4a382a', Math.cos(i * 1.047) * 0.22, -Math.sin(i * 1.047) * 0.22, 0.2, 0, i * 1.047)
  const fire = group(0, 0, 0.4)
  for (let i = 0; i < 3; i++) fire('wood', tubeBetween({ x: Math.cos(i * 2.094) * 1.15, y: 0, z: Math.sin(i * 2.094) * 1.15 }, { x: Math.cos(i * 2.094) * -0.06, y: 2.15, z: Math.sin(i * 2.094) * -0.06 }, 0.035, 6), '#8f6e4e', at(0, 0, 0))
  fire('paint', tubeBetween({ x: 0, y: 2.05, z: 0 }, { x: 0, y: 1.5, z: 0 }, 0.012, 4), '#26241f', at(0, 0, 0))
  fire('paint', new THREE.LatheGeometry([[0, 0], [0.2, 0.03], [0.3, 0.18], [0.28, 0.34], [0.32, 0.38], [0.27, 0.38], [0.24, 0.3], [0, 0.3]].map(([a, b]) => new THREE.Vector2(a, b)), 14), '#2f2c28', at(0, 1.13, 0))

  // khúc gỗ ngồi còn vỏ, mặt cắt sáng
  for (const [x, z, ry] of [[-2.4, 0.2, 1.4], [1.3, 2.6, 0.2], [1.6, -2.1, -0.5]]) {
    put('bark', new THREE.CylinderGeometry(0.27, 0.3, 1.9, 12, 1, true).rotateZ(Math.PI / 2), '#c4b8a8', x, z, 0.24, 0, ry)
    put('wood', new THREE.CylinderGeometry(0.265, 0.265, 1.89, 12).rotateZ(Math.PI / 2), '#cfa97c', x, z, 0.24, 0, ry)
  }

  // kho: rương trên bệ ván
  put('paint', CHEST_BODY, null, 5, 2.4, 0.12, 0, -1.9)
  put('paint', CHEST_LID, null, 5 + Math.sin(-1.9) * -0.35, 2.4 + Math.cos(-1.9) * -0.35, 0.85, 0, -1.9)
  for (let i = 0; i < 4; i++) put('wood', box(0.38, 0.1, 1.4), i % 2 ? '#b0895f' : '#9c7852', 5 + Math.cos(-1.9) * (i - 1.5) * 0.4, 2.4 - Math.sin(-1.9) * (i - 1.5) * 0.4, 0.04, 0, -1.9)

  // sạp người bán: bàn trải vải, mái bạt căng trên bốn cọc, thùng và bao hàng
  const b = group(4.4, -2.9, -0.9)
  for (const x of [-1.05, 1.05]) for (const [z, h] of [[-1.5, 2.35], [0.55, 2.0]]) b('wood', new THREE.CylinderGeometry(0.045, 0.06, h, 7), WOOD, at(x, h / 2, z))
  const tarp = new THREE.PlaneGeometry(2.5, 2.5, 8, 8).rotateX(-Math.PI / 2)
  const tp = tarp.getAttribute('position')
  for (let i = 0; i < tp.count; i++) {
    const u = tp.getX(i) / 1.25
    const v = tp.getZ(i) / 1.25
    tp.setY(i, 2.17 - v * 0.2 - (1 - u * u) * (1 - v * v) * 0.2 - (Math.abs(v) > 0.95 && v > 0 ? 0.06 : 0))
  }
  tarp.computeVertexNormals()
  b('paint', tarp, '#8d4a3c', at(0, 0, -0.48))
  b('wood', box(1.9, 0.07, 0.75), '#b8946c', at(0, 0.78, 0))
  for (const x of [-0.8, 0.8]) for (const z of [-0.28, 0.28]) b('wood', box(0.08, 0.76, 0.08), WOOD, at(x, 0.38, z))
  b('paint', box(1.5, 0.02, 0.79), '#3f5d6e', at(0, 0.825, 0))
  b('paint', box(1.5, 0.3, 0.015), '#3f5d6e', at(0, 0.68, 0.395))
  for (let i = 0; i < 5; i++) {
    b('paint', new THREE.LatheGeometry([[0, 0], [0.07, 0.01], [0.075, 0.1], [0.03, 0.15], [0.03, 0.2], [0, 0.2]].map(([a, h]) => new THREE.Vector2(a, h)), 9), ['#a83a30', '#35608f', '#a83a30', '#4c8a4a', '#35608f'][i], at(-0.55 + i * 0.27, 0.835, (i % 2) * 0.16 - 0.06))
  }
  for (const [x, z, s, r] of [[1.95, -0.7, 0.72, 0.3], [1.9, -1.6, 0.6, 0.8], [1.95, -0.75, 0.48, 1]] as const) {
    const y = s === 0.48 ? 0.72 : 0
    b('wood', box(s, s, s), '#bd976b', at(x, y + s / 2, z, 0, r))
    for (const e of [-1, 1]) for (const k of [-1, 1]) b('wood', box(s + 0.03, 0.07, 0.03), '#94704f', at(x, y + s / 2, z, 0, r).multiply(at(0, e * (s / 2 - 0.04), k * (s / 2 + 0.01))))
  }
  for (const [x, z, r] of [[-5.0, 2.5, 1.8], [0, 0, 1.0], [5, 2.4, 0.8], [6.1, -3.4, 0.9], [4.2, -2.9, 0.9]]) solids.push({ kind: 'circle', x: c.x + x, z: c.z + z, r })
}

/** Cọc gỗ sơn hai bên đường mòn, cách nhau ~11 m */
export function posts(kit: GeoKit<Key>, f: DungeonForest) {
  for (const t of f.trails) {
    let walked = 4
    let side = 1
    for (let i = 1; i < t.pts.length; i++) {
      const a = t.pts[i - 1]
      const b = t.pts[i]
      const len = Math.hypot(b.x - a.x, b.z - a.z)
      const nx = -(b.z - a.z) / len
      const nz = (b.x - a.x) / len
      for (; walked < len; walked += 11) {
        side = -side
        const x = a.x + ((b.x - a.x) * walked) / len + nx * 2.1 * side
        const z = a.z + ((b.z - a.z) * walked) / len + nz * 2.1 * side
        if (trailDist(x, z) < 1.8) continue
        const y = heightAt(x, z)
        kit.add('wood', new THREE.CylinderGeometry(0.075, 0.1, 1.5, 7), WOOD, at(x, y + 0.7, z, 0.04 * side, 0, 0.05))
        const n = t.to === 'A' ? 1 : 2
        for (let k = 0; k < n; k++) kit.add('paint', new THREE.CylinderGeometry(0.088, 0.092, 0.11, 8), t.to === 'A' ? '#3f74ad' : '#a83c32', at(x, y + 1.3 - k * 0.24, z, 0.04 * side, 0, 0.05))
      }
      walked -= len
    }
  }
}
