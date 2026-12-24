import * as THREE from 'three'
import { GeoKit, at, tubeBetween } from '../engine/geoKit'
import { mulberry32 } from '../engine/random'
import { ATLAS, atlasPlane } from './atlas'
import { GUILD, IX, IZ, STAIR_RECT, UPPER_SLABS, WALLS, type Box, wallBoxes } from './layout'
import { C, type GuildMat, type Kit, ball, box, boxAt, boxB, candle, cyl, solid } from './kit'
import { barrelLying, bench, chair, mug, sconce, stool, table, tavernTable } from './furniture'
import { isShell, type GuildGeos } from './exterior'
import { buildUpperFloor } from './upper'

/*
 * Nội thất tầng 1 + khung trong (vách ngăn, sàn tầng 2, cầu thang, lan can, vì kèo, đèn chùm).
 * Chỉ hiện khi người chơi ở gần / trong hội (AdventurersGuild bật tắt), nên không tốn lệnh vẽ khi ở xa.
 */

const U = GUILD.floor2
const H1 = U - GUILD.slab
const S = GUILD.stair
const A = GUILD.atrium

/** Vách ngăn trong + khung cửa gỗ quanh lỗ cửa */
function partitions(k: Kit) {
  for (const w of WALLS) {
    if (isShell(w)) continue
    for (const b of wallBoxes(w)) boxB(k, 'plaster', C.plaster, b, w.axis === 'x' ? 'x' : 'z')
    // chân tường gỗ sẫm
    const t = w.t / 2 + 0.02
    if (w.axis === 'x') box(k, 'wood', C.darkWood, w.from, w.to, w.y0, w.y0 + 0.14, w.at - t, w.at + t, 'x')
    else box(k, 'wood', C.darkWood, w.at - t, w.at + t, w.y0, w.y0 + 0.14, w.from, w.to, 'z')
    for (const h of w.holes) {
      if (!h.door) continue
      const d = w.t / 2 + 0.03
      const jamb = (c: number) =>
        w.axis === 'x' ? box(k, 'wood', C.darkWood, c - 0.06, c + 0.06, h.y0, h.y1 + 0.1, w.at - d, w.at + d) : box(k, 'wood', C.darkWood, w.at - d, w.at + d, h.y0, h.y1 + 0.1, c - 0.06, c + 0.06)
      jamb(h.c - h.w / 2 - 0.06)
      jamb(h.c + h.w / 2 + 0.06)
      if (w.axis === 'x') box(k, 'wood', C.darkWood, h.c - h.w / 2 - 0.12, h.c + h.w / 2 + 0.12, h.y1, h.y1 + 0.12, w.at - d, w.at + d, 'x')
      else box(k, 'wood', C.darkWood, w.at - d, w.at + d, h.y1, h.y1 + 0.12, h.c - h.w / 2 - 0.12, h.c + h.w / 2 + 0.12, 'z')
    }
  }
}

/** Sàn tầng 2: ván sàn, dầm lộ dưới trần tầng 1, viền quanh ô thông tầng */
function upperSlabs(k: Kit) {
  for (const r of UPPER_SLABS) {
    box(k, 'wood', C.floorWood, r.x0, r.x1, H1, U, r.z0, r.z1, 'x')
    // dầm chạy theo z, mỗi 1.5 m
    for (let x = Math.ceil((r.x0 + 0.3) / 1.5) * 1.5; x < r.x1 - 0.2; x += 1.5) box(k, 'wood', C.darkWood, x - 0.09, x + 0.09, H1 - 0.22, H1, r.z0, r.z1, 'z')
  }
  // viền gỗ dày quanh ô thông tầng
  box(k, 'wood', C.darkWood, A.x0 - 0.12, A.x1 + 0.12, H1 - 0.3, U + 0.02, A.z0 - 0.12, A.z0, 'x')
  box(k, 'wood', C.darkWood, A.x0 - 0.12, A.x1 + 0.12, H1 - 0.3, U + 0.02, A.z1, A.z1 + 0.12, 'x')
  box(k, 'wood', C.darkWood, A.x0 - 0.12, A.x0, H1 - 0.3, U + 0.02, A.z0, A.z1, 'z')
  box(k, 'wood', C.darkWood, A.x1, A.x1 + 0.12, H1 - 0.3, U + 0.02, A.z0, A.z1, 'z')
  // cột gỗ lớn đỡ bốn góc ô thông tầng
  for (const [x, z] of [[A.x0, A.z0], [A.x1, A.z0], [A.x0, A.z1], [A.x1, A.z1]]) box(k, 'wood', C.darkWood, x - 0.16, x + 0.16, 0, H1, z - 0.16, z + 0.16)
}

/** Lan can: tay vịn + song chắn từ (x0,z0) tới (x1,z1) ở độ cao sàn y */
function railing(k: Kit, x0: number, z0: number, x1: number, z1: number, y0: number, y1: number) {
  const len = Math.hypot(x1 - x0, z1 - z0, y1 - y0)
  const n = Math.max(2, Math.round(len / 0.22))
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const x = x0 + (x1 - x0) * t
    const z = z0 + (z1 - z0) * t
    const y = y0 + (y1 - y0) * t
    const post = i % 6 === 0 || i === n
    const r = post ? 0.06 : 0.025
    box(k, 'wood', C.darkWood, x - r, x + r, y, y + 1.0, z - r, z + r)
  }
  k.add('wood', tubeBetween({ x: x0, y: y0 + 1.04, z: z0 }, { x: x1, y: y1 + 1.04, z: z1 }, 0.055, 6), C.darkWood)
}

/** Cầu thang 25 bậc (24 mặt bậc) đi lên từ tây sang đông, tay vịn phía sảnh */
function stairs(k: Kit) {
  for (let i = 0; i < S.treads; i++) {
    const x0 = S.x0 + i * S.run
    box(k, 'wood', C.floorWood, x0, x0 + S.run, 0, (i + 1) * S.rise, S.z0, S.z1, 'x')
    box(k, 'wood', C.darkWood, x0 - 0.01, x0 + S.run, (i + 1) * S.rise - 0.03, (i + 1) * S.rise + 0.015, S.z0 + 0.04, S.z1 - 0.02, 'z')
  }
  // má cầu thang phía sảnh
  const len = Math.hypot(STAIR_RECT.x1 - STAIR_RECT.x0, U)
  boxAt(k, 'wood', C.darkWood, len, 0.35, 0.08, at((S.x0 + S.x1) / 2, U / 2 + 0.05, S.z0 - 0.02, 0, 0, Math.atan2(U, S.x1 - S.x0)), 'x')
  railing(k, S.x0 + 0.1, S.z0 - 0.02, S.x1, S.z0 - 0.02, 0.18, U)
  // lan can tầng 2: cạnh bắc và cạnh tây ô cầu thang, quanh ô thông tầng
  railing(k, S.x0, S.z0 - 0.06, S.x1, S.z0 - 0.06, U, U)
  railing(k, S.x0, S.z0, S.x0, S.z1, U, U)
  railing(k, A.x0, A.z0, A.x1, A.z0, U, U)
  railing(k, A.x0, A.z1, A.x1, A.z1, U, U)
  railing(k, A.x0, A.z0, A.x0, A.z1, U, U)
  railing(k, A.x1, A.z0, A.x1, A.z1, U, U)
}

/** Vì kèo gỗ lộ dưới mái: kèo nghiêng hai bên, thanh giằng, xà nóc */
function rafters(k: Kit) {
  const R = GUILD.ridge
  for (let x = -IX + 0.3; x <= IX - 0.2; x += 1.6) {
    for (const s of [-1, 1]) {
      const a = { x, y: GUILD.eave, z: s * IZ }
      const b = { x, y: R - 0.45, z: 0 }
      k.add('wood', tubeBetween(a, b, 0.1, 4), C.darkWood)
    }
    box(k, 'wood', C.darkWood, x - 0.08, x + 0.08, 11.3, 11.5, -3.3, 3.3, 'z')
  }
  box(k, 'wood', C.darkWood, -IX, IX, R - 0.65, R - 0.35, -0.12, 0.12, 'x')
  for (const x of [-6.6, 0.2, 6.6]) box(k, 'wood', C.darkWood, x - 0.12, x + 0.12, GUILD.eave - 0.25, GUILD.eave, -IZ, IZ, 'z')
}

/** Đèn chùm sắt lớn giữa sảnh thông tầng */
function chandelier(k: Kit) {
  const [x, y, z] = [0, 6.6, 1]
  for (const r of [1.15, 0.6]) k.add('brass', new THREE.TorusGeometry(r, 0.045, 6, 28), C.iron, at(x, y, z, Math.PI / 2, 0, 0))
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2
    k.add('brass', tubeBetween({ x, y: y + 1.0, z }, { x: x + Math.cos(a) * 1.15, y, z: z + Math.sin(a) * 1.15 }, 0.02, 4), C.iron)
  }
  cyl(k, 'brass', C.iron, x, y + 1.0, z, 0.03, GUILD.ridge - Math.abs(z) - 0.5 - y - 1.0, 5)
  ball(k, 'brass', C.brass, x, y + 1.0, z, 0.12)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    candle(k, x + Math.cos(a) * 1.15, y + 0.04, z + Math.sin(a) * 1.15, 0.16)
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3
    candle(k, x + Math.cos(a) * 0.6, y + 0.04, z + Math.sin(a) * 0.6, 0.14)
  }
}

/** Sảnh chính + quầy tiếp tân + cô tiếp tân (khối đơn giản) */
function hall(k: Kit, rand: () => number) {
  // thảm đỏ viền vàng từ cửa đến quầy
  box(k, 'cloth', C.red, -0.9, 0.9, 0, 0.012, -1.65, IZ - 0.15, 'z')
  for (const s of [-1, 1]) box(k, 'cloth', '#c9a04a', s * 0.9 - 0.06, s * 0.9 + 0.06, 0, 0.016, -1.65, IZ - 0.15, 'z')
  // quầy: thân gỗ sẫm, mặt quầy, ba ô phục vụ có vách và bảng tên
  box(k, 'wood', C.darkWood, -3, 3, 0, 1.04, -2.6, -1.8, 'x')
  box(k, 'wood', C.midWood, -3.08, 3.08, 1.04, 1.1, -2.66, -1.74, 'x')
  for (let x = -2.6; x <= 2.61; x += 1.3) box(k, 'paint', '#5c3b25', x - 0.5, x + 0.5, 0.2, 0.85, -1.79, -1.77)
  for (const x of [-3, -1, 1, 3]) box(k, 'wood', C.darkWood, x - 0.06, x + 0.06, 1.1, 2.35, -2.3, -2.18)
  box(k, 'wood', C.darkWood, -3.1, 3.1, 2.3, 2.66, -2.34, -2.14, 'x')
  k.add('sign', atlasPlane(1.6, 0.4, ATLAS.plaqueDesk), null, at(0, 2.48, -2.13))
  // chuông bàn, sổ ghi chép, bút lông, lọ mực, giấy tờ
  cyl(k, 'brass', C.brass, 1.9, 1.1, -2.1, 0.08, 0.02, 10)
  ball(k, 'brass', C.brass, 1.9, 1.15, -2.1, 0.065, 0.8)
  box(k, 'cloth', C.red, -2.0, -1.4, 1.1, 1.13, -2.35, -1.95, 'x')
  box(k, 'paint', C.paper, -1.98, -1.42, 1.13, 1.145, -2.33, -1.97, 'x')
  cyl(k, 'paint', '#1b1b22', -1.15, 1.1, -2.2, 0.04, 0.07, 8)
  boxAt(k, 'paint', '#f7f4ec', 0.02, 0.3, 0.05, at(-1.12, 1.27, -2.2, 0.3, 0, 0.35))
  for (const x of [-0.3, 0.5]) box(k, 'paint', C.paper, x - 0.15, x + 0.15, 1.1, 1.13 + rand() * 0.05, -2.4, -2.1, 'x')
  // giá hồ sơ phía sau (chừa cửa vào phòng hồ sơ ở x = 0)
  for (const [x0, x1] of [[-3, -0.75], [0.75, 3]]) {
    box(k, 'wood', C.darkWood, x0, x1, 0, 2.4, -3.9, -3.86)
    for (let y = 0.4; y < 2.5; y += 0.5) {
      box(k, 'wood', C.darkWood, x0, x1, y, y + 0.04, -3.9, -3.55, 'x')
      for (let x = x0 + 0.12; x < x1 - 0.1; x += 0.22 + rand() * 0.1) {
        if (rand() < 0.5) k.add('paint', new THREE.CylinderGeometry(0.045, 0.045, 0.3, 6), C.paper, at(x, y + 0.09, -3.72, Math.PI / 2, 0, 0))
        else box(k, 'paint', ['#7a5c3a', '#5b4636', '#8a6d4a'][Math.floor(rand() * 3)], x - 0.08, x + 0.08, y + 0.04, y + 0.36, -3.85, -3.6)
      }
    }
  }
  // cô tiếp tân: váy xanh, tạp dề trắng, tóc nâu buộc
  const nz = -3.05
  box(k, 'paint', '#2d3e66', -0.25, 0.25, 0, 0.95, nz - 0.16, nz + 0.16)
  box(k, 'paint', '#2d3e66', -0.22, 0.22, 0.95, 1.45, nz - 0.13, nz + 0.13)
  box(k, 'paint', '#f4f1ea', -0.17, 0.17, 0.55, 1.3, nz + 0.13, nz + 0.15)
  for (const s of [-1, 1]) box(k, 'paint', '#2d3e66', s * 0.22, s * 0.32, 0.95, 1.42, nz - 0.07, nz + 0.07)
  ball(k, 'paint', '#f1c9a5', 0, 1.66, nz, 0.2)
  ball(k, 'paint', '#6b3f22', 0, 1.75, nz - 0.07, 0.21, 0.92)
  ball(k, 'paint', '#6b3f22', 0, 1.78, nz - 0.22, 0.11)
  for (const s of [-1, 1]) ball(k, 'paint', '#20201f', s * 0.07, 1.68, nz + 0.18, 0.025)
  // đèn tường hai bên cửa chính
  for (const s of [-1, 1]) sconce(k, s * 1.9, 2.5, IZ - 0.02, 0, -1)
}

/** Quán rượu: 5 bàn tròn × 4 ghế, lò sưởi tường tây, quầy bar với ghế cao, kệ cốc, thùng rượu */
function tavern(k: Kit, blocks: Box[], rand: () => number) {
  for (const [x, z] of [[-6.9, 0.6], [-4.3, 0.6], [-7.5, 3.5], [-4.4, 3.5], [-5.95, 5.85]]) tavernTable(k, blocks, x, z)
  // lò sưởi
  const z = GUILD.chimneyZ
  box(k, 'stone', C.plinth, -IX, -8.45, 0, 0.2, z - 1.2, z + 1.2)
  for (const s of [-1, 1]) box(k, 'stone', C.quoin, -IX, -8.75, 0.2, 1.4, z + s * 0.85 - 0.18, z + s * 0.85 + 0.18)
  box(k, 'wood', C.darkWood, -IX, -8.55, 1.4, 1.56, z - 1.3, z + 1.3, 'z')
  box(k, 'stone', C.stone, -IX, -9.0, 1.56, H1, z - 1.0, z + 1.0)
  box(k, 'paint', '#17110c', -IX, -9.4, 0.2, 1.4, z - 0.67, z + 0.67)
  for (const dz of [-0.25, 0.05, 0.3]) k.add('wood', new THREE.CylinderGeometry(0.07, 0.08, 0.9, 6), '#4a2d18', at(-9.1, 0.28, z + dz, Math.PI / 2, 0.4, 0))
  for (const [dx, dz, s] of [[0, 0, 1], [0.1, -0.25, 0.75], [-0.05, 0.27, 0.8], [0.12, 0.15, 0.6]]) {
    k.add('fire', new THREE.ConeGeometry(0.16 * s, 0.55 * s, 6), C.fire, at(-9.1 + dx, 0.36 + 0.27 * s, z + dz))
  }
  for (const dz of [-0.9, 0.9]) candle(k, -8.75, 1.56, z + dz, 0.18)
  cyl(k, 'brass', C.brass, -8.8, 1.56, z, 0.09, 0.2, 8, 0.05)
  solid(blocks, -IX, -8.45, z - 1.25, z + 1.25)
  // quầy bar + ghế cao
  box(k, 'wood', C.darkWood, -8.7, -5, 0, 1.04, -2.6, -2, 'x')
  box(k, 'wood', C.midWood, -8.76, -4.94, 1.04, 1.1, -2.66, -1.94, 'x')
  box(k, 'brass', C.brass, -8.7, -5, 0.18, 0.22, -1.93, -1.88, 'x')
  for (const x of [-8.1, -7.2, -6.3, -5.5]) stool(k, x, 0, -1.6)
  for (let i = 0; i < 5; i++) mug(k, -8.4 + i * 0.25 + rand() * 0.05, 1.1, -2.3)
  // kệ cốc trên tường sau, ba thùng rượu nằm bên dưới
  for (const y of [1.55, 2.05, 2.55]) {
    box(k, 'wood', C.darkWood, -8.3, -4.3, y, y + 0.05, -3.9, -3.62, 'x')
    for (let x = -8.15; x < -4.45; x += 0.24) if (rand() < 0.75) mug(k, x, y + 0.05, -3.76)
  }
  for (const x of [-7.75, -6.85, -5.95]) barrelLying(k, x, 0, -3.48)
  sconce(k, -IX + 0.02, 2.4, -1.0, 1, 0)
  sconce(k, -6.5, 2.4, IZ - 0.02, 0, -1)
}

/** Khu bảng nhiệm vụ: bảng trên tường đông z[0, 5] cao 2.4 m, bàn đọc và ghế dài */
function questArea(k: Kit, blocks: Box[]) {
  const x = IX
  box(k, 'wood', C.darkWood, x - 0.12, x, 0.5, 3.1, -0.1, 5.1)
  box(k, 'paint', '#a57c4f', x - 0.14, x - 0.12, 0.6, 3.0, 0, 5)
  k.add('sign', atlasPlane(4.9, 2.3, ATLAS.notices), null, at(x - 0.15, 1.8, 2.5, 0, -Math.PI / 2, 0))
  box(k, 'wood', C.darkWood, x - 0.16, x, 3.1, 3.55, 1.6, 3.4, 'z')
  k.add('sign', atlasPlane(1.7, 0.42, ATLAS.plaqueQuest), null, at(x - 0.17, 3.32, 2.5, 0, -Math.PI / 2, 0))
  for (const z of [-0.45, 5.45]) sconce(k, x - 0.02, 2.6, z, -1, 0)
  table(k, 5.9, 7.1, 1.0, 3.6, 0)
  bench(k, 5.35, 5.7, 1.05, 3.55, 0)
  bench(k, 7.3, 7.65, 1.05, 3.55, 0)
  box(k, 'paint', C.paper, 6.2, 6.6, 0.76, 0.77, 1.6, 1.9)
  box(k, 'paint', C.paper, 6.4, 6.8, 0.76, 0.77, 2.6, 2.95)
  candle(k, 6.5, 0.76, 2.3, 0.12)
  solid(blocks, 5.3, 7.7, 1.0, 3.6)
}

/** Bếp, phòng hồ sơ, phòng giám định, kho chân tháp */
function backRooms(k: Kit, blocks: Box[], rand: () => number) {
  // bếp: bếp lò đá, nồi, bàn sơ chế, kệ thực phẩm, bao tải
  box(k, 'stone', C.stone, -IX, -7.8, 0, 0.9, -IZ, -5.85)
  box(k, 'paint', '#2a2522', -IX, -7.8, 0.9, 0.95, -IZ, -5.85)
  box(k, 'stone', C.plinth, -IX, -7.8, 1.8, 2.6, -IZ, -6.0)
  box(k, 'paint', '#d6741f', -9.1, -8.3, 0.12, 0.6, -5.86, -5.84)
  cyl(k, 'brass', C.iron, -8.5, 0.95, -6.2, 0.26, 0.32, 12, 0.3)
  solid(blocks, -IX, -7.8, -IZ, -5.85)
  table(k, -7.2, -5.6, -5.6, -4.9, 0, 0.85)
  for (const [x, c] of [[-6.9, '#c0392b'], [-6.6, '#e67e22'], [-6.3, '#7cb342'], [-5.9, '#f1c40f']] as const) ball(k, 'paint', c, x, 0.92, -5.25, 0.08)
  box(k, 'wood', '#c9a777', -6.2, -5.75, 0.85, 0.88, -5.45, -5.05)
  solid(blocks, -7.2, -5.6, -5.6, -4.9)
  for (let y = 0.3; y < 2.2; y += 0.6) {
    box(k, 'wood', C.darkWood, -4.45, -4.1, y, y + 0.04, -6.5, -4.6, 'z')
    for (let z = -6.4; z < -4.7; z += 0.22) if (rand() < 0.8) ball(k, 'paint', ['#d8b36a', '#9c5a2a', '#c94a3a', '#e8dcc0'][Math.floor(rand() * 4)], -4.27, y + 0.11, z, 0.09)
  }
  for (const [x, z] of [[-9.2, -4.6], [-8.9, -5.0]]) ball(k, 'paint', '#cdb48a', x, 0.3, z, 0.3, 1.1)
  solid(blocks, -4.45, -4.1, -6.5, -4.6)
  // phòng hồ sơ: tủ hồ sơ (thấp dưới cửa sổ), bàn làm việc, két sắt
  for (const [x0, x1] of [[-3.8, -0.8], [0.8, 3.8]]) {
    box(k, 'wood', C.darkWood, x0, x1, 0, 0.95, -IZ, -6.1, 'x')
    for (let x = x0 + 0.05; x < x1 - 0.1; x += 0.5) for (const y of [0.25, 0.6]) box(k, 'brass', C.brass, x + 0.18, x + 0.3, y, y + 0.04, -6.1, -6.07)
    solid(blocks, x0, x1, -IZ, -6.1)
  }
  table(k, -3.5, -1.9, -5.4, -4.7, 0)
  chair(k, -2.7, 0, -5.75, 0)
  box(k, 'paint', C.paper, -3.1, -2.6, 0.76, 0.8, -5.2, -4.9)
  candle(k, -2.1, 0.76, -5.2)
  solid(blocks, -3.5, -1.9, -5.4, -4.7)
  box(k, 'brass', '#3a3c40', 3.15, 3.8, 0, 0.75, -4.65, -4.15)
  cyl(k, 'brass', C.brass, 3.45, 0.38, -4.15, 0.07, 0.03, 10)
  solid(blocks, 3.15, 3.8, -4.65, -4.15)
  // phòng giám định: kệ chiến lợi phẩm sau, bàn dài có cân và kính lúp
  for (const [x0, x1] of [[4.3, 6.25], [7.75, IX]]) {
    box(k, 'wood', C.darkWood, x0, x1, 0, 2.0, -IZ, -IZ + 0.04)
    for (const y of [0.5, 1.1, 1.7]) {
      box(k, 'wood', C.darkWood, x0, x1, y, y + 0.04, -IZ, -6.2, 'x')
      for (let x = x0 + 0.2; x < x1 - 0.15; x += 0.35 + rand() * 0.15) {
        const r = rand()
        if (r < 0.35) ball(k, 'paint', ['#3fa7d6', '#c0392b', '#8e44ad', '#27ae60'][Math.floor(rand() * 4)], x, y + 0.1, -6.4, 0.07)
        else if (r < 0.65) k.add('paint', new THREE.ConeGeometry(0.06, 0.32, 6), '#e8dcc0', at(x, y + 0.2, -6.4, 0, 0, 0.5))
        else ball(k, 'paint', '#e9e1cf', x, y + 0.12, -6.4, 0.1, 0.9)
      }
    }
    solid(blocks, x0, x1, -IZ, -6.2)
  }
  table(k, 5.0, 8.6, -4.75, -4.2, 0, 0.9)
  solid(blocks, 5.0, 8.6, -4.75, -4.2)
  cyl(k, 'brass', C.brass, 6.0, 0.9, -4.47, 0.03, 0.45, 6)
  box(k, 'brass', C.brass, 5.75, 6.25, 1.33, 1.36, -4.49, -4.45, 'x')
  for (const dx of [-0.24, 0.24]) cyl(k, 'brass', C.brass, 6.0 + dx, 1.12, -4.47, 0.09, 0.02, 10)
  k.add('brass', new THREE.TorusGeometry(0.08, 0.015, 6, 16), C.brass, at(7.2, 0.92, -4.5, Math.PI / 2, 0, 0))
  boxAt(k, 'wood', C.darkWood, 0.18, 0.025, 0.03, at(7.37, 0.92, -4.44, 0, 0.6, 0), 'x')
  ball(k, 'paint', '#3fa7d6', 7.6, 0.95, -4.4, 0.05)
  sconce(k, 6.95, 2.5, -4.12, 0, -1)
  // chân tháp: kho dụng cụ
  const T = GUILD.tower
  for (const [x, z, s] of [[13.0, -4.0, 0.6], [12.4, -3.95, 0.5], [13.05, -4.0, 0.45]] as const) {
    const y = x === 13.05 ? 0.6 : 0
    box(k, 'wood', '#8a6a44', x - s / 2, x + s / 2, y, y + s, z - s / 2, z + s / 2)
  }
  for (const z of [-6.2, -5.9, -5.6]) boxAt(k, 'wood', C.midWood, 0.04, 1.4, 0.04, at(T.x1 - 0.55, 0.7, z, 0, 0, -0.2))
  solid(blocks, 12.0, 13.4, -4.4, -3.6)
}

/** Dựng toàn bộ nội thất (cả tầng 2 và tháp); trả về khối hình theo vật liệu + hộp chặn đường */
export function buildGuildInterior(): { geos: GuildGeos; blocks: Box[] } {
  const kit = new GeoKit<GuildMat>()
  const k: Kit = kit
  const rand = mulberry32(4242)
  const blocks: Box[] = []
  partitions(k)
  upperSlabs(k)
  stairs(k)
  rafters(k)
  chandelier(k)
  hall(k, rand)
  tavern(k, blocks, rand)
  questArea(k, blocks)
  backRooms(k, blocks, rand)
  buildUpperFloor(k, blocks, rand)
  return { geos: kit.build(), blocks }
}
