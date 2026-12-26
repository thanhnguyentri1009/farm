import type { ReactNode } from 'react'
import { useRpg } from '../systems/rpgStore'

/** Khung cửa sổ chung của người chơi; `sticky` = bấm ra ngoài không đóng (gục ngã, chọn thưởng) */
export function Window({ title, children, wide, sticky, className = '', onClose }: { title: ReactNode; children: ReactNode; wide?: boolean; sticky?: boolean; className?: string; onClose?: () => void }) {
  const open = useRpg((s) => s.openPanel)
  const close = onClose ?? (() => open(null))
  return (
    <div className="rpg-window-back" onClick={sticky ? undefined : close}>
      <div className={`rpg-panel${wide ? ' wide' : ''} ${className}`} onClick={(e) => e.stopPropagation()}>
        <header className="rpg-shop-head">
          <h2>{title}</h2>
          {!sticky && <button className="rpg-btn close" onClick={close}>Close ✕</button>}
        </header>
        <div className="rpg-panel-body">{children}</div>
      </div>
    </div>
  )
}
