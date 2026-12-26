import { Glyph } from '../Glyph'
import { useEffect } from 'react'
import { FLOORS, floorOf } from '../../data/dungeons'
import { itemDef } from '../../data/items'
import { useRpg } from '../../systems/rpgStore'
import { playerStats } from '../../systems/stats'
import { tossBomb } from '../../world/dungeons/denGoals'
import { cave, useCave } from '../../world/dungeons/caveRun'
import { useWorld } from '../../world/travel'
import { ItemIcon } from '../ItemIcon'

/*
 * HUD trong hầm: thẻ mục tiêu + đồ vừa nhặt nằm trong cột phải (dưới bản đồ nhỏ), tên tầng nằm ở ô giữa trên,
 * thanh niệm cuộn nằm trên ô tiện ích. Mỗi khối nằm trong ô lưới có sẵn nên không đè HUD khác.
 */

const useInCave = () => useWorld((s) => s.scene === 'cave')

export function CaveObjective() {
  const on = useInCave()
  const goal = useCave((s) => s.goal)
  const seen = useCave((s) => s.roomsSeen)
  const rooms = useCave((s) => s.rooms)
  const claimed = useCave((s) => s.claimed)
  const locked = useCave((s) => s.locked)
  const phase = useCave((s) => s.phase)
  const torch = useCave((s) => s.torch)
  const bombs = useCave((s) => s.bombs)
  if (!on) return null
  return (
    <div className="cave-goal" aria-live="polite">
      <b>{phase === 'done' ? '✔ Floor cleared' : goal.done ? 'Reach the last chamber' : goal.text}</b>
      {phase === 'done' ? (
        <span>{claimed ? 'Use the light to go on' : 'Open the chest'}</span>
      ) : (
        <span>
          {!goal.done && goal.need > 1 && `${goal.count}/${goal.need} · `}
          {goal.seconds !== null && `${goal.seconds}s · `}
          Rooms {seen}/{rooms}
        </span>
      )}
      {phase !== 'done' && goal.ward != null && (
        <span className={goal.ward <= 35 ? 'lock' : undefined}><Glyph icon="🌱" /> Sprout {goal.ward}%</span>
      )}
      {torch !== null && <span className="waiting"><Glyph icon="🔥" /> Torch {torch}s</span>}
      {bombs > 0 && phase !== 'done' && <button type="button" className="cave-bomb" onClick={tossBomb}><Glyph icon="💣" /> Bomb ×{bombs} <kbd>B</kbd></button>}
      <span className={claimed ? 'taken' : 'waiting'}>{claimed ? '✔ Chest taken' : 'Chest waiting'}</span>
      {locked && <span className="lock"><Glyph icon="🔒" /> Gates shut</span>}
    </div>
  )
}

export function CavePicks() {
  const on = useInCave()
  const picks = useCave((s) => s.picks)
  // gỡ từng dòng khi món cũ nhất quá 4 giây
  useEffect(() => {
    if (!picks.length) return
    const oldest = Math.min(...picks.map((p) => p.at))
    const t = setTimeout(() => useCave.setState((s) => ({ picks: s.picks.filter((p) => p.at > oldest) })), Math.max(0, oldest + 4000 - performance.now()))
    return () => clearTimeout(t)
  }, [picks])
  if (!on || !picks.length) return null
  return (
    <div className="cave-picks">
      {picks.map((p) => <span key={p.key}><ItemIcon id={p.id} /> {itemDef(p.id).name}{p.n > 1 ? ` ×${p.n}` : ''}</span>)}
    </div>
  )
}

/** Tên tầng hiện lớn 2.5 giây khi vào (tự mờ bằng CSS) */
export function CaveTitle() {
  const on = useInCave()
  const epoch = useWorld((s) => s.epoch)
  const floor = useCave((s) => s.floor)
  if (!on) return null
  return (
    <div key={epoch} className="cave-title">
      <small>Floor {floor}/{FLOORS}</small>
      <b>{floorOf(cave.dungeon, floor).name}</b>
    </div>
  )
}

export function CaveCast() {
  const cast = useCave((s) => s.cast)
  if (cast === null) return null
  return (
    <div className="cave-cast" role="progressbar" aria-valuenow={Math.round(cast * 100)}>
      <i style={{ width: `${cast * 100}%` }} />
      <span>Reading the scroll…</span>
    </div>
  )
}

/** Viền đỏ khi HP dưới 25% */
export function LowHp() {
  const on = useInCave()
  const low = useRpg((s) => s.game.hp > 0 && s.game.hp < playerStats(s.game).maxHp * 0.25)
  return on && low ? <div className="cave-lowhp" /> : null
}
