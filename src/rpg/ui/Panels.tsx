import { Glyph } from './Glyph'
import { ItemIcon } from './ItemIcon'
import { returnHome, applyItem } from './itemActions'
import { useState } from 'react'
import { ITEMS, itemDef, type EquipSlot } from '../data/items'
import { cityOf } from '../data/cities'
import { startFloors } from '../systems/dungeon'
import { enterDungeon, useDungeonUi } from '../world/dungeonRun'
import { useWorld } from '../world/travel'
import { questDef, RANKS } from '../data/quests'
import { allocate, equip, gainXp, setHand, unequip } from '../systems/character'
import { abandon } from '../systems/quests'
import { addAll, countOf, sortSlots } from '../systems/inventory'
import { playerStats } from '../systems/stats'
import { xpToNext } from '../data/progression'
import { useRpg, type Panel } from '../systems/rpgStore'
import { advanceClock } from '../systems/character'
import { HAND_FIRST_KEY, clone, type Alloc } from '../systems/state'
import { freshItem } from '../systems/economy'
import { settings, saveSettings } from '../core/settings'
import { ItemDetail, ItemSlot, MainButton } from './components'
import { clockText, itemLabel } from './labels'
import { Window } from './Window'
import { CaveEnter } from './dungeons/CaveEnter'
import { CaveChest, CaveConquest } from './dungeons/CaveChest'
import { CaveDefeat, CaveFloorDone, CaveSummary } from './dungeons/CavePanels'
import { Codex } from './dungeons/Codex'
import { DUNGEONS } from '../data/dungeons'
import { mouthOf } from '../data/dungeons/forest'
import { devGoToMouth } from '../dev/teleport'
import './dungeons/cave.css'
import { enterCave } from '../world/dungeons/caveRun'

/*
 * Cửa sổ của người chơi: túi đồ, nhân vật, nhiệm vụ, menu, bảng dev.
 */

const SLOTS: [EquipSlot, string][] = [['weapon', 'Weapon'], ['head', 'Head'], ['body', 'Body'], ['feet', 'Feet'], ['ring', 'Ring'], ['relic', 'Relic']]

/** 5 ô tiện ích (phím 1–5): bấm ô khi đang chọn một món trong túi = đặt món đó vào; bấm ô có món = chọn để xem / bỏ ra */
function HandRow({ selId, onPick }: { selId: string | null; onPick: (i: number) => void }) {
  const game = useRpg((s) => s.game)
  return (
    <div className="rpg-handrow">
      <b>Hand</b>
      {game.hand.map((id, i) => (
        <div key={i} className="rpg-handcell">
          <ItemSlot
            item={id ? { id, qty: countOf(game.bag, id) } : null}
            selected={!!id && id === selId}
            dim={!!id && countOf(game.bag, id) === 0}
            onClick={() => onPick(i)}
            title={id ? `${itemDef(id).name} (key ${HAND_FIRST_KEY + i})` : `Empty hand slot ${HAND_FIRST_KEY + i}`}
          />
          <kbd>{HAND_FIRST_KEY + i}</kbd>
        </div>
      ))}
    </div>
  )
}

function InventoryPanel() {
  const game = useRpg((s) => s.game)
  const scene = useWorld((s) => s.scene)
  const act = useRpg((s) => s.act)
  const [sel, setSel] = useState(-1)
  const it = game.bag[sel] ?? null
  const d = it ? itemDef(it.id) : null
  const inHand = it ? game.hand.indexOf(it.id) : -1
  const lock = () =>
    act((g) => {
      const s = clone(g)
      const x = s.bag[sel]
      if (x) x.locked = !x.locked
      return { ok: true, state: s }
    })
  // bấm ô tiện ích: đang chọn món trong túi → đặt vào; không thì chọn món của ô đó trong túi
  const pickHand = (i: number) => {
    if (it) {
      if (game.hand[i] === it.id) act((g) => setHand(g, i, null), { save: true })
      else act((g) => setHand(g, i, it.id), { save: true })
      return
    }
    const id = game.hand[i]
    if (id) setSel(game.bag.findIndex((x) => x?.id === id))
  }
  return (
    <Window title={`Bag (${game.bag.filter(Boolean).length}/${game.bag.length})`} wide>
      <div className="rpg-trade">
        <div className="rpg-trade-list">
          <HandRow selId={it?.id ?? null} onPick={pickHand} />
          <div className="rpg-row">
            <button className="rpg-btn small" onClick={() => act((g) => ({ ok: true, state: { ...clone(g), bag: sortSlots(g.bag) } }))}>Sort</button>
            <span className="rpg-muted">Select an item, then click a hand slot to put it there · double-click to use</span>
          </div>
          <div className="rpg-grid">
            {game.bag.map((x, i) => (
              <ItemSlot key={i} item={x} selected={i === sel} badge={x && game.hand.includes(x.id) ? String(HAND_FIRST_KEY + game.hand.indexOf(x.id)) : undefined} onClick={() => setSel(x && i !== sel ? i : -1)} onDoubleClick={() => x && applyItem(x.id)} />
            ))}
          </div>
        </div>
        <ItemDetail game={game} item={it}>
          {d?.slot && <MainButton label="Equip" reason={d.level && d.level > game.level ? `Requires level ${d.level}` : ''} onClick={() => act((g) => equip(g, sel), { save: true })} />}
          {d?.heal && <MainButton label="Use" onClick={() => applyItem(it!.id)} />}
          {it?.id === 'scroll-return' && <MainButton label="Read" reason={scene === 'town' ? 'You are already in town' : ''} onClick={() => returnHome()} />}
          {it && (
            <div className="rpg-row rpg-hand-pick">
              <span>Hand slot:</span>
              {game.hand.map((_, i) => (
                <button key={i} className={`rpg-btn small${inHand === i ? ' on' : ''}`} onClick={() => act((g) => setHand(g, i, inHand === i ? null : it.id), { save: true })} aria-pressed={inHand === i}>
                  {HAND_FIRST_KEY + i}
                </button>
              ))}
            </div>
          )}
          {it && <button className="rpg-btn small" onClick={lock}>{it.locked ? 'Unlock' : 'Lock (cannot be sold)'}</button>}
        </ItemDetail>
      </div>
    </Window>
  )
}

function CharacterPanel() {
  const game = useRpg((s) => s.game)
  const act = useRpg((s) => s.act)
  const st = playerStats(game)
  const stat = (k: keyof Alloc, label: string, effect: string) => (
    <li key={k}>
      <b>{label}</b> {game.alloc[k]} <span className="rpg-muted">{effect}</span>
      <button className="rpg-btn small" disabled={game.points < 1} onClick={() => act((g) => allocate(g, k), { save: true })} aria-label={`Add ${label}`}>+</button>
    </li>
  )
  return (
    <Window title={`Adventurer · Level ${game.level}`} wide>
      <div className="rpg-char">
        <div>
          <h3>Equipment</h3>
          {SLOTS.map(([k, label]) => {
            const it = game.equip[k]
            return (
              <div key={k} className="rpg-row">
                <ItemSlot item={it} />
                <span>{label}: {it ? itemLabel(it) : <span className="rpg-muted">empty</span>}</span>
                {it && k !== 'weapon' && <button className="rpg-btn small" onClick={() => act((g) => unequip(g, k), { save: true })}>Remove</button>}
              </div>
            )
          })}
        </div>
        <div>
          <h3>Stats</h3>
          <ul className="rpg-stats">
            <li>HP {game.hp}/{st.maxHp} · MP {game.mp}/{st.maxMp}</li>
            <li>ATK {st.atk} · MATK {st.matk} · DEF {st.def}</li>
            <li>Crit {st.crit.toFixed(1)}% · Attack speed +{st.aspd.toFixed(1)}%</li>
            <li>Guild rank {RANKS[game.guild.rank]} · {game.guild.points} pts</li>
          </ul>
          <h3>Stat points: {game.points}</h3>
          <ul className="rpg-alloc">
            {stat('str', 'STR', '+1 ATK')}
            {stat('vit', 'VIT', '+6 HP, +0.5 DEF')}
            {stat('agi', 'AGI', '+0.4% crit, +0.3% attack speed')}
            {stat('int', 'INT', '+1 MATK, +3 MP')}
          </ul>
        </div>
      </div>
    </Window>
  )
}

function QuestPanel() {
  const game = useRpg((s) => s.game)
  const act = useRpg((s) => s.act)
  return (
    <Window title="Quest log">
      {!game.quests.active.length && <p className="rpg-empty">No active quests. Visit the guild’s quest board to take one.</p>}
      {game.quests.active.map((p) => {
        const d = questDef(p.id)
        if (!d) return null
        return (
          <div key={p.id} className="rpg-card">
            <b>{d.title}</b> <span className="rpg-tag">{RANKS[d.rank]}</span>
            <p>{d.goal}</p>
            <p className="rpg-muted"><Glyph icon="📍" /> {d.where}</p>
            <p>{p.status === 'ready' ? 'Ready — turn in at any guild reception ✔' : `Progress ${p.count}/${d.qty}`}</p>
            <button className="rpg-btn small" onClick={() => act((g) => abandon(g, p.id), { save: true })}>Abandon</button>
          </div>
        )
      })}
      <p className="rpg-muted">Completed: {game.quests.claimed.length}</p>
    </Window>
  )
}

function MenuPanel() {
  const [, force] = useState(0)
  const loadError = useRpg((s) => s.loadError)
  const set = (k: keyof typeof settings, v: number | boolean) => {
    ;(settings as Record<string, number | boolean>)[k] = v
    saveSettings()
    force((n) => n + 1)
  }
  return (
    <Window title="Menu · Settings">
      {loadError && <p className="rpg-warn">Save error: {loadError} Your old save was not overwritten.</p>}
      <ul className="rpg-settings">
        <li>
          Volume <input type="range" min={0} max={100} value={Math.round(settings.volume * 100)} onChange={(e) => set('volume', Number(e.target.value) / 100)} />
        </li>
        <li>
          Mouse sensitivity <input type="range" min={30} max={200} value={Math.round(settings.mouse * 100)} onChange={(e) => set('mouse', Number(e.target.value) / 100)} />
        </li>
        <li>
          Graphics
          <select value={settings.quality} onChange={(e) => set('quality', Number(e.target.value))}>
            <option value={0}>Low (no shadows)</option>
            <option value={1}>Medium</option>
            <option value={2}>High</option>
          </select>
        </li>
        <li>
          <label><input type="checkbox" checked={settings.shake} onChange={(e) => set('shake', e.target.checked)} /> Screen shake</label>
        </li>
        <li>
          UI size <input type="range" min={100} max={130} step={5} value={Math.round(settings.uiScale * 100)} onChange={(e) => set('uiScale', Number(e.target.value) / 100)} /> {Math.round(settings.uiScale * 100)}%
        </li>
      </ul>
      <p className="rpg-muted">Keys: WASD move · Shift run · Space dodge · Left click attack (bow: hold to draw, release to shoot) · Right click block/aim · Z X C V skills · T weapon · 1–5 hand slots (an empty slot frees your hands) · F use held item · Q/R potions · I bag · P character · J quests · M map · E interact</p>
    </Window>
  )
}

function DevPanel() {
  const game = useRpg((s) => s.game)
  const act = useRpg((s) => s.act)
  const [id, setId] = useState('ore-copper')
  const run = (f: (g: ReturnType<typeof clone>) => void, msg: string) =>
    act((g) => {
      const s = clone(g)
      f(s)
      return { ok: true, state: s, msg }
    })
  return (
    <Window title="Dev tools (development build only)">
      <div className="rpg-row wrap">
        <button className="rpg-btn" onClick={() => run((s) => (s.gold += 1000), '+1000 gold')}>+1000 gold</button>
        <button className="rpg-btn" onClick={() => run((s) => void gainXp(s, xpToNext(s.level) - s.xp), 'Level up')}>+1 level</button>
        <button className="rpg-btn" onClick={() => run((s) => void gainXp(s, Infinity), 'Max level')}>Max level</button>
        <button className="rpg-btn" onClick={() => act((g) => ({ ok: true, state: advanceClock(g, 1440), msg: 'Next day' }))}>Next day</button>
        <button className="rpg-btn" onClick={() => run((s) => (s.guild.rank = Math.min(6, s.guild.rank + 1)), 'Rank up')}>+1 rank</button>
        <button className="rpg-btn" onClick={() => run((s) => (s.hp = playerStats(s).maxHp), 'Healed')}>Heal</button>
      </div>
      <div className="rpg-row">
        <select value={id} onChange={(e) => setId(e.target.value)}>
          {Object.values(ITEMS).map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
        <button className="rpg-btn" onClick={() => run((s) => void addAll(s.bag, [freshItem(s, id, itemDef(id).stack > 1 ? 10 : 1)]), `Added ${itemDef(id).name}`)}>Add</button>
      </div>
      <h3>Dungeons</h3>
      <p className="rpg-muted">Teleport puts you outside the entrance. A number starts that floor directly.</p>
      {DUNGEONS.filter((d) => d.open || mouthOf(d.id)).map((d) => (
        <div key={d.id} className="rpg-row wrap">
          <b>{d.name}{d.open ? '' : ' (sealed)'}:</b>
          {mouthOf(d.id) && <button className="rpg-btn small primary" onClick={() => devGoToMouth(d.id)}>Teleport</button>}
          {d.open && Array.from({ length: 10 }, (_, i) => <button key={i} className="rpg-btn small" onClick={() => enterCave(d.id, i + 1)}>{i + 1}</button>)}
        </div>
      ))}
      <p className="rpg-muted">{clockText(game.clock)} · level {game.level} · {game.gold} gold</p>
    </Window>
  )
}

function DungeonPanel() {
  const game = useRpg((s) => s.game)
  const c = cityOf(game.city)
  const floors = startFloors(game, game.city)
  const d = game.dungeons[game.city]
  const low = game.level < c.levels[0]
  return (
    <Window title={c.dungeon}>
      <p>{c.floors} floors · recommended level {c.levels[0]}–{c.levels[1]} · deepest cleared: {d?.cleared ?? 0}</p>
      {low && <p className="rpg-warn">The warden frowns: “You look under-prepared. Recommended level {c.levels[0]}.”</p>}
      <p className="rpg-muted">Combat rooms lock until every monster is defeated. If you fall, you lose 10% of your gold and 30% of the materials found this run.</p>
      <div className="rpg-row wrap">
        {floors.map((f) => (
          <button key={f} className="rpg-btn primary" onClick={() => enterDungeon(f)}>
            {f === 1 ? 'Enter floor 1' : `Waypoint: floor ${f}`}
          </button>
        ))}
      </div>
    </Window>
  )
}

export function RunSummary() {
  const s = useDungeonUi((u) => u.summary)
  if (!s) return null
  const close = () => useDungeonUi.setState({ summary: null })
  const loot = Object.entries(s.loot)
  return (
    <div className="rpg-window-back" onClick={close}>
      <div className="rpg-panel" onClick={(e) => e.stopPropagation()}>
        <header className="rpg-shop-head">
          <h2>{s.victory && <Glyph icon="🏆" />} {s.title}</h2>
        </header>
        <div className="rpg-panel-body">
          <ul className="rpg-stats">
            <li>Reached floor {s.floor}</li>
            <li>Time: {s.minutes} min · Monsters defeated: {s.kills}</li>
            <li>Gold: {s.gold >= 0 ? '+' : ''}{s.gold}</li>
          </ul>
          {loot.length > 0 && (
            <>
              <h3>Materials found</h3>
              <ul className="rpg-stats">{loot.map(([id, n]) => <li key={id}><ItemIcon id={id} /> {itemDef(id).name} ×{n}</li>)}</ul>
            </>
          )}
          <button className="rpg-btn primary" onClick={close}>Continue</button>
        </div>
      </div>
    </div>
  )
}

const PANELS: Record<Exclude<Panel, null | 'map'>, () => React.ReactNode> = {
  dungeon: () => <DungeonPanel />,
  inventory: () => <InventoryPanel />,
  character: () => <CharacterPanel />,
  quests: () => <QuestPanel />,
  menu: () => <MenuPanel />,
  dev: () => <DevPanel />,
  'cave-enter': () => <CaveEnter />,
  'cave-chest': () => <CaveChest />,
  'cave-conquest': () => <CaveConquest />,
  'cave-floor': () => <CaveFloorDone />,
  'cave-defeat': () => <CaveDefeat />,
  'cave-summary': () => <CaveSummary />,
  codex: () => <Codex />,
}

export function PanelRouter() {
  const panel = useRpg((s) => s.panel)
  if (!panel || panel === 'map') return null
  if (panel === 'dev' && !import.meta.env.DEV) return null
  return <>{PANELS[panel]()}</>
}
