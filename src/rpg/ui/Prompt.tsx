import { useEffect } from 'react'
import { IS_MOBILE } from '../../shared/engine/config'
import { HOLD_MS, pressInteract, releaseInteract, useHold } from '../systems/interact'
import { useRpg } from '../systems/rpgStore'

/** Nút tương tác giữa đáy màn hình; việc cần giữ (mở rương) thì nền đầy dần trong lúc giữ */
export function Prompt() {
  const near = useRpg((s) => s.near)
  const busy = useRpg((s) => s.dialogue !== null || s.shop !== null)
  const holding = useHold((s) => s.on)
  // thả phím E, đổi cửa sổ: coi như thôi giữ
  useEffect(() => {
    const up = (e: KeyboardEvent) => e.code === 'KeyE' && releaseInteract()
    window.addEventListener('keyup', up)
    window.addEventListener('blur', releaseInteract)
    return () => {
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', releaseInteract)
    }
  }, [])
  if (!near || busy) return null
  const hold = near.kind === 'node' && near.hold
  return (
    <button
      className={`rpg-prompt${hold && holding ? ' holding' : ''}`}
      style={{ ['--hold' as string]: `${HOLD_MS}ms` }}
      onPointerDown={(e) => {
        // giữ được cả khi ngón tay trượt nhẹ ra ngoài nút
        e.currentTarget.setPointerCapture(e.pointerId)
        pressInteract()
      }}
      onPointerUp={releaseInteract}
      onPointerCancel={releaseInteract}
      onContextMenu={(e) => e.preventDefault()}
    >
      <kbd>{hold ? (IS_MOBILE ? 'Hold' : 'Hold E') : IS_MOBILE ? 'Use' : 'E'}</kbd> {near.label}
    </button>
  )
}
