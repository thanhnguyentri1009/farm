import { useState } from 'react'
import { ITEMS, itemDef, type EquipSlot } from '../data/items'
import { cityOf } from '../data/cities'
import { readReturnScroll, startFloors } from '../systems/dungeon'
import { enterDungeon, leaveDungeon, useDungeonUi } from '../world/dungeonRun'
import { travelTo, useWorld } from '../world/travel'
import { NPCS } from '../data/town'
import { questDef, RANKS } from '../data/quests'
import { allocate, equip, gainXp, unequip, consumeItem } from '../systems/character'
import { abandon } from '../systems/quests'
import { addAll, sortSlots } from '../systems/inventory'
import { playerStats } from '../systems/stats'
import { xpToNext } from '../data/progression'
import { useRpg, type Panel } from '../systems/rpgStore'
import { advanceClock } from '../systems/character'
import { clone, type Alloc } from '../systems/state'
import { freshItem } from '../systems/economy'
import { settings, saveSettings } from '../core/settings'
import { ItemDetail, ItemSlot, MainButton } from './components'
import { clockText, itemLabel } from './labels'

/*
 * Cửa sổ của người chơi: túi đồ, nhân vật, nhiệm vụ, menu, bảng dev.
 */

function Window({ title, children, wide }: { title: string; children: React.ReactNode; wide?: boolean }) {
  const open = useRpg((s) => s.openPanel)
  return (
    <div className="rpg-window-back" onClick={() => open(null)}>
      <div className={`rpg-panel${wide ? ' wide' : ''}`} onClick={(e) => e.stopPropagation()}>
        <header className="rpg-shop-head">
          <h2>{title}</h2>
          <button className="rpg-btn close" onClick={() => open(null)}>Close ✕</button>
        </header>
        <div className="rpg-panel-body">{children}</div>
      </div>
    </div>
  )
}

const SLOTS: [EquipSlot, string][] = [['weapon', '🗡️ Weapon'], ['head', '⛑️ Head'], ['body', '🥋 Body'], ['feet', '🥾 Feet'], ['ring', '💍 Ring']]

/** Cuộn giấy về thành: về nhà trọ của thành phố hiện tại */
function returnHome() {
  const st = useRpg.getState()
  const r = st.act(readReturnScroll, { save: true })
  if (!r.ok) return
  st.openPanel(null)
  if (useWorld.getState().scene === 'dungeon') return leaveDungeon()
  const inn = NPCS.find((n) => n.service === 'inn')!
  travelTo('town', { x: inn.talk.x, z: inn.talk.z, facing: 0 }, cityOf(st.game.city).name)
}

function InventoryPanel() {
  const game = useRpg((s) => s.game)
  const scene = useWorld((s) => s.scene)
  const act = useRpg((s) => s.act)
  const [sel, setSel] = useState(-1)
  const it = game.bag[sel] ?? null
  const d = it ? itemDef(it.id) : null
  const lock = () =>
    act((g) => {
      const s = clone(g)
      const x = s.bag[sel]
      if (x) x.locked = !x.locked
      return { ok: true, state: s }
    })
  return (
    <Window title={`Bag (${game.bag.filter(Boolean).length}/${game.bag.length})`} wide>
      <div className="rpg-trade">
        <div className="rpg-trade-list">
          <div className="rpg-row">
            <button className="rpg-btn small" onClick={() => act((g) => ({ ok: true, state: { ...clone(g), bag: sortSlots(g.bag) } }))}>Sort</button>
            <span className="rpg-muted">Double-click to equip or use</span>
          </div>
          <div className="rpg-grid">
            {game.bag.map((x, i) => (
              <ItemSlot key={i} item={x} selected={i === sel} onClick={() => x && setSel(i)} onDoubleClick={() => x && (itemDef(x.id).slot ? act((g) => equip(g, i), { save: true }) : itemDef(x.id).heal && act((g) => consumeItem(g, x.id)))} />
            ))}
          </div>
        </div>
        <ItemDetail game={game} item={it}>
          {d?.slot && <MainButton label="Equip" reason={d.level && d.level > game.level ? `Requires level ${d.level}` : ''} onClick={() => act((g) => equip(g, sel), { save: true })} />}
          {d?.heal && <MainButton label="Use" onClick={() => act((g) => consumeItem(g, it!.id))} />}
          {it?.id === 'scroll-return' && <MainButton label="Read" reason={scene === 'town' ? 'You are already in town' : ''} onClick={() => returnHome()} />}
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
            <p className="rpg-muted">📍 {d.where}</p>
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
      <p className="rpg-muted">Keys: WASD move · Shift run · Space dodge · Left click attack · Right click block/aim · 1–4 skills · Q/R potions · I bag · C character · J quests · M map · E interact</p>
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
          <h2>{s.victory ? '🏆 ' : ''}{s.title}</h2>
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
              <ul className="rpg-stats">{loot.map(([id, n]) => <li key={id}>{itemDef(id).icon} {itemDef(id).name} ×{n}</li>)}</ul>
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
}

export function PanelRouter() {
  const panel = useRpg((s) => s.panel)
  if (!panel || panel === 'map') return null
  if (panel === 'dev' && !import.meta.env.DEV) return null
  return <>{PANELS[panel]()}</>
}
