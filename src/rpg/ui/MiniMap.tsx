import { useEffect, useRef, useState } from 'react'
import { questDef } from '../data/quests'
import { player } from '../entities/playerState'
import { useRpg } from '../systems/rpgStore'
import { mapLayers } from '../world/mapData'
import { drawMap } from './mapDraw'

/*
 * Bản đồ nhỏ góc phải trên và bản đồ lớn khi bấm M (canvas 2D, vẽ lại 5 / 10 lần mỗi giây).
 */

const SIZE = 150
const MINI_SCALE = 2.4

/** Khớp độ phân giải canvas với kích thước hiển thị (nét trên màn hình mật độ cao) */
function fit(c: HTMLCanvasElement, w: number, h: number) {
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const pw = Math.round(w * dpr)
  const ph = Math.round(h * dpr)
  if (c.width !== pw || c.height !== ph) {
    c.width = pw
    c.height = ph
  }
  const g = c.getContext('2d')!
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  return g
}

export function MiniMap() {
  const big = useRpg((s) => s.panel === 'map')
  return big ? <BigMap /> : <SmallMap />
}

function SmallMap() {
  const ref = useRef<HTMLCanvasElement>(null)
  const open = useRpg((s) => s.openPanel)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const paint = () => drawMap(fit(c, SIZE, SIZE), mapLayers(), { w: SIZE, h: SIZE, scale: MINI_SCALE, cx: player.x, cz: player.z, mini: true })
    paint()
    const t = setInterval(paint, 200)
    return () => clearInterval(t)
  }, [])
  return <canvas ref={ref} className="rpg-minimap" aria-label="Open map" onClick={() => open('map')} />
}

function BigMap() {
  const open = useRpg((s) => s.openPanel)
  const quests = useRpg((s) => s.game.quests.active)
  const box = useRef<HTMLDivElement>(null)
  const ref = useRef<HTMLCanvasElement>(null)
  // tên, chú thích không đổi khi đang mở bản đồ
  const [info] = useState(mapLayers)
  useEffect(() => {
    const c = ref.current
    const b = box.current
    if (!c || !b) return
    const paint = () => {
      const w = b.clientWidth
      const h = b.clientHeight
      const l = mapLayers()
      drawMap(fit(c, w, h), l, { w, h, scale: Math.min(w / l.w, h / l.h), cx: l.cx, cz: l.cz, mini: false })
    }
    paint()
    const t = setInterval(paint, 100)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="rpg-window-back" onClick={() => open(null)}>
      <div className="rpg-panel rpg-mapwin" onClick={(e) => e.stopPropagation()}>
        <header className="rpg-shop-head">
          <h2>🗺️ {info.title}</h2>
          <small>{info.subtitle}</small>
          <button className="rpg-btn close" onClick={() => open(null)}>Close ✕</button>
        </header>
        <div className="rpg-map-body">
          <div className="rpg-map-view" ref={box}>
            <canvas ref={ref} />
          </div>
          <aside className="rpg-map-side">
            <h3>Legend</h3>
            <ul>
              <li><i className="you">➤</i> You are here</li>
              {info.legend.map((e) => (
                <li key={e.label}>
                  {e.color ? <i className="gem" style={{ background: e.color }} /> : <i>{e.icon}</i>} {e.label}
                </li>
              ))}
            </ul>
            <h3>Quests</h3>
            {quests.length === 0 && <p>No active quests. Visit the guild for work.</p>}
            {quests.map((p) => {
              const d = questDef(p.id)
              return d ? (
                <p key={p.id}>
                  <b className={p.status === 'ready' ? 'ready' : ''}>{p.status === 'ready' ? '?' : '!'}</b> {d.title}
                  <small>{p.status === 'ready' ? 'Turn in at the guild' : d.where}</small>
                </p>
              ) : null
            })}
          </aside>
        </div>
      </div>
    </div>
  )
}
