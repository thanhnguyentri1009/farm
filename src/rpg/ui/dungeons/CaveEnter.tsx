import { useEffect, useState } from 'react'
import { FLOORS, MID_BOSS_FLOOR, dungeonOf, floorOf, rosterOf, type Difficulty } from '../../data/dungeons'
import { itemDef } from '../../data/items'
import { chestView } from '../../systems/dungeons/chestService'
import { bossWait, farmUnlocked, floorLock, floorStatus, levelRisk, progressOf, suggestedFloor } from '../../systems/dungeons/progress'
import { countOf } from '../../systems/inventory'
import { useRpg } from '../../systems/rpgStore'
import { TICK_MS } from '../../systems/dayNight'
import { WEAK_NAME, enterCave, useCave } from '../../world/dungeons/caveRun'
import { ConfirmBox, type Confirm } from '../components'
import { ItemIcon } from '../ItemIcon'
import { Window } from '../Window'

/*
 * Màn hình cửa hầm (dungeons.md 9.2, 9.3): danh sách tầng bên trái, chi tiết tầng + thưởng + hành trang bên phải,
 * nút vào ở đáy. Hầm đã nhận đủ rương thì hiện thêm tuỳ chọn farm.
 */

const STATUS = { locked: '🔒', open: '○', chest: '🎁', claimed: '✔', 'boss-wait': '⏳' } as const
const realTime = (gameMin: number) => {
  const s = Math.ceil((gameMin * TICK_MS) / 1000)
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

export function CaveEnter() {
  const id = useCave((s) => s.gate)
  const game = useRpg((s) => s.game)
  const d = dungeonOf(id)
  const p = progressOf(game, id)
  const [floor, setFloor] = useState(() => suggestedFloor(game, id))
  const farm = farmUnlocked(game, id)
  const [difficulty, setDifficulty] = useState<Difficulty>(p.farm?.difficulty ?? 'normal')
  const [skip, setSkip] = useState(p.farm?.skipPuzzles ?? false)
  const [focus, setFocus] = useState<string | null>(p.farm?.focus ?? null)
  const [confirm, setConfirm] = useState<Confirm>(null)

  const f = floorOf(id, floor)
  const status = floorStatus(game, id, floor)
  const lock = floorLock(game, id, floor)
  const claimed = p.claimed.includes(floor)
  const chest = chestView(game, id, floor)
  const boss = floor === FLOORS ? d.finalBoss : floor === MID_BOSS_FLOOR ? d.midBoss : null
  const risk = levelRisk(game.level, f.level)
  const wait = bossWait(game, id)
  // tập trung vào con không xuất hiện ở tầng này thì bỏ qua
  const target = focus && f.monsters.includes(focus) ? focus : null

  const go = () => {
    if (lock) return
    const enter = () => enterCave(id, floor, farm ? { difficulty, skip, focus: target } : {})
    if (risk === 2) return setConfirm({ text: `This floor is meant for level ${f.level}. You are level ${game.level}. Enter anyway?`, ok: enter })
    enter()
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (confirm) return
      if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
        e.preventDefault()
        setFloor((x) => Math.max(1, Math.min(FLOORS, x + (e.code === 'ArrowUp' ? 1 : -1))))
      } else if (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement)) go()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const hp = game.bag.reduce((n, x) => n + (x && itemDef(x.id).heal?.hp ? x.qty : 0), 0)
  const mp = game.bag.reduce((n, x) => n + (x && itemDef(x.id).heal?.mp ? x.qty : 0), 0)
  const scroll = countOf(game.bag, 'scroll-return')

  return (
    <Window
      wide
      className="cave-enter"
      title={
        <>
          {d.name}
          <small>{d.forest} · Lv {d.levels[0]}–{d.levels[1]} · Floors {p.completed.length}/{FLOORS} · 🎁 {p.claimed.length}/{FLOORS}</small>
        </>
      }
    >
      <div className="cave-enter-grid" style={{ ['--glow' as string]: d.theme.light }}>
        <ol className="cave-floors" aria-label="Floors">
          {Array.from({ length: FLOORS }, (_, i) => FLOORS - i).map((n) => {
            const s = floorStatus(game, id, n)
            const def = floorOf(id, n)
            return (
              <li key={n}>
                <button className={`${s}${n === floor ? ' on' : ''}`} onClick={() => setFloor(n)} aria-current={n === floor}>
                  <b>{n}</b>
                  <span>{def.name}{n === FLOORS || n === MID_BOSS_FLOOR ? ' 👑' : ''}</span>
                  <i aria-label={s}>{STATUS[s]}</i>
                </button>
              </li>
            )
          })}
        </ol>

        <section className="cave-floor-info">
          <h3>Floor {floor}: {f.name} <small className={risk ? `risk${risk}` : ''}>Suggested level {f.level}{risk ? ' ⚠' : ''}</small></h3>
          <p><b>🎯 {f.objective.text}{f.objective.count && f.objective.count > 1 ? ` (${f.objective.count})` : ''}.</b> {f.special}</p>
          {boss && <p className="cave-boss-line">👑 {boss.name} — {boss.title}, level {boss.level}</p>}
          <div className="cave-line">
            <b>Monsters</b>
            <div className="cave-chips">
              {f.monsters.map((m) => {
                const r = rosterOf(m)!
                const c = game.dungeon.codex[m]
                if (!c?.seen) return <span key={m} className="cave-chip unknown" title="Not met yet">❔ Unknown</span>
                const weak = c.weak || c.kills >= 5
                return <span key={m} className="cave-chip" title={r.desc}>{r.mat.icon} {r.name}{weak ? <small>weak: {WEAK_NAME[r.weak]}</small> : null}</span>
              })}
            </div>
          </div>
          <div className="cave-line">
            <b>Hazards</b>
            <div className="cave-chips">{d.hazards.map((h) => <span key={h.id} className="cave-chip" title={h.desc}>⚠ {h.name}</span>)}</div>
          </div>
          <div className={`cave-line cave-rewards${claimed ? ' taken' : ''}`}>
            <b>{claimed ? 'Chest ✔ taken' : 'First-time chest'}</b>
            <div className="cave-chips">
              <span className="cave-chip">🪙 {chest.gold}</span>
              <span className="cave-chip">✨ {chest.xp} XP</span>
              {chest.items.map((x, i) => <span key={i} className="cave-chip"><ItemIcon id={x.id} /> {itemDef(x.id).name}{x.qty > 1 ? ` ×${x.qty}` : ''}</span>)}
              {chest.choices.map((c) => (
                <span key={c.id} className="cave-chip pick">{c.label}: {c.options.map((o, i) => <ItemIcon key={i} id={o.id} />)}</span>
              ))}
            </div>
          </div>
          {farm && (
            <fieldset className="cave-farm">
              <legend>Farm options</legend>
              {(['normal', 'hard'] as const).map((x) => (
                <label key={x}><input type="radio" name="diff" checked={difficulty === x} onChange={() => setDifficulty(x)} /> {x === 'normal' ? 'Normal' : 'Hard (+50% HP, +25% ATK, better drops)'}</label>
              ))}
              <label><input type="checkbox" checked={skip} disabled={!!boss} onChange={(e) => setSkip(e.target.checked)} /> Skip puzzles</label>
              <label>Focus{' '}
                <select value={target ?? ''} onChange={(e) => setFocus(e.target.value || null)}>
                  <option value="">No focus</option>
                  {f.monsters.map((m) => <option key={m} value={m}>{rosterOf(m)!.name} ({rosterOf(m)!.mat.name})</option>)}
                </select>
              </label>
            </fieldset>
          )}
          {claimed && <p className="rpg-muted">No chest rewards. Monsters still give XP and items.</p>}
        </section>
      </div>
      <footer className="cave-foot">
        <span className={hp && scroll ? '' : 'cave-low'}>
          🎒 {hp} HP potions · {mp} MP potions · {scroll} return scrolls{!hp ? ' — no healing potions!' : !scroll ? ' — no return scroll!' : ''}
        </span>
        <button className="rpg-btn primary" disabled={!!lock} onClick={go}>
          {lock ? (status === 'boss-wait' ? `The boss returns in ${realTime(wait)}` : lock) : claimed ? `Farm floor ${floor}` : `Enter floor ${floor}`}
        </button>
      </footer>
      <ConfirmBox confirm={confirm} onClose={() => setConfirm(null)} />
    </Window>
  )
}
