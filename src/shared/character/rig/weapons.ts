import * as THREE from 'three'
import { Builder, ellipsoid, rod, tube, type Ring, type Surface } from './geo'
import { RIG_MATERIAL } from './material'

/*
 * Vũ khí tự dựng, cùng vật liệu với thân (một draw call mỗi món). Quy ước như đồ cầm tay:
 * gốc toạ độ ở lòng bàn tay, trục dài của món dọc +Y (xương handslot xoay +Y ra trước khi tay buông).
 */

export type WeaponKind = 'sword' | 'bow' | 'staff' | 'dagger' | 'mace' | 'tome' | 'holy'
/** Bộ hoạt ảnh dùng cho từng loại vũ khí (clip `attack_<style>`, `idle_<style>`…): vũ khí mới mượn dáng cầm gần nhất */
export type AnimStyleId = 'sword' | 'dagger' | 'bow' | 'staff'
export const ANIM_STYLE: Record<WeaponKind, AnimStyleId> = { sword: 'sword', bow: 'bow', staff: 'staff', dagger: 'dagger', mace: 'sword', tome: 'staff', holy: 'staff' }
export type Hand = 'right' | 'left'

const STEEL: Surface = { color: '#d4d9e0', rough: 0.22, metal: 0.95 }
const DARK_STEEL: Surface = { color: '#8a909a', rough: 0.35, metal: 0.9 }
const GOLD: Surface = { color: '#d8b25a', rough: 0.3, metal: 0.9 }
const LEATHER: Surface = { color: '#4a2e1c', rough: 0.6 }
const WOOD: Surface = { color: '#7a5434', rough: 0.7 }
const DARK_WOOD: Surface = { color: '#4a3020', rough: 0.75 }

type PRing = Ring & { s: Surface }
function rings(b: Builder, list: PRing[], seg: number, opts: Parameters<typeof tube>[2] = {}) {
  const { geo, cols } = tube(list, seg, opts)
  const n = list.length * cols
  b.add(geo, (i) => (i < n ? list[Math.floor(i / cols)].s : opts.capStart && i === n ? list[0].s : list[list.length - 1].s), 'root')
}

function sword(b: Builder) {
  // chuôi quấn da, chắn tay vàng, lưỡi thép hình thoi
  rings(b, [-0.085, -0.06, -0.02, 0.02, 0.06, 0.075].map((y, i) => ({ p: [0, y, 0], rx: i % 2 ? 0.016 : 0.014, rz: i % 2 ? 0.016 : 0.014, s: LEATHER })), 8)
  b.add(ellipsoid([0, -0.1, 0], [0.024, 0.026, 0.024], 10, 8), GOLD, 'root')
  rings(b, [
    { p: [-0.1, 0.085, 0], rx: 0.012, rz: 0.012, s: GOLD },
    { p: [-0.08, 0.09, 0], rx: 0.016, rz: 0.018, s: GOLD },
    { p: [0, 0.088, 0], rx: 0.02, rz: 0.024, s: GOLD },
    { p: [0.08, 0.09, 0], rx: 0.016, rz: 0.018, s: GOLD },
    { p: [0.1, 0.085, 0], rx: 0.012, rz: 0.012, s: GOLD },
  ], 8, { ref: [0, 1, 0], capStart: true, capEnd: true })
  b.add(ellipsoid([0, 0.088, 0.024], [0.012, 0.012, 0.006], 8, 6), { color: '#c0283a', rough: 0.15, metal: 0.3 }, 'root')
  rings(b, [
    { p: [0, 0.1, 0], rx: 0.03, rz: 0.008, sq: 1.2, s: STEEL },
    { p: [0, 0.3, 0], rx: 0.028, rz: 0.007, sq: 1.2, s: STEEL },
    { p: [0, 0.68, 0], rx: 0.025, rz: 0.006, sq: 1.2, s: STEEL },
    { p: [0, 0.8, 0], rx: 0.016, rz: 0.005, sq: 1.2, s: STEEL },
    { p: [0, 0.86, 0], rx: 0.001, rz: 0.001, sq: 1.2, s: STEEL },
  ], 8, { capStart: true })
}

function shield(b: Builder) {
  // khiên tròn: mặt hướng +X cục bộ của handslot (ra ngoài tay trái), tâm đặt dọc cẳng tay
  const c: [number, number, number] = [0.05, 0.0, -0.13]
  const face: Surface = { color: '#7a2a30', rough: 0.7 }
  const list: PRing[] = [
    { p: [c[0] - 0.01, c[1], c[2]], rx: 0.22, rz: 0.22, s: DARK_WOOD },
    { p: [c[0] + 0.005, c[1], c[2]], rx: 0.245, rz: 0.245, s: DARK_STEEL },
    { p: [c[0] + 0.02, c[1], c[2]], rx: 0.25, rz: 0.25, s: DARK_STEEL },
    { p: [c[0] + 0.028, c[1], c[2]], rx: 0.232, rz: 0.232, s: face },
    { p: [c[0] + 0.045, c[1], c[2]], rx: 0.16, rz: 0.16, s: face },
    { p: [c[0] + 0.052, c[1], c[2]], rx: 0.075, rz: 0.075, s: GOLD },
    { p: [c[0] + 0.068, c[1], c[2]], rx: 0.04, rz: 0.04, s: GOLD },
  ]
  rings(b, list, 22, { ref: [0, 0, 1], capStart: true, capEnd: true })
  // đinh tán quanh viền
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    b.add(ellipsoid([c[0] + 0.032, c[1] + Math.sin(a) * 0.205, c[2] + Math.cos(a) * 0.205], [0.008, 0.011, 0.011], 6, 4), GOLD, 'root')
  }
}

function bow(b: Builder) {
  // thân cung cong về phía người bắn (−Z cục bộ khi ngắm), dây thẳng nối hai đầu
  const list: PRing[] = []
  const n = 16
  for (let i = 0; i <= n; i++) {
    const t = i / n - 0.5
    const y = t * 1.15
    const z = -0.38 * t * t + (Math.abs(t) > 0.42 ? (Math.abs(t) - 0.42) * 0.5 : 0) // hai đầu hơi bẻ ngược (recurve)
    const grip = Math.abs(t) < 0.07
    const r = grip ? 0.019 : 0.016 - Math.abs(t) * 0.016
    list.push({ p: [0, y, z], rx: r, rz: r * 1.25, s: grip ? LEATHER : i % 4 === 0 ? GOLD : WOOD })
  }
  rings(b, list, 8, { capStart: true, capEnd: true })
  // dây cung là BowRig.string (động: bị tay phải kéo)
}

/** Đầu cung (nơi buộc dây), toạ độ cục bộ của cung */
const BOW_TIP = { y: 0.575, z: -0.06 }

function arrow(b: Builder) {
  // mũi tên dọc +Z: đuôi (khấc) ở gốc, mũi ở z = 0.74
  b.add(rod([0, 0, 0], [0, 0, 0.7], 0.0045, 0.0045, 6, 1), WOOD, 'root')
  b.add(rod([0, 0, 0.69], [0, 0, 0.75], 0.011, 0.0005, 6, 1), STEEL, 'root')
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2
    b.add(ellipsoid([Math.cos(a) * 0.009, Math.sin(a) * 0.009, 0.06], [Math.abs(Math.cos(a)) * 0.008 + 0.0015, Math.abs(Math.sin(a)) * 0.008 + 0.0015, 0.04], 6, 4), { color: '#e8e0cc', rough: 0.8 }, 'root')
  }
}

const STRING_MAT = new THREE.LineBasicMaterial({ color: '#efe8d8' })

/**
 * Cung có dây động: mỗi khung đặt điểm giữa dây vào tay phải khi đang kéo, hiện mũi tên nằm trên dây chĩa qua tay cầm cung.
 * Mỗi nhân vật cầm cung một bản (dây là geometry riêng 3 đỉnh).
 */
export class BowRig {
  readonly group = new THREE.Group()
  private string: THREE.Line
  private arrow: THREE.Mesh
  private pos: THREE.BufferAttribute
  private v = new THREE.Vector3()
  private dir = new THREE.Vector3()
  private static Z = new THREE.Vector3(0, 0, 1)

  constructor() {
    this.group.add(mesh('bow'))
    const g = new THREE.BufferGeometry()
    this.pos = new THREE.BufferAttribute(new Float32Array([0, BOW_TIP.y, BOW_TIP.z, 0, 0, BOW_TIP.z, 0, -BOW_TIP.y, BOW_TIP.z]), 3)
    g.setAttribute('position', this.pos)
    this.string = new THREE.Line(g, STRING_MAT)
    this.string.frustumCulled = false
    this.arrow = mesh('arrow')
    this.arrow.visible = false
    this.group.add(this.string, this.arrow)
  }

  /** `hand` = vị trí thế giới của tay kéo dây, null = dây thẳng (không kéo) */
  update(hand: THREE.Vector3 | null) {
    if (!hand) {
      this.pos.setXYZ(1, 0, 0, BOW_TIP.z)
      this.arrow.visible = false
    } else {
      this.group.worldToLocal(this.v.copy(hand))
      // dây chỉ bị kéo về phía người bắn, không quá 0.75 m
      this.v.z = Math.min(BOW_TIP.z, Math.max(-0.75, this.v.z))
      this.pos.setXYZ(1, this.v.x, this.v.y, this.v.z)
      this.arrow.visible = true
      this.arrow.position.copy(this.v)
      this.dir.set(-this.v.x, -this.v.y, -this.v.z + 0.02).normalize()
      this.arrow.quaternion.setFromUnitVectors(BowRig.Z, this.dir)
    }
    this.pos.needsUpdate = true
  }

  dispose() {
    this.string.geometry.dispose()
  }
}

function staff(b: Builder) {
  // cán gỗ xoắn nhẹ, đầu gậy ba móng ôm viên pha lê
  const list: PRing[] = []
  for (let i = 0; i <= 12; i++) {
    const y = -0.72 + i * 0.125
    const w = Math.sin(i * 1.7) * 0.004
    list.push({ p: [w, y, -w], rx: 0.019 - i * 0.0004, rz: 0.019 - i * 0.0004, s: i === 0 ? DARK_STEEL : i % 5 === 2 ? GOLD : DARK_WOOD })
  }
  rings(b, list, 8, { capStart: true, capEnd: true })
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2
    const pts: PRing[] = []
    for (let i = 0; i <= 5; i++) {
      const t = i / 5
      const r = 0.02 + Math.sin(t * Math.PI) * 0.05
      pts.push({ p: [Math.cos(a) * r, 0.78 + t * 0.2, Math.sin(a) * r], rx: 0.009 * (1 - t * 0.7), rz: 0.009 * (1 - t * 0.7), s: GOLD })
    }
    rings(b, pts, 6, { capEnd: true })
  }
}

/** Dao găm (song dao: mỗi tay một con): lưỡi ngắn cong nhẹ, chắn tay nhỏ, chuôi quấn da tối */
function dagger(b: Builder) {
  const dark: Surface = { color: '#2a2024', rough: 0.6 }
  rings(b, [-0.07, -0.04, 0, 0.04, 0.06].map((y, i) => ({ p: [0, y, 0], rx: i % 2 ? 0.015 : 0.013, rz: i % 2 ? 0.015 : 0.013, s: dark })), 8)
  b.add(ellipsoid([0, -0.085, 0], [0.018, 0.02, 0.018], 8, 6), DARK_STEEL, 'root')
  rings(b, [
    { p: [-0.05, 0.07, 0], rx: 0.01, rz: 0.01, s: DARK_STEEL },
    { p: [0, 0.072, 0], rx: 0.016, rz: 0.02, s: DARK_STEEL },
    { p: [0.05, 0.07, 0], rx: 0.01, rz: 0.01, s: DARK_STEEL },
  ], 6, { ref: [0, 1, 0], capStart: true, capEnd: true })
  rings(b, [
    { p: [0, 0.08, 0], rx: 0.024, rz: 0.006, sq: 1.2, s: STEEL },
    { p: [0.004, 0.2, 0], rx: 0.022, rz: 0.005, sq: 1.2, s: STEEL },
    { p: [0.012, 0.3, 0], rx: 0.015, rz: 0.004, sq: 1.2, s: STEEL },
    { p: [0.022, 0.36, 0], rx: 0.001, rz: 0.001, sq: 1.2, s: STEEL },
  ], 8, { capStart: true })
}

/** Chùy: cán gỗ bọc sắt, đầu chùy 6 cánh */
function mace(b: Builder) {
  rings(b, [-0.12, -0.08, 0.0, 0.08, 0.1].map((y, i) => ({ p: [0, y, 0], rx: 0.017, rz: 0.017, s: i < 3 ? LEATHER : DARK_WOOD })), 8, { capStart: true })
  b.add(ellipsoid([0, -0.13, 0], [0.024, 0.022, 0.024], 8, 6), DARK_STEEL, 'root')
  rings(b, [0.1, 0.3, 0.42].map((y) => ({ p: [0, y, 0], rx: 0.016, rz: 0.016, s: DARK_WOOD })), 8)
  b.add(ellipsoid([0, 0.5, 0], [0.055, 0.075, 0.055], 12, 8), DARK_STEEL, 'root')
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2
    rings(b, [
      { p: [Math.cos(a) * 0.04, 0.43, Math.sin(a) * 0.04], rx: 0.006, rz: 0.006, s: STEEL },
      { p: [Math.cos(a) * 0.082, 0.5, Math.sin(a) * 0.082], rx: 0.009, rz: 0.03, s: STEEL },
      { p: [Math.cos(a) * 0.04, 0.58, Math.sin(a) * 0.04], rx: 0.006, rz: 0.006, s: STEEL },
    ], 4, { ref: [Math.cos(a), 0, Math.sin(a)] })
  }
  b.add(ellipsoid([0, 0.59, 0], [0.02, 0.03, 0.02], 8, 6), GOLD, 'root')
}

/** Khiên tháp của Hộ vệ: cao, gần chữ nhật, viền thép, huy hiệu thập tự vàng (to hơn khiên tròn của Kiếm sĩ) */
function towerShield(b: Builder) {
  const c: [number, number, number] = [0.05, 0.02, -0.12]
  const face: Surface = { color: '#3f6488', rough: 0.6 }
  const list: PRing[] = [
    { p: [c[0] - 0.01, c[1], c[2]], rx: 0.21, rz: 0.33, sq: 3.2, s: DARK_WOOD },
    { p: [c[0] + 0.005, c[1], c[2]], rx: 0.235, rz: 0.36, sq: 3.2, s: DARK_STEEL },
    { p: [c[0] + 0.022, c[1], c[2]], rx: 0.24, rz: 0.365, sq: 3.2, s: DARK_STEEL },
    { p: [c[0] + 0.03, c[1], c[2]], rx: 0.22, rz: 0.345, sq: 3.2, s: face },
    { p: [c[0] + 0.05, c[1], c[2]], rx: 0.17, rz: 0.29, sq: 3, s: face },
    { p: [c[0] + 0.058, c[1], c[2]], rx: 0.001, rz: 0.001, sq: 3, s: face },
  ]
  rings(b, list, 24, { ref: [0, 0, 1], capStart: true, capEnd: true })
  // thập tự vàng nổi trên mặt khiên
  b.add(ellipsoid([c[0] + 0.058, c[1], c[2]], [0.012, 0.25, 0.028], 6, 6), GOLD, 'root')
  b.add(ellipsoid([c[0] + 0.058, c[1], c[2]], [0.012, 0.028, 0.15], 6, 6), GOLD, 'root')
}

/** Sách phép: bìa da tím, góc kim loại, gáy, mép giấy; cầm đứng trong lòng bàn tay */
function tome(b: Builder) {
  const cover: Surface = { color: '#4a2a6e', rough: 0.55 }
  const paper: Surface = { color: '#eadfc4', rough: 0.9 }
  const box = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, s: Surface) =>
    rings(b, [
      { p: [cx, cy - ry, cz], rx, rz, sq: 6, s },
      { p: [cx, cy + ry, cz], rx, rz, sq: 6, s },
    ], 4, { capStart: true, capEnd: true })
  box(0, 0.06, 0.0, 0.03, 0.13, 0.1, paper)
  box(0.036, 0.06, 0, 0.007, 0.135, 0.105, cover)
  box(-0.036, 0.06, 0, 0.007, 0.135, 0.105, cover)
  box(0, 0.06, -0.103, 0.043, 0.135, 0.008, cover)
  for (const sy of [-1, 1]) for (const sz of [-1, 1]) b.add(ellipsoid([0.044, 0.06 + sy * 0.12, sz * 0.09], [0.006, 0.016, 0.016], 6, 4), GOLD, 'root')
  // ngôi sao vàng trên bìa ngoài
  b.add(ellipsoid([0.045, 0.06, 0], [0.004, 0.035, 0.035], 8, 6), GOLD, 'root')
}

/** Thánh trượng: cán trắng ngà quấn vàng, đầu là vòng mặt trời có tia */
function holy(b: Builder) {
  const ivory: Surface = { color: '#efe6d2', rough: 0.45 }
  const list: PRing[] = []
  for (let i = 0; i <= 12; i++) {
    const y = -0.72 + i * 0.125
    list.push({ p: [0, y, 0], rx: 0.018, rz: 0.018, s: i === 0 || i % 4 === 2 ? GOLD : ivory })
  }
  rings(b, list, 8, { capStart: true })
  // vòng mặt trời (mặt phẳng XY) + 8 tia
  const ring: PRing[] = []
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI * 2
    ring.push({ p: [Math.cos(a) * 0.1, 0.9 + Math.sin(a) * 0.1, 0], rx: 0.011, rz: 0.011, s: GOLD })
  }
  rings(b, ring, 6)
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2
    b.add(rod([Math.cos(a) * 0.11, 0.9 + Math.sin(a) * 0.11, 0], [Math.cos(a) * 0.16, 0.9 + Math.sin(a) * 0.16, 0], 0.012, 0.001, 4, 1), GOLD, 'root')
  }
}

/** Ngọc sáng giữa vòng thánh trượng (vật liệu phát sáng vàng) */
const SUN_MAT = new THREE.MeshStandardMaterial({ color: '#fff2b8', emissive: '#ffcf4a', emissiveIntensity: 1.6, roughness: 0.15 })
let sunGeo: THREE.BufferGeometry | null = null
function sunGem() {
  sunGeo ??= tube([
    { p: [0, 0.86, 0], rx: 0.001, rz: 0.001, sq: 1 },
    { p: [0, 0.9, 0], rx: 0.04, rz: 0.04, sq: 1 },
    { p: [0, 0.94, 0], rx: 0.001, rz: 0.001, sq: 1 },
  ], 8).geo
  const m = new THREE.Mesh(sunGeo, SUN_MAT)
  m.castShadow = false
  return m
}

/** Pha lê phát sáng (vật liệu riêng có emissive) */
const CRYSTAL_MAT = new THREE.MeshStandardMaterial({ color: '#b48aff', emissive: '#8a4dff', emissiveIntensity: 1.4, roughness: 0.1, metalness: 0.1 })
let crystalGeo: THREE.BufferGeometry | null = null
function crystal() {
  crystalGeo ??= tube([
    { p: [0, 0.82, 0], rx: 0.001, rz: 0.001, sq: 1 },
    { p: [0, 0.88, 0], rx: 0.032, rz: 0.032, sq: 1 },
    { p: [0, 0.96, 0], rx: 0.001, rz: 0.001, sq: 1 },
  ], 6).geo
  const m = new THREE.Mesh(crystalGeo, CRYSTAL_MAT)
  m.castShadow = false
  return m
}

const geos = new Map<string, THREE.BufferGeometry>()
type PartId = 'sword' | 'shield' | 'bow' | 'staff' | 'arrow' | 'dagger' | 'mace' | 'towerShield' | 'tome' | 'holy'
function geoOf(id: PartId) {
  let g = geos.get(id)
  if (!g) {
    const b = new Builder()
    ;({ sword, shield, bow, staff, arrow, dagger, mace, towerShield, tome, holy })[id](b)
    g = b.build()
    g.deleteAttribute('skinIndex')
    g.deleteAttribute('skinWeight')
    geos.set(id, g)
  }
  return g
}

function mesh(id: PartId) {
  const m = new THREE.Mesh(geoOf(id), RIG_MATERIAL)
  m.castShadow = true
  m.name = id
  return m
}

/** Các món gắn vào tay cho một loại vũ khí */
export function weaponParts(kind: WeaponKind): { obj: THREE.Object3D; hand: Hand; bow?: BowRig }[] {
  switch (kind) {
    case 'sword':
      return [{ obj: mesh('sword'), hand: 'right' }, { obj: mesh('shield'), hand: 'left' }]
    case 'bow': {
      const rig = new BowRig()
      // cung ở tay phải, tay trái kéo dây (clip attack_bow lật gương)
      return [{ obj: rig.group, hand: 'right', bow: rig }]
    }
    case 'staff': {
      const g = new THREE.Group()
      g.add(mesh('staff'), crystal())
      return [{ obj: g, hand: 'right' }]
    }
    // song dao: một vật phẩm, hai con dao
    case 'dagger':
      return [{ obj: mesh('dagger'), hand: 'right' }, { obj: mesh('dagger'), hand: 'left' }]
    // chùy kèm khiên tháp (không có ô trang bị khiên riêng)
    case 'mace':
      return [{ obj: mesh('mace'), hand: 'right' }, { obj: mesh('towerShield'), hand: 'left' }]
    case 'tome':
      return [{ obj: mesh('tome'), hand: 'right' }]
    case 'holy': {
      const g = new THREE.Group()
      g.add(mesh('holy'), sunGem())
      return [{ obj: g, hand: 'right' }]
    }
  }
}
