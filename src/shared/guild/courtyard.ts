import * as THREE from 'three'
import { at } from '../engine/geoKit'
import { mulberry32 } from '../engine/random'
import { GUILD, GUILD_PAD, type Box } from './layout'
import { C, type Kit, ball, box, boxAt, cyl, solid } from './kit'

/*
 * Sân trước hội: lối lát đá từ thềm ra đường chợ, khoảng sân lát trước thềm, giếng nước,
 * cột buộc ngựa, thùng gỗ, hai cột đèn và vài cây. Trả về hộp chặn đường (cục bộ).
 */

const G0 = GUILD.ground
const Z0 = GUILD.hz + 1.4 // chân bậc thềm
const Z1 = GUILD_PAD.z1 // mép sân, nối vào đường chợ

/** Lối lát: đá phiến lệch hàng, màu đá thay đổi nhẹ */
function paving(k: Kit, rand: () => number) {
  const tones = ['#8f887c', '#9a9286', '#857e73', '#a19a8c']
  const lay = (x0: number, x1: number, z0: number, z1: number) => {
    let row = 0
    for (let z = z0; z < z1 - 0.05; z += 0.62, row++) {
      const zz = Math.min(z1, z + 0.58)
      let x = x0 + (row % 2 ? 0.3 : 0)
      if (row % 2) box(k, 'ground', tones[0], x0, x - 0.04, G0, G0 + 0.04, z, zz, 'x')
      while (x < x1 - 0.05) {
        const w = 0.5 + rand() * 0.4
        box(k, 'ground', tones[Math.floor(rand() * tones.length)], x, Math.min(x1, x + w - 0.04), G0, G0 + 0.04, z, zz, 'x')
        x += w
      }
    }
  }
  lay(-4, 4, Z0, Z0 + 3) // khoảng sân trước thềm
  lay(-1.6, 1.6, Z0 + 3, Z1) // lối ra đường chợ
}

function well(k: Kit, blocks: Box[], x: number, z: number) {
  const ring = new THREE.CylinderGeometry(0.85, 0.9, 0.8, 16, 1, true)
  k.add('stone', ring, C.stone, at(x, G0 + 0.4, z))
  k.add('stone', new THREE.CylinderGeometry(0.66, 0.66, 0.8, 16, 1, true), C.plinth, at(x, G0 + 0.4, z))
  k.add('stone', new THREE.TorusGeometry(0.78, 0.12, 6, 16), C.quoin, at(x, G0 + 0.8, z, Math.PI / 2, 0, 0))
  cyl(k, 'paint', '#1d2a30', x, G0 + 0.3, z, 0.66, 0.02, 16) // mặt nước tối
  for (const s of [-1, 1]) box(k, 'wood', C.darkWood, x + s * 0.8 - 0.07, x + s * 0.8 + 0.07, G0 + 0.4, G0 + 2.3, z - 0.07, z + 0.07)
  box(k, 'wood', C.darkWood, x - 0.9, x + 0.9, G0 + 1.8, G0 + 1.9, z - 0.04, z + 0.04, 'x')
  for (const s of [-1, 1]) k.add('roof', new THREE.BoxGeometry(1.2, 0.08, 2.2), C.tile, at(x, G0 + 2.45, z + s * 0.42, s * 0.6, Math.PI / 2, 0))
  cyl(k, 'wood', C.midWood, x, G0 + 1.25, z, 0.16, 0.25, 8, 0.19)
  cyl(k, 'brass', C.iron, x, G0 + 1.5, z, 0.008, 0.3, 4)
  solid(blocks, x - 1, x + 1, z - 1, z + 1, -1, 3)
}

function barrel(k: Kit, x: number, z: number, r = 0.32, h = 0.85) {
  cyl(k, 'wood', C.midWood, x, G0, z, r, h, 10)
  for (const y of [0.15, h - 0.2]) cyl(k, 'brass', C.iron, x, G0 + y, z, r + 0.012, 0.05, 10)
}

function lamp(k: Kit, blocks: Box[], x: number, z: number) {
  cyl(k, 'brass', C.iron, x, G0, z, 0.12, 0.3, 8)
  cyl(k, 'brass', C.iron, x, G0, z, 0.05, 2.9, 6)
  box(k, 'brass', C.iron, x - 0.2, x + 0.2, G0 + 2.85, G0 + 2.9, z - 0.2, z + 0.2)
  box(k, 'fire', C.fire, x - 0.13, x + 0.13, G0 + 2.9, G0 + 3.25, z - 0.13, z + 0.13)
  k.add('brass', new THREE.ConeGeometry(0.26, 0.25, 4), C.iron, at(x, G0 + 3.38, z, 0, Math.PI / 4, 0))
  solid(blocks, x - 0.2, x + 0.2, z - 0.2, z + 0.2, -1, 3)
}

function tree(k: Kit, blocks: Box[], rand: () => number, x: number, z: number) {
  const h = 2.4 + rand() * 0.8
  cyl(k, 'wood', '#5a3c26', x, G0, z, 0.2, h, 7, 0.14)
  const greens = ['#4f7a3a', '#5d8a42', '#46703a']
  for (let i = 0; i < 4; i++) {
    const a = rand() * Math.PI * 2
    ball(k, 'paint', greens[i % 3], x + Math.cos(a) * 0.5, G0 + h + 0.3 + rand() * 0.8, z + Math.sin(a) * 0.5, 1.0 + rand() * 0.4, 0.85)
  }
  solid(blocks, x - 0.3, x + 0.3, z - 0.3, z + 0.3, -1, 3)
}

export function buildCourtyard(k: Kit): Box[] {
  const rand = mulberry32(5150)
  const blocks: Box[] = []
  paving(k, rand)
  well(k, blocks, -6, 11.6)
  // ghế đá cạnh giếng
  box(k, 'stone', C.quoin, -8.6, -7.2, G0 + 0.38, G0 + 0.48, 10.6, 11.0, 'x')
  for (const x of [-8.4, -7.4]) box(k, 'stone', C.plinth, x - 0.1, x + 0.1, G0, G0 + 0.38, 10.65, 10.95)
  solid(blocks, -8.6, -7.2, 10.6, 11.0, -1, 3)
  // cột buộc ngựa
  for (const x of [5.4, 7.6]) box(k, 'wood', C.darkWood, x - 0.08, x + 0.08, G0, G0 + 1.1, 10.4, 10.56)
  box(k, 'wood', C.darkWood, 5.2, 7.8, G0 + 0.95, G0 + 1.05, 10.44, 10.52, 'x')
  for (const x of [6.0, 7.0]) k.add('brass', new THREE.TorusGeometry(0.07, 0.012, 4, 10), C.iron, at(x, G0 + 0.92, 10.48))
  solid(blocks, 5.3, 7.7, 10.35, 10.6, -1, 3)
  cyl(k, 'wood', C.midWood, 6.5, G0, 11.3, 0.45, 0.35, 10) // máng nước
  // thùng rượu, thùng gỗ sát mặt tiền bên phải
  barrel(k, 3.4, 8.0)
  barrel(k, 4.1, 8.15)
  barrel(k, 3.75, 7.6, 0.28, 0.75)
  box(k, 'wood', '#8a6a44', 4.7, 5.4, G0, G0 + 0.65, 7.25, 7.9)
  box(k, 'wood', '#7d5f3c', 4.85, 5.3, G0 + 0.65, G0 + 1.1, 7.35, 7.8)
  boxAt(k, 'wood', C.darkWood, 0.72, 0.04, 0.04, at(5.05, G0 + 0.33, 7.92, 0, 0, 0.7), 'x')
  solid(blocks, 3.0, 5.45, 7.2, 8.5, -1, 3)
  lamp(k, blocks, -2.6, 13.6)
  lamp(k, blocks, 2.6, 13.6)
  tree(k, blocks, rand, -9.6, 13.2)
  tree(k, blocks, rand, 10.2, 12.4)
  tree(k, blocks, rand, 12.6, 8.4)
  return blocks
}
