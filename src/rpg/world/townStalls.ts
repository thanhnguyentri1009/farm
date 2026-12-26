import * as THREE from 'three'
import { at } from '../../shared/engine/geoKit'
import { C, type Kit, ball, box, boxAt, cyl, placedKit } from '../../shared/guild/kit'
import { LOT, SERVICES, type Lot, type ServiceId, lotPlacement } from '../data/town'
import { SERVICE_ORDER, boardCell, cellPlane, iconCell } from './townAtlas'
import { PLANK, TIMBER, barrel, basket, beam, bit, casement, chimneyStack, crate, dressed, gableWall, ironBracket, lantern, planter, sack, tiledRoof } from './build/parts'
import type { Box } from '../../shared/guild/layout'

/*
 * Dãy nhà phố buôn bán: tầng trệt mở quầy ra đường (không cần chuyển scene), tầng trên khung gỗ đua ra trên hàng đầu dầm,
 * mái ngói dốc. Mỗi tiệm khác hướng nóc, màu vữa, màu ngói, kiểu giằng. Mái hiên vải theo màu tiệm, đạo cụ riêng từng tiệm.
 * Toạ độ cục bộ: gốc giữa nhà trên mặt đất, +z hướng ra đường.
 */

const HW = LOT.w / 2
const HD = LOT.d / 2
const COUNTER_Z = 2.2
/** Mặt tiền tầng trệt, trần tầng trệt, mặt tiền tầng trên (đua ra), đầu tường tầng trên */
const FRONT = COUNTER_Z + 0.4
const CEIL = 3.1
const UP = CEIL + 0.24
const JETTY = FRONT + 0.5
const EAVE = 5.9

type Brace = 'cross' | 'knee' | 'chevron'
/** `front`: hồi quay ra đường; ngược lại mái xuôi ra đường và có cửa sổ mái */
type Look = { front: boolean; plaster: string; roof: string; brace: Brace; shutter: string; flowers: boolean }
const LOOKS: Partial<Record<ServiceId, Look>> = {
  smith: { front: false, plaster: '#d8c5a2', roof: '#8f9298', brace: 'knee', shutter: '#6f4a35', flowers: false },
  potion: { front: true, plaster: '#e9dfc6', roof: '#8d9a76', brace: 'cross', shutter: '#5f7d54', flowers: true },
  magic: { front: true, plaster: '#d9cfd6', roof: '#7f7a9c', brace: 'chevron', shutter: '#6d5a8c', flowers: false },
  weapons: { front: false, plaster: '#e0cba6', roof: '#a5705c', brace: 'cross', shutter: '#7d4238', flowers: false },
  armor: { front: true, plaster: '#d5d2c6', roof: '#7f8fa0', brace: 'knee', shutter: '#4f6d86', flowers: true },
  general: { front: false, plaster: '#ecdcb4', roof: '#b08a62', brace: 'chevron', shutter: '#a5783c', flowers: true },
  buyer: { front: true, plaster: '#e4dcc4', roof: '#a26f58', brace: 'cross', shutter: '#4c8580', flowers: true },
  consign: { front: false, plaster: '#e2cdbb', roof: '#85868e', brace: 'knee', shutter: '#8a4555', flowers: true },
}

/** Đạo cụ riêng, đặt trong sạp phía sau quầy */
function props(k: Kit, id: ServiceId, rand: () => number) {
  switch (id) {
    case 'weapons': {
      // giá treo vũ khí trên tường sau: kiếm (trái), cung (giữa), gậy phép (phải)
      box(k, 'wood', TIMBER, -3.9, 3.9, 1.0, 1.08, -2.72, -2.5, 'x')
      box(k, 'wood', TIMBER, -3.9, 3.9, 2.9, 2.98, -2.72, -2.5, 'x')
      for (let i = 0; i < 4; i++) {
        const x = -3.4 + i * 0.45
        boxAt(k, 'brass', '#b9c0c7', 0.07, 1.3, 0.02, at(x, 1.95, -2.62)) // lưỡi kiếm
        boxAt(k, 'brass', C.brass, 0.3, 0.06, 0.06, at(x, 1.3, -2.6)) // chắn tay
        boxAt(k, 'wood', '#4a2f1c', 0.05, 0.3, 0.05, at(x, 1.12, -2.6)) // chuôi
      }
      for (let i = 0; i < 3; i++) {
        const x = -0.5 + i * 0.5
        k.add('wood', new THREE.TorusGeometry(0.75, 0.035, 5, 16, Math.PI), '#7a4a26', at(x, 1.95, -2.6, 0, 0, -Math.PI / 2)) // thân cung
        boxAt(k, 'paint', '#e8e2d0', 0.012, 1.5, 0.012, at(x, 1.95, -2.6)) // dây cung
      }
      for (let i = 0; i < 3; i++) {
        const x = 1.9 + i * 0.6
        boxAt(k, 'wood', '#5a3a6a', 0.06, 1.9, 0.06, at(x, 1.15, -2.45, 0.12, 0, 0))
        ball(k, 'fire', ['#7fb2ff', '#b38cff', '#7dffb0'][i], x, 2.2, -2.32, 0.09)
      }
      // giá vũ khí đứng cạnh quầy + hình nộm tập chém
      box(k, 'wood', PLANK, -3.6, -2.4, 0.15, 0.3, -0.9, -0.3)
      for (let i = 0; i < 4; i++) boxAt(k, 'brass', '#a9b0b8', 0.06, 1.1, 0.06, at(-3.45 + i * 0.3, 0.85, -0.6, 0.1, 0, 0))
      cyl(k, 'wood', TIMBER, 2.9, 0.15, -0.7, 0.05, 1.4, 6)
      ball(k, 'paint', '#cdb48a', 2.9, 1.25, -0.7, 0.28, 1.4)
      ball(k, 'paint', '#cdb48a', 2.9, 1.75, -0.7, 0.16)
      break
    }
    case 'smith': {
      box(k, 'stone', C.plinth, -3.9, -2.3, 0.15, 1.1, -2.7, -1.4) // lò rèn
      box(k, 'fire', C.fire, -3.6, -2.6, 1.1, 1.18, -2.4, -1.7)
      box(k, 'stone', C.stone, -3.6, -2.6, 1.18, 3.1, -2.7, -2.0) // cổ lò chui lên ống khói
      box(k, 'brass', C.iron, 1.2, 2.2, 0.75, 0.95, -0.4, 0.0) // đe
      box(k, 'brass', C.iron, 1.5, 1.9, 0.15, 0.75, -0.35, -0.05)
      barrel(k, 3.2, 0.15, -0.3) // thùng nước tôi thép
      for (let i = 0; i < 5; i++) boxAt(k, 'brass', '#9aa0a6', 0.05, 0.9, 0.12, at(-1.5 + i * 0.5, 2.6, -2.68, 0, 0, (i % 2 ? 1 : -1) * 0.15))
      break
    }
    case 'armor': {
      for (const x of [-2.6, 2.6]) {
        cyl(k, 'wood', TIMBER, x, 0.15, -1.6, 0.04, 1.2, 6)
        box(k, 'brass', '#8f98a3', x - 0.3, x + 0.3, 1.2, 1.95, -1.75, -1.45)
        ball(k, 'brass', '#8f98a3', x, 2.15, -1.6, 0.2)
      }
      for (const x of [-1.2, 0, 1.2]) {
        k.add('brass', new THREE.CylinderGeometry(0.42, 0.42, 0.06, 12), x === 0 ? '#b0874a' : '#7d8794', at(x, 2.5, -2.66, Math.PI / 2, 0, 0))
      }
      break
    }
    case 'potion': {
      for (const y of [0.9, 1.6, 2.3]) {
        box(k, 'wood', TIMBER, -3.8, 3.8, y, y + 0.05, -2.7, -2.3, 'x')
        for (let x = -3.6; x < 3.6; x += 0.28) {
          const col = ['#c0392b', '#2f6fb0', '#27ae60', '#8e44ad', '#e1b12c'][Math.floor(rand() * 5)]
          cyl(k, 'glass', '#ffffff', x, y + 0.05, -2.5, 0.07, 0.18, 6)
          bit(k, col, x, y + 0.13, -2.5, 0.08)
        }
      }
      cyl(k, 'brass', C.iron, 2.8, 0.15, -0.6, 0.45, 0.6, 12, 0.5) // vạc
      ball(k, 'paint', '#4caf50', 2.8, 0.72, -0.6, 0.4, 0.15)
      break
    }
    case 'general': {
      for (const [x, z, s] of [[-3.2, -2.2, 0.8], [-2.3, -2.3, 0.6], [-3.2, -2.2, 0.55]] as const) {
        crate(k, x, s === 0.55 ? 0.95 : 0.15, z, s, s === 0.55 ? 0.3 : 0)
      }
      for (const x of [2.6, 3.35]) barrel(k, x, 0.15, -2.2)
      for (const x of [0.8, 1.45]) sack(k, x, 0.15, -2.3, 1.2)
      break
    }
    case 'magic': {
      cyl(k, 'wood', TIMBER, 0, 1.0, 1.9, 0.12, 0.08, 8)
      ball(k, 'glass', '#ffffff', 0, 1.3, 1.9, 0.22)
      ball(k, 'fire', '#b38cff', 0, 1.3, 1.9, 0.12)
      for (let i = 0; i < 4; i++) boxAt(k, 'wood', '#5a3a6a', 0.06, 1.6, 0.06, at(-3.4 + i * 0.3, 0.95, -2.5, 0.15, 0, 0))
      for (let i = 0; i < 4; i++) ball(k, 'paint', ['#3fa7d6', '#c0392b', '#8e44ad', '#27ae60'][i], -3.4 + i * 0.3, 1.8, -2.4, 0.07)
      for (let y = 0.6; y < 3.0; y += 0.6) box(k, 'wood', TIMBER, 1.5, 3.8, y, y + 0.04, -2.7, -2.35, 'x')
      for (let x = 1.6; x < 3.7; x += 0.12) {
        const y = 0.6 + Math.floor(rand() * 4) * 0.6
        box(k, 'paint', ['#4b2f55', '#2d4a6b', '#7a2a24'][Math.floor(rand() * 3)], x, x + 0.08, y + 0.04, y + 0.4, -2.65, -2.4)
      }
      break
    }
    case 'buyer': {
      cyl(k, 'brass', C.brass, -2.5, 0.15, -1.0, 0.05, 1.6, 6)
      box(k, 'brass', C.brass, -3.2, -1.8, 1.72, 1.76, -1.04, -0.96, 'x')
      for (const dx of [-0.65, 0.65]) cyl(k, 'brass', C.brass, -2.5 + dx, 1.3, -1.0, 0.22, 0.04, 12)
      for (const [x, c] of [[1.0, '#b87333'], [2.0, '#4a4a4a'], [3.0, '#a5a9ad']] as const) {
        for (let i = 0; i < 7; i++) ball(k, 'paint', c, x + (rand() - 0.5) * 0.6, 0.25 + rand() * 0.2, -2.0 + (rand() - 0.5) * 0.6, 0.15)
      }
      box(k, 'paint', '#2b3a33', -1.0, 1.0, 1.4, 2.6, -2.69, -2.66) // bảng giá phấn
      for (let i = 0; i < 4; i++) box(k, 'paint', '#e8e8e0', -0.8, 0.4 + rand() * 0.4, 2.35 - i * 0.25, 2.38 - i * 0.25, -2.66, -2.65)
      break
    }
    case 'consign': {
      for (const x of [-2.8, 2.8]) {
        box(k, 'wood', TIMBER, x - 0.6, x + 0.6, 0.15, 1.0, -2.0, -1.3)
        box(k, 'glass', '#ffffff', x - 0.58, x + 0.58, 1.0, 1.45, -1.98, -1.32)
        ball(k, 'paint', ['#8e44ad', '#e1b12c'][x > 0 ? 1 : 0], x, 1.15, -1.65, 0.1)
      }
      for (let i = 0; i < 5; i++) boxAt(k, 'brass', '#c0c4c8', 0.06, 1.1, 0.12, at(-1.2 + i * 0.6, 2.4, -2.66, 0, 0, 0.6))
      box(k, 'wood', TIMBER, -1.6, 1.6, 1.7, 1.78, -2.7, -2.6, 'x')
      break
    }
    default:
      break
  }
}

/** Khung gỗ + cửa sổ của mặt tiền tầng trên */
function upperFront(k: Kit, look: Look, z: number) {
  const top = EAVE
  const rail = UP + 1.32
  beam(k, -HW, UP + 0.1, HW, UP + 0.1, z, 0.24, 0.14)
  beam(k, -HW, top - 0.1, HW, top - 0.1, z, 0.2, 0.13)
  const posts = [-HW + 0.1, -2.95, -1.55, 1.55, 2.95, HW - 0.1]
  for (const x of posts) beam(k, x, UP + 0.2, x, top - 0.2, z, 0.18, 0.11)
  // ô có cửa sổ: thanh ngang đỡ bệ; ô đặc hai đầu: giằng theo kiểu của nhà
  for (const s of [-1, 1]) {
    const a = s * 3.05
    const b = s * (HW - 0.2)
    const y0 = UP + 0.22
    const y1 = top - 0.22
    if (look.brace === 'cross') {
      beam(k, a, y0, b, y1, z, 0.13, 0.08)
      beam(k, a, y1, b, y0, z, 0.13, 0.07)
    } else if (look.brace === 'knee') {
      beam(k, a, rail, b, rail, z, 0.13, 0.08)
      beam(k, b, y0, a, rail, z, 0.13, 0.08)
      beam(k, a, rail, b, y1, z, 0.13, 0.08)
    } else
      for (let i = 0; i < 3; i++) {
        const y = y0 + i * 0.75
        beam(k, a, y, (a + b) / 2, y + 0.5, z, 0.12, 0.08)
        beam(k, (a + b) / 2, y + 0.5, b, y, z, 0.12, 0.08)
      }
  }
  for (const x of [-2.25, 2.25]) casement(k, x, UP + 1.72, z, 0.72, 0.98, { shutter: undefined, flowers: look.flowers })
  for (const x of [-0.52, 0.52]) casement(k, x, UP + 1.78, z, 0.8, 0.9)
  for (const s of [-1, 1]) boxAt(k, 'wood', look.shutter, 0.34, 1.0, 0.045, at(s * 1.24, UP + 1.78, z + 0.1, 0, s * -0.16, 0))
}

/** Mái hiên vải: sọc màu tiệm xen kem, hơi võng, mép rủ răng cưa, hai thanh chống sắt */
function awning(k: Kit, color: string) {
  const strips = 13
  const w = (LOT.w - 0.5) / strips
  const y0 = CEIL - 0.12
  for (let i = 0; i < strips; i++) {
    const c = i % 2 ? '#eadfc3' : color
    const x = -HW + 0.25 + (i + 0.5) * w
    const sag = Math.sin(((i + 0.5) / strips) * Math.PI) * 0.05
    // hai khúc gãy cho vải có độ võng
    k.add('cloth', new THREE.PlaneGeometry(w, 0.78), c, at(x, y0 - 0.2 - sag * 0.5, FRONT + 0.36, -Math.PI / 2 + 0.56, 0, 0))
    k.add('cloth', new THREE.PlaneGeometry(w, 0.82), c, at(x, y0 - 0.52 - sag, FRONT + 1.07, -Math.PI / 2 + 0.34, 0, 0))
    const flap = new THREE.Shape()
    flap.moveTo(-w / 2, 0)
    flap.lineTo(w / 2, 0)
    flap.lineTo(w / 2, -0.17)
    flap.quadraticCurveTo(0, -0.36, -w / 2, -0.17)
    k.add('cloth', new THREE.ShapeGeometry(flap, 4), c, at(x, y0 - 0.65 - sag, FRONT + 1.455))
  }
  for (const s of [-1, 1]) boxAt(k, 'brass', C.iron, 0.03, 0.03, 1.6, at(s * (HW - 0.3), y0 - 0.55, FRONT + 0.75, 0.28, 0, 0))
}

/** Một nhà phố có quầy; trả về hộp chặn đường (toạ độ thế giới) */
export function stall(root: Kit, lot: Lot, rand: () => number): Box {
  const p = lotPlacement(lot)
  const k = placedKit(root, p.x, 0, p.z, p.rotY)
  const svc = SERVICES[lot.service]
  const idx = SERVICE_ORDER.indexOf(lot.service)
  const look = LOOKS[lot.service]!

  // tầng trệt: nền, sàn ván, chân tường đá, tường vữa, trụ góc đá đẽo so le
  dressed(k, -HW, HW, 0, 0.14, -HD, FRONT + 0.12, '#958c7d')
  box(k, 'wood', '#9c7b58', -HW + 0.3, HW - 0.3, 0.14, 0.16, -HD + 0.3, FRONT, 'x')
  box(k, 'plaster', look.plaster, -HW, HW, 0.14, CEIL, -HD, -HD + 0.3)
  for (const s of [-1, 1]) {
    const o = s * HW
    box(k, 'stone', C.stone, Math.min(o, o - s * 0.34), Math.max(o, o - s * 0.34), 0, 1.15, -HD, FRONT, 'x')
    box(k, 'plaster', look.plaster, Math.min(o, o - s * 0.3), Math.max(o, o - s * 0.3), 1.15, CEIL, -HD, FRONT)
    for (let i = 0; i < 7; i++) {
      const e = i % 2 ? 0.5 : 0.36
      dressed(k, Math.min(o + s * 0.03, o - s * e), Math.max(o + s * 0.03, o - s * e), i * 0.4 + 0.01, i * 0.4 + 0.39, FRONT - 0.34, FRONT + 0.06, i % 2 ? '#b3aa9a' : undefined)
    }
    // giằng cong ở góc quầy
    beam(k, s * (HW - 0.4), CEIL - 0.75, s * (HW - 1.15), CEIL - 0.14, FRONT - 0.1, 0.15, 0.13)
  }
  // dầm ngang + hàng đầu dầm đỡ tầng trên đua ra
  box(k, 'wood', TIMBER, -HW, HW, CEIL - 0.24, CEIL, FRONT - 0.24, FRONT + 0.04, 'x')
  box(k, 'wood', '#8c6b4a', -HW, HW, CEIL, CEIL + 0.05, -HD, JETTY - 0.02, 'x')
  for (let i = 0; i <= 14; i++) {
    const x = -HW + 0.12 + (i * (LOT.w - 0.24)) / 14
    box(k, 'wood', TIMBER, x - 0.08, x + 0.08, CEIL + 0.02, UP, FRONT - 0.3, JETTY + 0.1, 'z')
  }

  // tầng trên
  box(k, 'plaster', look.plaster, -HW, HW, UP - 0.12, EAVE, -HD, JETTY)
  upperFront(k, look, JETTY)
  for (const s of [-1, 1]) {
    const side = placedKit(k, s * HW, 0, 0, (s * Math.PI) / 2)
    for (const x of [-2.9, -1, 1, 2.9]) beam(side, x, UP, x, EAVE, 0, 0.17, 0.05)
    beam(side, -2.9, UP + 0.08, 3, UP + 0.08, 0, 0.2, 0.06)
    beam(side, -2.8, UP + 0.2, -1.1, EAVE - 0.2, 0, 0.13, 0.04)
  }

  // mái
  const mid = (JETTY - HD) / 2
  if (look.front) {
    const rise = 4.0
    tiledRoof(k, { half: HW, z0: -HD, z1: JETTY, y: EAVE, rise, color: look.roof, gables: ['front'] })
    gableWall(k, HW, EAVE, rise, JETTY - 0.1, look.plaster)
    gableWall(k, HW, EAVE, rise, -HD, look.plaster)
    for (const x of [-2.4, -1.05, 1.05, 2.4]) beam(k, x, EAVE, x, EAVE + rise * (1 - Math.abs(x) / HW) - 0.1, JETTY, 0.15, 0.09)
    beam(k, -2.4, EAVE + 1.75, 2.4, EAVE + 1.75, JETTY, 0.16, 0.1)
    beam(k, 0, EAVE + 1.8, 0, EAVE + rise - 0.2, JETTY, 0.15, 0.09)
    casement(k, 0, EAVE + 0.95, JETTY, 0.85, 1.0, { shutter: look.shutter })
  } else {
    const half = (JETTY + HD) / 2
    const rise = 3.3
    const r = placedKit(k, 0, 0, mid, Math.PI / 2)
    tiledRoof(r, { half, z0: -HW, z1: HW, y: EAVE, rise, color: look.roof })
    for (const z of [-HW, HW - 0.1]) gableWall(r, half, EAVE, rise, z, look.plaster)
    for (const s of [-1, 1]) {
      const g = placedKit(k, s * HW, 0, mid, (s * Math.PI) / 2)
      beam(g, 0, EAVE, 0, EAVE + rise - 0.15, 0, 0.16, 0.06)
      beam(g, -half + 0.1, EAVE + 0.06, half - 0.1, EAVE + 0.06, 0, 0.18, 0.07)
      beam(g, -1.5, EAVE + 1.4, 1.5, EAVE + 1.4, 0, 0.14, 0.06)
    }
    // hai cửa sổ mái
    for (const x of [-2.2, 2.2]) {
      const zf = JETTY - 0.55
      box(k, 'plaster', look.plaster, x - 0.62, x + 0.62, EAVE + 0.2, EAVE + 1.55, zf - 1.5, zf)
      for (const s of [-1, 1]) beam(k, x + s * 0.55, EAVE + 0.35, x + s * 0.55, EAVE + 1.55, zf, 0.13, 0.08)
      casement(k, x, EAVE + 0.98, zf, 0.7, 0.8)
      const d = placedKit(k, x, 0, 0, 0)
      gableWall(d, 0.62, EAVE + 1.55, 0.62, zf - 0.1, look.plaster)
      tiledRoof(d, { half: 0.62, z0: zf - 1.9, z1: zf, y: EAVE + 1.55, rise: 0.62, color: look.roof, over: 0.24, gables: ['front'] })
    }
  }
  const cx = lot.service === 'smith' ? -3.1 : lot.z < -10 ? 2.9 : -2.9
  chimneyStack(k, cx, look.front ? -1.6 : -2.1, EAVE + 0.4, EAVE + (look.front ? 3.1 : 3.5), lot.service === 'smith' ? 1.25 : 0.85)

  awning(k, svc.color)
  // quầy: ván đứng, mặt quầy dày, dải màu tiệm, chân đế
  for (let i = 0; i < 25; i++) box(k, 'wood', i % 2 ? '#8b6846' : '#7d5c3e', -3.7 + i * 0.296 + 0.006, -3.7 + (i + 1) * 0.296 - 0.006, 0.15, 0.98, COUNTER_Z - 0.26, COUNTER_Z + 0.26)
  box(k, 'wood', PLANK, -3.85, 3.85, 0.98, 1.07, COUNTER_Z - 0.36, COUNTER_Z + 0.36, 'x')
  box(k, 'wood', TIMBER, -3.75, 3.75, 0.14, 0.3, COUNTER_Z + 0.24, COUNTER_Z + 0.31, 'x')
  box(k, 'paint', svc.color, -3.7, 3.7, 0.7, 0.8, COUNTER_Z + 0.26, COUNTER_Z + 0.285, 'x')
  // biển tên treo dưới tầng trên, biển tròn trên tay đỡ sắt nhìn thấy từ đầu đường
  box(k, 'wood', TIMBER, -2.1, 2.1, UP - 0.02, UP + 1.02, JETTY + 0.13, JETTY + 0.2, 'x')
  k.add('sign', cellPlane(4.0, 1.0, boardCell(idx)), null, at(0, UP + 0.5, JETTY + 0.215))
  ironBracket(k, HW - 0.12, UP + 0.95, JETTY + 0.1, 1.25)
  k.add('sign', cellPlane(0.95, 0.95, iconCell(idx)), null, at(HW - 0.12, UP + 0.42, JETTY + 0.85, 0, Math.PI / 2, 0))
  for (const x of [-2.6, 2.6]) lantern(k, x, CEIL - 0.62, FRONT - 0.5, 1.3)
  dressOut(k, lot.service, rand)
  props(k, lot.service, rand)

  // hộp chặn: cả nhà tới mặt trước quầy (nhà xoay ±90° nên z cục bộ thành x thế giới)
  const s = Math.sin(p.rotY)
  const xa = p.x - HD * s
  const xb = p.x + (COUNTER_Z + 0.35) * s
  return { x0: Math.min(xa, xb), x1: Math.max(xa, xb), z0: p.z - HW, z1: p.z + HW, y0: 0, y1: 6 }
}

/** Hàng bày trên quầy và sát trụ góc, chừa giữa quầy cho người mua (không vượt khỏi hộp chặn của nhà quá 40 cm) */
function dressOut(k: Kit, id: ServiceId, rand: () => number) {
  const z = COUNTER_Z
  switch (id) {
    case 'general':
      basket(k, -3.1, 1.07, z, 0.3, ['#c0392b', '#d35445'], rand)
      basket(k, -2.4, 1.07, z, 0.28, ['#e0a030', '#d98a2b'], rand)
      basket(k, 2.9, 1.07, z, 0.3, ['#6f9a3a', '#8bb04c'], rand)
      break
    case 'potion':
      basket(k, 3.0, 1.07, z, 0.28, ['#5f8f45', '#7da65a', '#9a6fb0'], rand)
      planter(k, -HW + 0.2, FRONT + 0.45, '#c9a4e0')
      break
    case 'smith':
      box(k, 'brass', '#8e959c', -3.2, -2.5, 1.07, 1.13, z - 0.15, z + 0.1)
      barrel(k, HW - 0.25, 0, FRONT + 0.45, 0.95)
      break
    case 'consign':
    case 'magic':
      planter(k, -HW + 0.2, FRONT + 0.45, id === 'magic' ? '#a58be0' : '#e8c65a')
      break
    case 'buyer':
      sack(k, -HW + 0.25, 0, FRONT + 0.45, 1.1)
      crate(k, HW - 0.3, 0, FRONT + 0.4, 0.55, 0.2)
      break
    default:
      barrel(k, -HW + 0.25, 0, FRONT + 0.45, 0.95)
  }
}
