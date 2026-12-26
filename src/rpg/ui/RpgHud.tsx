import './hud.css'
import { ItemIcon } from './ItemIcon'
import { useEffect } from 'react'
import { IS_MOBILE } from '../../shared/engine/config'
import { itemDef } from '../data/items'
import { MAX_STAMINA, xpToNext } from '../data/progression'
import { CLASSES } from '../data/classes'
import { questDef } from '../data/quests'
import { pressInteract } from '../systems/interact'
import { useRpg, type Panel } from '../systems/rpgStore'
import { advanceClock } from '../systems/character'
import { TICK_MS, clockTick } from '../systems/dayNight'
import { countOf } from '../systems/inventory'
import { playerStats } from '../systems/stats'
import { BossBar, SkillBar } from './CombatHud'
import { applyHeld, drinkItem, pressHand } from './itemActions'
import { HAND_FIRST_KEY, WEAPON_HAND } from '../systems/state'
import { combatKey } from '../entities/playerCombat'
import { GoldCounter } from './components'
import { ShopRouter } from './shops/ShopRouter'
import { PanelRouter, RunSummary } from './Panels'
import { MiniMap } from './MiniMap'
import { SceneFade } from './LoadScreen'
import { Prompt } from './Prompt'
import { Tips } from './Tips'
import { clockText } from './labels'
import { tossBomb } from '../world/dungeons/denGoals'
import { CaveCast, CaveObjective, CavePicks, CaveTitle, LowHp } from './dungeons/CaveHud'

/** Thanh chỉ số có nhãn số */
function Bar({ kind, value, max, shield = 0 }: { kind: 'hp' | 'mp' | 'sp' | 'xp'; value: number; max: number; shield?: number }) {
  // có lá chắn: thanh tính trên max(HP tối đa, HP + lá chắn), phần lá chắn trắng nối tiếp sau phần máu
  const total = Math.max(max, value + shield)
  const pct = Math.max(0, Math.min(100, (value / total) * 100))
  return (
    <div className={`rpg-bar rpg-bar-${kind}`}>
      <div className="rpg-bar-fill" style={{ width: `${pct}%` }} />
      {shield > 0 && <div className="rpg-bar-shield" style={{ left: `${pct}%`, width: `${(shield / total) * 100}%` }} />}
      <span>
        {kind.toUpperCase()} {Math.round(value)} / {max}
        {shield > 0 && ` +${shield}`}
      </span>
    </div>
  )
}

/** Ảnh đại diện: ảnh người chơi đặt, chưa có thì dùng avatar mặc định của class */
function Portrait() {
  const avatar = useRpg((s) => s.game.avatar)
  const classId = useRpg((s) => s.game.classId)
  const c = CLASSES[classId]
  return (
    <span className="rpg-portrait" style={{ ['--accent' as string]: c.accentColor }}>
      {avatar ? <img src={avatar} alt="" draggable={false} /> : <span aria-hidden>{c.defaultAvatar}</span>}
    </span>
  )
}

/** Góc trên trái: avatar, tên, cấp, XP, giờ, vàng. Bấm vào để mở bảng nhân vật (phím C) */
function StatusPanel() {
  const game = useRpg((s) => s.game)
  const openPanel = useRpg((s) => s.openPanel)
  return (
    <div className="rpg-status">
      <button className="rpg-name" onClick={() => openPanel('character')} title="Character (P)" aria-label="Open character sheet">
        <Portrait />
        <span className="rpg-name-text">
          <span className="rpg-charname" title={game.name}>{game.name}</span>
          <span className="rpg-level">
            Lv {game.level} {CLASSES[game.classId].name}
          </span>
        </span>
        {game.points > 0 && <span className="rpg-points" title="Unspent stat points (P)">+{game.points}</span>}
      </button>
      <Bar kind="xp" value={game.xp} max={xpToNext(game.level)} />
      <div className="rpg-status-foot">
        <span className="rpg-clock">{clockText(game.clock)}</span>
        <GoldCounter value={game.gold} />
      </div>
    </div>
  )
}

/** Góc phải dưới: máu, mana, thể lực */
function Vitals() {
  const game = useRpg((s) => s.game)
  const stamina = useRpg((s) => s.stamina)
  const shield = useRpg((s) => s.shield)
  const st = playerStats(game)
  return (
    <div className="rpg-vitals">
      <Bar kind="hp" value={game.hp} max={st.maxHp} shield={shield} />
      <Bar kind="mp" value={game.mp} max={st.maxMp} />
      <Bar kind="sp" value={stamina} max={MAX_STAMINA} />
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
        const n = id ? countOf(game.bag, id) : 0
        const name = id ? itemDef(id).name : 'Empty slot (set at the potion shop)'
        return (
          <button key={k} className={`rpg-potion${id ? '' : ' empty'}`} onClick={() => drinkPotion(k)} disabled={!id || n === 0} title={`${name} (${k.toUpperCase()})`} aria-label={`${name}, ${n} left, key ${k.toUpperCase()}`}>
            <kbd>{k.toUpperCase()}</kbd>
            <span className="icon" aria-hidden>{id ? <ItemIcon id={id} /> : null}</span>
            {id && <b className="qty">{n}</b>}
          </button>
        )
      })}
    </div>
  )
}

function drinkPotion(k: 'q' | 'r') {
  const id = useRpg.getState().game.hotkeys[k]
  if (id) drinkItem(id)
}

/** Giữa đáy màn hình: ô vũ khí (T) và 5 ô tiện ích (phím 1–5); chọn ô tiện ích trống = hai tay trống. Bấm ô = cầm; bấm lại ô đang cầm hoặc F = dùng */
function HandBar() {
  const hand = useRpg((s) => s.game.hand)
  const held = useRpg((s) => s.game.held)
  const bag = useRpg((s) => s.game.bag)
  const weapon = useRpg((s) => s.game.equip.weapon?.id ?? null)
  const heldId = hand[held] && countOf(bag, hand[held]!) > 0 ? hand[held] : null
  const drawn = held === WEAPON_HAND
  const click = IS_MOBILE ? 'tap ⚔' : 'click'
  return (
    <div className="rpg-handbar">
      <div className="rpg-held" aria-live="polite">
        {heldId ? (
          itemDef(heldId).pick !== undefined ? (
            <>
              {itemDef(heldId).name} <small>{click} a rock to mine</small>
            </>
          ) : (
            <>
              {itemDef(heldId).name} {!IS_MOBILE && <kbd>F</kbd>}
              <small>{IS_MOBILE ? 'tap again to use' : 'use'}</small>
            </>
          )
        ) : (
          <>
            {drawn && weapon ? itemDef(weapon).name : 'Empty hands'} <small>{click} to {drawn || !weapon ? 'attack' : 'draw your weapon'}</small>
          </>
        )}
      </div>
      <div className="rpg-hand">
        <button
          className={`rpg-handslot weapon${drawn ? ' on' : ''}${weapon ? '' : ' empty'}`}
          onClick={() => pressHand(WEAPON_HAND, false)}
          title={`${weapon ? itemDef(weapon).name : 'No weapon equipped'} (T)`}
          aria-label={`Weapon: ${weapon ? itemDef(weapon).name : 'none'}, key T`}
          aria-pressed={drawn}
        >
          <kbd>T</kbd>
          <span className="icon" aria-hidden>{weapon ? <ItemIcon id={weapon} /> : null}</span>
        </button>
        {hand.map((id, i) => {
          const n = id ? countOf(bag, id) : 0
          const name = id ? itemDef(id).name : 'Empty'
          return (
            <button
              key={i}
              className={`rpg-handslot${i === held ? ' on' : ''}${id ? '' : ' empty'}${id && n === 0 ? ' out' : ''}`}
              onClick={() => pressHand(i)}
              title={`${name} (${HAND_FIRST_KEY + i})`}
              aria-label={`Hand slot ${HAND_FIRST_KEY + i}: ${name}${id ? `, ${n}` : ''}`}
              aria-pressed={i === held}
            >
              <kbd>{HAND_FIRST_KEY + i}</kbd>
              <span className="icon" aria-hidden>{id ? <ItemIcon id={id} /> : null}</span>
              {id && n > 1 && <b className="qty">{n}</b>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Phím 1–5 (hàng số hoặc numpad) chọn ô tiện ích; bộ gõ có thể không gửi code nên xét thêm e.key */
const HAND_KEY = /^(?:Digit|Numpad)([1-5])$/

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

// C là kỹ năng thứ 3 (Z X C V) nên bảng nhân vật dùng P (Profile)
const PANEL_KEYS: Record<string, Panel> = { KeyI: 'inventory', KeyP: 'character', KeyJ: 'quests', KeyM: 'map' }

/** HUD của chế độ RPG + mọi cửa sổ. Phím tắt theo đặc tả mục 4. */
export function RpgHud() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || (e.target instanceof HTMLInputElement && e.target.type !== 'range' && e.target.type !== 'checkbox') || e.target instanceof HTMLSelectElement) return
      const st = useRpg.getState()
      if (e.code === 'Escape') {
        if (st.dialogue) st.closeDialogue()
        else if (st.shop) st.openShop(null)
        else if (st.panel === 'cave-defeat') return // phải chọn: về quán trọ hoặc đánh lại
        else st.openPanel(st.panel ? null : 'menu')
        return
      }
      if (e.code === 'KeyE' || (e.code === 'Space' && st.dialogue)) {
        e.preventDefault()
        if (!st.shop) pressInteract()
        return
      }
      if (st.shop || st.dialogue) return
      const p = PANEL_KEYS[e.code]
      if (p) return st.openPanel(st.panel === p ? null : p)
      if (e.code === 'Backquote' && import.meta.env.DEV) return st.openPanel(st.panel === 'dev' ? null : 'dev')
      if (e.code === 'KeyQ') return drinkPotion('q')
      if (e.code === 'KeyR') return drinkPotion('r')
      const hk = HAND_KEY.exec(e.code)?.[1] ?? (/^[1-5]$/.test(e.key) ? e.key : null)
      if (hk) return pressHand(Number(hk) - HAND_FIRST_KEY, false)
      if (e.code === 'KeyF') return applyHeld()
      if (e.code === 'KeyB') return tossBomb()
      if (e.code === 'KeyT') return pressHand(WEAPON_HAND, false)
      combatKey(e)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // thời gian game: 1.25 giây thật = 1 phút game (một ngày 30 phút thật, xem dayNight.ts)
  useEffect(() => {
    clockTick.at = performance.now()
    const t = setInterval(() => {
      const st = useRpg.getState()
      if (st.loadError) return
      clockTick.at = performance.now()
      st.setGame(advanceClock(st.game, 1))
    }, TICK_MS)
    return () => clearInterval(t)
  }, [])

  // mở cửa sổ thì nhả chuột để bấm được nút
  const busy = useRpg((s) => s.dialogue !== null || s.shop !== null || s.panel !== null)
  useEffect(() => {
    if (busy && document.pointerLockElement) document.exitPointerLock()
  }, [busy])

  return (
    <div className="rpg-hud">
      {/* lưới 3 cột × 2 hàng giữ các khối HUD cố định không đè nhau:
          trên: thông tin | tên khu vực | bản đồ + nhiệm vụ — dưới: kỹ năng | ô tiện ích | thuốc + HP/MP/SP */}
      <div className="rpg-layout">
        <div className="rpg-cell-tl">
          <StatusPanel />
        </div>
        <div className="rpg-cell-tc">
          <AreaLabel />
          <CaveTitle />
          <BossBar />
        </div>
        <div className="rpg-right">
          <MiniMap />
          <div className="cave-side">
            <CaveObjective />
            <CavePicks />
          </div>
          <QuestTracker />
        </div>
        <div className="rpg-cell-bl">
          <SkillBar />
        </div>
        <div className="rpg-cell-bc">
          <CaveCast />
          <HandBar />
        </div>
        <div className="rpg-cell-br">
          <Potions />
          <Vitals />
        </div>
      </div>
      <LowHp />
      <Prompt />
      <DialogueBox />
      <Tips />
      <Toast />
      <ShopRouter />
      <PanelRouter />
      <RunSummary />
      <SceneFade />
    </div>
  )
}

function AreaLabel() {
  const area = useRpg((s) => s.area)
  return <div className="rpg-area">{area}</div>
}
