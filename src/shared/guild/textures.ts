import { canvasTexture } from '../engine/meshUtils'
import { mulberry32 } from '../engine/random'
import { ATLAS, ATLAS_SIZE, type AtlasRect } from './atlas'
import { QUESTS, RANK_COLOR } from '../../farm/data/guildQuests'

/*
 * Texture vẽ bằng canvas cho Hội Mạo Hiểm Giả (không tải ảnh ngoài).
 * Màu xám / trắng để màu đỉnh tô màu; riêng atlas biển hiệu vẽ màu thật.
 */

const SERIF = 'Georgia, "Times New Roman", serif'

/** Đá xây: hàng đá so le, mạch vữa tối, nhiễu nhẹ (2 m mỗi lần lặp) */
export const masonryTex = canvasTexture(
  256,
  256,
  (g) => {
    const rand = mulberry32(77)
    g.fillStyle = '#9a9a9a'
    g.fillRect(0, 0, 256, 256)
    const rows = 9
    const rh = 256 / rows
    for (let r = 0; r < rows; r++) {
      let x = r % 2 ? -20 : 0
      while (x < 256) {
        const w = 30 + rand() * 34
        const v = 190 + Math.floor(rand() * 55)
        g.fillStyle = `rgb(${v},${v},${v - 4})`
        g.fillRect(x + 2, r * rh + 2, w - 4, rh - 4)
        // bản sao ở mép để lặp liền
        if (x + w > 256) g.fillRect(x - 256 + 2, r * rh + 2, w - 4, rh - 4)
        x += w
      }
    }
    for (let i = 0; i < 1800; i++) {
      const v = 150 + Math.floor(rand() * 100)
      g.fillStyle = `rgba(${v},${v},${v},0.25)`
      g.fillRect(rand() * 256, rand() * 256, 2, 2)
    }
  },
  true,
)

/** Vữa trát: nhiễu xám nhạt */
export const plasterTex = canvasTexture(
  128,
  128,
  (g) => {
    const rand = mulberry32(78)
    g.fillStyle = '#ececec'
    g.fillRect(0, 0, 128, 128)
    for (let i = 0; i < 900; i++) {
      const v = 190 + Math.floor(rand() * 65)
      g.fillStyle = `rgba(${v},${v},${v},0.4)`
      g.fillRect(rand() * 128, rand() * 128, 1 + rand() * 3, 1 + rand() * 3)
    }
  },
  true,
)

/** Kính ô chì hình thoi, màu hổ phách (UV theo mét × 3) */
export const glassTex = canvasTexture(
  64,
  64,
  (g) => {
    const grd = g.createLinearGradient(0, 0, 64, 64)
    grd.addColorStop(0, '#f3c77a')
    grd.addColorStop(1, '#d99a45')
    g.fillStyle = grd
    g.fillRect(0, 0, 64, 64)
    g.strokeStyle = '#2a1d12'
    g.lineWidth = 4
    g.beginPath()
    g.moveTo(0, 32)
    g.lineTo(32, 0)
    g.lineTo(64, 32)
    g.lineTo(32, 64)
    g.closePath()
    g.stroke()
  },
  true,
)

/** Đốm khói mềm */
export const smokeTex = canvasTexture(64, 64, (g) => {
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30)
  grd.addColorStop(0, 'rgba(235,232,225,0.9)')
  grd.addColorStop(1, 'rgba(235,232,225,0)')
  g.fillStyle = grd
  g.fillRect(0, 0, 64, 64)
})

// ─── Atlas ─────────────────────────────────────────────────────────────────

type Ctx = CanvasRenderingContext2D

function inRect(g: Ctx, r: AtlasRect, draw: (w: number, h: number) => void) {
  const [x, y, w, h] = r
  g.save()
  g.beginPath()
  g.rect(x, y, w, h)
  g.clip()
  g.translate(x, y)
  draw(w, h)
  g.restore()
}

/** La bàn 8 cánh + hai lông vũ bắt chéo: biểu tượng của hội (nguyên bản) */
function emblem(g: Ctx, cx: number, cy: number, s: number, gold = '#e2b65a') {
  g.save()
  g.translate(cx, cy)
  // lông vũ bắt chéo phía sau
  for (const a of [-0.6, 0.6]) {
    g.save()
    g.rotate(a)
    g.fillStyle = '#f4efe2'
    g.beginPath()
    g.moveTo(0, -s * 1.05)
    g.quadraticCurveTo(s * 0.28, -s * 0.2, 0, s * 0.95)
    g.quadraticCurveTo(-s * 0.28, -s * 0.2, 0, -s * 1.05)
    g.fill()
    g.strokeStyle = '#8a7a5a'
    g.lineWidth = s * 0.03
    g.beginPath()
    g.moveTo(0, -s)
    g.lineTo(0, s * 1.05)
    g.stroke()
    g.restore()
  }
  // vòng la bàn
  g.strokeStyle = gold
  g.lineWidth = s * 0.07
  g.beginPath()
  g.arc(0, 0, s * 0.55, 0, Math.PI * 2)
  g.stroke()
  // 8 cánh sao
  for (let i = 0; i < 8; i++) {
    const long = i % 2 === 0
    const len = long ? s * 0.8 : s * 0.48
    g.save()
    g.rotate((i * Math.PI) / 4)
    g.fillStyle = long ? gold : '#b8893a'
    g.beginPath()
    g.moveTo(0, -len)
    g.lineTo(s * 0.1, 0)
    g.lineTo(0, s * 0.1)
    g.lineTo(-s * 0.1, 0)
    g.closePath()
    g.fill()
    g.restore()
  }
  g.fillStyle = '#7a2420'
  g.beginPath()
  g.arc(0, 0, s * 0.08, 0, Math.PI * 2)
  g.fill()
  g.restore()
}

function woodPlank(g: Ctx, w: number, h: number, base: string) {
  g.fillStyle = base
  g.fillRect(0, 0, w, h)
  const rand = mulberry32(w + h)
  for (let i = 0; i < 60; i++) {
    g.strokeStyle = `rgba(0,0,0,${0.05 + rand() * 0.08})`
    g.lineWidth = 1 + rand() * 2
    const y = rand() * h
    g.beginPath()
    g.moveTo(0, y)
    g.bezierCurveTo(w * 0.3, y + rand() * 6 - 3, w * 0.7, y + rand() * 6 - 3, w, y)
    g.stroke()
  }
}

function centered(g: Ctx, text: string, x: number, y: number, maxW: number, size: number, color: string, weight = 'bold') {
  g.font = `${weight} ${size}px ${SERIF}`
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

function drawTitle(g: Ctx, w: number, h: number) {
  woodPlank(g, w, h, '#2e1d12')
  g.strokeStyle = '#c2933f'
  g.lineWidth = 8
  g.strokeRect(10, 10, w - 20, h - 20)
  g.lineWidth = 3
  g.strokeRect(24, 24, w - 48, h - 48)
  emblem(g, 110, h / 2, 70)
  emblem(g, w - 110, h / 2, 70)
  g.shadowColor = 'rgba(0,0,0,0.6)'
  g.shadowBlur = 8
  centered(g, "ADVENTURER'S GUILD", w / 2, h * 0.43, w - 300, 92, '#f2cf6e')
  g.shadowBlur = 0
  centered(g, 'Quests · Bounties · Fellowship', w / 2, h * 0.76, w - 360, 34, '#d8b468', 'italic')
}

function drawShield(g: Ctx, w: number, h: number) {
  g.clearRect(0, 0, w, h)
  const path = () => {
    g.beginPath()
    g.moveTo(w * 0.1, h * 0.08)
    g.lineTo(w * 0.9, h * 0.08)
    g.lineTo(w * 0.9, h * 0.45)
    g.quadraticCurveTo(w * 0.88, h * 0.82, w * 0.5, h * 0.96)
    g.quadraticCurveTo(w * 0.12, h * 0.82, w * 0.1, h * 0.45)
    g.closePath()
  }
  path()
  g.save()
  g.clip()
  woodPlank(g, w, h, '#6b4528')
  g.restore()
  path()
  g.strokeStyle = '#c2933f'
  g.lineWidth = 12
  g.stroke()
  emblem(g, w / 2, h * 0.46, 70, '#e8c068')
}

function drawBanner(g: Ctx, w: number, h: number) {
  g.clearRect(0, 0, w, h)
  // cờ đuôi én
  g.beginPath()
  g.moveTo(0, 0)
  g.lineTo(w, 0)
  g.lineTo(w, h)
  g.lineTo(w / 2, h * 0.86)
  g.lineTo(0, h)
  g.closePath()
  g.fillStyle = '#8e2f2b'
  g.fill()
  g.strokeStyle = '#d6a84c'
  g.lineWidth = 10
  g.stroke()
  g.fillStyle = '#6e211f'
  g.fillRect(0, 0, w, 28)
  emblem(g, w / 2, h * 0.36, 86)
  centered(g, 'GUILD', w / 2, h * 0.66, w - 40, 46, '#f0d27a')
}

/** Bảng nhiệm vụ: nền gỗ bần, các tờ giấy ghim (mỗi tờ là một nhiệm vụ thật trong QUESTS) */
function drawNotices(g: Ctx, w: number, h: number) {
  g.fillStyle = '#a5784a'
  g.fillRect(0, 0, w, h)
  const rand = mulberry32(31)
  for (let i = 0; i < 500; i++) {
    g.fillStyle = `rgba(60,35,15,${rand() * 0.25})`
    g.fillRect(rand() * w, rand() * h, 2, 2)
  }
  const cols = 5
  QUESTS.forEach((q, i) => {
    const cx = ((i % cols) + 0.5) * (w / cols) + (rand() - 0.5) * 10
    const cy = (Math.floor(i / cols) + 0.5) * (h / 2) + (rand() - 0.5) * 8
    g.save()
    g.translate(cx, cy)
    g.rotate((rand() - 0.5) * 0.18)
    g.fillStyle = '#efe4c8'
    g.fillRect(-42, -52, 84, 104)
    g.fillStyle = RANK_COLOR[q.rank]
    g.beginPath()
    g.arc(-26, -36, 11, 0, Math.PI * 2)
    g.fill()
    centered(g, q.rank, -26, -35, 20, 16, '#fff')
    for (let l = 0; l < 5; l++) {
      g.fillStyle = 'rgba(60,40,20,0.55)'
      g.fillRect(-32, -14 + l * 11, 64 - (l === 4 ? 26 : rand() * 10), 3)
    }
    g.fillStyle = '#b02a24'
    g.beginPath()
    g.arc(0, -48, 4, 0, Math.PI * 2)
    g.fill()
    g.restore()
  })
}

/** Bản đồ thế giới hư cấu trên giấy da */
function drawWorldMap(g: Ctx, w: number, h: number) {
  g.fillStyle = '#e6d2a4'
  g.fillRect(0, 0, w, h)
  const rand = mulberry32(12)
  // các lục địa: đa giác gợn sóng
  const blob = (cx: number, cy: number, r: number) => {
    g.beginPath()
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2
      const rr = r * (0.7 + rand() * 0.45)
      const x = cx + Math.cos(a) * rr * 1.3
      const y = cy + Math.sin(a) * rr
      if (i === 0) g.moveTo(x, y)
      else g.lineTo(x, y)
    }
    g.closePath()
    g.fillStyle = '#c9b07a'
    g.fill()
    g.strokeStyle = '#6b4f2a'
    g.lineWidth = 2
    g.stroke()
  }
  blob(140, 110, 70)
  blob(330, 140, 85)
  blob(450, 60, 30)
  // núi, rừng, đường đi
  for (let i = 0; i < 26; i++) {
    const x = 100 + rand() * 320
    const y = 60 + rand() * 150
    g.fillStyle = '#7a6040'
    g.beginPath()
    g.moveTo(x, y - 7)
    g.lineTo(x + 6, y + 4)
    g.lineTo(x - 6, y + 4)
    g.fill()
  }
  g.strokeStyle = '#8e2f2b'
  g.setLineDash([6, 5])
  g.lineWidth = 2
  g.beginPath()
  g.moveTo(120, 130)
  g.bezierCurveTo(200, 200, 280, 90, 360, 150)
  g.stroke()
  g.setLineDash([])
  emblem(g, 470, 200, 30)
  g.strokeStyle = '#6b4f2a'
  g.lineWidth = 5
  g.strokeRect(4, 4, w - 8, h - 8)
}

/** Bản đồ chiến thuật trên bàn họp: lưới + quân cờ */
function drawTactical(g: Ctx, w: number, h: number) {
  g.fillStyle = '#d8c497'
  g.fillRect(0, 0, w, h)
  g.strokeStyle = 'rgba(90,60,30,0.35)'
  g.lineWidth = 1
  for (let i = 0; i <= w; i += 16) {
    g.beginPath()
    g.moveTo(i, 0)
    g.lineTo(i, h)
    g.stroke()
    g.beginPath()
    g.moveTo(0, i)
    g.lineTo(w, i)
    g.stroke()
  }
  g.strokeStyle = '#8e2f2b'
  g.lineWidth = 4
  g.beginPath()
  g.moveTo(30, 200)
  g.lineTo(120, 120)
  g.lineTo(200, 60)
  g.stroke()
  g.beginPath()
  g.moveTo(190, 50)
  g.lineTo(206, 58)
  g.lineTo(196, 72)
  g.fillStyle = '#8e2f2b'
  g.fill()
  g.fillStyle = '#2d4a6b'
  for (const [x, y] of [[60, 60], [80, 90], [170, 170]]) g.fillRect(x - 6, y - 6, 12, 12)
}

function drawPlaque(text: string) {
  return (g: Ctx, w: number, h: number) => {
    g.fillStyle = '#c2933f'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#3a2412'
    g.fillRect(4, 4, w - 8, h - 8)
    centered(g, text, w / 2, h / 2 + 2, w - 24, 34, '#f0d27a')
  }
}

/** Texture chung cho mọi hình vẽ phẳng của hội */
export const guildAtlasTex = canvasTexture(ATLAS_SIZE, ATLAS_SIZE, (g) => {
  inRect(g, ATLAS.title, (w, h) => drawTitle(g, w, h))
  inRect(g, ATLAS.shield, (w, h) => drawShield(g, w, h))
  inRect(g, ATLAS.banner, (w, h) => drawBanner(g, w, h))
  inRect(g, ATLAS.notices, (w, h) => drawNotices(g, w, h))
  inRect(g, ATLAS.worldMap, (w, h) => drawWorldMap(g, w, h))
  inRect(g, ATLAS.tactical, (w, h) => drawTactical(g, w, h))
  inRect(g, ATLAS.plaqueQuest, (w, h) => drawPlaque('QUEST BOARD')(g, w, h))
  inRect(g, ATLAS.plaqueDesk, (w, h) => drawPlaque('RECEPTION')(g, w, h))
})
