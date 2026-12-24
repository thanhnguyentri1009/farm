import * as THREE from 'three'
import { GeoKit, at } from '../engine/geoKit'
import { board } from '../engine/meshUtils'
import { ATLAS, atlasPlane } from './atlas'
import { BELL_SLABS, GUILD, WALLS, type Box, type Wall, wallBoxes } from './layout'
import { C, type GuildMat, type Kit, ball, box, boxAt, boxB, cyl } from './kit'
import { buildCourtyard } from './courtyard'

/*
 * Ngoại thất Hội Mạo Hiểm Giả: tầng 1 đá xám ấm (đá góc to, sáng), tầng 2 vữa kem khung gỗ lộ (có thanh chéo),
 * mái hai dốc 45° ngói xanh đậm với 3 cửa sổ mái, tháp chuông mái chóp, ống khói, biển tên lớn, khiên, cờ.
 * Dựng một lần thành vài khối hình (mỗi vật liệu một khối).
 */

const { hx: HX, hz: HZ, eave: EAVE, ridge: RIDGE, floor2: U, overhang: OH } = GUILD
const T = GUILD.tower
const TCX = (T.x0 + T.x1) / 2
const TCZ = (T.z0 + T.z1) / 2
const TIM = 0.16 // bề rộng thanh gỗ khung
const OUT = 0.06 // gỗ nhô khỏi mặt tường

/** Tường vỏ ngoài (đá hoặc có mặt ngoài) thuộc ngoại thất; vách ngăn trong thuộc nội thất */
export const isShell = (w: Wall) => w.mat === 'stone' || w.outside !== undefined

/** Điểm trên mặt ngoài của tường: (dọc tường s, cao y, nhô ra n) → toạ độ cục bộ */
function facePoint(w: Wall, s: number, n: number) {
  const o = w.outside ?? 1
  const off = w.at + o * (w.t / 2 + n)
  return w.axis === 'x' ? { x: s, z: off } : { x: off, z: s }
}

/** Thanh gỗ / gờ chạy dọc mặt ngoài tường, từ s0 tới s1 */
function faceBar(k: Kit, mat: GuildMat, color: string, w: Wall, s0: number, s1: number, y0: number, y1: number, depth = OUT) {
  const o = w.outside ?? 1
  const a = w.at + o * (w.t / 2 - 0.02)
  const b = w.at + o * (w.t / 2 + depth)
  if (w.axis === 'x') box(k, mat, color, s0, s1, y0, y1, Math.min(a, b), Math.max(a, b), 'x')
  else box(k, mat, color, Math.min(a, b), Math.max(a, b), y0, y1, s0, s1, 'z')
}

/** Thanh chéo trên mặt tường, từ (s0, y0) tới (s1, y1) */
function faceBrace(k: Kit, w: Wall, s0: number, y0: number, s1: number, y1: number) {
  const len = Math.hypot(s1 - s0, y1 - y0)
  const ang = Math.atan2(y1 - y0, s1 - s0)
  const p = facePoint(w, (s0 + s1) / 2, OUT / 2 - 0.01)
  const m = w.axis === 'x' ? at(p.x, (y0 + y1) / 2, p.z, 0, 0, ang) : at(p.x, (y0 + y1) / 2, p.z, -ang, 0, 0)
  if (w.axis === 'x') boxAt(k, 'wood', C.darkWood, len, TIM, OUT + 0.02, m, 'x')
  else boxAt(k, 'wood', C.darkWood, OUT + 0.02, TIM, len, m, 'z')
}

/** Kính ô nhỏ + khung + bệ cho mọi lỗ cửa sổ trên tường */
function windows(k: Kit, w: Wall) {
  for (const h of w.holes) {
    if (h.door) continue
    const hw = h.w / 2
    const glass = atlasFree(h.w, h.y1 - h.y0)
    const m = w.axis === 'x' ? at(h.c, (h.y0 + h.y1) / 2, w.at) : at(w.at, (h.y0 + h.y1) / 2, h.c, 0, Math.PI / 2, 0)
    k.add('glass', glass, null, m)
    // khung gỗ sẫm ở mặt ngoài
    faceBar(k, 'wood', C.darkWood, w, h.c - hw - 0.1, h.c - hw + 0.02, h.y0 - 0.06, h.y1 + 0.06, 0.07)
    faceBar(k, 'wood', C.darkWood, w, h.c + hw - 0.02, h.c + hw + 0.1, h.y0 - 0.06, h.y1 + 0.06, 0.07)
    faceBar(k, 'wood', C.darkWood, w, h.c - hw - 0.1, h.c + hw + 0.1, h.y1 - 0.02, h.y1 + 0.1, 0.07)
    // đố giữa
    faceBar(k, 'wood', C.darkWood, w, h.c - 0.03, h.c + 0.03, h.y0, h.y1, 0.03)
    faceBar(k, 'wood', C.darkWood, w, h.c - hw, h.c + hw, (h.y0 + h.y1) / 2 + 0.15, (h.y0 + h.y1) / 2 + 0.21, 0.03)
    // bệ đá (tầng 1) / bệ gỗ (tầng 2)
    const sill = w.mat === 'stone' ? C.quoin : C.darkWood
    faceBar(k, w.mat === 'stone' ? 'stone' : 'wood', sill, w, h.c - hw - 0.18, h.c + hw + 0.18, h.y0 - 0.14, h.y0, 0.14)
  }
}

/** Mặt kính: UV theo mét để ô kính chì có cùng kích thước ở mọi cửa sổ */
function atlasFree(w: number, h: number) {
  const g = new THREE.PlaneGeometry(w, h)
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * 3, uv.getY(i) * h * 3)
  return g
}

/** Khung gỗ lộ của tầng 2: cột ở mép cửa sổ và góc, thanh ngang trên / dưới cửa sổ, thanh chéo ở ô đặc */
function halfTimber(k: Kit, w: Wall) {
  const wins = w.holes.filter((h) => !h.door || h.y0 >= U).sort((a, b) => a.c - b.c)
  const posts: number[] = [w.from + TIM / 2, w.to - TIM / 2]
  for (const h of wins) posts.push(h.c - h.w / 2 - 0.1 - TIM / 2, h.c + h.w / 2 + 0.1 + TIM / 2)
  posts.sort((a, b) => a - b)
  // thêm cột trung gian cho ô rộng
  const all: number[] = []
  for (let i = 0; i < posts.length; i++) {
    all.push(posts[i])
    const next = posts[i + 1]
    if (next === undefined) break
    const n = Math.floor((next - posts[i]) / 1.7)
    for (let j = 1; j <= n; j++) all.push(posts[i] + ((next - posts[i]) * j) / (n + 1))
  }
  const RAIL_LO = 5.2
  const RAIL_HI = 7.08
  for (const s of all) faceBar(k, 'wood', C.darkWood, w, s - TIM / 2, s + TIM / 2, U, EAVE)
  faceBar(k, 'wood', C.darkWood, w, w.from, w.to, U - 0.05, U + 0.2)
  faceBar(k, 'wood', C.darkWood, w, w.from, w.to, EAVE - 0.22, EAVE + 0.02)
  faceBar(k, 'wood', C.darkWood, w, w.from, w.to, RAIL_LO, RAIL_LO + TIM)
  faceBar(k, 'wood', C.darkWood, w, w.from, w.to, RAIL_HI, RAIL_HI + TIM)
  // thanh chéo trong các ô không có cửa sổ (đổi chiều xen kẽ cho đẹp)
  for (let i = 0; i + 1 < all.length; i++) {
    const a = all[i] + TIM / 2
    const b = all[i + 1] - TIM / 2
    if (b - a < 0.5) continue
    const mid = (a + b) / 2
    if (wins.some((h) => Math.abs(mid - h.c) < h.w / 2 + 0.2)) continue
    if (i % 2) faceBrace(k, w, a, RAIL_LO + TIM, b, RAIL_HI)
    else faceBrace(k, w, a, RAIL_HI, b, RAIL_LO + TIM)
  }
}

/** Đá góc: khối to sáng màu, dài ngắn xen kẽ */
function quoins(k: Kit, cx: number, cz: number, sx: number, sz: number, top: number) {
  const CH = 0.45
  let i = 0
  for (let y = GUILD.ground; y < top - 0.05; y += CH, i++) {
    const a = i % 2 ? 0.9 : 0.5
    const b = i % 2 ? 0.5 : 0.9
    const y1 = Math.min(top, y + CH - 0.03)
    // box() chỉ cần hai mép, thứ tự nào cũng được
    box(k, 'stone', C.quoin, cx - sx * a, cx + sx * 0.04, y, y1, cz, cz + sz * 0.04, 'x')
    box(k, 'stone', C.quoin, cx, cx + sx * 0.04, y, y1, cz - sz * b, cz + sz * 0.04, 'z')
  }
}

/** Tấm mái nghiêng 45° giữa hai điểm z (cùng một dốc), từ x0 tới x1 */
function roofSlab(k: Kit, x0: number, x1: number, za: number, zb: number, color = C.tile) {
  const side = za + zb > 0 ? 1 : -1
  const len = Math.abs(zb - za) * Math.SQRT2
  const zc = (za + zb) / 2
  const th = 0.25
  // mặt trên ở y = ridge - |z| + 0.1; tâm tấm lùi xuống theo pháp tuyến
  const yc = RIDGE - Math.abs(zc) + 0.1 - (th / 2) * Math.SQRT2 * 0.5
  const zz = zc - side * (th / 2) * Math.SQRT1_2
  k.add('roof', board(x1 - x0, th, len, 'z', 2, false), color, at((x0 + x1) / 2, yc, zz, side * (Math.PI / 4), 0, 0))
}

/** Tường hồi tam giác (vữa) ở đầu nhà, x = mặt tường */
function gable(k: Kit, x: number, outSign: number) {
  const s = new THREE.Shape()
  s.moveTo(-HZ, EAVE)
  s.lineTo(HZ, EAVE)
  s.lineTo(0, RIDGE)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: GUILD.ext, bevelEnabled: false })
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 3, uv.getY(i) / 3)
  // hình nằm trên mặt XY, đùn theo +Z → xoay để X thành z, Z thành -x
  k.add('plaster', g, C.plaster, at(x + GUILD.ext, 0, 0, 0, -Math.PI / 2, 0))
  // khung gỗ hồi
  const fx = x + (outSign > 0 ? GUILD.ext + OUT / 2 - 0.01 : -OUT / 2 + 0.01)
  for (const z of [-4.5, -2.25, 0, 2.25, 4.5]) {
    if (outSign > 0 && z < T.z1 + 0.3) continue // phần sau tháp không thấy
    const top = RIDGE - Math.abs(z) - 0.1
    box(k, 'wood', C.darkWood, fx - OUT / 2, fx + OUT / 2, EAVE, top, z - TIM / 2, z + TIM / 2)
  }
  for (const y of [EAVE + 0.02, 10.8]) {
    const half = RIDGE - y - 0.1
    const z0 = outSign > 0 ? Math.max(-half, T.z1) : -half
    box(k, 'wood', C.darkWood, fx - OUT / 2, fx + OUT / 2, y, y + TIM, z0, half, 'z')
  }
  // cửa sổ tròn nhỏ dưới nóc
  const disc = new THREE.CircleGeometry(0.45, 16)
  k.add('glass', disc, null, at(fx + outSign * 0.04, 12.4, 0, 0, (outSign * Math.PI) / 2, 0))
  k.add('wood', new THREE.TorusGeometry(0.5, 0.07, 6, 18), C.darkWood, at(fx + outSign * 0.05, 12.4, 0, 0, Math.PI / 2, 0))
}

/** Cửa sổ mái trên dốc trước */
function dormer(k: Kit, x: number) {
  const zf = 5.6
  box(k, 'plaster', C.plaster, x - 0.9, x + 0.9, 9.3, 11.0, 3.6, zf)
  for (const s of [-1, 1]) box(k, 'wood', C.darkWood, x + s * 0.9 - TIM / 2, x + s * 0.9 + TIM / 2, 9.3, 11.0, zf - 0.02, zf + OUT)
  box(k, 'wood', C.darkWood, x - 0.95, x + 0.95, 10.9, 11.06, zf - 0.02, zf + OUT, 'x')
  k.add('glass', atlasFree(0.9, 1.05), null, at(x, 10.15, zf + 0.01))
  box(k, 'wood', C.darkWood, x - 0.5, x + 0.5, 9.55, 9.65, zf, zf + 0.12, 'x')
  // mái nhỏ hai dốc, nóc chạy theo z
  for (const s of [-1, 1]) {
    k.add('roof', board(1.35, 0.14, 2.9, 'z', 2, false), C.tile, at(x + s * 0.55, 11.45, 4.5, 0, 0, -s * 0.72))
  }
  // mảng hồi tam giác phía trước
  const tri = new THREE.Shape()
  tri.moveTo(-0.95, 0)
  tri.lineTo(0.95, 0)
  tri.lineTo(0, 0.78)
  tri.closePath()
  k.add('plaster', new THREE.ShapeGeometry(tri), C.plaster, at(x, 11.0, zf + 0.01))
}

/** Biển tên, khiên cạnh cửa, hai lá cờ hiệu, mái hiên cửa chính */
function frontage(k: Kit) {
  const zf = HZ
  // khung cửa đá sáng + đá khoá
  for (const s of [-1, 1]) box(k, 'stone', C.quoin, s * 1.2, s * 1.58, GUILD.ground, 3.0, zf - 0.05, zf + 0.1)
  box(k, 'stone', C.quoin, -1.62, 1.62, 3.0, 3.42, zf - 0.05, zf + 0.12, 'x')
  box(k, 'stone', '#c9bfac', -0.26, 0.26, 2.9, 3.6, zf, zf + 0.2)
  // ba bậc thềm
  box(k, 'stone', C.quoin, -2, 2, -0.15, 0, zf, zf + 0.5, 'x')
  box(k, 'stone', '#a39a8a', -2, 2, -0.3, -0.15, zf, zf + 0.95, 'x')
  box(k, 'stone', C.plinth, -2, 2, GUILD.ground - 0.05, -0.3, zf, zf + 1.4, 'x')
  // mái hiên nhỏ trên cửa: hai con sơn chéo + mái hai dốc
  for (const s of [-1, 1]) {
    boxAt(k, 'wood', C.darkWood, 0.14, 0.14, 1.5, at(s * 1.75, 3.55, zf + 0.55, -0.65, 0, 0), 'z')
    box(k, 'wood', C.darkWood, s * 1.75 - 0.08, s * 1.75 + 0.08, 3.75, 3.95, zf, zf + 1.3, 'z')
    k.add('roof', board(2.1, 0.12, 1.55, 'z', 2, false), C.tile, at(s * 0.9, 4.5, zf + 0.72, 0, 0, -s * 0.55))
  }
  // đèn lồng hai bên cửa
  for (const s of [-1, 1]) {
    box(k, 'brass', C.iron, s * 1.95 - 0.04, s * 1.95 + 0.04, 2.55, 2.6, zf, zf + 0.35, 'z')
    box(k, 'brass', C.iron, s * 1.95 - 0.13, s * 1.95 + 0.13, 2.25, 2.55, zf + 0.22, zf + 0.48)
    box(k, 'fire', C.fire, s * 1.95 - 0.09, s * 1.95 + 0.09, 2.28, 2.52, zf + 0.26, zf + 0.44)
  }
  // biển tên lớn giữa tầng 2
  box(k, 'wood', C.darkWood, -3.45, 3.45, 5.2, 7.0, zf, zf + 0.14, 'x')
  box(k, 'brass', C.brass, -3.5, 3.5, 6.95, 7.05, zf + 0.02, zf + 0.18, 'x')
  box(k, 'brass', C.brass, -3.5, 3.5, 5.15, 5.25, zf + 0.02, zf + 0.18, 'x')
  k.add('sign', atlasPlane(6.6, 1.65, ATLAS.title), null, at(0, 6.1, zf + 0.16))
  // khiên gỗ có la bàn + lông vũ bắt chéo, treo cạnh cửa
  box(k, 'brass', C.iron, 2.25, 2.33, 2.95, 3.25, zf, zf + 0.12)
  k.add('sign', atlasPlane(1.15, 1.15, ATLAS.shield), null, at(2.3, 2.3, zf + 0.06))
  // hai lá cờ hiệu treo dưới mái
  for (const s of [-1, 1]) {
    const bx = s * 6.2
    k.add('brass', new THREE.CylinderGeometry(0.035, 0.035, 1.3, 6), C.iron, at(bx, 7.72, zf + 0.25, 0, 0, Math.PI / 2))
    for (const e of [-1, 1]) box(k, 'brass', C.iron, bx + e * 0.6 - 0.03, bx + e * 0.6 + 0.03, 7.6, 7.8, zf, zf + 0.28, 'z')
    k.add('sign', atlasPlane(1.05, 2.1, ATLAS.banner), null, at(bx, 6.66, zf + 0.27))
  }
}

/** Tháp chuông: gờ đỉnh, mái chóp bốn mặt, quả cầu + chong chóng gió, sàn chuông, xà và chuông đồng */
function tower(k: Kit) {
  box(k, 'stone', C.quoin, T.x0 - 0.12, T.x1 + 0.12, T.top - 0.3, T.top + 0.1, T.z0 - 0.12, T.z1 + 0.12, 'x')
  box(k, 'stone', C.quoin, T.x0 - 0.06, T.x1 + 0.06, 13.1, 13.3, T.z0 - 0.06, T.z1 + 0.06, 'x')
  const r = (T.x1 - T.x0) / 2 + 0.45
  const cone = new THREE.ConeGeometry(r * Math.SQRT2, T.spire - T.top - 0.1, 4, 1)
  k.add('roof', cone, C.tile, at(TCX, (T.spire + T.top + 0.1) / 2, TCZ, 0, Math.PI / 4, 0))
  ball(k, 'brass', C.brass, TCX, T.spire + 0.1, TCZ, 0.16)
  cyl(k, 'brass', C.brass, TCX, T.spire, TCZ, 0.03, 1.2, 6)
  box(k, 'brass', C.brass, TCX - 0.5, TCX + 0.5, T.spire + 0.85, T.spire + 0.9, TCZ - 0.02, TCZ + 0.02, 'x')
  box(k, 'brass', C.brass, TCX + 0.35, TCX + 0.55, T.spire + 0.78, T.spire + 0.97, TCZ - 0.015, TCZ + 0.015)
  // sàn tầng chuông + lan can thấp (bệ các ô mở)
  for (const b of BELL_SLABS) box(k, 'wood', C.floorWood, b.x0, b.x1, T.bell - 0.3, T.bell, b.z0, b.z1, 'x')
  // xà treo chuông và chuông đồng
  box(k, 'wood', C.darkWood, T.x0 + 0.4, T.x1 - 0.4, 16.0, 16.25, TCZ - 0.1, TCZ + 0.1, 'x')
  const pts = [
    [0.05, 0], [0.62, 0], [0.6, 0.1], [0.48, 0.3], [0.4, 0.7], [0.37, 1.0], [0.28, 1.15], [0.05, 1.2],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  k.add('brass', new THREE.LatheGeometry(pts, 14), C.brass, at(TCX, 14.75, TCZ))
  ball(k, 'brass', C.iron, TCX, 14.85, TCZ, 0.09)
  cyl(k, 'brass', C.iron, TCX, 15.95, TCZ, 0.04, 0.1, 6)
}

/** Ống khói sát tường tây, có nắp và hai ống gốm */
function chimney(k: Kit) {
  const z = GUILD.chimneyZ
  box(k, 'stone', C.stone, -HX - 1.1, -HX + 0.05, GUILD.ground, 16.3, z - 0.7, z + 0.7)
  box(k, 'stone', C.quoin, -HX - 1.22, -HX + 0.12, 16.3, 16.55, z - 0.82, z + 0.82)
  for (const dz of [-0.28, 0.28]) cyl(k, 'paint', '#7a4a35', -HX - 0.55, 16.55, z + dz, 0.16, 0.45, 8, 0.13)
}

export type GuildGeos = Partial<Record<GuildMat, THREE.BufferGeometry>>

/** Dựng toàn bộ ngoại thất + sân trước; trả về khối hình theo vật liệu và hộp chặn đường của sân */
export function buildGuildExterior(): { geos: GuildGeos; blocks: Box[] } {
  const kit = new GeoKit<GuildMat>()
  const k: Kit = kit
  const shell = WALLS.filter(isShell)
  for (const w of shell) {
    const color = w.mat === 'stone' ? C.stone : C.plaster
    for (const b of wallBoxes(w)) boxB(k, w.mat, color, b, w.axis === 'x' ? 'x' : 'z')
    windows(k, w)
    if (w.mat === 'plaster') halfTimber(k, w)
  }
  // sàn tầng 1 (che lớp đất), chân tường, gờ gỗ ngăn tầng
  box(k, 'wood', C.floorWood, -HX, HX, GUILD.ground, 0, -HZ, HZ, 'x')
  box(k, 'stone', C.plinth, T.x0, T.x1, GUILD.ground, 0, T.z0, T.z1)
  for (const [x0, x1, z0, z1] of [
    [-HX - 0.08, HX + 0.08, HZ, HZ + 0.08],
    [-HX - 0.08, T.x1 + 0.08, -HZ - 0.08, -HZ],
    [-HX - 0.08, -HX, -HZ, HZ],
    [HX, HX + 0.08, T.z1, HZ],
    [T.x1, T.x1 + 0.08, T.z0, T.z1],
    [HX, T.x1, T.z1, T.z1 + 0.08],
  ]) box(k, 'stone', C.plinth, x0, x1, GUILD.ground - 0.02, -0.1, z0, z1)
  quoins(k, -HX, HZ, -1, 1, U)
  quoins(k, HX, HZ, 1, 1, U)
  quoins(k, -HX, -HZ, -1, -1, U)
  quoins(k, T.x1, T.z0, 1, -1, T.top - 0.3)
  quoins(k, T.x1, T.z1, 1, 1, T.top - 0.3)

  // mái chính: dốc trước, dốc sau (dốc sau dừng ở mép tháp), nóc, diềm
  roofSlab(k, -HX - OH, HX + OH, 0, HZ + OH)
  roofSlab(k, -HX - OH, T.x0, -HZ - OH, 0)
  roofSlab(k, T.x0, HX + OH, T.z1, 0)
  k.add('roof', board(2 * HX + 2 * OH + 0.1, 0.3, 0.3, 'x', 2, false), '#22323d', at(0, RIDGE + 0.08, 0, Math.PI / 4, 0, 0))
  for (const s of [-1, 1]) box(k, 'wood', C.darkWood, -HX - OH, HX + OH, EAVE - 0.95, EAVE - 0.75, s * (HZ + OH) - 0.06, s * (HZ + OH) + 0.06, 'x')
  gable(k, -HX, -1)
  gable(k, HX - GUILD.ext, 1)
  for (const x of [-5, 0, 5]) dormer(k, x)

  frontage(k)
  tower(k)
  chimney(k)
  const blocks = buildCourtyard(k)
  return { geos: kit.build(), blocks }
}
