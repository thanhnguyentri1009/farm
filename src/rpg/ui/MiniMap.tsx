import { Glyph } from './Glyph'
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
/** Bản đồ lớn: zoom tối đa (lần so với vừa khung); bản đồ thế giới mở ra ở tỉ lệ này (px / m) */
const MAX_ZOOM = 12
const BIG_SCALE = 1.4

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
  // khung nhìn: zoom (lần so với vừa khung) + tâm; bản đồ lớn (thế giới) mở ra đã zoom quanh người chơi
  const view = useRef<{ zoom: number; cx: number; cz: number } | null>(null)
  const fitScale = () => {
    const b = box.current!
    // phủ kín khung (cover): bản đồ luôn lấp đầy, không lộ phần giấy trống ngoài mép
    return Math.max(b.clientWidth / info.w, b.clientHeight / info.h)
  }
  const clampView = (v: { zoom: number; cx: number; cz: number }) => {
    v.zoom = Math.min(MAX_ZOOM, Math.max(1, v.zoom))
    // giữ khung nhìn nằm trong bản đồ: mép bản đồ không bị kéo vào giữa khung
    const b = box.current
    const s = fitScale() * v.zoom
    const hw = Math.min(info.w / 2, b ? b.clientWidth / 2 / s : 0)
    const hh = Math.min(info.h / 2, b ? b.clientHeight / 2 / s : 0)
    v.cx = Math.min(info.cx + info.w / 2 - hw, Math.max(info.cx - info.w / 2 + hw, v.cx))
    v.cz = Math.min(info.cz + info.h / 2 - hh, Math.max(info.cz - info.h / 2 + hh, v.cz))
  }
  const getView = () => {
    if (!view.current) {
      const big = info.w > 400
      view.current = big ? { zoom: Math.max(1, BIG_SCALE / fitScale()), cx: player.x, cz: player.z } : { zoom: 1, cx: info.cx, cz: info.cz }
      clampView(view.current)
    }
    return view.current
  }
  /** Zoom quanh điểm màn hình (px, py) trong khung: điểm dưới con trỏ đứng yên */
  const zoomAt = (k: number, px?: number, py?: number) => {
    const b = box.current
    if (!b) return
    const v = getView()
    const w = b.clientWidth
    const h = b.clientHeight
    const ox = (px ?? w / 2) - w / 2
    const oy = (py ?? h / 2) - h / 2
    const s0 = fitScale() * v.zoom
    // trục x của bản đồ lật (X = w/2 − (x − cx)·scale)
    const wx = v.cx - ox / s0
    const wz = v.cz - oy / s0
    v.zoom *= k
    clampView(v)
    const s1 = fitScale() * v.zoom
    v.cx = wx + ox / s1
    v.cz = wz + oy / s1
    clampView(v)
  }
  useEffect(() => {
    const c = ref.current
    const b = box.current
    if (!c || !b) return
    const paint = () => {
      const w = b.clientWidth
      const h = b.clientHeight
      const l = mapLayers()
      const v = getView()
      drawMap(fit(c, w, h), l, { w, h, scale: fitScale() * v.zoom, cx: v.cx, cz: v.cz, mini: false })
    }
    paint()
    const t = setInterval(paint, 100)
    // lăn chuột: zoom vào chỗ con trỏ (listener thường, không passive, để chặn cuộn trang)
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = b.getBoundingClientRect()
      zoomAt(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX - r.left, e.clientY - r.top)
      paint()
    }
    // kéo để di chuyển; hai ngón chụm / mở để zoom
    const pts = new Map<number, { x: number; y: number }>()
    let pinch = 0
    const onDown = (e: PointerEvent) => {
      b.setPointerCapture(e.pointerId)
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pts.size === 2) {
        const [p, q] = [...pts.values()]
        pinch = Math.hypot(p.x - q.x, p.y - q.y)
      }
    }
    const onMove = (e: PointerEvent) => {
      const prev = pts.get(e.pointerId)
      if (!prev) return
      const cur = { x: e.clientX, y: e.clientY }
      pts.set(e.pointerId, cur)
      const v = getView()
      if (pts.size === 1) {
        const s = fitScale() * v.zoom
        v.cx += (cur.x - prev.x) / s
        v.cz += (cur.y - prev.y) / s
        clampView(v)
      } else if (pts.size === 2 && pinch > 0) {
        const [p, q] = [...pts.values()]
        const d = Math.hypot(p.x - q.x, p.y - q.y)
        const r = b.getBoundingClientRect()
        zoomAt(d / pinch, (p.x + q.x) / 2 - r.left, (p.y + q.y) / 2 - r.top)
        pinch = d
      }
      paint()
    }
    const onUp = (e: PointerEvent) => {
      pts.delete(e.pointerId)
      pinch = 0
    }
    b.addEventListener('wheel', onWheel, { passive: false })
    b.addEventListener('pointerdown', onDown)
    b.addEventListener('pointermove', onMove)
    b.addEventListener('pointerup', onUp)
    b.addEventListener('pointercancel', onUp)
    return () => {
      clearInterval(t)
      b.removeEventListener('wheel', onWheel)
      b.removeEventListener('pointerdown', onDown)
      b.removeEventListener('pointermove', onMove)
      b.removeEventListener('pointerup', onUp)
      b.removeEventListener('pointercancel', onUp)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className="rpg-window-back" onClick={() => open(null)}>
      <div className="rpg-panel rpg-mapwin" onClick={(e) => e.stopPropagation()}>
        <header className="rpg-shop-head">
          <h2><Glyph icon="🗺️" /> {info.title}</h2>
          <small>{info.subtitle}</small>
          <button className="rpg-btn close" onClick={() => open(null)}>Close ✕</button>
        </header>
        <div className="rpg-map-body">
          <div className="rpg-map-view" ref={box}>
            <canvas ref={ref} />
            <div className="rpg-map-zoom" onPointerDown={(e) => e.stopPropagation()}>
              <button className="rpg-btn" aria-label="Zoom in" onClick={() => zoomAt(1.5)}>＋</button>
              <button className="rpg-btn" aria-label="Zoom out" onClick={() => zoomAt(1 / 1.5)}>－</button>
              <button
                className="rpg-btn"
                aria-label="Center on me"
                onClick={() => {
                  const v = getView()
                  v.cx = player.x
                  v.cz = player.z
                  clampView(v)
                }}
              >
                ⌖
              </button>
            </div>
          </div>
          <aside className="rpg-map-side">
            <h3>Legend</h3>
            <ul>
              <li><i className="you">➤</i> You are here</li>
              {info.legend.map((e) => (
                <li key={e.label}>
                  {e.color ? <i className="gem" style={{ background: e.color }} /> : <i><Glyph icon={e.icon} /></i>} {e.label}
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
