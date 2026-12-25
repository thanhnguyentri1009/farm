import { rng, seedOf, type Rng } from '../core/rng'
import { LEASH, MONSTERS, RESPAWN_SECONDS } from '../data/monsters'
import { resolveCollisions } from '../../shared/engine/colliders'
import { damage, monsterStats, type Drop } from '../systems/combat'
import { player } from './playerState'
import { playerFx } from './playerFx'
import { fireBurst, hitFx } from './skillFx'

/*
 * Trạng thái trận đánh của scene hiện tại (biến module, đổi mỗi bước, không qua React).
 * Quái, đạn, vùng báo đòn, số sát thương, đồ rơi đều nằm trong pool cố định: không cấp phát trong vòng lặp.
 */

export type MobState = 'idle' | 'patrol' | 'chase' | 'windup' | 'recover' | 'return' | 'dead'
export type Mob = {
  uid: number
  id: string
  elite: boolean
  x: number
  z: number
  y: number
  /** vị trí trước bước mô phỏng cuối (để vẽ nội suy) */
  px: number
  pz: number
  homeX: number
  homeZ: number
  tx: number
  tz: number
  facing: number
  hp: number
  max: number
  atk: number
  def: number
  state: MobState
  timer: number
  attackX: number
  attackZ: number
  slowUntil: number
  /** choáng: đứng yên, huỷ đòn đang báo (trùm miễn nhiễm) */
  stunUntil: number
  /** bị khiêu khích: đuổi theo người chơi, không quay về chỗ sinh (trùm miễn nhiễm) */
  tauntUntil: number
  poisonUntil: number
  poisonDps: number
  flash: number
  respawnAt: number
  /** quái phụ (do trùm gọi ra / tách ra): không hồi sinh */
  minion: boolean
  /** quái lang thang (thế giới lớn): đi theo điểm nhà di chuyển; bộ sinh quái lo hồi sinh, không hồi tại chỗ */
  roam: boolean
  boss: { t: number; t2: number; phase: number; stunned: number; flying: number; splits: number; enraged: boolean } | null
  hitBy: number // lần trúng đòn gần nhất (chống trúng nhiều lần một đòn)
}

export type Shot = { alive: boolean; x: number; y: number; z: number; dx: number; dz: number; speed: number; life: number; player: boolean; mult: number; poison: boolean; explode: number; slow: number; atk: number; kind: number }
/** unblockable: đòn không đỡ được (dấu màu khác + biểu tượng khiên vỡ) */
export type Mark = { alive: boolean; x: number; z: number; r: number; t: number; dur: number; line: number; angle: number; hurt: number; unblockable: boolean }
export type Num = { alive: boolean; x: number; y: number; z: number; t: number; text: string; color: string; big: boolean }
export type Pickup = { alive: boolean; id: number; x: number; z: number; drop: Drop; t: number }

const N_SHOTS = 48
const N_MARKS = 16
const N_NUMS = 24
const N_PICKUPS = 40

export const battle = {
  active: false,
  time: 0,
  zone: 1,
  inDungeon: false,
  mobs: [] as Mob[],
  shots: Array.from({ length: N_SHOTS }, (): Shot => ({ alive: false, x: 0, y: 0, z: 0, dx: 0, dz: 0, speed: 0, life: 0, player: false, mult: 1, poison: false, explode: 0, slow: 0, atk: 0, kind: 0 })),
  marks: Array.from({ length: N_MARKS }, (): Mark => ({ alive: false, x: 0, z: 0, r: 0, t: 0, dur: 0, line: 0, angle: 0, hurt: 0, unblockable: false })),
  nums: Array.from({ length: N_NUMS }, (): Num => ({ alive: false, x: 0, y: 0, z: 0, t: 0, text: '', color: '#fff', big: false })),
  pickups: Array.from({ length: N_PICKUPS }, (): Pickup => ({ alive: false, id: 0, x: 0, z: 0, drop: { kind: 'item', item: { id: 'mat-slime-gel', qty: 0 } }, t: 0 })),
  /** đổi khi danh sách quái đổi (sinh / chết): view dựng lại */
  version: 0,
  nextUid: 1,
  shake: 0,
  rand: rng(1) as Rng,
  /** hàm do scene gắn: quái chết, người chơi trúng đòn */
  onKill: null as ((m: Mob) => void) | null,
  onHurt: null as ((amount: number, crit: boolean) => void) | null,
  /** chỉ số người chơi cho tính sát thương (cập nhật khi trạng thái game đổi) */
  pdef: 0,
  pickupTimer: 0,
  fullWarned: -99,
  invulnerable: () => false,
  /** đỡ đòn (gắn ở guard.ts): hệ số sát thương còn lại, 1 = không đỡ, 0 = phản đòn chặn hết */
  block: (_fromX: number, _fromZ: number, _hit: PlayerHit): number => 1,
}

/** Đòn đánh vào người chơi: `melee` = quái đánh cận chiến (phản đòn được), `unblockable` = không đỡ được */
export type PlayerHit = { melee?: Mob; unblockable?: boolean }

export function resetBattle(zone: number, inDungeon: boolean, seed: number) {
  battle.active = true
  battle.time = 0
  battle.zone = zone
  battle.inDungeon = inDungeon
  battle.mobs = []
  for (const p of [...battle.shots, ...battle.marks, ...battle.nums, ...battle.pickups]) p.alive = false
  battle.version++
  battle.rand = rng(seed)
  battle.shake = 0
}

export function spawnMob(id: string, x: number, z: number, opts: { elite?: boolean; minion?: boolean; roam?: boolean } = {}): Mob {
  const st = monsterStats(id, opts.elite)
  const m = MONSTERS[id]
  const mob: Mob = {
    uid: battle.nextUid++, id, elite: !!opts.elite, x, z, y: 0, px: x, pz: z, homeX: x, homeZ: z, tx: x, tz: z, facing: battle.rand() * 6.28,
    hp: st.hp, max: st.hp, atk: st.atk, def: st.def, state: 'idle', timer: battle.rand() * 2, attackX: 0, attackZ: 0,
    slowUntil: 0, stunUntil: 0, tauntUntil: 0, poisonUntil: 0, poisonDps: 0, flash: 0, respawnAt: 0, minion: !!opts.minion, roam: !!opts.roam,
    boss: m.boss ? { t: 4, t2: 10, phase: 0, stunned: 0, flying: 0, splits: 0, enraged: false } : null, hitBy: -1,
  }
  battle.mobs.push(mob)
  battle.version++
  return mob
}

/** Gỡ quái khỏi trận (bộ sinh quái của thế giới lớn gỡ trại / quái ở xa người chơi) */
export function removeMobs(drop: (m: Mob) => boolean) {
  const keep = battle.mobs.filter((m) => !drop(m))
  if (keep.length === battle.mobs.length) return
  battle.mobs = keep
  battle.version++
}

// ─── Pool helpers ───

export function addNum(x: number, y: number, z: number, text: string, color: string, big = false) {
  const n = battle.nums.find((p) => !p.alive) ?? battle.nums[0]
  n.alive = true
  n.x = x + (battle.rand() - 0.5) * 0.4
  n.y = y
  n.z = z
  n.t = 0
  n.text = text
  n.color = color
  n.big = big
}

export function addMark(x: number, z: number, r: number, dur: number, line = 0, angle = 0, hurt = 0, unblockable = false) {
  const k = battle.marks.find((p) => !p.alive)
  if (!k) return
  k.alive = true
  k.x = x
  k.z = z
  k.r = r
  k.t = 0
  k.dur = dur
  k.line = line
  k.angle = angle
  k.hurt = hurt
  k.unblockable = unblockable
}

export function addShot(x: number, z: number, dirX: number, dirZ: number, speed: number, range: number, fromPlayer: boolean, o: { mult?: number; poison?: boolean; explode?: number; slow?: number; atk?: number; kind?: number; y?: number } = {}) {
  const s = battle.shots.find((p) => !p.alive)
  if (!s) return
  const l = Math.hypot(dirX, dirZ) || 1
  s.alive = true
  s.x = x
  s.z = z
  s.y = o.y ?? 1.1
  s.dx = dirX / l
  s.dz = dirZ / l
  s.speed = speed
  s.life = range / speed
  s.player = fromPlayer
  s.mult = o.mult ?? 1
  s.poison = !!o.poison
  s.explode = o.explode ?? 0
  s.slow = o.slow ?? 0
  s.atk = o.atk ?? 0
  s.kind = o.kind ?? 0
}

let pickupId = 1
export function addPickup(x: number, z: number, drop: Drop) {
  const p = battle.pickups.find((q) => !q.alive)
  if (!p) return
  p.alive = true
  p.id = pickupId++
  p.x = x + (battle.rand() - 0.5) * 1.2
  p.z = z + (battle.rand() - 0.5) * 1.2
  p.drop = drop
  p.t = 0
}

// ─── Sát thương lên quái ───

export function hitMob(m: Mob, atk: number, mult: number, crit: number, extra: { poison?: boolean; slow?: number; stun?: number } = {}) {
  if (m.state === 'dead') return
  const armored = m.id === 'golem' && m.boss && m.boss.stunned <= 0 ? 0.25 : m.boss && m.boss.stunned > 0 ? 2 : 1
  const flying = m.boss && m.boss.flying > 0 ? 0.3 : 1
  const r = damage(atk, mult * armored * flying, m.def, battle.rand, crit)
  m.hp -= r.amount
  m.flash = 0.15
  hitFx(m.x, m.z, MONSTERS[m.id].size, r.crit, !!extra.poison)
  if (extra.poison) {
    m.poisonUntil = battle.time + 5
    m.poisonDps = Math.max(1, Math.round(atk * 0.06))
  }
  // trùm chỉ chịu nửa thời gian làm chậm, miễn nhiễm choáng (new-classes.md mục 5)
  if (extra.slow) m.slowUntil = battle.time + (m.boss ? extra.slow / 2 : extra.slow)
  if (extra.stun && !m.boss) {
    m.stunUntil = Math.max(m.stunUntil, battle.time + extra.stun)
    addNum(m.x, 2 * MONSTERS[m.id].size, m.z, 'Stunned', '#ffe27a')
  }
  addNum(m.x, 1.6 * MONSTERS[m.id].size, m.z, String(r.amount), r.crit ? '#ffd34d' : '#ffffff', r.crit)
  if (m.state === 'idle' || m.state === 'patrol' || m.state === 'return') {
    m.state = 'chase'
    m.timer = 0
  }
  if (m.hp <= 0) killMob(m)
}

export function killMob(m: Mob) {
  m.hp = 0
  m.state = 'dead'
  m.respawnAt = battle.time + RESPAWN_SECONDS
  battle.version++
  battle.onKill?.(m)
}

/** Quái gây sát thương lên người chơi (đã tính né, đỡ phía trước, phản đòn) */
export function hurtPlayer(atk: number, mult: number, fromX: number, fromZ: number, hit: PlayerHit = {}) {
  if (battle.invulnerable()) {
    addNum(player.x, 2, player.z, 'Dodge', '#9fd3ff')
    return
  }
  const blocked = battle.block(fromX, fromZ, hit)
  if (blocked <= 0) return
  const r = damage(atk, mult * blocked, battle.pdef, battle.rand, 0)
  addNum(player.x, 2, player.z, String(r.amount), blocked < 1 ? '#c9d6e8' : '#ff6b5b', false)
  battle.shake = blocked < 1 ? 0.1 : 0.25
  // đỡ được thì không giật người (giữ tư thế giơ khiên)
  if (blocked >= 1) playerFx.hit++
  battle.onHurt?.(r.amount, false)
}

// ─── Đạn ───

/** Cầu lửa nổ tại chỗ */
function burstShot(s: Shot, atk: number, crit: number) {
  fireBurst(s.x, s.z, s.explode)
  battle.shake = Math.max(battle.shake, 0.18)
  explode(s.x, s.z, s.explode, atk, s.mult, crit)
}

export function stepShots(dt: number, playerAtk: number, crit: number) {
  for (const s of battle.shots) {
    if (!s.alive) continue
    s.x += s.dx * s.speed * dt
    s.z += s.dz * s.speed * dt
    s.life -= dt
    if (s.life <= 0) {
      if (s.player && s.explode) burstShot(s, playerAtk, crit)
      s.alive = false
      continue
    }
    const block = resolveCollisions(s.x, s.z, 0.05, 0)
    if (Math.abs(block.x - s.x) + Math.abs(block.z - s.z) > 1e-4) {
      if (s.player && s.explode) burstShot(s, playerAtk, crit)
      s.alive = false
      continue
    }
    if (s.player) {
      for (const m of battle.mobs) {
        if (m.state === 'dead') continue
        const r = 0.5 * MONSTERS[m.id].size + 0.2
        if (Math.hypot(m.x - s.x, m.z - s.z) < r) {
          if (s.explode) burstShot(s, playerAtk, crit)
          else hitMob(m, playerAtk, s.mult, crit, { poison: s.poison, slow: s.slow })
          s.alive = false
          break
        }
      }
    } else if (Math.hypot(player.x - s.x, player.z - s.z) < 0.55) {
      hurtPlayer(s.atk, 1, s.x - s.dx, s.z - s.dz)
      s.alive = false
    }
  }
}

export function explode(x: number, z: number, radius: number, atk: number, mult: number, crit: number, slow = 0) {
  for (const m of battle.mobs) if (m.state !== 'dead' && Math.hypot(m.x - x, m.z - z) < radius + 0.4 * MONSTERS[m.id].size) hitMob(m, atk, mult, crit, { slow })
}

// ─── Hồi sinh quái ngoại ô ───

export function stepRespawn(seedBase: number) {
  for (const m of battle.mobs) {
    if (m.state !== 'dead' || m.minion || m.roam || battle.inDungeon || battle.time < m.respawnAt) continue
    // không hồi sinh ngay trước mắt người chơi
    if (Math.hypot(m.homeX - player.x, m.homeZ - player.z) < 18) continue
    const st = monsterStats(m.id, m.elite)
    Object.assign(m, { x: m.homeX, z: m.homeZ, px: m.homeX, pz: m.homeZ, hp: st.hp, max: st.hp, state: 'idle', timer: rng(seedOf(seedBase, m.uid, battle.time))() * 2, slowUntil: 0, stunUntil: 0, tauntUntil: 0, poisonUntil: 0 })
    battle.version++
  }
}

/** Quái gần nhất còn sống trong tầm (để tự nhắm) */
export function nearestMob(x: number, z: number, range: number) {
  let best: Mob | null = null
  let bestD = range
  for (const m of battle.mobs) {
    if (m.state === 'dead') continue
    const d = Math.hypot(m.x - x, m.z - z)
    if (d < bestD) {
      bestD = d
      best = m
    }
  }
  return best
}

export const mobLeash = LEASH

/** Nguyên liệu nhặt được trong lượt hầm ngục hiện tại (mất 30% khi gục) */
export const run: { loot: Record<string, number> | null } = { loot: null }
