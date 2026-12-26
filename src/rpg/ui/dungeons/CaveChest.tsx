import { Glyph } from '../Glyph'
import { useState } from 'react'
import { FLOORS, dungeonOf, relicOf, titleName } from '../../data/dungeons'
import { RARITY, itemDef } from '../../data/items'
import { equip } from '../../systems/character'
import { choiceMissing, type ClaimOutcome, type ClaimRequest } from '../../systems/dungeons/chestService'
import { missingChests, progressOf } from '../../systems/dungeons/progress'
import { useRpg } from '../../systems/rpgStore'
import type { Item } from '../../systems/state'
import { compareWithEquipped } from '../../systems/stats'
import { cave, claimFloorChest, currentChest } from '../../world/dungeons/caveRun'
import { CompareRows } from '../components'
import { ItemIcon } from '../ItemIcon'
import { itemLabel } from '../labels'
import { Window } from '../Window'

/** Rương tầng (dungeons.md 9.8): xem thưởng, chọn trang bị / ngọc, nhận một lần */
export function CaveChest() {
  const game = useRpg((s) => s.game)
  const open = useRpg((s) => s.openPanel)
  const [view] = useState(currentChest)
  const [choices, setChoices] = useState<ClaimRequest['choices']>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [got, setGot] = useState<ClaimOutcome | null>(null)
  if (got) return <Received got={got} />
  const miss = choiceMissing(view, choices)
  const fake = (x: Omit<Item, 'uid'>): Item => ({ ...x, uid: 0 })
  const pick = (id: 'gear' | 'gem', i: number, n: number) =>
    setChoices((c) => {
      const cur = c[id] ?? []
      return { ...c, [id]: cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i].slice(-n) }
    })
  const take = async () => {
    setBusy(true)
    const r = await claimFloorChest(choices)
    setBusy(false)
    if (r.ok) setGot(r.data)
    else setError(r.reason)
  }
  return (
    <Window title={`Floor ${cave.floor} reward`} className="cave-chest">
      <p className="rpg-muted">You can take this chest only once.</p>
      <p className="cave-big"><Glyph icon="🪙" /> +{view.gold} gold · <Glyph icon="🌟" /> +{view.xp} XP</p>
      <div className="cave-loot">{view.items.map((x, i) => <LootRow key={i} item={fake(x)} />)}</div>
      {view.choices.map((c) => (
        <section key={c.id}>
          <h3>{c.label}</h3>
          <div className="cave-choices">
            {c.options.map((o, i) => {
              const it = fake(o)
              const on = choices[c.id]?.includes(i) ?? false
              return (
                <button key={i} className={`cave-choice${on ? ' on' : ''}`} aria-pressed={on} onClick={() => pick(c.id, i, c.pick)}>
                  <LootRow item={it} />
                  {itemDef(o.id).kind === 'equipment' && <CompareRows game={game} item={it} />}
                  {on && <i>✔</i>}
                </button>
              )
            })}
          </div>
        </section>
      ))}
      {error && <p className="rpg-warn">{error}</p>}
      <div className="rpg-row cave-actions">
        <button className="rpg-btn" onClick={() => open(null)}>Later</button>
        <button className="rpg-btn primary" disabled={!!miss || busy} onClick={take}>{miss ? miss.label : busy ? 'Opening…' : error ? 'Try again' : 'Take everything'}</button>
      </div>
    </Window>
  )
}

function LootRow({ item }: { item: Item }) {
  const r = item.rarity ? RARITY[item.rarity] : null
  return (
    <span className="cave-lootrow">
      <span className="cave-icon" style={r ? { borderColor: r.color } : undefined}><ItemIcon id={item.id} /></span>
      <span style={r && item.rarity !== 'common' ? { color: `color-mix(in srgb, ${r.color} 70%, #ffffff)` } : undefined}>{itemLabel(item)}{item.qty > 1 ? ` ×${item.qty}` : ''}</span>
    </span>
  )
}

const WHERE = { bag: '', storage: 'Bag full — moved to your storage', gift: 'Bag and storage full — kept in the guild gift box' }
function Received({ got }: { got: ClaimOutcome }) {
  const game = useRpg((s) => s.game)
  const act = useRpg((s) => s.act)
  const open = useRpg((s) => s.openPanel)
  const better = (it: Item) => {
    const c = compareWithEquipped(game, it)
    if (!c || (itemDef(it.id).level ?? 0) > game.level) return false
    const sum = (x: typeof c.after) => x.atk + x.matk + x.def * 1.5 + x.maxHp / 8
    return sum(c.after) > sum(c.before)
  }
  return (
    <Window title="Chest opened" className="cave-chest" onClose={() => open(got.conquered ? 'cave-conquest' : null)}>
      <p className="cave-big"><Glyph icon="🪙" /> +{got.gold} gold · <Glyph icon="🌟" /> +{got.xp} XP{got.levels ? ` · Level up ×${got.levels}!` : ''}</p>
      <div className="cave-loot fly">
        {got.placed.map(({ item, where }, i) => {
          const at = game.bag.findIndex((x) => x?.uid === item.uid)
          return (
            <div key={i} className="rpg-row" style={{ animationDelay: `${i * 0.12}s` }}>
              <LootRow item={item} />
              {WHERE[where] && <small className="cave-low">{WHERE[where]}</small>}
              {at >= 0 && itemDef(item.id).slot && better(item) && <button className="rpg-btn small" onClick={() => act((g) => equip(g, at), { save: true })}>Equip now</button>}
            </div>
          )
        })}
      </div>
      {got.titleId && <p><Glyph icon="🎖️" /> New title: <b>{titleName(got.titleId)}</b></p>}
      <div className="rpg-row cave-actions">
        <button className="rpg-btn primary" autoFocus onClick={() => open(got.conquered ? 'cave-conquest' : null)}>Continue</button>
      </div>
    </Window>
  )
}

/** Chinh phục hầm: đủ 10 rương */
export function CaveConquest() {
  const game = useRpg((s) => s.game)
  const open = useRpg((s) => s.openPanel)
  const d = dungeonOf(cave.dungeon)
  const p = progressOf(game, d.id)
  const left = missingChests(game, d.id)
  const relic = relicOf(d.relicId)
  const [run] = useState(() => (performance.now() - cave.stats.startedAt) / 1000)
  const min = Math.round((p.seconds + run) / 60)
  return (
    <Window title={`${d.name} conquered!`} className="cave-conquest">
      <div className="cave-badge" style={{ ['--glow' as string]: d.theme.light, ['--main' as string]: d.theme.main }}>{relic ? <ItemIcon id={d.relicId} /> : <Glyph icon="👑" />}</div>
      <p className="cave-big">Title earned: {d.title}</p>
      {relic && <p>Relic: <b>{itemDef(d.relicId).name}</b> — {itemDef(d.relicId).desc}</p>}
      <p>Total time {min} min · Defeats {p.deaths} · Chests {p.claimed.length}/{FLOORS}</p>
      {left.length > 0 && <p className="rpg-warn">Chests still waiting on floors {left.join(', ')}.</p>}
      <p><b>Farm mode unlocked:</b> pick any floor, Hard difficulty, skip puzzles or focus on one monster.</p>
      <div className="rpg-row cave-actions"><button className="rpg-btn primary" autoFocus onClick={() => open(null)}>Continue</button></div>
    </Window>
  )
}
