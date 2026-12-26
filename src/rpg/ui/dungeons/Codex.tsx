import { Glyph } from '../Glyph'
import { useState } from 'react'
import { DUNGEONS, FLOORS, relicOf } from '../../data/dungeons'
import { MONSTERS } from '../../data/monsters'
import { itemDef } from '../../data/items'
import { titlesOf, dungeonLock, progressOf } from '../../systems/dungeons/progress'
import { useRpg } from '../../systems/rpgStore'
import { clone } from '../../systems/state'
import { WEAK_NAME } from '../../world/dungeons/caveRun'
import { ItemIcon } from '../ItemIcon'
import { Window } from '../Window'

/** Sổ hầm ngục (dungeons.md 9.12): hầm, quái, bảo vật; chọn danh hiệu đang đeo */
export function Codex() {
  const game = useRpg((s) => s.game)
  const act = useRpg((s) => s.act)
  const [tab, setTab] = useState<'dungeons' | 'monsters' | 'relics'>('dungeons')
  const titles = titlesOf(game)
  const codex = game.dungeon.codex
  const owns = (id: string) => game.equip.relic?.id === id || game.bag.some((x) => x?.id === id) || game.storage.some((x) => x?.id === id)
  const wear = (id: string | null) => act((g) => {
    const s = clone(g)
    s.title = id
    return { ok: true, state: s }
  }, { save: true })
  return (
    <Window title="Dungeon codex" wide>
      <div className="rpg-row wrap">
        {(['dungeons', 'monsters', 'relics'] as const).map((t) => <button key={t} className={`rpg-btn small${tab === t ? ' on' : ''}`} onClick={() => setTab(t)}>{t[0].toUpperCase() + t.slice(1)}</button>)}
      </div>
      <div className="rpg-cards">
        {tab === 'dungeons' && DUNGEONS.map((d) => {
          const p = progressOf(game, d.id)
          const lock = dungeonLock(game, d.id)
          const best = Object.values(p.best)
          return (
            <div key={d.id} className="rpg-card" style={{ borderTop: `5px solid ${d.theme.main}` }}>
              <b>{d.name}</b> <span className="rpg-muted">Lv {d.levels[0]}–{d.levels[1]}</span>
              {lock ? <p className="rpg-muted"><Glyph icon="🔒" /> {lock}</p> : <p>Floors {p.completed.length}/{FLOORS} · Chests {p.claimed.length}/{FLOORS}{best.length ? ` · best floor ${Math.min(...best)}s` : ''}</p>}
              {titles.includes(d.titleId) && <button className={`rpg-btn small${game.title === d.titleId ? ' on' : ''}`} onClick={() => wear(game.title === d.titleId ? null : d.titleId)}>🏅 {d.title}{game.title === d.titleId ? ' (worn)' : ''}</button>}
            </div>
          )
        })}
        {tab === 'monsters' && DUNGEONS.filter((d) => d.open).flatMap((d) => [
          ...d.roster.map((m) => {
            const c = codex[m.id]
            if (!c?.seen) return <div key={m.id} className="rpg-card rpg-muted">Unknown<p>Any dungeon, floor {m.from}+</p></div>
            return (
              <div key={m.id} className="rpg-card" style={{ borderTop: `5px solid ${MONSTERS[m.id]?.color ?? d.theme.main}` }}>
                <b>{m.name}</b> <span className="rpg-tag">{c.kills} defeated</span>
                <p>{m.desc}</p>
                <p>{c.weak || c.kills >= 5 ? `Weak to ${WEAK_NAME[m.weak]}` : 'Weakness: defeat 5 to learn'}</p>
                <p className="rpg-muted">{c.kills >= 20 ? `Drops ${m.mat.icon} ${m.mat.name} · ${m.role}` : 'Defeat 20 to learn its drops'}</p>
              </div>
            )
          }),
          ...[d.midBoss, d.finalBoss].map((b) => {
            const c = codex[b.id]
            return <div key={b.id} className="rpg-card"><Glyph icon="👑" /> <b>{c?.seen ? b.name : 'Unknown boss'}</b>{c?.kills ? <p>{b.title}. HP {b.hp}, ATK {b.atk}, DEF {b.def}. Defeated {c.kills}×.</p> : <p className="rpg-muted">{d.name}</p>}</div>
          }),
        ])}
        {tab === 'relics' && DUNGEONS.map((d) => {
          const r = relicOf(d.relicId)
          const own = owns(d.relicId)
          return <div key={d.id} className="rpg-card" style={{ opacity: own ? 1 : 0.6 }}><span className="rpg-card-icon"><ItemIcon id={d.relicId} /></span> <b>{itemDef(d.relicId).name}</b>{r && <p>{itemDef(d.relicId).desc}</p>}<p className="rpg-muted">{own ? '✔ Owned' : `Floor 10 chest, ${d.name}`}</p></div>
        })}
      </div>
    </Window>
  )
}
