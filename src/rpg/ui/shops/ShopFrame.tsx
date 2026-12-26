import { Glyph } from '../Glyph'
import { useState, type ReactNode } from 'react'
import { GoldCounter } from '../components'
import { useRpg } from '../../systems/rpgStore'

export type Tab = { id: string; label: string; render: () => ReactNode }

/** Khung chung của mọi cửa hàng: đầu (biểu tượng, tên, vàng, đóng), hàng tab, NPC bên trái, nội dung tab */
export function ShopFrame({ icon, name, color, keeper, line, tabs }: { icon: string; name: string; color: string; keeper: string; line: string; tabs: Tab[] }) {
  const gold = useRpg((s) => s.game.gold)
  const close = useRpg((s) => s.openShop)
  const [tab, setTab] = useState(tabs[0].id)
  const cur = tabs.find((t) => t.id === tab) ?? tabs[0]
  return (
    <div className="rpg-window-back">
      <div className="rpg-shop" style={{ ['--accent' as string]: color }}>
        <header className="rpg-shop-head">
          <span className="rpg-shop-icon"><Glyph icon={icon} /></span>
          <h2>{name}</h2>
          <GoldCounter value={gold} />
          <button className="rpg-btn close" onClick={() => close(null)} aria-label="Close">
            Close ✕
          </button>
        </header>
        <nav className="rpg-tabs" role="tablist">
          {tabs.map((t) => (
            <button key={t.id} role="tab" aria-selected={t.id === cur.id} className={t.id === cur.id ? 'on' : ''} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
        <div className="rpg-shop-body">
          <aside className="rpg-npc">
            <div className="rpg-npc-face"><Glyph icon={icon} /></div>
            <b>{keeper}</b>
            <p>“{line}”</p>
          </aside>
          <section className="rpg-shop-main" key={cur.id}>
            {cur.render()}
          </section>
        </div>
      </div>
    </div>
  )
}
