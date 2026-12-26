import { AMBUSH_WINDOW, BACKSTABS } from '../data/skills'
import { weaponKind } from '../systems/combat'
import { useRpg } from '../systems/rpgStore'
import { relicEffect } from '../systems/stats'
import { battle, type Mob, type StrikeBonus } from './battle'
import { player } from './playerState'

/*
 * Ẩn thân và Đâm Lén (new-classes.md mục 6). Góc đâm lén theo vũ khí nằm trong BACKSTABS (data/skills.ts).
 */

export const stealth = {
  /** vô hình tới lúc này */
  until: 0,
  /** hệ số của đòn đầu tiên sau khi ẩn thân */
  mult: 1,
  /** đòn mở màn còn hiệu lực tới lúc này (chừa thời gian cho dao đang bay) */
  ambushUntil: 0,
  /** chỗ quái nhìn thấy người chơi lần cuối */
  seenX: 0,
  seenZ: 0,
}

export const hidden = () => stealth.until > battle.time

export function vanish(seconds: number, mult: number) {
  Object.assign(stealth, { until: battle.time + seconds, mult, ambushUntil: 0, seenX: player.x, seenZ: player.z })
}

/** Kết thúc ẩn thân. `ambush`: do chính mình ra đòn, nên cú trúng đầu tiên được thưởng */
export function breakStealth(ambush: boolean) {
  if (!hidden()) return
  stealth.until = 0
  if (ambush) stealth.ambushUntil = battle.time + AMBUSH_WINDOW
}
battle.reveal = () => breakStealth(false)

/** Người chơi đứng trong góc `arc` sau lưng quái */
export function isBehind(m: Mob, arc: number) {
  const back = Math.atan2(player.x - m.x, player.z - m.z) - m.facing + Math.PI
  return Math.abs(Math.atan2(Math.sin(back), Math.cos(back))) <= arc / 2
}

// dùng lại một object: gọi cho từng đòn trúng, không cấp phát
const bonus: StrikeBonus = { mult: 1, sureCrit: false, back: false }

battle.strike = (m) => {
  bonus.mult = 1
  bonus.sureCrit = bonus.back = false
  if (stealth.ambushUntil > battle.time) {
    stealth.ambushUntil = 0
    bonus.mult = stealth.mult
    bonus.sureCrit = true
  }
  const g = useRpg.getState().game
  // Nanh Thủ Lĩnh: kết liễu mục tiêu yếu máu
  const relic = relicEffect(g)
  if (relic?.type === 'execute' && m.hp < m.max * relic.below) bonus.mult *= 1 + relic.bonus
  const kind = weaponKind(g)
  const stab = kind ? BACKSTABS[kind] : undefined
  if (stab && isBehind(m, stab.arc)) {
    bonus.mult *= 1 + stab.bonus
    bonus.back = true
  }
  return bonus
}

export function resetStealth() {
  Object.assign(stealth, { until: 0, mult: 1, ambushUntil: 0 })
}
