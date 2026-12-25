import type * as THREE from 'three'
import { canvasTexture } from '../../shared/engine/meshUtils'
import { SERVICES } from '../data/town'
import { GATE_CELL, GROTTO_CELL, SERVICE_ORDER, TOWN_ATLAS, boardCell, iconCell, type Cell } from './townAtlas'

/** Texture biển hiệu của Deerbrook: biển tên gỗ viền màu cửa hàng + biển tròn biểu tượng */

const SERIF = 'Georgia, "Times New Roman", serif'

function fitText(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, size: number, color: string) {
  g.font = `bold ${size}px ${SERIF}`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const w = g.measureText(text).width
  g.save()
  g.translate(x, y)
  g.scale(Math.min(1, maxW / w), 1)
  g.fillStyle = color
  g.fillText(text, 0, 0)
  g.restore()
}

function board(g: CanvasRenderingContext2D, [x, y, w, h]: Cell, text: string, color: string, icon?: string) {
  const k = h / 128 // nét vẽ thiết kế cho ô cao 128 px; co theo ô thật
  g.fillStyle = '#2B1D14'
  g.fillRect(x, y, w, h)
  g.strokeStyle = color
  g.lineWidth = 10 * k
  g.strokeRect(x + 6 * k, y + 6 * k, w - 12 * k, h - 12 * k)
  g.strokeStyle = '#C2933F'
  g.lineWidth = 3 * k
  g.strokeRect(x + 16 * k, y + 16 * k, w - 32 * k, h - 32 * k)
  if (icon) {
    g.font = `${Math.round(64 * k)}px ${SERIF}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(icon, x + 70 * k, y + h / 2 + 4 * k)
  }
  fitText(g, text.toUpperCase(), x + (icon ? w / 2 + 40 * k : w / 2), y + h / 2 + 3 * k, w - (icon ? 170 : 60) * k, Math.round(54 * k), '#F0E3C4')
}

function roundIcon(g: CanvasRenderingContext2D, [x, y, w, h]: Cell, icon: string, color: string) {
  const cx = x + w / 2
  const cy = y + h / 2
  g.fillStyle = color
  g.beginPath()
  g.arc(cx, cy, w / 2 - 4, 0, Math.PI * 2)
  g.fill()
  g.strokeStyle = '#C2933F'
  g.lineWidth = 6
  g.stroke()
  g.font = `70px ${SERIF}`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(icon, cx, cy + 4)
}

const gateSigns = new Map<string, THREE.CanvasTexture>()
/** Biển tên thành phố treo ngoài cổng (mỗi thành phố một texture nhỏ, dùng lại) */
export function gateSignTex(city: string) {
  let t = gateSigns.get(city)
  if (!t) gateSigns.set(city, (t = canvasTexture(512, 128, (g) => board(g, [0, 0, 512, 128], city, '#C2933F'))))
  return t
}

export const townSignTex = canvasTexture(TOWN_ATLAS, TOWN_ATLAS, (g) => {
  SERVICE_ORDER.forEach((id, i) => {
    const s = SERVICES[id]
    board(g, boardCell(i), s.name, s.color, s.icon)
    roundIcon(g, iconCell(i), s.icon, s.color)
  })
  board(g, GATE_CELL, 'Deerbrook', '#C2933F')
  board(g, GROTTO_CELL, 'Slime Grotto', '#4F8A4C', '🕳️')
})
