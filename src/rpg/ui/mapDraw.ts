import { drawGlyph } from './glyphPath'
import { player } from '../entities/playerState'
import type { MapLayer, MapPlace, MapTree, TreeIcon } from '../world/mapData'

/*
 * Vẽ bản đồ kiểu giấy da bằng canvas 2D, dùng chung cho bản đồ nhỏ và lớn.
 * Bắc (+z) ở trên nên +x nằm bên trái: đi về phía nào trong game thì mũi tên đi đúng phía đó.
 */

export type MapView = { w: number; h: number; scale: number; cx: number; cz: number; mini: boolean }

const INK = '#3b2a1a'
const PAPER = '#ecdcb4'
const CAVE = '#2a2430'

let paper: HTMLCanvasElement | null = null
/** Vân giấy da: đốm ố + mép sẫm, vẽ một lần rồi kéo giãn */
function paperTexture() {
  if (paper) return paper
  paper = document.createElement('canvas')
  paper.width = paper.height = 256
  const g = paper.getContext('2d')!
  g.fillStyle = PAPER
  g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(120, 84, 40, ${Math.random() * 0.05})`
    g.beginPath()
    g.arc(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 16, 0, Math.PI * 2)
    g.fill()
  }
  const v = g.createRadialGradient(128, 128, 90, 128, 128, 185)
  v.addColorStop(0, 'rgba(110, 70, 30, 0)')
  v.addColorStop(1, 'rgba(110, 70, 30, 0.42)')
  g.fillStyle = v
  g.fillRect(0, 0, 256, 256)
  return paper
}

function circle(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.beginPath()
  g.arc(x, y, r, 0, Math.PI * 2)
}

/** Cỡ lớn (thành phố) dùng Cinzel; tên có cấp thì không, vì số 1 của Cinzel trông như chữ I */
const fontOf = (size: number) => `600 ${size}px ${size > 13 ? 'Cinzel, ' : ''}Georgia, 'Times New Roman', serif`

/** Chữ có viền sáng (hoặc tối trong hang) để đọc được trên mọi nền; quá dài thì ngắt hai dòng, vẫn dài thì ép hẹp lại */
function label(g: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, cave: boolean, size: number) {
  g.font = fontOf(size)
  g.textBaseline = 'middle'
  const words = text.split(' ')
  const lines = g.measureText(text).width > max && words.length > 1 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : [text]
  lines.forEach((s, i) => {
    const yy = y + (i - (lines.length - 1) / 2) * (size + 2)
    g.lineWidth = 3.5
    g.lineJoin = 'round'
    g.strokeStyle = cave ? 'rgba(20, 16, 26, 0.9)' : 'rgba(244, 232, 200, 0.92)'
    g.strokeText(s, x, yy, max)
    g.fillStyle = cave ? '#f0e3c4' : INK
    g.fillText(s, x, yy, max)
  })
}

const sprites = new Map<TreeIcon, HTMLCanvasElement>()

/** Tán cây nhìn từ trên xuống (vẽ một lần mỗi loại, 96 px, có bóng đổ), dùng drawImage cho nhanh */
function treeSprite(kind: TreeIcon): HTMLCanvasElement {
  const hit = sprites.get(kind)
  if (hit) return hit
  const S = 96
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')!
  const cx = S / 2 - 3
  const cy = S / 2 - 4
  const R = S * 0.36
  // bóng đổ lệch xuống phải
  g.fillStyle = 'rgba(30, 36, 12, 0.32)'
  g.beginPath()
  g.ellipse(cx + R * 0.28, cy + R * 0.32, R * 1.02, R * 0.92, 0, 0, Math.PI * 2)
  g.fill()
  const lobe = (x: number, y: number, r: number, dark: string, light: string) => {
    const grd = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r)
    grd.addColorStop(0, light)
    grd.addColorStop(1, dark)
    g.fillStyle = grd
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
  }
  if (kind === 'pine') {
    // thông: các tầng hình sao nhọn, ngoài tối trong sáng, ngọn sáng nhất
    const layers = [['#2f4229', 1], ['#3a4f31', 0.78], ['#475e3a', 0.55], ['#566f46', 0.32]] as const
    for (const [col, k] of layers) {
      const n = 11
      g.fillStyle = col
      g.beginPath()
      for (let i = 0; i <= n * 2; i++) {
        const a = (i / (n * 2)) * Math.PI * 2 + k
        const rr = (i % 2 ? 0.72 : 1) * R * k
        g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr)
      }
      g.fill()
    }
    lobe(cx - 1, cy - 1, R * 0.12, '#5f774c', '#75905d')
  } else if (kind === 'dead') {
    // cây chết (vùng tro): cành khô toả ra
    g.strokeStyle = '#5e5248'
    g.lineCap = 'round'
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3
      g.lineWidth = 4 - (i % 3)
      g.beginPath()
      g.moveTo(cx, cy)
      g.lineTo(cx + Math.cos(a) * R * 0.9, cy + Math.sin(a) * R * 0.9)
      g.stroke()
    }
    lobe(cx, cy, R * 0.18, '#4a4038', '#7a6c60')
  } else {
    // lá rộng / dương: tán nhiều chùm tròn, chùm sáng phía trên trái
    const pal = kind === 'aspen' ? ['#7b7a36', '#a59c4c'] : ['#45592f', '#6b8147']
    const lobes = 8
    for (let i = 0; i < lobes; i++) {
      const a = (i / lobes) * Math.PI * 2
      lobe(cx + Math.cos(a) * R * 0.52, cy + Math.sin(a) * R * 0.52, R * 0.5, pal[0], pal[1])
    }
    lobe(cx, cy, R * 0.62, pal[0], pal[1])
    lobe(cx - R * 0.28, cy - R * 0.3, R * 0.3, pal[1], kind === 'aspen' ? '#b8ae5e' : '#7d9355')
  }
  sprites.set(kind, c)
  return c
}

/** Lớp rừng đã vẽ theo khung nhìn (mỗi bản đồ một bộ: bản đồ nhỏ và lớn khác khung) */
const forestCache = new Map<NonNullable<MapLayer['forest']>, { key: string; canvas: HTMLCanvasElement }>()

export function drawMap(ctx: CanvasRenderingContext2D, l: MapLayer, v: MapView) {
  let g = ctx
  const { w, h, scale, mini } = v
  const cave = l.theme === 'cave'
  const X = (x: number) => w / 2 - (x - v.cx) * scale
  const Y = (z: number) => h / 2 - (z - v.cz) * scale
  const seen = (x: number, z: number, pad: number) => X(x) > -pad && X(x) < w + pad && Y(z) > -pad && Y(z) < h + pad

  if (cave) {
    g.fillStyle = CAVE
    g.fillRect(0, 0, w, h)
  } else g.drawImage(paperTexture(), 0, 0, w, h)

  if (l.terrain) {
    const hw = l.w / 2
    const hh = l.h / 2
    g.imageSmoothingQuality = 'high'
    g.drawImage(l.terrain(mini ? 3 : 14), X(l.cx + hw), Y(l.cz + hh), l.w * scale, l.h * scale)
  }

  // nền → đường đi → nhà / phòng, để đường không đè lên phòng
  for (const r of l.rects) {
    if (r.kind !== 'ground') continue
    g.fillStyle = r.color
    g.fillRect(X(r.x1), Y(r.z1), (r.x1 - r.x0) * scale, (r.z1 - r.z0) * scale)
  }
  g.lineCap = g.lineJoin = 'round'
  for (const p of l.paths) {
    g.strokeStyle = p.color
    g.lineWidth = p.width * scale
    g.beginPath()
    for (const q of p.pts) g.lineTo(X(q.x), Y(q.z))
    g.stroke()
  }

  for (const r of l.rects) {
    if (r.kind === 'ground') continue
    const x = X(r.x1)
    const y = Y(r.z1)
    const rw = (r.x1 - r.x0) * scale
    const rh = (r.z1 - r.z0) * scale
    if (r.kind === 'building') {
      g.fillStyle = 'rgba(40, 24, 10, 0.3)'
      g.fillRect(x + 2, y + 3, rw, rh)
    }
    g.fillStyle = r.color
    g.fillRect(x, y, rw, rh)
    if (r.kind === 'building') {
      // mái hai dốc: nửa sáng, nửa tối, sống mái dọc cạnh dài
      const tall = rh > rw
      g.fillStyle = 'rgba(255, 255, 255, 0.16)'
      g.fillRect(x, y, tall ? rw / 2 : rw, tall ? rh : rh / 2)
      g.strokeStyle = 'rgba(30, 18, 8, 0.45)'
      g.lineWidth = 1
      g.beginPath()
      g.moveTo(tall ? x + rw / 2 : x, tall ? y : y + rh / 2)
      g.lineTo(tall ? x + rw / 2 : x + rw, tall ? y + rh : y + rh / 2)
      g.stroke()
    }
    g.setLineDash(r.kind === 'unknown' ? [4, 4] : [])
    g.strokeStyle = r.kind === 'building' ? INK : r.kind === 'room' ? '#c9b78e' : '#75697f'
    g.lineWidth = mini ? 1 : 1.6
    g.strokeRect(x, y, rw, rh)
    g.setLineDash([])
  }

  if (l.water) {
    circle(g, X(l.water.x), Y(l.water.z), l.water.r * scale)
    g.fillStyle = '#6fb0cc'
    g.fill()
    g.strokeStyle = '#8c7f6a'
    g.lineWidth = Math.max(1, scale * 0.5)
    g.stroke()
  }

  const drawTree = (t: MapTree) => {
    const r = Math.max(1.6, t.r * scale)
    if (!seen(t.x, t.z, r * 1.4)) return
    g.drawImage(treeSprite(t.kind ?? 'broad'), X(t.x) - r * 1.3, Y(t.z) - r * 1.3, r * 2.6, r * 2.6)
  }
  for (const t of l.trees) drawTree(t)
  if (l.forest) {
    // lớp rừng vẽ ra canvas phụ, chỉ vẽ lại khi khung nhìn đổi (bản đồ vẽ lại 5–10 lần / giây)
    const key = `${w}|${h}|${scale.toFixed(4)}|${v.cx.toFixed(1)}|${v.cz.toFixed(1)}|${mini}`
    let fc = forestCache.get(l.forest)
    if (!fc || fc.key !== key) {
      const c = fc?.canvas ?? document.createElement('canvas')
      const dpr = g.getTransform().a || 1
      c.width = Math.round(w * dpr)
      c.height = Math.round(h * dpr)
      const fg = c.getContext('2d')!
      fg.setTransform(dpr, 0, 0, dpr, 0, 0)
      // mỗi biểu tượng cây cách nhau ~9 px: zoom xa thì một cây đại diện cả khoảnh rừng
      const step = Math.min(64, 4 * 2 ** Math.max(0, Math.ceil(Math.log2(9 / scale / 4))))
      const hw = w / 2 / scale + step
      const hh = h / 2 / scale + step
      const main = g
      g = fg
      for (const t of l.forest(v.cx - hw, v.cx + hw, v.cz - hh, v.cz + hh, step)) drawTree(t)
      g = main
      fc = { key, canvas: c }
      forestCache.set(l.forest, fc)
    }
    g.drawImage(fc.canvas, 0, 0, w, h)
  }

  if (l.wall) drawWall(g, l.wall, X, Y, scale)

  const shown = l.places.filter((p) => !(p.minScale && scale < p.minScale) && !(p.maxScale && scale >= p.maxScale) && seen(p.x, p.z, 20))
  // vẽ ngược để nơi quan trọng (đứng đầu danh sách) nằm trên; tên vẽ sau cùng, tên nào đè lên tên đã có thì bỏ
  for (let i = shown.length - 1; i >= 0; i--) drawPlace(g, shown[i], X, Y, v)
  if (!mini) {
    taken.length = 0
    for (const p of shown) if (!p.small) taken.push([X(p.x) - 12, Y(p.z) - 12, X(p.x) + 12, Y(p.z) + 12])
    for (const p of shown) drawPlaceName(g, p, X, Y, w, v, cave)
  }

  for (const m of l.marks) {
    // mục tiêu ngoài khung bản đồ nhỏ: ghim ở mép, đúng hướng cần đi
    let x = X(m.x)
    let y = Y(m.z)
    if (mini) {
      const d = Math.hypot(x - w / 2, y - h / 2)
      const max = w / 2 - 14
      if (d > max) {
        x = w / 2 + ((x - w / 2) / d) * max
        y = h / 2 + ((y - h / 2) / d) * max
      }
    } else y -= 17
    circle(g, x, y, mini ? 7 : 9)
    g.fillStyle = m.text === '?' ? '#4fa04a' : '#f0b52a'
    g.fill()
    g.lineWidth = 1.5
    g.strokeStyle = INK
    g.stroke()
    g.font = `800 ${mini ? 11 : 14}px system-ui`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = m.text === '?' ? '#fff' : INK
    g.fillText(m.text, x, y + 0.5)
  }

  drawPlayer(g, X(player.x), Y(player.z), mini ? 1 : 1.35)
  if (!mini && w > 420) drawCompass(g, w - 46, 50, cave)
}

function drawWall(g: CanvasRenderingContext2D, wall: NonNullable<MapLayer['wall']>, X: (x: number) => number, Y: (z: number) => number, scale: number) {
  const { rect: r, gateX, gateHalf } = wall
  const trace = () => {
    g.beginPath()
    g.moveTo(X(gateX - gateHalf), Y(r.z0))
    g.lineTo(X(r.x0), Y(r.z0))
    g.lineTo(X(r.x0), Y(r.z1))
    g.lineTo(X(r.x1), Y(r.z1))
    g.lineTo(X(r.x1), Y(r.z0))
    g.lineTo(X(gateX + gateHalf), Y(r.z0))
    g.stroke()
  }
  const t = Math.max(4, scale * 1.3)
  g.lineCap = 'butt'
  g.lineJoin = 'miter'
  g.strokeStyle = INK
  g.lineWidth = t + 2.5
  trace()
  g.strokeStyle = '#a89c88'
  g.lineWidth = t
  trace()
  // răng cưa
  g.setLineDash([t * 0.7, t * 0.7])
  g.strokeStyle = '#80745f'
  g.lineWidth = t * 0.45
  trace()
  g.setLineDash([])
  const s = t * 1.5
  for (const [x, z] of [[r.x0, r.z0], [r.x0, r.z1], [r.x1, r.z0], [r.x1, r.z1], [gateX - gateHalf, r.z0], [gateX + gateHalf, r.z0]]) {
    g.fillStyle = '#b8ab95'
    g.strokeStyle = INK
    g.lineWidth = 1.2
    g.fillRect(X(x) - s / 2, Y(z) - s / 2, s, s)
    g.strokeRect(X(x) - s / 2, Y(z) - s / 2, s, s)
  }
}

/** Khung [x0, y0, x1, y1] đã có biểu tượng / tên trong lần vẽ này */
const taken: [number, number, number, number][] = []
const iconRadius = (v: MapView) => (v.mini ? 8 : Math.max(10, Math.min(14, v.scale * 2.4)))

function drawPlace(g: CanvasRenderingContext2D, p: MapPlace, X: (x: number) => number, Y: (z: number) => number, v: MapView) {
  const x = X(p.x)
  const y = Y(p.z)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  if (p.small) {
    // hình thoi màu quặng / lá: không dùng emoji vì có hàng chục cái
    const r = v.mini ? 2.6 : 4
    g.fillStyle = p.color
    g.strokeStyle = INK
    g.lineWidth = 1
    g.beginPath()
    g.moveTo(x, y - r)
    g.lineTo(x + r, y)
    g.lineTo(x, y + r)
    g.lineTo(x - r, y)
    g.closePath()
    g.fill()
    g.stroke()
    return
  }
  const r = iconRadius(v)
  circle(g, x, y, r)
  g.fillStyle = '#f6ebcb'
  g.fill()
  g.lineWidth = v.mini ? 1.5 : 2.5
  g.strokeStyle = p.color
  g.stroke()
  drawGlyph(g, p.icon, x, y, r * 1.35, INK)
}

function drawPlaceName(g: CanvasRenderingContext2D, p: MapPlace, X: (x: number) => number, Y: (z: number) => number, w: number, v: MapView, cave: boolean) {
  if (!p.label || p.small) return
  const x = X(p.x)
  const y = Y(p.z)
  const r = iconRadius(v)
  const size = (w < 420 ? 11 : 13) + (p.major ? 3 : 0)
  g.textAlign = 'center'
  const edge = p.side && p.edgeX !== undefined ? X(p.edgeX) + p.side * (v.scale * 1.3 + 6) : 0
  // nhãn nằm ngoài tường, nối bằng nét mảnh; lề không đủ chỗ thì để dưới biểu tượng thay vì ép chữ
  if (p.side && (p.side > 0 ? w - edge : edge) > 110) {
    g.strokeStyle = 'rgba(59, 42, 26, 0.55)'
    g.lineWidth = 1
    g.beginPath()
    g.moveTo(x + p.side * (r + 1), y)
    g.lineTo(edge, y)
    g.stroke()
    g.textAlign = p.side > 0 ? 'left' : 'right'
    label(g, p.label, edge + p.side * 5, y, (p.side > 0 ? w - edge : edge) - 14, cave, size)
  } else {
    const text = p.major ? p.label.toUpperCase() : p.label
    const ty = y + r + size * 0.8
    g.font = fontOf(size)
    const half = Math.min(160, g.measureText(text).width) / 2
    if (!p.major && taken.some(([x0, y0, x1, y1]) => x - half < x1 && x + half > x0 && ty - size * 0.5 < y1 && ty + size * 0.5 > y0 && !(x > x0 && x < x1 && y > y0 && y < y1))) return
    taken.push([x - half, ty - size * 0.6, x + half, ty + size * 0.6])
    label(g, text, x, ty, 160, cave, size)
  }
}

function drawPlayer(g: CanvasRenderingContext2D, x: number, y: number, k: number) {
  const pulse = (performance.now() % 1600) / 1600
  circle(g, x, y, (6 + pulse * 12) * k)
  g.strokeStyle = `rgba(210, 50, 30, ${0.7 * (1 - pulse)})`
  g.lineWidth = 2
  g.stroke()
  g.save()
  g.translate(x, y)
  g.rotate(-player.facing)
  g.scale(k, k)
  g.beginPath()
  g.moveTo(0, -9)
  g.lineTo(6, 6)
  g.lineTo(0, 3)
  g.lineTo(-6, 6)
  g.closePath()
  g.fillStyle = '#e0402a'
  g.fill()
  g.lineWidth = 1.6
  g.strokeStyle = '#fff6dc'
  g.stroke()
  g.restore()
}

function drawCompass(g: CanvasRenderingContext2D, x: number, y: number, cave: boolean) {
  const ink = cave ? '#d8c8a4' : INK
  g.save()
  g.translate(x, y)
  g.strokeStyle = ink
  g.lineWidth = 1.2
  circle(g, 0, 0, 20)
  g.stroke()
  for (let i = 0; i < 4; i++) {
    g.fillStyle = i === 0 ? '#b5382a' : ink
    g.beginPath()
    g.moveTo(0, -25)
    g.lineTo(4.5, -4.5)
    g.lineTo(-4.5, -4.5)
    g.closePath()
    g.fill()
    g.rotate(Math.PI / 2)
  }
  g.font = '700 13px Georgia, serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = ink
  g.fillText('N', 0, -33)
  g.restore()
}
