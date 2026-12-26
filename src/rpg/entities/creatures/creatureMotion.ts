import type { Mob } from '../battle'
import type { ClipName, MoveClip, Moves } from './creatureModel'

/* Trạng thái chiến đấu của quái → khung hình cần vẽ. Thuần số, không cấp phát mỗi khung. */

/** cyc: chu kỳ bước; act/u/w: động tác đang làm, tiến độ, độ hoà; wind: tổng thời gian báo đòn của đòn này */
export type Motion = { cyc: number; go: number; act: ClipName | null; u: number; w: number; wind: number; state: Mob['state']; seed: number }
export const motion = (uid: number): Motion => ({ cyc: uid * 0.37, go: 0, act: null, u: 0, w: 0, wind: 0, state: 'idle', seed: (uid * 0.618) % 1 })

/** Lấy đà tới đây (phần của đoạn trước lúc trúng đòn) rồi giữ, tung đòn đúng lúc hết báo */
const HOLD = 0.72
/** Xác nằm lại bao lâu rồi lún xuống đất (giây) */
export const CORPSE = 1.7

export const rowOf = (c: MoveClip, u: number) => c.at + Math.min(1, Math.max(0, u)) * (c.frames - 1)

/**
 * `moved`: quãng đường vừa đi (đã chia theo cỡ); `asleep`: ngủ = nằm như tư thế cuối của clip ngã.
 * Trả về qua `m`; hàng texture lấy bằng `rows`.
 */
export function stepMotion(m: Motion, mob: Pick<Mob, 'state' | 'timer'> & { act: string; asleep: boolean }, clips: Moves['clips'], moved: number, dt: number) {
  const fade = (to: number, rate: number) => (m.w += (to - m.w) * Math.min(1, dt * rate))
  // đi nhanh quá thì chân vẫn không quay tít
  m.cyc += Math.min(dt * 2.6, moved / (clips.walk.stride || 1))
  m.go += ((moved > 0.05 * dt ? 1 : 0) - m.go) * Math.min(1, dt * 10)
  const prev = m.state
  m.state = mob.state
  if (mob.state === 'dead') {
    if (prev !== 'dead') m.u = 0
    m.act = 'death'
    m.u = Math.min(1, m.u + dt / clips.death.time)
    fade(1, 18)
    return
  }
  if (mob.asleep) {
    m.act = 'death'
    m.u = 1
    m.w = 1
    return
  }
  if (m.act === 'death') {
    // vừa hồi sinh / vừa thức dậy
    m.w = prev === 'dead' ? 0 : m.w
    if (fade(0, 6) < 0.02) m.act = null
    if (mob.state !== 'windup') return
  }
  if ((mob.act === 'cast' || mob.act === 'horn') && clips.cast) {
    if (m.act !== 'cast') m.u = 0
    m.act = 'cast'
    m.u = (m.u + dt / clips.cast.time) % 1
    fade(1, 9)
    return
  }
  const hold = (clips.attack.strike ?? 0.5) * HOLD
  if (mob.state === 'windup') {
    if (prev !== 'windup' || m.act !== 'attack') {
      m.act = 'attack'
      m.wind = Math.max(0.15, mob.timer)
      m.u = 0
    }
    const p = Math.min(1, Math.max(0, 1 - mob.timer / m.wind))
    m.u = Math.max(m.u, hold * (1 - (1 - p) * (1 - p)))
    fade(1, 12)
    return
  }
  if (m.act === 'attack' && m.u < 1) {
    // hết báo: vung nốt đòn thật nhanh rồi thu về
    m.u = Math.min(1, m.u + (dt / clips.attack.time) * (m.u < (clips.attack.strike ?? 0.5) ? 2.4 : 1.1))
    fade(m.u > 0.8 ? 0 : 1, m.u > 0.8 ? 9 : 14)
    return
  }
  if (fade(0, 9) < 0.02) m.act = null
}

/** Ghi (hàng đứng yên, hàng đi, hàng động tác, sáng) + độ hoà vào mảng thuộc tính của con thứ `i` */
export function writeRows(m: Motion, clips: Moves['clips'], time: number, glow: number, rows: Float32Array, mix: Float32Array, i: number) {
  rows[i * 4] = rowOf(clips.idle, (time / clips.idle.time + m.seed) % 1)
  rows[i * 4 + 1] = rowOf(clips.walk, m.cyc % 1)
  rows[i * 4 + 2] = m.act ? rowOf(clips[m.act] ?? clips.attack, m.u) : 0
  rows[i * 4 + 3] = glow
  mix[i * 2] = m.go
  mix[i * 2 + 1] = m.act ? m.w : 0
}
