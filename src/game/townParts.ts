import * as THREE from 'three'
import { board } from './meshUtils'
import { GeoKit, at, tubeBetween } from './geoKit'
import { mulberry32 } from './terrain'
import { wholeBike } from './bikeModel'
import { BIKE_IDS } from './bikes'
import { LAND } from './config'
import { ARCH_PILLARS, DISPLAY_DEPTH, FOUNTAIN, HEDGE_X, LAMPS, LOTS, PARK_Z1, STREET_TREES, TOWN, type Lot, type LotKind } from './town'

/*
 * Dựng toàn bộ hình khối thị trấn (nhà phố, mặt đường, vỉa hè, cổng chào, đèn, cây, hàng bày trước cửa)
 * thành một khối hình cho mỗi vật liệu. Màu từng phần nằm trong màu đỉnh nên cả thị trấn chỉ tốn ~9 lệnh vẽ.
 * Chạy một lần lúc nạp cảnh.
 */

export type TownMat = 'plaster' | 'paint' | 'glass' | 'roof' | 'wood' | 'awning' | 'sign' | 'street' | 'paving'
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

/** Mặt phẳng nằm ngang (mặt đường), UV theo mét / `tile` */
function groundPlane(w: number, d: number, tile: number) {
  const g = new THREE.PlaneGeometry(w, d)
  g.rotateX(-Math.PI / 2)
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tile, (uv.getY(i) * d) / tile)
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
  const trim = '#f3eee4'
  const shutter = darker(lot.awning, 0.9)

  // tường hai bên, tường sau, mặt tiền các tầng trên
  for (const s of [1, -1]) put('plaster', wallBox(0.3, H, D), wall, at(s * (W / 2 - 0.15), H / 2, 0))
  put('plaster', wallBox(W - 0.6, H, 0.3), wall, at(0, H / 2, -D / 2 + 0.15))
  put('plaster', wallBox(W - 0.6, H - G, 0.3), wall, at(0, G + (H - G) / 2, zf - 0.15))
  // tầng trệt: hai trụ, dải biển hiệu phía trên cửa
  for (const s of [1, -1]) put('plaster', wallBox(0.5, G, 0.36), wall, at(s * (W / 2 - 0.25), G / 2, zf - 0.17))
  put('paint', box(W, 0.6, 0.38), darker(wall, 0.85), at(0, G - 0.3, zf - 0.17))

  // gian hàng lõm vào trong: tường trong, sàn gạch, trần
  const RD = 2.6
  put('plaster', wallBox(W - 1, G - 0.6, 0.1), '#f4efe4', at(0, (G - 0.6) / 2, zf - RD))
  put('paint', box(W - 1, 0.05, RD), '#cdbfa8', at(0, 0.025, zf - RD / 2))
  put('paint', box(W - 1, 0.08, RD), '#f2eee6', at(0, G - 0.64, zf - RD / 2))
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
    put('paint', box(W, 0.2, D), '#8d8a85', at(0, H + 0.1, 0))
    put('paint', box(W + 0.1, 0.16, 0.5), trim, at(0, H + 0.05, zf - 0.05))
    put('plaster', wallBox(W, 0.75, 0.25), wall, at(0, H + 0.45, zf - 0.125))
    put('paint', box(W + 0.15, 0.1, 0.4), trim, at(0, H + 0.85, zf - 0.12))
    for (const s of [1, -1]) put('plaster', wallBox(0.25, 0.5, D - 0.25), wall, at(s * (W / 2 - 0.125), H + 0.35, -0.125))
    put('plaster', wallBox(W - 0.5, 0.5, 0.25), wall, at(0, H + 0.35, -D / 2 + 0.125))
  } else {
    const rise = 1.9
    const a = Math.atan2(rise, D / 2)
    const len = (D / 2 + 0.45) / Math.cos(a)
    for (const s of [1, -1]) {
      // mái dốc trước / sau: tâm ở giữa đoạn từ nóc xuống mép mái (đua ra 0.45 m)
      const cz = s * ((D / 2 + 0.45) / 2)
      const cy = H + rise - ((D / 2 + 0.45) / 2) * Math.tan(a)
      put('roof', board(W + 0.5, 0.08, len, 'z', 2.4), '#e7c3ad', at(0, cy, cz, s * a))
      // đầu hồi tam giác
      const tri = new THREE.Shape([new THREE.Vector2(-D / 2, 0), new THREE.Vector2(D / 2, 0), new THREE.Vector2(0, rise)])
      const gable = new THREE.ExtrudeGeometry(tri, { depth: 0.3, bevelEnabled: false })
      const uv = gable.attributes.uv as THREE.BufferAttribute
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 3, uv.getY(i) / 3)
      put('plaster', gable, wall, at(s > 0 ? W / 2 - 0.3 : -W / 2, H, 0, 0, Math.PI / 2))
    }
    put('roof', box(W + 0.5, 0.14, 0.3), '#c99a82', at(0, H + rise + 0.02, 0))
    put('paint', box(W + 0.1, 0.16, 0.5), trim, at(0, H + 0.05, zf - 0.05))
  }

  // tiệm cá: sạp cá (FishShop) đứng sát mặt tiền đã có mái hiên và biển riêng
  if (lot.kind === 'fish') return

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
    const c = i % 2 ? '#f6f1e6' : lot.awning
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

  // biển hiệu trên dải tường phía trên cửa
  put('paint', box(W - 1.3, 0.52, 0.06), darker(lot.awning, 0.55), at(0, G - 0.3, zf + 0.05))
  put('sign', signPlane(W - 1.45, 0.42, cell), '#ffffff', at(0, G - 0.3, zf + 0.085))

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

/** Mặt đường nhựa, vạch kẻ, vạch qua đường, vỉa hè lát gạch, bó vỉa */
function street(k: Kit) {
  const len = TOWN.z1 - TOWN.z0
  const cz = (TOWN.z0 + TOWN.z1) / 2
  const y = TOWN.ground
  k.add('street', groundPlane(TOWN.streetHalf * 2, len, 4), '#5a5b60', at(TOWN.x, y + 0.015, cz))
  for (let z = TOWN.z0 + 5; z < TOWN.z1 - 1; z += 4) k.add('paint', box(0.13, 0.012, 1.8), '#ece6d6', at(TOWN.x, y + 0.02, z))
  // vạch qua đường ngay sau cổng chào
  for (let x = -TOWN.streetHalf + 0.6; x < TOWN.streetHalf - 0.3; x += 0.9) k.add('paint', box(0.45, 0.012, 2.2), '#ece6d6', at(TOWN.x + x, y + 0.02, TOWN.archZ + 2.6))
  for (const s of [1, -1]) {
    const wx = TOWN.x + s * (TOWN.streetHalf + TOWN.walk / 2)
    k.add('paving', board(TOWN.walk, 0.05, len, 'z', 2, false), '#e4ddd0', at(wx, y + 0.025, cz))
    k.add('paint', box(0.16, 0.08, len), '#b8b4aa', at(TOWN.x + s * (TOWN.streetHalf + 0.08), y + 0.04, cz))
  }
}

/** Cột đèn đường và cây xanh trên vỉa hè */
function streetFurniture(k: Kit, rand: () => number) {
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
    k.add('paint', new THREE.CylinderGeometry(0.08, 0.12, 2.4, 7), '#6b4f36', at(p.x, y + 1.2, p.z))
    for (let i = 0; i < 4; i++) {
      const a = i * 2.1 + rand()
      const r = 0.75 + rand() * 0.3
      const g = ['#4f7d3a', '#5d8c42', '#46733a'][i % 3]
      k.add('paint', fruit(r), g, at(p.x + Math.cos(a) * 0.4 * (i ? 1 : 0), y + 2.7 + (i ? 0 : 0.5) + rand() * 0.3, p.z + Math.sin(a) * 0.4 * (i ? 1 : 0)))
    }
  }
}

/** Hàng rào cây xén thấp chạy từ (x0, z0) tới (x1, z1): khối hộp + các bụi tròn nhô lên cho mềm */
function hedge(k: Kit, x0: number, z0: number, x1: number, z1: number, rand: () => number) {
  const len = Math.hypot(x1 - x0, z1 - z0)
  const ry = Math.atan2(x1 - x0, z1 - z0)
  const y = TOWN.ground
  k.add('plaster', wallBox(0.9, 1.15, len), '#4d7a36', at((x0 + x1) / 2, y + 0.575, (z0 + z1) / 2, 0, ry))
  for (let t = 0.6; t < len; t += 1.3) {
    const f = t / len
    const g = ['#4d7a36', '#57853c', '#466f31'][Math.floor(rand() * 3)]
    k.add('paint', fruit(0.62 + rand() * 0.15), g, at(x0 + (x1 - x0) * f, y + 1.05, z0 + (z1 - z0) * f, 0, rand() * 3, 0, 1, 0.75, 1))
  }
}

/** Cuối phố: quảng trường lát gạch tròn, đài phun nước, ghế đá; hàng rào cây bao quanh thị trấn */
function park(k: Kit, rand: () => number) {
  const y = TOWN.ground
  const { x, z, r } = FOUNTAIN
  // sân lát gạch nối liền mặt đường
  // (cao hơn vỉa hè một chút để không nhấp nháy chỗ chồng lên nhau)
  k.add('paving', new THREE.CylinderGeometry(4.8, 4.8, 0.065, 40), '#e4ddd0', at(x, y + 0.0325, z))
  // bồn nước: thành đá, mặt nước, trụ giữa và chén trên
  const ring = new THREE.LatheGeometry([new THREE.Vector2(r - 0.3, 0), new THREE.Vector2(r, 0), new THREE.Vector2(r, 0.55), new THREE.Vector2(r - 0.3, 0.55), new THREE.Vector2(r - 0.3, 0)], 40)
  k.add('plaster', ring, '#ece4d4', at(x, y, z))
  k.add('glass', new THREE.CylinderGeometry(r - 0.3, r - 0.3, 0.04, 40), '#5f8fa8', at(x, y + 0.42, z))
  k.add('plaster', new THREE.CylinderGeometry(0.22, 0.3, 1.6, 14), '#ece4d4', at(x, y + 0.8, z))
  k.add('plaster', new THREE.CylinderGeometry(0.85, 0.3, 0.3, 24), '#ece4d4', at(x, y + 1.7, z))
  k.add('glass', new THREE.CylinderGeometry(0.75, 0.75, 0.03, 24), '#5f8fa8', at(x, y + 1.84, z))
  k.add('plaster', new THREE.SphereGeometry(0.16, 12, 8), '#ece4d4', at(x, y + 2.0, z))
  // ghế đá hai bên quảng trường, nhìn vào đài phun nước
  for (const s of [1, -1]) {
    const bx = x + s * 3.9
    k.add('wood', board(0.5, 0.07, 2, 'z'), '#a87b55', at(bx, y + 0.45, z - 1, 0, 0, 0))
    k.add('wood', board(0.07, 0.45, 2, 'z'), '#a87b55', at(bx + s * 0.25, y + 0.72, z - 1))
    for (const dz of [-0.8, 0.8]) k.add('paint', box(0.45, 0.42, 0.08), '#3a3a3a', at(bx, y + 0.21, z - 1 + dz))
  }
  // hàng rào cây: hai bên thị trấn (từ hàng rào nông trại) và ngang cuối công viên
  for (const s of [1, -1]) hedge(k, TOWN.x + s * HEDGE_X, LAND.z1 + 0.6, TOWN.x + s * HEDGE_X, PARK_Z1, rand)
  hedge(k, TOWN.x - HEDGE_X, PARK_Z1, TOWN.x + HEDGE_X, PARK_Z1, rand)
}

/** Toàn bộ khối hình thị trấn, theo từng vật liệu */
export function buildTown() {
  const k: Kit = new GeoKit<TownMat>()
  const rand = mulberry32(2026)
  LOTS.forEach((lot, i) => shophouse(k, lot, i, rand))
  arch(k, LOTS.length)
  street(k)
  streetFurniture(k, rand)
  park(k, rand)
  return k.build()
}
