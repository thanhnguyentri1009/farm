import { useEffect } from 'react'
import { IS_MOBILE } from '../../shared/engine/config'
import { itemDef } from '../data/items'
import { MAX_STAMINA, xpToNext } from '../data/progression'
import { questDef } from '../data/quests'
import { interact } from '../systems/interact'
import { useRpg, type Panel } from '../systems/rpgStore'
import { advanceClock, consumeItem } from '../systems/character'
import { countOf } from '../systems/inventory'
import { playerStats } from '../systems/stats'
import { useWorld } from '../world/travel'
import { SkillBar } from './CombatHud'
import { combatKey } from '../entities/playerCombat'
import { GoldCounter } from './components'
import { ShopRouter } from './shops/ShopRouter'
import { PanelRouter, RunSummary } from './Panels'
import { MiniMap } from './MiniMap'
import { Tips } from './Tips'
import { MiningBar } from './MiningBar'
import { clockText } from './labels'
import { sfx } from '../core/audio'

/** Thanh chỉ số có nhãn số */
function Bar({ kind, value, max }: { kind: 'hp' | 'mp' | 'sp' | 'xp'; value: number; max: number }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100))
  return (
    <div className={`rpg-bar rpg-bar-${kind}`}>
      <div className="rpg-bar-fill" style={{ width: `${pct}%` }} />
      <span>
        {kind.toUpperCase()} {Math.round(value)} / {max}
      </span>
    </div>
  )
}

function StatusPanel() {
  const game = useRpg((s) => s.game)
  const stamina = useRpg((s) => s.stamina)
  const st = playerStats(game)
  return (
    <div className="rpg-status">
      <div className="rpg-name">
        <span className="rpg-portrait">🧝</span>
        <span className="rpg-level">Lv {game.level}</span>
        <span className="rpg-charname" title={game.name}>{game.name}</span>
        {game.points > 0 && <span className="rpg-points" title="Unspent stat points (C)">+{game.points}</span>}
      </div>
      <Bar kind="hp" value={game.hp} max={st.maxHp} />
      <Bar kind="mp" value={game.mp} max={st.maxMp} />
      <Bar kind="sp" value={stamina} max={MAX_STAMINA} />
      <Bar kind="xp" value={game.xp} max={xpToNext(game.level)} />
      <div className="rpg-status-foot">
        <span className="rpg-clock">{clockText(game.clock)}</span>
        <GoldCounter value={game.gold} />
      </div>
    </div>
  )
}

function QuestTracker() {
  const active = useRpg((s) => s.game.quests.active)
  if (!active.length) return null
  return (
    <div className="rpg-tracker">
      {active.slice(0, 3).map((p) => {
        const d = questDef(p.id)
        return d ? (
          <div key={p.id} className={p.status === 'ready' ? 'ready' : ''}>
            <b>{d.title}</b>
            <span>{p.status === 'ready' ? 'Turn in at the guild ✔' : `${d.goal} · ${p.count}/${d.qty}`}</span>
          </div>
        ) : null
      })}
    </div>
  )
}

function Potions() {
  const game = useRpg((s) => s.game)
  return (
    <div className="rpg-potions">
      {(['q', 'r'] as const).map((k) => {
        const id = game.hotkeys[k]
        return (
          <button key={k} className="rpg-potion" onClick={() => drinkPotion(k)} disabled={!id || countOf(game.bag, id) === 0}>
            <kbd>{k.toUpperCase()}</kbd>
            {id ? `${itemDef(id).icon} ${countOf(game.bag, id)}` : '—'}
          </button>
        )
      })}
    </div>
  )
}

/** Hồi chiêu chung của mỗi nhóm thuốc (8 giây) */
const potionReady = { q: 0, r: 0 }
function drinkPotion(k: 'q' | 'r') {
  const st = useRpg.getState()
  const id = st.game.hotkeys[k]
  if (!id) return
  const now = performance.now()
  if (now < potionReady[k]) return st.notify(`Potion cooldown: ${Math.ceil((potionReady[k] - now) / 1000)}s`, true)
  const r = st.act((g) => consumeItem(g, id))
  if (r.ok) {
    potionReady[k] = now + 8000
    sfx('magic')
  }
}

function Prompt() {
  const near = useRpg((s) => s.near)
  const busy = useRpg((s) => s.dialogue !== null || s.shop !== null)
  if (!near || busy) return null
  return (
    <button className="rpg-prompt" onClick={interact}>
      <kbd>{IS_MOBILE ? 'Use' : 'E'}</kbd> {near.label}
    </button>
  )
}

function DialogueBox() {
  const d = useRpg((s) => s.dialogue)
  const advance = useRpg((s) => s.advanceDialogue)
  if (!d) return null
  const last = d.index >= d.lines.length - 1
  return (
    <div className="rpg-dialogue" onClick={advance}>
      <div className="rpg-speaker">
        {d.speaker}
        {d.role && <small>{d.role}</small>}
      </div>
      <p>{d.lines[d.index]}</p>
      <div className="rpg-dialogue-next">{last ? 'Close ✕' : 'Next ▸'}</div>
    </div>
  )
}

/** Thông báo ngắn: key theo id để mỗi lần hiện lại chạy lại hiệu ứng mờ dần (CSS) */
function Toast() {
  const toast = useRpg((s) => s.toast)
  if (!toast) return null
  return (
    <div key={toast.id} className={`toast rpg-toast${toast.bad ? ' bad' : ''}`}>
      {toast.text}
    </div>
  )
}

function SceneFade() {
  const fading = useWorld((s) => s.fading)
  const label = useWorld((s) => s.label)
  return <div className={`rpg-scene-fade${fading ? ' on' : ''}`}>{fading && label && <p>{label}</p>}</div>
}

const PANEL_KEYS: Record<string, Panel> = { KeyI: 'inventory', KeyC: 'character', KeyJ: 'quests', KeyM: 'map' }

/** HUD của chế độ RPG + mọi cửa sổ. Phím tắt theo đặc tả mục 4. */
export function RpgHud() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || (e.target instanceof HTMLInputElement && e.target.type !== 'range' && e.target.type !== 'checkbox') || e.target instanceof HTMLSelectElement) return
      const st = useRpg.getState()
      if (e.code === 'Escape') {
        if (st.dialogue) st.closeDialogue()
        else if (st.shop) st.openShop(null)
        else st.openPanel(st.panel ? null : 'menu')
        return
      }
      if (e.code === 'KeyE' || (e.code === 'Space' && st.dialogue)) {
        e.preventDefault()
        if (!st.shop) interact()
        return
      }
      if (st.shop || st.dialogue) return
      const p = PANEL_KEYS[e.code]
      if (p) return st.openPanel(st.panel === p ? null : p)
      if (e.code === 'Backquote' && import.meta.env.DEV) return st.openPanel(st.panel === 'dev' ? null : 'dev')
      if (e.code === 'KeyQ') return drinkPotion('q')
      if (e.code === 'KeyR') return drinkPotion('r')
      combatKey(e)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // thời gian game: 1 giây thật = 1 phút game (một ngày 24 phút)
  useEffect(() => {
    const t = setInterval(() => {
      const st = useRpg.getState()
      if (st.loadError) return
      st.setGame(advanceClock(st.game, 1))
    }, 1000)
    return () => clearInterval(t)
  }, [])

  // mở cửa sổ thì nhả chuột để bấm được nút
  const busy = useRpg((s) => s.dialogue !== null || s.shop !== null || s.panel !== null)
  useEffect(() => {
    if (busy && document.pointerLockElement) document.exitPointerLock()
  }, [busy])

  return (
    <div className="rpg-hud">
      <StatusPanel />
      <AreaLabel />
      <MiniMap />
      <QuestTracker />
      <SkillBar />
      <Potions />
      <Prompt />
      <DialogueBox />
      <Tips />
      <Toast />
      <ShopRouter />
      <PanelRouter />
      <RunSummary />
      <MiningBar />
      <SceneFade />
      {!IS_MOBILE && <div className="rpg-help">WASD move · Shift run · Click to look · E interact · I bag · C character · J quests · M map · Esc menu</div>}
    </div>
  )
}

function AreaLabel() {
  const area = useRpg((s) => s.area)
  return <div className="rpg-area">{area}</div>
}
