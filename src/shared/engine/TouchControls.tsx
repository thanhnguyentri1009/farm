import { useRef, useState } from 'react'
import { input, look } from './input'

const RADIUS = 55 // bán kính vùng kéo của joystick (px)

/** Điều khiển cảm ứng: joystick bên trái để đi, vuốt nửa phải để nhìn, nút cuốc đất */
export function TouchControls({ action = 'Use' }: { action?: string }) {
  const [knob, setKnob] = useState<{ ox: number; oy: number; x: number; y: number } | null>(null)
  const joyId = useRef<number | null>(null)
  const joyOrigin = useRef({ x: 0, y: 0 })
  const lookId = useRef<number | null>(null)
  const lookLast = useRef({ x: 0, y: 0 })

  const onJoyStart = (e: React.TouchEvent) => {
    const t = e.changedTouches[0]
    joyId.current = t.identifier
    joyOrigin.current = { x: t.clientX, y: t.clientY }
    setKnob({ ox: t.clientX, oy: t.clientY, x: 0, y: 0 })
  }
  const onJoyMove = (e: React.TouchEvent) => {
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier !== joyId.current) continue
      let dx = t.clientX - joyOrigin.current.x
      let dy = t.clientY - joyOrigin.current.y
      const l = Math.hypot(dx, dy)
      if (l > RADIUS) {
        dx = (dx / l) * RADIUS
        dy = (dy / l) * RADIUS
      }
      input.moveX = dx / RADIUS
      input.moveZ = -dy / RADIUS
      input.run = l > RADIUS * 1.6 // kéo xa hẳn ra ngoài thì chạy
      setKnob({ ox: joyOrigin.current.x, oy: joyOrigin.current.y, x: dx, y: dy })
    }
  }
  const onJoyEnd = (e: React.TouchEvent) => {
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier !== joyId.current) continue
      joyId.current = null
      input.moveX = input.moveZ = 0
      input.run = false
      setKnob(null)
    }
  }

  const onLookStart = (e: React.TouchEvent) => {
    const t = e.changedTouches[0]
    lookId.current = t.identifier
    lookLast.current = { x: t.clientX, y: t.clientY }
  }
  const onLookMove = (e: React.TouchEvent) => {
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier !== lookId.current) continue
      look((t.clientX - lookLast.current.x) * 0.005, (t.clientY - lookLast.current.y) * 0.005)
      lookLast.current = { x: t.clientX, y: t.clientY }
    }
  }
  const onLookEnd = (e: React.TouchEvent) => {
    for (const t of Array.from(e.changedTouches)) if (t.identifier === lookId.current) lookId.current = null
  }

  return (
    <>
      <div className="touch-move" onTouchStart={onJoyStart} onTouchMove={onJoyMove} onTouchEnd={onJoyEnd} onTouchCancel={onJoyEnd}>
        {knob && (
          <div className="joy-base" style={{ left: knob.ox, top: knob.oy }}>
            <div className="joy-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
          </div>
        )}
      </div>
      <div className="touch-look" onTouchStart={onLookStart} onTouchMove={onLookMove} onTouchEnd={onLookEnd} onTouchCancel={onLookEnd} />
      <button
        className="action-btn"
        onTouchStart={() => {
          input.actionQueued = true
          input.actionHeld = true
        }}
        onTouchEnd={() => (input.actionHeld = false)}
        onTouchCancel={() => (input.actionHeld = false)}
      >
        {action}
      </button>
    </>
  )
}
