import { useState } from 'react'
import { useFarm } from '../state/farmStore'
import { QUESTS, RANKS, RANK_COLOR, questOf, questXp, type Quest, type QuestStatus, type Rank } from '../data/guildQuests'
import { activeQuest, useQuests } from '../state/guildQuestStore'
import { ShopFrame } from './ShopFrame'
import { fmt } from './shopUi'

/*
 * HUD của Hội Mạo Hiểm Giả: bảng nhiệm vụ (lọc theo hạng), quầy tiếp tân (nhận / trả nhiệm vụ),
 * khung theo dõi nhiệm vụ đang nhận ở góc màn hình.
 */

const STATUS_LABEL: Record<QuestStatus, string> = {
  available: 'Available',
  accepted: 'In progress',
  completed: 'Ready to turn in',
  rewarded: 'Done',
}

function RankBadge({ rank }: { rank: Rank }) {
  return (
    <span className="rank-badge" style={{ background: RANK_COLOR[rank] }}>
      {rank}
    </span>
  )
}

function QuestCard({ q, children }: { q: Quest; children?: React.ReactNode }) {
  const status = useQuests((s) => s.status[q.id])
  return (
    <div className={`shop-item quest-card${status === 'rewarded' ? ' locked' : ''}`}>
      <RankBadge rank={q.rank} />
      <div className="shop-info">
        <b>{q.title}</b>
        <small>{q.description}</small>
        <small>
          📍 {q.location} · 💰 {fmt(q.rewardGold)} coins · ✨ {questXp(q)} XP · <i>{STATUS_LABEL[status]}</i>
        </small>
      </div>
      {children && <div className="shop-buy">{children}</div>}
    </div>
  )
}

/** Bảng nhiệm vụ: xem và chọn nhiệm vụ, lọc theo hạng F → S */
export function QuestBoardPanel() {
  const [rank, setRank] = useState<Rank | null>(null)
  const status = useQuests((s) => s.status)
  const picked = useQuests((s) => s.picked)
  const busy = activeQuest({ status }) !== null
  const list = QUESTS.filter((q) => rank === null || q.rank === rank)
  return (
    <ShopFrame title="📜 Quest Board" foot="Pick a quest, then confirm it with the receptionist · One quest at a time · Close: Esc / E">
      <div className="rank-filter">
        <button className={rank === null ? 'on' : ''} onClick={() => setRank(null)}>
          All
        </button>
        {RANKS.map((r) => (
          <button key={r} className={rank === r ? 'on' : ''} style={{ borderColor: RANK_COLOR[r] }} onClick={() => setRank(r)}>
            {r}
          </button>
        ))}
      </div>
      <div className="shop-list">
        {list.length === 0 && <p className="quest-empty">No {rank}-rank quests posted right now.</p>}
        {list.map((q) => (
          <QuestCard key={q.id} q={q}>
            {status[q.id] === 'available' &&
              (picked === q.id ? (
                <button disabled>📌 Picked</button>
              ) : (
                <button disabled={busy} title={busy ? 'Finish your current quest first' : undefined} onClick={() => useQuests.getState().pick(q.id)}>
                  {busy ? 'Busy' : 'Pick'}
                </button>
              ))}
          </QuestCard>
        ))}
      </div>
    </ShopFrame>
  )
}

/** Quầy tiếp tân: xác nhận nhận nhiệm vụ, mô phỏng hoàn thành, lãnh thưởng */
export function GuildDeskPanel() {
  const status = useQuests((s) => s.status)
  const picked = useQuests((s) => s.picked)
  const active = activeQuest({ status })
  const q = useQuests.getState()
  return (
    <ShopFrame title="🛎️ Reception Desk" foot="Close: Esc / E">
      <p className="guild-npc">
        <b>Receptionist:</b>{' '}
        {active
          ? status[active] === 'completed'
            ? 'Wonderful work! Here is your reward.'
            : 'Good luck out there. Come back when the job is done.'
          : picked
            ? 'Shall I register this quest under your name?'
            : 'Welcome to the guild! Pick a quest from the board on the east wall.'}
      </p>
      <div className="shop-list">
        {active ? (
          <QuestCard q={questOf(active)}>
            {status[active] === 'accepted' ? (
              <button onClick={q.completeDemo}>Complete (demo)</button>
            ) : (
              <button onClick={q.turnIn}>Turn in · +{fmt(questOf(active).rewardGold)}</button>
            )}
          </QuestCard>
        ) : picked ? (
          <QuestCard q={questOf(picked)}>
            <button onClick={q.accept}>Accept quest</button>
          </QuestCard>
        ) : (
          <p className="quest-empty">No quest picked yet.</p>
        )}
      </div>
    </ShopFrame>
  )
}

/** Nhiệm vụ đang nhận, góc phải màn hình */
export function QuestTracker() {
  const id = useQuests((s) => activeQuest(s))
  const st = useQuests((s) => (id ? s.status[id] : null))
  const scene = useFarm((s) => s.scene)
  if (!id || scene !== 'farm') return null
  const quest = questOf(id)
  return (
    <div className="quest-tracker">
      <RankBadge rank={quest.rank} /> <b>{quest.title}</b>
      <small>{st === 'completed' ? '✅ Report to the guild reception' : `📍 ${quest.location}`}</small>
    </div>
  )
}
