import { CITY_FIELDS, gateFrames, type CityField } from '../../data/cityFields'
import { cityOf } from '../../data/cities'
import { questDef } from '../../data/quests'
import { CITY_SITES } from '../../data/world'
import type { CityId } from '../../systems/state'
import { player } from '../../entities/playerState'
import { useRpg } from '../../systems/rpgStore'
import { RANKS } from '../../systems/services'

/* Dữ liệu / truy vấn dùng chung cho cổng thành và cánh đồng trên thế giới lớn (không phải component) */

/** Cánh đồng trong bán kính này quanh cổng mới gắn vào scene */
const NEAR = 240

/** Mọi cổng của mọi thành (4 cổng mỗi thành) */
export const GATES = CITY_SITES.flatMap((c) => gateFrames(c.id))

/** Đủ hạng vào thành chưa (rỗng = được vào) */
export function gateLock(city: CityId) {
  const c = cityOf(city)
  const g = useRpg.getState().game
  if (!c.open) return 'Not open yet'
  return g.guild.rank < c.rank ? `${c.name} requires guild rank ${RANKS[c.rank]}` : ''
}

/** Điểm khám phá còn cần cho nhiệm vụ đang nhận (chưa nhặt) */
export function activeSpots(f: CityField) {
  const q = useRpg.getState().game.quests.active
  return f.spots.filter((s) =>
    q.some((p) => {
      const d = questDef(p.id)
      return d?.kind === 'explore' && d.city === f.city && s.id.startsWith(d.spot!) && p.count < d.qty && !(p.seen ?? []).includes(s.id)
    }),
  )
}

/** Các cánh đồng đang ở gần người chơi */
export function nearFields(): CityField[] {
  return Object.values(CITY_FIELDS).filter((f) => Math.hypot(f.gate.x - player.x, f.gate.z - player.z) < NEAR)
}

