import { at } from '../engine/geoKit'
import { ATLAS, atlasPlane } from './atlas'
import { GUEST_SPLIT, GUILD, IX, IZ, LADDER_HOLE, type Box } from './layout'
import { C, type Kit, box, boxAt, candle, cyl, solid } from './kit'
import { bed, bookshelf, chair, chest, nightstand, sconce, sofa, table } from './furniture'

/*
 * Tầng 2 + tháp: góc nghỉ phía đông (sofa, bàn thấp, bản đồ thế giới), 3 phòng nghỉ, phòng hội trưởng,
 * phòng họp 8 ghế, phòng lưu trữ có thang trượt, thang leo lên tầng chuông.
 */

const U = GUILD.floor2
const T = GUILD.tower

function lounge(k: Kit, blocks: Box[]) {
  box(k, 'cloth', '#6e3a2a', 6.4, 9.3, U, U + 0.012, -0.6, 2.6, 'x')
  sofa(k, 8.85, IX - 0.02, -0.3, 2.3, U, 'x1')
  solid(blocks, 8.85, IX, -0.3, 2.3, U, U + 1)
  table(k, 7.4, 8.3, 0.4, 1.6, U, 0.45, C.darkWood)
  candle(k, 7.85, U + 0.45, 1.0)
  solid(blocks, 7.4, 8.3, 0.4, 1.6, U, U + 1)
  for (const z of [0.0, 2.0]) {
    sofa(k, 6.2, 6.95, z - 0.4, z + 0.4, U, 'x0')
    solid(blocks, 6.2, 6.95, z - 0.4, z + 0.4, U, U + 1)
  }
  // bản đồ thế giới hư cấu trên tường đông
  box(k, 'wood', C.darkWood, IX - 0.08, IX, U + 0.95, U + 2.75, -0.6, 2.6)
  k.add('sign', atlasPlane(3.0, 1.6, ATLAS.worldMap), null, at(IX - 0.09, U + 1.85, 1.0, 0, -Math.PI / 2, 0))
  sconce(k, IX - 0.02, U + 2.2, -2.3, -1, 0)
}

function guestRooms(k: Kit, blocks: Box[]) {
  const edges = [-4, ...GUEST_SPLIT, IZ]
  for (let i = 0; i < 3; i++) {
    const z0 = edges[i] + 0.1
    const z1 = edges[i + 1] - 0.1
    bed(k, -IX + 0.02, z0 + 0.1, U)
    solid(blocks, -IX, -IX + 2.05, z0, z0 + 1.15, U, U + 1)
    nightstand(k, -IX + 0.3, U, z0 + 1.5)
    solid(blocks, -IX, -IX + 0.55, z0 + 1.25, z0 + 1.75, U, U + 1)
    chest(k, -IX + 0.3, U, z1 - 0.55, 1)
    solid(blocks, -IX, -IX + 0.6, z1 - 1.0, z1, U, U + 1)
    box(k, 'cloth', ['#3d5a7a', '#5b6e3a', '#7a4a6a'][i], -8.6, -7.2, U, U + 0.01, z0 + 1.35, z1 - 0.3, 'x')
  }
}

function masterRoom(k: Kit, blocks: Box[], rand: () => number) {
  const z0 = -IZ
  table(k, -7.4, -5.4, -5.9, -5.1, U, 0.8, C.darkWood)
  box(k, 'cloth', C.red, -6.9, -5.9, U + 0.8, U + 0.805, -5.75, -5.25)
  candle(k, -5.65, U + 0.8, -5.3)
  box(k, 'paint', C.paper, -6.7, -6.2, U + 0.8, U + 0.83, -5.6, -5.35)
  solid(blocks, -7.4, -5.4, -5.9, -5.1, U, U + 1)
  // ghế cao lưng tựa bọc đỏ
  box(k, 'wood', C.darkWood, -6.7, -6.1, U, U + 0.5, -6.45, -5.95)
  box(k, 'cloth', C.red, -6.66, -6.14, U + 0.5, U + 0.58, -6.42, -5.98)
  box(k, 'wood', C.darkWood, -6.72, -6.08, U + 0.5, U + 1.7, -6.5, -6.42)
  box(k, 'cloth', C.red, -6.62, -6.18, U + 0.65, U + 1.6, -6.42, -6.4)
  bookshelf(k, rand, -4.9, -3.25, z0, z0 + 0.4, U, 2.4, 5)
  solid(blocks, -4.9, -3.25, z0, z0 + 0.4, U, U + 1)
  // kiếm treo tường tây + cờ hội trên tường nam
  const wx = -IX + 0.04
  boxAt(k, 'brass', '#cfd3d8', 0.03, 1.15, 0.07, at(wx, U + 1.9, -6.25, 0.25, 0, 0))
  boxAt(k, 'brass', C.brass, 0.05, 0.06, 0.34, at(wx, U + 1.36, -6.39, 0.25, 0, 0))
  boxAt(k, 'cloth', '#3a2416', 0.05, 0.24, 0.05, at(wx, U + 1.22, -6.42, 0.25, 0, 0))
  box(k, 'brass', C.iron, -8.85, -7.75, U + 2.75, U + 2.8, -4.16, -4.12, 'x')
  k.add('sign', atlasPlane(1.0, 2.0, ATLAS.banner), null, at(-8.3, U + 1.75, -4.15, 0, Math.PI, 0))
  sconce(k, -3.12, U + 2.2, -5.4, -1, 0)
}

function meetingRoom(k: Kit, blocks: Box[]) {
  table(k, -1.2, 2.2, -5.95, -5.15, U, 0.78)
  k.add('sign', atlasPlane(1.6, 0.6, ATLAS.tactical).rotateX(-Math.PI / 2), null, at(0.5, U + 0.785, -5.55))
  for (const [x, z] of [[0.0, -5.35], [1.3, -5.7]]) cyl(k, 'brass', C.brass, x, U + 0.785, z, 0.04, 0.06, 6)
  for (const x of [-0.6, 0.5, 1.6]) {
    chair(k, x, U, -6.35, 0)
    chair(k, x, U, -4.75, Math.PI)
  }
  chair(k, -1.55, U, -5.55, Math.PI / 2)
  chair(k, 2.55, U, -5.55, -Math.PI / 2)
  solid(blocks, -1.75, 2.75, -6.55, -4.55, U, U + 1)
  sconce(k, -2.88, U + 2.2, -5.4, 1, 0)
}

function archive(k: Kit, blocks: Box[], rand: () => number) {
  for (const [x0, x1] of [[4.3, 6.4], [7.6, IX - 0.05]]) {
    bookshelf(k, rand, x0, x1, -IZ, -IZ + 0.4, U, 3.2, 7)
    solid(blocks, x0, x1, -IZ, -IZ + 0.4, U, U + 1)
  }
  bookshelf(k, rand, 4.6, 6.2, -5.4, -5.05, U, 2.0, 4)
  solid(blocks, 4.6, 6.2, -5.4, -5.05, U, U + 1)
  // thang trượt dựa vào kệ sau
  const lean = 0.28
  for (const dx of [-0.22, 0.22]) boxAt(k, 'wood', C.midWood, 0.05, 3.2, 0.05, at(5.4 + dx, U + 1.55, -5.75, -lean, 0, 0))
  for (let i = 0; i < 9; i++) {
    const t = (i + 0.5) / 9
    box(k, 'wood', C.midWood, 5.17, 5.63, U + t * 3.05, U + t * 3.05 + 0.04, -5.75 - (0.5 - t) * 0.86 - 0.02, -5.75 - (0.5 - t) * 0.86 + 0.02, 'x')
  }
  cyl(k, 'brass', C.brass, 5.4, U + 3.15, -6.15, 0.02, 0.05, 6)
}

/** Sàn tầng chuông có lỗ; thang leo từ sàn tầng 2 của tháp */
function towerLadder(k: Kit) {
  const x = (LADDER_HOLE.x0 + LADDER_HOLE.x1) / 2
  const top = T.bell + 1.0
  for (const dz of [-0.25, 0.25]) box(k, 'wood', C.midWood, x - 0.04, x + 0.04, U, top, -6.2 + dz - 0.03, -6.2 + dz + 0.03)
  for (let y = U + 0.3; y < top - 0.1; y += 0.32) box(k, 'wood', C.midWood, x - 0.025, x + 0.025, y, y + 0.04, -6.45, -5.95, 'z')
  sconce(k, T.x0 + 0.42, U + 2.0, -4.2, 1, 0)
  // vài thùng hàng trong tầng 2 của tháp
  box(k, 'wood', '#8a6a44', 10.6, 11.3, U, U + 0.6, -4.2, -3.5)
}

export function buildUpperFloor(k: Kit, blocks: Box[], rand: () => number) {
  lounge(k, blocks)
  guestRooms(k, blocks)
  masterRoom(k, blocks, rand)
  meetingRoom(k, blocks)
  archive(k, blocks, rand)
  towerLadder(k)
  // đèn tường hành lang
  sconce(k, -2.5, U + 2.2, -4 + 0.12, 0, 1)
  sconce(k, 3.0, U + 2.2, -4 + 0.12, 0, 1)
  sconce(k, -6.5 + 0.12, U + 2.2, 3.1, 1, 0)
  sconce(k, -1.5, U + 2.2, IZ - 0.02, 0, -1)
}
