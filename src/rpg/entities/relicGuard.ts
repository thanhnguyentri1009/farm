import { useRpg } from '../systems/rpgStore'
import { playerStats, relicEffect } from '../systems/stats'
import { addNum, battle } from './battle'
import { player } from './playerState'

/* Di vật kiểu "regen" (Elder Tree Seed): yên ổn `calm` giây thì mỗi giây hồi `pct` HP.
   Di vật kiểu "ward" (Everlasting Slime Drop): cứ mỗi `every` giây, đòn trúng kế tiếp giảm `cut`. */

let readyAt = 0
/** Vào trận mới thì đồng hồ trận về 0, nên lá chắn cũng phải sẵn sàng lại */
export const resetRelicGuard = () => void (readyAt = calmFor = beat = 0)
let calmFor = 0
let beat = 0
/** Gọi mỗi khung; `fighting` = có quái đang đuổi hoặc vừa trúng đòn */
export function stepRelicRegen(dt: number, fighting: boolean) {
  calmFor = fighting ? 0 : calmFor + dt
  if ((beat += dt) < 1) return
  beat = 0
  const st = useRpg.getState()
  const e = relicEffect(st.game)
  if (e?.type !== 'regen' || calmFor < e.calm || st.game.hp <= 0) return
  const max = playerStats(st.game).maxHp
  if (st.game.hp < max) st.setGame({ ...st.game, hp: Math.min(max, st.game.hp + Math.max(1, Math.round(max * e.pct))) })
}

/** Hệ số sát thương còn lại của đòn này; dùng lượt chắn nếu đã hồi */
export function wardFactor() {
  const e = relicEffect(useRpg.getState().game)
  if (e?.type !== 'ward' || battle.time < readyAt) return 1
  readyAt = battle.time + e.every
  addNum(player.x, 2.4, player.z, 'Warded', '#8fe3ff')
  return 1 - e.cut
}
