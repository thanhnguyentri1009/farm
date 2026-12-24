import { useEffect, useRef } from 'react'
import { BONUS_ZONE, MINE_SECONDS } from '../systems/gathering'
import { mining, strikeMining, useGather } from '../world/gather'

/** Thanh đào quặng: kim chạy theo `mining.t` (rAF chỉ chạy khi đang đào) */
export function MiningBar() {
  const active = useGather((s) => s.active)
  const ore = useGather((s) => s.ore)
  const needle = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!active) return
    let id = 0
    const tick = () => {
      if (needle.current) needle.current.style.left = `${Math.min(100, (mining.t / MINE_SECONDS) * 100)}%`
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [active])
  if (!active) return null
  return (
    <div className="rpg-mining" onPointerDown={strikeMining}>
      <p>Mining {ore}… press E (or tap) in the bright zone for a bonus</p>
      <div className="track">
        <div className="zone" style={{ left: `${BONUS_ZONE[0] * 100}%`, width: `${(BONUS_ZONE[1] - BONUS_ZONE[0]) * 100}%` }} />
        <div className="needle" ref={needle} />
      </div>
    </div>
  )
}
