import { ORES, type OreId } from '../data/items'
import { cannotMine, heldPick, mine, mineHits } from '../systems/gathering'
import { useRpg } from '../systems/rpgStore'
import { addNum } from '../entities/battle'
import { sfx } from '../core/audio'

/*
 * Đào quặng bằng cú click (chạm nút đánh trên điện thoại): cầm cuốc, đứng cạnh mỏ, mỗi click là một nhát.
 * Quặng hiếm cần nhiều nhát hơn (mineHits). Tiến độ ở biến module, không lưu: đi chỗ khác rồi quay lại thì gõ lại từ đầu.
 */

export type OreSpot = { key: string; ore: OreId; x: number; z: number }

/** Mỏ đang gõ dở */
export const mining = { key: '', hits: 0 }

/** Một nhát cuốc vào mỏ `o`; nhát cuối cho quặng. Trả về false nếu không đào được (đã báo lý do) */
export function strikeOre(o: OreSpot) {
  const st = useRpg.getState()
  const why = cannotMine(st.game, o.key, o.ore)
  if (why) {
    st.notify(why, true)
    sfx('error')
    return false
  }
  if (mining.key !== o.key) Object.assign(mining, { key: o.key, hits: 0 })
  mining.hits++
  const need = mineHits(o.ore, heldPick(st.game))
  sfx('mine')
  if (mining.hits < need) {
    addNum(o.x, 1.3, o.z, `${mining.hits}/${need}`, ORES[o.ore].color === '#2d2d2d' ? '#cfcfcf' : ORES[o.ore].color)
    return true
  }
  mining.key = ''
  const r = st.act((g) => mine(g, o.key, o.ore), { save: true })
  if (r.ok) sfx('pickup')
  return true
}

/** Mỏ gần nhất còn quặng trong tầm với, ưu tiên mỏ phía trước mặt (dùng chung cho ngoại ô và hầm ngục) */
export function nearestOre(list: readonly OreSpot[], x: number, z: number, facing: number, reach = 2.3): OreSpot | null {
  const g = useRpg.getState().game
  let best: OreSpot | null = null
  let score = Infinity
  for (const o of list) {
    const d = Math.hypot(o.x - x, o.z - z)
    if (d > reach || (g.nodes[o.key] ?? 0) > g.clock) continue
    const a = Math.atan2(o.x - x, o.z - z) - facing
    const off = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))
    const s = d + off * 0.8 // lệch hướng nhìn thì kém ưu tiên
    if (s < score) {
      score = s
      best = o
    }
  }
  return best
}
