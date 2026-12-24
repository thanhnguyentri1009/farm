import { useEffect, useRef } from 'react'
import { player } from '../entities/playerState'
import { useRpg } from '../systems/rpgStore'
import { mapLayers, type MapLayer } from '../world/mapData'

/*
 * Bản đồ nhỏ góc phải trên (canvas 2D, vẽ lại 5 lần/giây) và bản đồ lớn khi bấm M.
 */

const SIZE = 150

function draw(g: CanvasRenderingContext2D, layers: MapLayer, w: number, h: number, scale: number, cx: number, cz: number) {
  g.clearRect(0, 0, w, h)
  g.fillStyle = 'rgba(30, 22, 14, 0.75)'
  g.fillRect(0, 0, w, h)
  const tx = (x: number) => w / 2 + (x - cx) * scale
  const tz = (z: number) => h / 2 - (z - cz) * scale
  for (const r of layers.rects) {
    g.fillStyle = r.color
    g.fillRect(tx(r.x0), tz(r.z1), (r.x1 - r.x0) * scale, (r.z1 - r.z0) * scale)
  }
  for (const p of layers.points) {
    g.fillStyle = p.color
    g.beginPath()
    g.arc(tx(p.x), tz(p.z), p.r ?? 2.5, 0, Math.PI * 2)
    g.fill()
    if (p.label && scale > 2) {
      g.font = '10px system-ui'
      g.fillStyle = '#f3e6c8'
      g.fillText(p.label, tx(p.x) + 4, tz(p.z) + 3)
    }
  }
  // người chơi: mũi tên theo hướng mặt
  g.save()
  g.translate(tx(player.x), tz(player.z))
  g.rotate(Math.PI - player.facing)
  g.fillStyle = '#ffd34d'
  g.beginPath()
  g.moveTo(0, -6)
  g.lineTo(4, 4)
  g.lineTo(-4, 4)
  g.closePath()
  g.fill()
  g.restore()
}

export function MiniMap() {
  const ref = useRef<HTMLCanvasElement>(null)
  const big = useRpg((s) => s.panel === 'map')
  const open = useRpg((s) => s.openPanel)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const g = c.getContext('2d')!
    const t = setInterval(() => {
      const layers = mapLayers()
      if (big) draw(g, layers, c.width, c.height, Math.min(c.width / layers.w, c.height / layers.h) * 0.9, layers.cx, layers.cz)
      else draw(g, layers, SIZE, SIZE, 2.2, player.x, player.z)
    }, 200)
    return () => clearInterval(t)
  }, [big])
  if (big)
    return (
      <div className="rpg-window-back" onClick={() => open(null)}>
        <canvas ref={ref} width={700} height={560} className="rpg-bigmap" />
      </div>
    )
  return <canvas ref={ref} width={SIZE} height={SIZE} className="rpg-minimap" onClick={() => open('map')} />
}
