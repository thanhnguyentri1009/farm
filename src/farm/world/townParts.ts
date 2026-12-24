import * as THREE from 'three'
import { board } from '../../shared/engine/meshUtils'
import { GeoKit, at, tubeBetween } from '../../shared/engine/geoKit'
import { mulberry32 } from '../../shared/engine/random'
import { wholeBike } from './bikeModel'
import { BIKE_IDS } from '../data/bikes'
import { ARCH_PILLARS, DISPLAY_DEPTH, LAMPS, LOTS, STREET_TREES, TOWN, type Lot, type LotKind } from './town'

/*
 * Dựng toàn bộ hình khối thị trấn (nhà phố, mặt đường, vỉa hè, cổng chào, đèn, cây, hàng bày trước cửa)
 * thành một khối hình cho mỗi vật liệu. Màu từng phần nằm trong màu đỉnh nên cả thị trấn chỉ tốn ~9 lệnh vẽ.
 * Chạy một lần lúc nạp cảnh.
 */

export type TownMat = 'plaster' | 'paint' | 'glass' | 'roof' | 'wood' | 'awning' | 'sign'
type Kit = GeoKit<TownMat>

// ---------- Biển hiệu: một texture chung, mỗi biển một ô ----------

export const SIGN_COLS = 2
export const SIGN_ROWS = 8
export const ARCH_SIGN = 'SUNNY TOWN'
/** Thứ tự ô trong texture biển hiệu: các căn nhà rồi tới cổng chào */
export const SIGN_TEXTS = [...LOTS.map((l) => l.sign), ARCH_SIGN]

/** Mặt phẳng biển hiệu, UV trỏ vào ô `cell` của texture chung */
function signPlane(w: number, h: number, cell: number) {
  const g = new THREE.PlaneGeometry(w, h)
  const uv = g.attributes.uv as THREE.BufferAttribute
  const col = cell % SIGN_COLS
  const row = Math.floor(cell / SIGN_COLS)
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (col + uv.getX(i)) / SIGN_COLS, 1 - (row + 1 - uv.getY(i)) / SIGN_ROWS)
  }
  return g
}

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
/** Tường trát vữa: UV theo kích thước thật (một lần lặp texture = 3 m) */
const wallBox = (w: number, h: number, d: number) => board(w, h, d, 'y', 3, false)
const fruit = (r: number) => new THREE.IcosahedronGeometry(r, 1)

/** Bảng màu hàng hoá trên kệ của từng loại cửa hàng */
const GOODS_COLORS: Record<LotKind, string[]> = {
  produce: ['#d9462e', '#f08a24', '#7cb342', '#f3c623'],
  bike: ['#3a3a3a', '#c0392b', '#2f6fb0', '#e1b12c'],
  fish: ['#dfe8ee', '#bcd1de', '#9fb8c8'],
  bakery: ['#c98a43', '#e0a861', '#a8692f', '#f0d39b'],
  cafe: ['#6b4a32', '#f2ede4', '#a87b55', '#d9c3a5'],
  post: ['#c79a62', '#b5844f', '#e7d3b0', '#c23b33'],
  pharmacy: ['#f4f4f0', '#3f9a6a', '#d8e9df', '#e06b5c'],
  hardware: ['#7d8288', '#c0392b', '#e1b12c', '#4a4f55'],
  tailor: ['#6a4c8a', '#d0628a', '#2f6fb0', '#e7d3b0'],
  flowers: ['#e85d8c', '#f6c344', '#ffffff', '#c86ad8'],
}

const darker = (c: string, k: number) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString()

/** Một căn nhà phố: tầng trệt mở cửa hàng, các tầng trên có cửa sổ (có căn có ban công), mái bằng hoặc mái ngói */
function shophouse(k: Kit, lot: Lot, cell: number, rand: () => number) {
  const base = at(lot.x, TOWN.ground, lot.z, 0, lot.rotY)
  const put = (key: TownMat, geo: THREE.BufferGeometry, color: string | null, m = at(0, 0, 0)) => k.add(key, geo, color, base.clone().multiply(m))

  const W = TOWN.lotW
  const D = TOWN.lotD
  const G = 3.4 // tầng trệt
  const F = 3 // mỗi tầng trên
  const H = G + (lot.floors - 1) * F
  const zf = D / 2 // mặt tiền
  const wall = lot.wall
  const trim = '#e8cca6'   // gỗ ấm như nhà nông
  const shutter = darker(lot.awning, 0.85)

  // tường hai bên, tường sau, mặt tiền các tầng trên
  for (const s of [1, -1]) put('wood', wallBox(0.3, H, D), wall, at(s * (W / 2 - 0.15), H / 2, 0))
  put('wood', wallBox(W - 0.6, H, 0.3), wall, at(0, H / 2, -D / 2 + 0.15))
  put('wood', wallBox(W - 0.6, H - G, 0.3), wall, at(0, G + (H - G) / 2, zf - 0.15))
  // tầng trệt: hai cột gỗ, dải biển hiệu phía trên cửa
  for (const s of [1, -1]) put('wood', wallBox(0.5, G, 0.36), wall, at(s * (W / 2 - 0.25), G / 2, zf - 0.17))
  put('paint', box(W, 0.6, 0.38), darker(wall, 0.85), at(0, G - 0.3, zf - 0.17))

  // gian hàng lõm vào trong: tường trong, sàn gạch, trần
  const RD = 2.6
  put('wood', wallBox(W - 1, G - 0.6, 0.1), wall, at(0, (G - 0.6) / 2, zf - RD))
  put('paint', box(W - 1, 0.05, RD), '#a08060', at(0, 0.025, zf - RD / 2))   // sàn gạch đất
  put('paint', box(W - 1, 0.08, RD), '#d4b880', at(0, G - 0.64, zf - RD / 2)) // trần gỗ
  // kệ hàng sát tường trong + quầy
  const colors = GOODS_COLORS[lot.kind]
  for (const y of [0.55, 1.15, 1.75]) {
    put('wood', board(W - 1.4, 0.04, 0.38, 'x'), '#d8b48a', at(0, y, zf - RD + 0.25))
    for (let x = -(W - 1.4) / 2 + 0.25; x < (W - 1.4) / 2 - 0.15; x += 0.28 + rand() * 0.12) {
      const h = 0.12 + rand() * 0.22
      put('paint', box(0.18 + rand() * 0.06, h, 0.2), colors[Math.floor(rand() * colors.length)], at(x, y + 0.02 + h / 2, zf - RD + 0.25))
    }
  }
  put('wood', board(2.2, 0.95, 0.6, 'x'), '#c9a27a', at(W / 2 - 1.75, 0.475, zf - RD + 1.35))

  // gờ ngăn tầng, cửa sổ, cửa chớp, bệ cửa
  for (let f = 1; f < lot.floors; f++) {
    const y0 = G + (f - 1) * F
    put('paint', box(W + 0.1, 0.16, 0.5), trim, at(0, y0 + 0.08, zf - 0.05))
    for (const x of [-1.35, 1.35]) {
      const wy = y0 + 0.8 + 0.78
      put('glass', new THREE.PlaneGeometry(1.1, 1.55), '#2c3a46', at(x, wy, zf + 0.005))
      for (const s of [1, -1]) {
        put('paint', box(0.08, 1.65, 0.08), trim, at(x + s * 0.59, wy, zf + 0.03))
        put('paint', box(1.26, 0.08, 0.08), trim, at(x, wy + s * 0.81, zf + 0.03))
        put('paint', box(0.52, 1.6, 0.05), shutter, at(x + s * 0.92, wy, zf + 0.04, 0, s * 0.25))
      }
      put('paint', box(0.04, 1.55, 0.04), trim, at(x, wy, zf + 0.02))
      put('paint', box(1.1, 0.04, 0.04), trim, at(x, wy + 0.2, zf + 0.02))
      put('paint', box(1.45, 0.07, 0.2), trim, at(x, wy - 0.84, zf + 0.09))
    }
  }

  // ban công tầng 2 (một số căn): sàn đua ra, lan can sắt, chậu hoa
  if (lot.floors > 1 && rand() < 0.55) {
    const by = G + 0.12
    const bw = W - 0.8
    put('paint', box(bw, 0.12, 0.85), trim, at(0, by, zf + 0.42))
    const rail = '#2f3a36'
    put('paint', box(bw, 0.05, 0.05), rail, at(0, by + 0.95, zf + 0.82))
    for (const s of [1, -1]) put('paint', box(0.05, 0.05, 0.8), rail, at(s * (bw / 2 - 0.02), by + 0.95, zf + 0.42))
    for (let x = -bw / 2 + 0.05; x <= bw / 2; x += 0.2) put('paint', box(0.025, 0.9, 0.025), rail, at(x, by + 0.5, zf + 0.82))
    for (const x of [-1.6, 0.2, 1.7]) {
      put('paint', box(0.36, 0.22, 0.22), '#b5603a', at(x, by + 0.17, zf + 0.6))
      put('paint', fruit(0.2), rand() < 0.5 ? '#4f8a3c' : '#5f9a48', at(x, by + 0.38, zf + 0.6, 0, 0, 0, 1, 0.7, 1))
      put('paint', fruit(0.06), GOODS_COLORS.flowers[Math.floor(rand() * 4)], at(x + 0.08, by + 0.5, zf + 0.66))
    }
  }

  // mái
  if (lot.roof === 'flat') {
    put('paint', box(W, 0.2, D), '#c07038', at(0, H + 0.1, 0))
    put('paint', box(W + 0.1, 0.16, 0.5), trim, at(0, H + 0.05, zf - 0.05))
    put('wood', wallBox(W, 0.75, 0.25), wall, at(0, H + 0.45, zf - 0.125))
    put('paint', box(W + 0.15, 0.1, 0.4), trim, at(0, H + 0.85, zf - 0.12))
    for (const s of [1, -1]) put('wood', wallBox(0.25, 0.5, D - 0.25), wall, at(s * (W / 2 - 0.125), H + 0.35, -0.125))
    put('wood', wallBox(W - 0.5, 0.5, 0.25), wall, at(0, H + 0.35, -D / 2 + 0.125))
  } else {
    const rise = 1.9
    const a = Math.atan2(rise, D / 2)
    const len = (D / 2 + 0.45) / Math.cos(a)
    for (const s of [1, -1]) {
      // mái dốc trước / sau: tâm ở giữa đoạn từ nóc xuống mép mái (đua ra 0.45 m)
      const cz = s * ((D / 2 + 0.45) / 2)
      const cy = H + rise - ((D / 2 + 0.45) / 2) * Math.tan(a)
      put('roof', board(W + 0.5, 0.12, len, 'z', 0.6), '#c07038', at(0, cy, cz, s * a))
      // đầu hồi tam giác
      const tri = new THREE.Shape([new THREE.Vector2(-D / 2, 0), new THREE.Vector2(D / 2, 0), new THREE.Vector2(0, rise)])
      const gable = new THREE.ExtrudeGeometry(tri, { depth: 0.3, bevelEnabled: false })
      const uv = gable.attributes.uv as THREE.BufferAttribute
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 3, uv.getY(i) / 3)
      put('wood', gable, wall, at(s > 0 ? W / 2 - 0.3 : -W / 2, H, 0, 0, Math.PI / 2))
    }
    put('roof', box(W + 0.5, 0.14, 0.3), '#8a3c18', at(0, H + rise + 0.02, 0))
    put('paint', box(W + 0.1, 0.16, 0.5), trim, at(0, H + 0.05, zf - 0.05))
  }

  // mái hiên vải sọc (từng dải một màu) + diềm lượn sóng phía trước
  const aw = W - 0.7
  const strips = 10
  const sw = aw / strips
  const top = { y: G - 0.68, z: zf + 0.12 }
  const out = 1.35
  const drop = 0.45
  const slope = Math.atan2(drop, out)
  const slen = Math.hypot(drop, out)
  for (let i = 0; i < strips; i++) {
    const x = -aw / 2 + sw * (i + 0.5)
    const c = i % 2 ? '#d4b880' : '#a87c50'
    const plane = new THREE.PlaneGeometry(sw, slen)
    // mặt dốc: chỉ lấy phần kín của texture diềm
    const uv = plane.attributes.uv as THREE.BufferAttribute
    for (let j = 0; j < uv.count; j++) uv.setXY(j, 0.5, 0.95)
    put('awning', plane, c, at(x, top.y - drop / 2, top.z + out / 2, -Math.PI / 2 + slope))
    put('awning', new THREE.PlaneGeometry(sw, 0.3), c, at(x, top.y - drop - 0.15, top.z + out))
  }
  for (const s of [1, -1]) {
    put('paint', tubeBetween({ x: s * (aw / 2 - 0.1), y: top.y - 0.6, z: zf }, { x: s * (aw / 2 - 0.1), y: top.y - drop, z: top.z + out }, 0.02, 6), '#3a3a3a')
  }

  // biển hiệu nhô ra ngoài mép mái (past eave at zf+0.45) để tránh bị che
  for (const sx of [1, -1]) put('paint', box(0.06, 0.06, 0.55), '#3a3a3a', at(sx * (W / 2 - 0.8), G - 0.28, zf + 0.25))
  put('paint', box(W - 1.3, 0.52, 0.06), '#6a3e10', at(0, G - 0.3, zf + 0.5))
  put('sign', signPlane(W - 1.45, 0.42, cell), '#ffffff', at(0, G - 0.3, zf + 0.57))

  // hàng bày trên vỉa hè trước cửa
  const dz = zf + DISPLAY_DEPTH / 2
  if (lot.kind === 'produce') {
    const crops = [
      { c: ['#d9462e', '#c0392b'], r: 0.075 },
      { c: ['#f08a24', '#e67e22'], r: 0.13 },
      { c: ['#7cb342', '#8bc34a'], r: 0.11 },
    ]
    crops.forEach((crop, i) => {
      const x = (i - 1) * 1.85
      put('wood', board(1.5, 0.62, 0.9, 'x'), '#c9a27a', at(x, 0.31, dz - 0.1))
      put('wood', board(1.45, 0.08, 0.85, 'x'), '#b48a5e', at(x, 0.72, dz - 0.05, 0.22))
      for (let fx = -0.6; fx <= 0.6; fx += crop.r * 2.1) {
        for (let fz = -0.3; fz <= 0.3; fz += crop.r * 2.1) {
          const y = 0.78 + crop.r - fz * Math.tan(0.22)
          put('paint', fruit(crop.r), crop.c[Math.floor(rand() * 2)], at(x + fx + (rand() - 0.5) * 0.02, y, dz - 0.05 + fz))
        }
      }
    })
  } else if (lot.kind === 'bike') {
    BIKE_IDS.forEach((id, i) => put('paint', wholeBike(id), null, at((i - 1) * 1.9, 0, dz + 0.1, 0, Math.PI / 2, 0.05)))
    put('paint', box(5.2, 0.05, 0.05), '#6d747a', at(0, 0.45, dz - 0.35))
    for (const x of [-2.5, 2.5]) put('paint', box(0.05, 0.45, 0.05), '#6d747a', at(x, 0.225, dz - 0.35))
  } else if (lot.kind === 'flowers') {
    for (let i = 0; i < 9; i++) {
      const x = -2.4 + i * 0.6
      const z = dz - 0.3 + (i % 2) * 0.45
      put('paint', new THREE.CylinderGeometry(0.17, 0.13, 0.3, 10), '#b5603a', at(x, 0.15, z))
      put('paint', fruit(0.2), '#4f8a3c', at(x, 0.42, z, 0, 0, 0, 1, 0.75, 1))
      for (let j = 0; j < 4; j++) put('paint', fruit(0.055), colors[Math.floor(rand() * colors.length)], at(x + (rand() - 0.5) * 0.25, 0.53 + rand() * 0.06, z + (rand() - 0.5) * 0.25))
    }
  } else if (lot.kind === 'cafe') {
    for (const x of [-1.5, 1.5]) {
      put('paint', new THREE.CylinderGeometry(0.4, 0.4, 0.04, 16), '#f2ede4', at(x, 0.74, dz))
      put('paint', new THREE.CylinderGeometry(0.03, 0.03, 0.72, 6), '#2f3a36', at(x, 0.36, dz))
      for (const s of [1, -1]) {
        put('wood', board(0.4, 0.05, 0.4, 'x'), '#a87b55', at(x + s * 0.62, 0.45, dz))
        put('wood', board(0.05, 0.45, 0.4, 'y'), '#a87b55', at(x + s * 0.84, 0.7, dz))
        put('paint', box(0.04, 0.45, 0.04), '#2f3a36', at(x + s * 0.62, 0.22, dz))
      }
    }
  }
}

/** Cổng chào đầu phố: hai trụ, xà ngang, biển tên thị trấn (hai mặt) */
function arch(k: Kit, cell: number) {
  const z = TOWN.archZ
  for (const p of ARCH_PILLARS) {
    k.add('plaster', wallBox(0.7, 4.8, 0.7), '#efe2c8', at(p.x, TOWN.ground + 2.4, p.z))
    k.add('paint', box(0.9, 0.2, 0.9), '#7a3b2e', at(p.x, TOWN.ground + 4.9, p.z))
    k.add('paint', box(0.85, 0.3, 0.85), '#7a3b2e', at(p.x, TOWN.ground + 0.15, p.z))
  }
  const span = ARCH_PILLARS[1].x - ARCH_PILLARS[0].x
  k.add('paint', box(span + 0.9, 0.45, 0.45), '#7a3b2e', at(TOWN.x, TOWN.ground + 5.2, z))
  k.add('paint', box(5.4, 1.15, 0.14), '#2f4a3a', at(TOWN.x, TOWN.ground + 4.2, z))
  for (const s of [1, -1]) {
    k.add('sign', signPlane(5.1, 0.95, cell), '#ffffff', at(TOWN.x, TOWN.ground + 4.2, z + s * 0.075, 0, s > 0 ? 0 : Math.PI))
    k.add('paint', box(0.06, 0.6, 0.06), '#2f3a36', at(TOWN.x + s * 2.2, TOWN.ground + 4.95, z))
  }
}

/** Cột đèn đường và cây xanh trên vỉa hè */
function streetFurniture(k: Kit) {
  const y = TOWN.ground
  const pole = '#2e3b36'
  for (const p of LAMPS) {
    const s = Math.sign(TOWN.x - p.x) // tay đèn vươn ra phía lòng đường
    k.add('paint', new THREE.CylinderGeometry(0.15, 0.18, 0.35, 10), pole, at(p.x, y + 0.17, p.z))
    k.add('paint', new THREE.CylinderGeometry(0.05, 0.07, 3.9, 8), pole, at(p.x, y + 1.95, p.z))
    k.add('paint', box(0.7, 0.06, 0.06), pole, at(p.x + s * 0.32, y + 3.8, p.z))
    k.add('paint', new THREE.ConeGeometry(0.22, 0.2, 8), pole, at(p.x + s * 0.62, y + 3.78, p.z))
    k.add('paint', new THREE.CylinderGeometry(0.11, 0.13, 0.2, 8), '#ffe3a0', at(p.x + s * 0.62, y + 3.6, p.z))
  }
  for (const p of STREET_TREES) {
    k.add('paint', box(1.0, 0.04, 1.0), '#4a4744', at(p.x, y + 0.06, p.z))
    k.add('paint', new THREE.CylinderGeometry(0.09, 0.15, 2.7, 8), '#6b4f36', at(p.x, y + 1.35, p.z))
  }
}

/** Toàn bộ khối hình thị trấn, theo từng vật liệu */
export function buildTown() {
  const k: Kit = new GeoKit<TownMat>()
  const rand = mulberry32(2026)
  LOTS.forEach((lot, i) => shophouse(k, lot, i, rand))
  arch(k, LOTS.length)
  streetFurniture(k)
  return k.build()
}
