import { GLYPHS } from './glyphs'

const paths = new Map<string, Path2D | null>()

/** Vẽ biểu tượng lên canvas (bản đồ, biển hiệu), tâm ở x, y; không có nét vẽ thì viết emoji */
export function drawGlyph(g: CanvasRenderingContext2D, icon: string, x: number, y: number, size: number, color: string) {
  let p = paths.get(icon)
  if (p === undefined) paths.set(icon, (p = GLYPHS[icon] ? new Path2D(GLYPHS[icon][0]) : null))
  g.fillStyle = color
  if (!p) {
    g.font = `${Math.round(size * 0.9)}px system-ui`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(icon, x, y)
    return
  }
  g.save()
  g.translate(x - size / 2, y - size / 2)
  g.scale(size / 512, size / 512)
  g.fill(p)
  g.restore()
}
