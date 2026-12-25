import * as THREE from 'three'
import { blob, warpChibi } from './geo'
import { headPoint } from './body'
import { BONE_INDEX } from './skeleton'
import type { Look } from './looks'

/*
 * Mặt vẽ bằng canvas (mắt to kiểu anime, lông mày, miệng, má hồng), dán lên một lớp mỏng ôm mặt trước của đầu.
 * Texture gồm hai khung cạnh nhau: mắt mở | mắt nhắm; chớp mắt = dời offset.x (mỗi nhân vật một bản sao texture,
 * dùng chung ảnh trên GPU).
 */

/** Vùng mặt được chiếu lên texture: tâm + nửa rộng / nửa cao (m) */
const FACE = { cx: 0, cy: 1.6, hw: 0.105, hh: 0.12 }
const PX = 256

/** Toạ độ thế giới → pixel trong một khung */
const toPx = (x: number, y: number): [number, number] => [(0.5 + (x - FACE.cx) / (2 * FACE.hw)) * PX, (1 - (0.5 + (y - FACE.cy) / (2 * FACE.hh))) * PX]

function shade(hex: string, k: number) {
  const c = new THREE.Color(hex)
  c.multiplyScalar(k)
  return `#${c.getHexString()}`
}

function drawEye(g: CanvasRenderingContext2D, cx: number, cy: number, sx: number, look: Look, open: boolean) {
  const lash = '#2a1a18'
  const w = 19
  const h = 22
  g.save()
  g.translate(cx, cy)
  g.scale(sx, 1) // mắt phải lật gương
  if (open) {
    // lòng trắng
    g.fillStyle = '#fbf7f4'
    g.beginPath()
    g.ellipse(0, 2, w, h * 0.9, 0, 0, Math.PI * 2)
    g.fill()
    // tròng: tối phía trên, sáng dần xuống dưới
    const grd = g.createLinearGradient(0, -h, 0, h)
    grd.addColorStop(0, shade(look.eyes, 0.35))
    grd.addColorStop(0.45, look.eyes)
    grd.addColorStop(1, shade(look.eyes, 1.6))
    g.fillStyle = grd
    g.beginPath()
    g.ellipse(-1, 4, 13, 17, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = shade(look.eyes, 0.2)
    g.beginPath()
    g.ellipse(-1, 4, 6, 9, 0, 0, Math.PI * 2)
    g.fill()
    // viền tròng
    g.strokeStyle = shade(look.eyes, 0.3)
    g.lineWidth = 1.5
    g.beginPath()
    g.ellipse(-1, 4, 13, 17, 0, 0, Math.PI * 2)
    g.stroke()
    // đốm sáng
    g.fillStyle = '#ffffff'
    g.beginPath()
    g.ellipse(-6, -4, 5, 6, 0, 0, Math.PI * 2)
    g.fill()
    g.globalAlpha = 0.8
    g.beginPath()
    g.ellipse(5, 12, 2.5, 2.5, 0, 0, Math.PI * 2)
    g.fill()
    g.globalAlpha = 1
    // mí trên đè lên tròng: che phần trên cho mắt có hồn
    g.fillStyle = lash
    g.beginPath()
    g.moveTo(-w - 3, -h * 0.35)
    g.quadraticCurveTo(-2, -h - 8, w + 6, -h * 0.45)
    g.lineTo(w + (look.build === 'f' ? 11 : 4), -h * 0.62) // đuôi mi
    g.quadraticCurveTo(0, -h - 1, -w - 3, -h * 0.1)
    g.closePath()
    g.fill()
    // mí dưới mảnh
    g.strokeStyle = shade(lash, 1.6)
    g.lineWidth = 1.6
    g.beginPath()
    g.moveTo(-w * 0.6, h * 0.95)
    g.quadraticCurveTo(0, h * 1.12, w * 0.75, h * 0.8)
    g.stroke()
  } else {
    // nhắm: một đường cong mi
    g.strokeStyle = lash
    g.lineWidth = 4
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(-w, 2)
    g.quadraticCurveTo(0, 12, w + 4, 0)
    g.stroke()
  }
  g.restore()
}

function drawFrame(g: CanvasRenderingContext2D, look: Look, open: boolean) {
  const [lx, ey] = toPx(0.043, 1.603)
  const [rx] = toPx(-0.043, 1.603)
  // má hồng
  g.fillStyle = 'rgba(240,120,120,0.22)'
  for (const x of [0.066, -0.066]) {
    const [bx, by] = toPx(x, 1.565)
    g.beginPath()
    g.ellipse(bx, by, 16, 8, 0, 0, Math.PI * 2)
    g.fill()
  }
  // mắt: bên trái nhân vật (+x) nằm bên phải ảnh khi nhìn từ trước
  drawEye(g, lx, ey, -1, look, open)
  drawEye(g, rx, ey, 1, look, open)
  // lông mày
  g.strokeStyle = shade(look.hair.color, 0.75)
  g.lineWidth = look.build === 'f' ? 3 : 4.5
  g.lineCap = 'round'
  for (const sx of [1, -1]) {
    const [a, ay] = toPx(sx * 0.02, 1.645)
    const [c, cy] = toPx(sx * 0.07, 1.643)
    const [m, my] = toPx(sx * 0.045, 1.654)
    g.beginPath()
    g.moveTo(a, ay)
    g.quadraticCurveTo(m, my, c, cy)
    g.stroke()
  }
  // mũi: một nét bóng nhỏ
  const [nx, ny] = toPx(-0.004, 1.565)
  g.strokeStyle = shade(look.skin, 0.72)
  g.lineWidth = 2
  g.beginPath()
  g.moveTo(nx, ny)
  g.lineTo(nx + 3, ny + 3)
  g.stroke()
  // miệng: cười nhẹ
  const [mx0, my0] = toPx(0.018, 1.527)
  const [mx1, my1] = toPx(-0.018, 1.527)
  const [mcx, mcy] = toPx(0, 1.52)
  g.strokeStyle = shade(look.skin, 0.5)
  g.lineWidth = 2.6
  g.beginPath()
  g.moveTo(mx0, my0)
  g.quadraticCurveTo(mcx, mcy, mx1, my1)
  g.stroke()
}

const textures = new Map<Look, THREE.Texture>()

/** Texture mặt của một ngoại hình (cache). Node (test) không có canvas: trả về texture trống */
export function faceTexture(look: Look): THREE.Texture {
  let t = textures.get(look)
  if (t) return t
  if (typeof document === 'undefined') {
    t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1)
  } else {
    const c = document.createElement('canvas')
    c.width = PX * 2
    c.height = PX
    const g = c.getContext('2d')!
    drawFrame(g, look, true)
    g.translate(PX, 0)
    drawFrame(g, look, false)
    t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
  }
  t.repeat.set(0.5, 1)
  t.needsUpdate = true
  textures.set(look, t)
  return t
}

let faceGeo: THREE.BufferGeometry | null = null

/** Lớp mặt (dùng chung mọi nhân vật: cùng hình đầu): toạ độ uv chiếu thẳng từ trước, gắn xương đầu */
export function faceGeometry(): THREE.BufferGeometry {
  if (faceGeo) return faceGeo
  const { geo } = blob((dx, dy, dz) => headPoint(dx, dy, dz, 0.0015), 40, 30, (_dx, dy, dz) => dz > 0.3 && dy > -0.9 && dy < 0.55)
  const p = geo.getAttribute('position')
  const uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = 0.5 + (p.getX(i) - FACE.cx) / (2 * FACE.hw)
    uv[i * 2 + 1] = 0.5 + (p.getY(i) - FACE.cy) / (2 * FACE.hh)
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  const si = new Uint16Array(p.count * 4)
  const sw = new Float32Array(p.count * 4)
  for (let i = 0; i < p.count; i++) {
    si[i * 4] = BONE_INDEX.head
    sw[i * 4] = 1
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4))
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4))
  faceGeo = warpChibi(geo)
  return faceGeo
}
