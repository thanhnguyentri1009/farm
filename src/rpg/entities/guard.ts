import { BLOCKS, type BlockDef } from '../data/skills'
import { MONSTERS } from '../data/monsters'
import { MAX_STAMINA } from '../data/progression'
import { sfx } from '../core/audio'
import { attackPower, weaponKind } from '../systems/combat'
import { playerStats } from '../systems/stats'
import { useRpg } from '../systems/rpgStore'
import { runtime } from '../world/runtime'
import { addNum, battle, hitMob, type PlayerHit } from './battle'
import { player } from './playerState'

/*
 * Đỡ đòn, phản đòn, vỡ thế, lá chắn và giảm sát thương (new-classes.md mục 7).
 * Khác biệt giữa vũ khí nằm trong BLOCKS (data/skills.ts): kiếm đỡ 60% không tốn thể lực, chùy + khiên đỡ 80% và phản đòn.
 */

/** Lệnh đỡ (chuột phải / nút cảm ứng) và thể lực của bước hiện tại, do playerCombat gán */
export const guardInput = { block: false, stamina: { value: 0 } as { value: number } }

export const guard = {
  /** lúc bắt đầu giơ khiên (cửa sổ phản đòn tính từ đây) */
  since: -99,
  was: false,
  /** vỡ thế tới lúc này: không đỡ được */
  brokenUntil: 0,
  /** lá chắn (Thành Lũy): trừ trước HP */
  shield: 0,
  shieldUntil: 0,
  /** giảm sát thương nhận theo thời gian (Khiêu Khích) */
  reduce: 0,
  reduceUntil: 0,
}

/** Cách đỡ của vũ khí đang cầm (undefined = không đỡ được, chuột phải là ngắm) */
export function blockDef(): BlockDef | undefined {
  const k = weaponKind(useRpg.getState().game)
  return k ? BLOCKS[k] : undefined
}

/** Đang giơ khiên / vũ khí đỡ đòn thật (có quái, không vỡ thế) */
export function guarding(): boolean {
  return guardInput.block && runtime.current.combat && battle.time >= guard.brokenUntil && !!blockDef()
}

/** Mỗi bước: ghi lúc vừa giơ khiên, hết hạn lá chắn */
export function stepGuard() {
  if (guardInput.block && !guard.was) guard.since = battle.time
  guard.was = guardInput.block
  if (guard.shield > 0 && battle.time >= guard.shieldUntil) setShield(0)
}

/** Hệ số sát thương nhận vào khi trúng đòn từ (fromX, fromZ); 0 = phản đòn chặn hết */
function blockHit(fromX: number, fromZ: number, hit: PlayerHit): number {
  if (hit.unblockable || !guarding()) return 1
  const def = blockDef()!
  const toMob = Math.atan2(fromX - player.x, fromZ - player.z)
  const diff = Math.abs(Math.atan2(Math.sin(toMob - player.facing), Math.cos(toMob - player.facing)))
  if (diff > def.arc / 2) return 1 // đòn từ bên hông / sau lưng
  const st = guardInput.stamina
  if (def.parry && hit.melee && battle.time - guard.since <= def.parry.window) {
    // Phản Đòn: chặn hết, đánh trả kẻ tấn công, hồi thể lực
    const g = useRpg.getState().game
    hitMob(hit.melee, attackPower(g), def.parry.mult, playerStats(g).crit)
    st.value = Math.min(MAX_STAMINA, st.value + def.parry.stamina)
    addNum(player.x, 2.3, player.z, 'Parry!', '#ffe27a', true)
    battle.shake = Math.max(battle.shake, 0.2)
    sfx('crit')
    return 0
  }
  if (def.cost > 0 && st.value < def.cost) {
    // hết thể lực: vỡ thế, đòn này trúng trọn
    guard.brokenUntil = battle.time + def.breakSeconds
    addNum(player.x, 2.3, player.z, 'Guard Break', '#ff8a7a', true)
    sfx('error')
    return 1
  }
  st.value -= def.cost
  sfx('hit')
  return 1 - def.reduction
}
battle.block = blockHit

function setShield(v: number) {
  guard.shield = Math.max(0, v)
  const shown = Math.ceil(guard.shield)
  if (useRpg.getState().shield !== shown) useRpg.setState({ shield: shown })
}

/** Thành Lũy: lá chắn bằng pct HP tối đa trong `seconds` giây (dùng lại thì làm mới, không cộng dồn) */
export function raiseShield(pct: number, seconds: number) {
  const { maxHp } = playerStats(useRpg.getState().game)
  guard.shieldUntil = battle.time + seconds
  setShield(Math.round(maxHp * pct))
}

/** Lá chắn hấp thụ trước: trả về phần sát thương còn lại trừ vào HP */
export function absorbShield(amount: number) {
  if (guard.shield <= 0) return amount
  const used = Math.min(guard.shield, amount)
  setShield(guard.shield - used)
  return amount - used
}

/** Khiêu Khích: quái quanh mình bỏ mục tiêu khác, đuổi theo mình (trùm miễn nhiễm); mình nhận ít sát thương hơn */
export function taunt(radius: number, seconds: number, reduce: number) {
  for (const m of battle.mobs) {
    if (m.state === 'dead' || m.boss) continue
    if (Math.hypot(m.x - player.x, m.z - player.z) > radius + 0.4 * MONSTERS[m.id].size) continue
    m.tauntUntil = battle.time + seconds
    if (m.state !== 'windup' && m.state !== 'recover') m.state = 'chase'
  }
  guard.reduce = reduce
  guard.reduceUntil = battle.time + seconds
}

/** Hệ số giảm sát thương từ Khiêu Khích */
export const reduceFactor = () => (guard.reduceUntil > battle.time ? 1 - guard.reduce : 1)

export function resetGuard() {
  Object.assign(guard, { since: -99, was: false, brokenUntil: 0, shieldUntil: 0, reduce: 0, reduceUntil: 0 })
  setShield(0)
  guardInput.block = false
}
