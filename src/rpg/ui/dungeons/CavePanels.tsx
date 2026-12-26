import { Glyph } from '../Glyph'
import { useState } from 'react'
import { FLOORS, MID_BOSS_FLOOR, floorOf } from '../../data/dungeons'
import { RARITY, itemDef } from '../../data/items'
import { floorLock } from '../../systems/dungeons/progress'
import { useRpg } from '../../systems/rpgStore'
import { retryBoss } from '../../world/dungeons/caveRooms'
import { cave, leaveCave, startFloor, stillMissing, useCave } from '../../world/dungeons/caveRun'
import { reviveHalf } from '../../systems/character'
import { ConfirmBox, type Confirm } from '../components'
import { ItemIcon } from '../ItemIcon'
import { itemLabel } from '../labels'
import { Window } from '../Window'

const clock = (ms: number) => `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`

/** Bảng ở cổng cuối tầng: rời hầm / chơi lại / xuống tầng */
export function CaveFloorDone() {
  const game = useRpg((s) => s.game)
  const claimed = useCave((s) => s.claimed)
  const [confirm, setConfirm] = useState<Confirm>(null)
  const [time] = useState(() => performance.now() - cave.stats.floorAt)
  const next = cave.floor + 1
  const lock = next <= FLOORS ? floorLock(game, cave.dungeon, next) : 'This is the last floor'
  const def = next <= FLOORS ? floorOf(cave.dungeon, next) : null
  const guard = (go: () => void) => () => (claimed ? go() : setConfirm({ text: 'You have not opened the chest yet. You would have to clear this floor again. Go anyway?', ok: go }))
  return (
    <Window title={`Floor ${cave.floor} cleared`}>
      <p className="cave-big"><Glyph icon="⏱" /> {clock(time)} · <Glyph icon="⚔" /> {cave.stats.floorKills} · <Glyph icon="🌟" /> {cave.stats.floorXp} XP</p>
      {!claimed && <p className="rpg-warn"><Glyph icon="🎁" /> You have not opened the chest!</p>}
      {def && !lock && <p>Next: <b>{def.name}</b>, suggested level {def.level}{next === MID_BOSS_FLOOR || next === FLOORS ? ' (boss floor)' : ''}</p>}
      <div className="rpg-row wrap cave-actions">
        <button className="rpg-btn" onClick={guard(() => leaveCave())}>Leave</button>
        <button className="rpg-btn" onClick={guard(() => startFloor(cave.floor))}>Play again</button>
        {next <= FLOORS && <button className="rpg-btn primary" disabled={!!lock} onClick={guard(() => startFloor(next))}>{lock || `Down to floor ${next} →`}</button>}
      </div>
      <ConfirmBox confirm={confirm} onClose={() => setConfirm(null)} />
    </Window>
  )
}

/** Gục ngã: ai hạ, mẹo, mất gì, giữ gì */
export function CaveDefeat() {
  const d = useCave((s) => s.defeat)
  if (!d) return null
  const retry = () => {
    useRpg.getState().act(reviveHalf, { save: true })
    retryBoss()
  }
  return (
    <Window title="You were defeated" sticky className="cave-defeat">
      <p>By <b>{d.by}</b></p>
      <p><Glyph icon="💡" /> {d.tip}</p>
      <ul className="rpg-stats">
        <li><b>Lost:</b> {d.gold} gold{d.lost.map((x) => ` · ${x.n} ${itemDef(x.id).name}`).join('')}</li>
        <li><b>Kept:</b> gear · chest rewards · XP · floor progress</li>
      </ul>
      <div className="rpg-row wrap cave-actions">
        <button className={`rpg-btn${d.retry ? '' : ' primary'}`} onClick={() => leaveCave('inn')}>Return to the inn</button>
        {d.retry && <button className="rpg-btn primary" onClick={retry}>Fight again at the door (50% HP)</button>}
      </div>
    </Window>
  )
}

/** Tổng kết khi rời hầm */
export function CaveSummary() {
  const s = useCave((x) => x.summary)
  const [tab, setTab] = useState<'all' | 'gear' | 'mats'>('all')
  if (!s) return null
  const mats = Object.entries(s.mats).filter(([, n]) => n > 0)
  const left = stillMissing()
  return (
    <Window title="Run summary">
      <p className="cave-big"><Glyph icon="⏱" /> {String(s.minutes).padStart(2, '0')}:{String(s.seconds).padStart(2, '0')} · <Glyph icon="⚔" /> {s.kills} · <Glyph icon="🌟" /> {s.xp} XP · <Glyph icon="🪙" /> {s.gold}</p>
      <p>Floors cleared: {s.floors.length ? s.floors.join(', ') : 'none'}{s.chests.length ? ` · Chests opened: ${s.chests.join(', ')}` : ''}</p>
      {left.length > 0 && <p className="rpg-warn"><Glyph icon="🎁" /> Chests still waiting on floors {left.join(', ')}.</p>}
      <div className="rpg-row">
        {(['all', 'gear', 'mats'] as const).map((t) => <button key={t} className={`rpg-btn small${tab === t ? ' on' : ''}`} onClick={() => setTab(t)}>{t === 'all' ? 'All' : t === 'gear' ? 'Gear' : 'Materials'}</button>)}
      </div>
      <div className="cave-chips">
        {tab !== 'mats' && s.gear.map((g, i) => <span key={i} className="cave-chip" style={{ borderColor: RARITY[g.rarity ?? 'common'].color }}><ItemIcon id={g.id} /> {itemLabel({ ...g, uid: 0 })}</span>)}
        {tab !== 'gear' && mats.map(([id, n]) => <span key={id} className="cave-chip"><ItemIcon id={id} /> {itemDef(id).name} ×{n}</span>)}
        {!mats.length && !s.gear.length && <span className="rpg-muted">Nothing picked up this time.</span>}
      </div>
      <div className="rpg-row cave-actions"><button className="rpg-btn primary" autoFocus onClick={() => useRpg.getState().openPanel(null)}>Continue</button></div>
    </Window>
  )
}
