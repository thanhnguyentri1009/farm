import { Glyph } from '../Glyph'
import { useState } from 'react'
import { RANKS, RANK_COLORS, RANK_INFO, questReward } from '../../data/quests'
import { MAX_ACTIVE, questDef } from '../../data/quests'
import { abandon, accept, board, claim, promote, promoteBlockers, refreshDaily } from '../../systems/quests'
import { takeGifts } from '../../systems/dungeons/chestService'
import { useRpg } from '../../systems/rpgStore'
import { clone } from '../../systems/state'
import { sfx } from '../../core/audio'
import { MainButton } from '../components'
import { ShopFrame } from './ShopFrame'

/*
 * Guild: bảng nhiệm vụ (lọc theo hạng) và quầy tiếp tân (trả nhiệm vụ, thăng hạng).
 */

function Rank({ r }: { r: number }) {
  return <span className="rank-badge" style={{ background: RANK_COLORS[r] }}>{RANKS[r]}</span>
}

function Board() {
  const game = useRpg((s) => s.game)
  const act = useRpg((s) => s.act)
  const [filter, setFilter] = useState<number | 'all'>('all')
  const g = clone(game)
  refreshDaily(g)
  const list = board(g).filter((e) => (filter === 'all' || e.def.rank === filter) && e.state !== 'claimed')
  return (
    <div className="rpg-board">
      <div className="rpg-toolbar">
        <button className={`rpg-btn small${filter === 'all' ? ' on' : ''}`} onClick={() => setFilter('all')}>All</button>
        {RANKS.map((r, i) => (
          <button key={r} className={`rpg-btn small${filter === i ? ' on' : ''}`} onClick={() => setFilter(i)}>{r}</button>
        ))}
        <span className="rpg-muted">Active {game.quests.active.length}/{MAX_ACTIVE}</span>
      </div>
      <div className="rpg-cards">
        {list.map(({ def, state, locked }) => {
          const r = questReward(def)
          const p = game.quests.active.find((x) => x.id === def.id)
          return (
            <div key={def.id} className={`rpg-card quest${locked ? ' dim' : ''}`}>
              <div className="rpg-row"><Rank r={def.rank} /> <b>{def.title}</b> {def.daily && <span className="rpg-tag">Daily</span>}</div>
              <p>{def.goal}</p>
              <p className="rpg-muted"><Glyph icon="📍" /> {def.where} · Lv {def.level}+</p>
              <p className="rpg-muted">Reward: {r.xp} XP · {r.gold} gold · {r.gp} guild pts{def.rewardItems ? ' · bonus items' : ''}</p>
              {p && <p>Progress: {state === 'ready' ? 'Ready to turn in ✔' : `${p.count}/${def.qty}`}</p>}
              {state === 'available' ? (
                <MainButton label="Accept" reason={locked || (game.quests.active.length >= MAX_ACTIVE ? `You can take at most ${MAX_ACTIVE} quests` : '')} onClick={() => sfx(act((s) => { refreshDaily(s); return accept(s, def.id) }, { save: true }).ok ? 'open' : 'error')} />
              ) : (
                <button className="rpg-btn small" onClick={() => act((s) => abandon(s, def.id), { save: true })}>Abandon</button>
              )}
            </div>
          )
        })}
        {!list.length && <p className="rpg-empty">No quests here right now. New daily quests arrive at 6:00.</p>}
      </div>
    </div>
  )
}

function Desk() {
  const game = useRpg((s) => s.game)
  const act = useRpg((s) => s.act)
  const ready = game.quests.active.filter((p) => p.status === 'ready')
  const blockers = promoteBlockers(game)
  const next = game.guild.rank + 1
  return (
    <div className="rpg-desk">
      <div className="rpg-card">
        <div className="rpg-row"><b>Your guild card</b> <Rank r={game.guild.rank} /></div>
        <p>Guild points: {game.guild.points}{next < RANKS.length ? ` / ${RANK_INFO[next].points} for rank ${RANKS[next]}` : ''}</p>
        {next < RANKS.length && (
          <>
            <ul className="rpg-stats">
              <li className={game.guild.points >= RANK_INFO[next].points ? 'ok' : 'miss'}>Points {game.guild.points}/{RANK_INFO[next].points}</li>
              <li className={game.level >= RANK_INFO[next].level ? 'ok' : 'miss'}>Level {game.level}/{RANK_INFO[next].level}</li>
              {RANK_INFO[next].trial && <li className={game.guild.trials.includes(RANK_INFO[next].trial) ? 'ok' : 'miss'}>Trial: {RANK_INFO[next].trialText}</li>}
            </ul>
            <MainButton label={`Promote to ${RANKS[next]}`} reason={blockers[0]} onClick={() => sfx(act(promote, { save: true }).ok ? 'level' : 'error')} />
          </>
        )}
      </div>
      {game.dungeon.giftBox.length > 0 && (
        <div className="rpg-card">
          <b><Glyph icon="🎁" /> Gift box</b>
          <p>{game.dungeon.giftBox.length} dungeon reward(s) are waiting because your bag and storage were full.</p>
          <MainButton label="Take what fits" onClick={() => sfx(act((s) => { const g = clone(s); const n = takeGifts(g); return n ? { ok: true, state: g, msg: `Took ${n} item(s)` } : { ok: false, reason: 'Your bag is full' } }, { save: true }).ok ? 'success' : 'error')} />
        </div>
      )}
      <button className="rpg-btn" onClick={() => { useRpg.getState().openShop(null); useRpg.getState().openPanel('codex') }}><Glyph icon="📖" /> Dungeon codex</button>
      <h3>Turn in</h3>
      {!ready.length && <p className="rpg-empty">No finished quests yet. Check the quest board on the east wall to take one.</p>}
      {ready.map((p) => (
        <div key={p.id} className="rpg-card">
          <QuestTitle id={p.id} />
          <MainButton label="Turn in" onClick={() => { const r = act((s) => claim(s, p.id), { save: true }); sfx(r.ok ? (r.data?.levels ? 'level' : 'success') : 'error') }} />
        </div>
      ))}
    </div>
  )
}

function QuestTitle({ id }: { id: string }) {
  return <b>{questDef(id)?.title ?? id}</b>
}

export function GuildWindow() {
  return (
    <ShopFrame
      icon="🛡️"
      name="Adventurer’s Guild"
      color="#2F4858"
      keeper="Lyra, Receptionist"
      line="Take up to three jobs at a time. Bring proof of your work back to any branch."
      tabs={[
        { id: 'desk', label: 'Reception', render: () => <Desk /> },
        { id: 'board', label: 'Quest board', render: () => <Board /> },
      ]}
    />
  )
}
