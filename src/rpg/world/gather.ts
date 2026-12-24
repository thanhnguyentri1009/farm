import { create } from 'zustand'
import { ORES, type OreId } from '../data/items'
import { BONUS_ZONE, MINE_SECONDS, cannotMine, mine } from '../systems/gathering'
import { useRpg } from '../systems/rpgStore'
import { sfx } from '../core/audio'

/*
 * Mini-game đào quặng (đặc tả mục 10): kim chạy 2.5 giây; bấm E lần nữa khi kim trong vùng sáng = thêm 1 quặng.
 * Tiến độ ở biến module (đọc mỗi khung), store chỉ đổi khi bắt đầu / kết thúc.
 */

export const mining = { key: '', ore: 'copper' as OreId, x: 0, z: 0, t: 0, tried: false, bonus: false }
export const useGather = create<{ active: boolean; ore: string }>()(() => ({ active: false, ore: '' }))

export function startMining(key: string, ore: OreId, x: number, z: number) {
  const st = useRpg.getState()
  const why = cannotMine(st.game, key, ore)
  if (why) {
    st.notify(why, true)
    sfx('error')
    return
  }
  Object.assign(mining, { key, ore, x, z, t: 0, tried: false, bonus: false })
  useGather.setState({ active: true, ore: ORES[ore].name })
  sfx('mine')
}

/** Bấm E khi đang đào: thử trúng vùng sáng (một lần) */
export function strikeMining() {
  if (mining.tried) return
  mining.tried = true
  const u = mining.t / MINE_SECONDS
  mining.bonus = u >= BONUS_ZONE[0] && u <= BONUS_ZONE[1]
  sfx(mining.bonus ? 'crit' : 'mine')
}

export function cancelMining(reason = '') {
  if (!useGather.getState().active) return
  useGather.setState({ active: false })
  if (reason) useRpg.getState().notify(reason, true)
}

/** Gọi mỗi bước từ scene; trả về true khi vừa đào xong */
export function stepMining(dt: number, px: number, pz: number) {
  if (!useGather.getState().active) return
  if (Math.hypot(px - mining.x, pz - mining.z) > 2.4) return cancelMining('Mining interrupted.')
  const before = Math.floor(mining.t / 0.5)
  mining.t += dt
  if (Math.floor(mining.t / 0.5) !== before) sfx('mine')
  if (mining.t < MINE_SECONDS) return
  useGather.setState({ active: false })
  const r = useRpg.getState().act((g) => mine(g, mining.key, mining.ore, mining.bonus), { save: true })
  if (r.ok) sfx('pickup')
}
