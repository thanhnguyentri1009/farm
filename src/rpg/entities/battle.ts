import { rng, seedOf, type Rng } from '../core/rng'
import { POISON } from '../data/skills'
import { LEASH, MONSTERS, RESPAWN_SECONDS } from '../data/monsters'
import { resolveCollisions } from '../../shared/engine/colliders'
import { damage, monsterStats, type Drop } from '../systems/combat'
import { player } from './playerState'
import { playerFx } from './playerFx'
import { fireBurst, hitFx } from './skillFx'
import type { DamageType } from '../data/dungeons/types'
import type { Brain } from './dungeons/brain'

/*
 * Trạng thái trận đánh của scene hiện tại (biến module, đổi mỗi bước, không qua React).
 * Quái, đạn, vùng báo đòn, số sát thương, đồ rơi đều nằm trong pool cố định: không cấp phát trong vòng lặp.
 */

/** search = mất dấu người chơi (ẩn thân), đi tới chỗ nhìn thấy lần cuối */
export type MobState = 'idle' | 'patrol' | 'chase' | 'windup' | 'recover' | 'return' | 'search' | 'dead'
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
  level: number
  /** hệ số to nhỏ riêng của con này (trùm đổi pha) */
  scale: number
  /** quái hầm ngục: AI theo vai trò, đặc tính tinh anh, trùm nhiều pha (entities/dungeons) */
  brain: Brain | null
  hitBy: number // lần trúng đòn gần nhất (chống trúng nhiều lần một đòn)
}

/** poison: độc mỗi giây × ATK, 0 = không độc */
export type Shot = { alive: boolean; x: number; y: number; z: number; dx: number; dz: number; speed: number; life: number; player: boolean; mult: number; poison: number; explode: number; slow: number; atk: number; kind: number; /** để lại vũng axit nơi rơi (sát thương mỗi nhịp) */ puddle: number; type?: DamageType }
/** unblockable: đòn không đỡ được (dấu màu khác + biểu tượng khiên vỡ) */
export type Mark = { alive: boolean; x: number; z: number; r: number; t: number; dur: number; /** 0 = tròn, > 0 = vệt dài, -1 = quạt CONE_ARC */ line: number; angle: number; hurt: number; unblockable: boolean }
export type Num = { alive: boolean; x: number; y: number; z: number; t: number; text: string; color: string; big: boolean }
export type Pickup = { alive: boolean; id: number; x: number; z: number; drop: Drop; t: number }

const N_SHOTS = 48
const N_MARKS = 28
/** Góc của dấu hình quạt (Quét Cành) */
export const CONE_ARC = (160 / 180) * Math.PI
const N_NUMS = 24
const N_PICKUPS = 40

export type StrikeBonus = { mult: number; sureCrit: boolean; back: boolean }
const NO_BONUS: StrikeBonus = { mult: 1, sureCrit: false, back: false }

export const battle = {
  active: false,
  time: 0,
  zone: 1,
  inDungeon: false,
  mobs: [] as Mob[],
  shots: Array.from({ length: N_SHOTS }, (): Shot => ({ alive: false, x: 0, y: 0, z: 0, dx: 0, dz: 0, speed: 0, life: 0, player: false, mult: 1, poison: 0, explode: 0, slow: 0, atk: 0, kind: 0, puddle: 0 })),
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
  /** thưởng cho đòn của người chơi: đâm lén, đòn mở màn từ ẩn thân (gắn ở stealth.ts) */
  strike: (_m: Mob): StrikeBonus => NO_BONUS,
  /** loại sát thương của đòn người chơi hiện tại (theo vũ khí / kỹ năng) để so điểm yếu */
  hitType: 'slash' as DamageType,
  /** quái hầm ngục nhận đòn: khiên, điểm yếu, sơ hở, miễn sát thương khi đổi pha (gắn ở dungeons/brain.ts) */
  onHit: null as ((m: Mob, amount: number, type: DamageType) => number) | null,
  /** hệ số tốc độ của người chơi do môi trường (vũng nhầy, băng giá) */
  pace: 1,
  /** hệ số hồi thể lực (mây bào tử) */
  breath: 1,
  /** hầm ngục tự lo phần thưởng khi hạ quái / khi gục (trả về true = đã xử lý) */
  reward: null as ((m: Mob) => boolean) | null,
  onDown: null as (() => boolean) | null,
  /** đạn chạm vật cản (rào gỗ của tổ goblin mòn dần) */
  onBlock: null as ((x: number, z: number) => void) | null,
  /** vừa nhặt món gì (dòng nhặt gần đây trên HUD) */
  onPick: null as ((id: string, n: number) => void) | null,
  /** việc của scene chạy cùng nhịp mô phỏng (bẫy, khoá cửa, mục tiêu) */
  step: null as ((dt: number) => void) | null,
  /** đòn vừa trúng người chơi là của con nào (màn gục ngã ghi tên và điểm yếu) */
  lastHit: null as Mob | null,
  /** người chơi nhận sát thương: lộ diện (gắn ở stealth.ts) */
  reveal: () => {},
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
  battle.pace = 1
  battle.breath = 1
}

export function spawnMob(id: string, x: number, z: number, opts: { elite?: boolean; minion?: boolean; roam?: boolean; level?: number; stats?: { hp: number; atk: number; def: number }; brain?: Brain } = {}): Mob {
  const st = opts.stats ?? monsterStats(id, opts.elite)
  const m = MONSTERS[id]
  const mob: Mob = {
    uid: battle.nextUid++, id, elite: !!opts.elite, x, z, y: 0, px: x, pz: z, homeX: x, homeZ: z, tx: x, tz: z, facing: battle.rand() * 6.28,
    hp: st.hp, max: st.hp, atk: st.atk, def: st.def, state: 'idle', timer: battle.rand() * 2, attackX: 0, attackZ: 0,
    slowUntil: 0, stunUntil: 0, tauntUntil: 0, poisonUntil: 0, poisonDps: 0, flash: 0, respawnAt: 0, minion: !!opts.minion, roam: !!opts.roam,
    boss: m.boss ? { t: 4, t2: 10, phase: 0, stunned: 0, flying: 0, splits: 0, enraged: false } : null,
    level: opts.level ?? m.level, scale: 1, brain: opts.brain ?? null, hitBy: -1,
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

export function addShot(x: number, z: number, dirX: number, dirZ: number, speed: number, range: number, fromPlayer: boolean, o: { mult?: number; poison?: number; explode?: number; slow?: number; atk?: number; kind?: number; y?: number; puddle?: number; type?: DamageType } = {}) {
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
  s.poison = o.poison ?? 0
  s.explode = o.explode ?? 0
  s.slow = o.slow ?? 0
  s.atk = o.atk ?? 0
  s.kind = o.kind ?? 0
  s.puddle = o.puddle ?? 0
  s.type = o.type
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

export function hitMob(m: Mob, atk: number, mult: number, crit: number, extra: { poison?: number; slow?: number; stun?: number; type?: DamageType } = {}) {
  if (m.state === 'dead') return
  const armored = m.id === 'golem' && m.boss && m.boss.stunned <= 0 ? 0.25 : m.boss && m.boss.stunned > 0 ? 2 : 1
  const flying = m.boss && m.boss.flying > 0 ? 0.3 : 1
  const k = battle.strike(m)
  const r = damage(atk, mult * armored * flying * k.mult, m.def, battle.rand, k.sureCrit ? 100 : crit)
  if (m.brain && battle.onHit) {
    r.amount = battle.onHit(m, r.amount, extra.type ?? battle.hitType)
    if (r.amount <= 0) return
  }
  m.hp -= r.amount
  m.flash = 0.15
  hitFx(m.x, m.z, MONSTERS[m.id].size, r.crit, !!extra.poison)
  if (extra.poison) {
    m.poisonUntil = battle.time + POISON.seconds
    m.poisonDps = Math.max(1, Math.round(atk * extra.poison))
  }
  // trùm chỉ chịu nửa thời gian làm chậm, miễn nhiễm choáng (new-classes.md mục 5)
  if (extra.slow) m.slowUntil = battle.time + (m.boss ? extra.slow / 2 : extra.slow)
  if (extra.stun && !m.boss) {
    m.stunUntil = Math.max(m.stunUntil, battle.time + extra.stun)
    addNum(m.x, 2 * MONSTERS[m.id].size, m.z, 'Stunned', '#ffe27a')
  }
  addNum(m.x, 1.6 * MONSTERS[m.id].size, m.z, k.back ? `🗡️ ${r.amount}` : String(r.amount), r.crit ? '#ffd34d' : '#ffffff', r.crit)
  if (m.state === 'idle' || m.state === 'patrol' || m.state === 'return' || m.state === 'search') {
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
export function hurtPlayer(atk: number, mult: number, fromX: number, fromZ: number, hit: PlayerHit = {}): number {
  if (battle.invulnerable()) {
    addNum(player.x, 2, player.z, 'Dodge', '#9fd3ff')
    return 0
  }
  const blocked = battle.block(fromX, fromZ, hit)
  if (blocked <= 0) return 0
  battle.lastHit = hit.melee ?? null
  const r = damage(atk, mult * blocked, battle.pdef, battle.rand, 0)
  addNum(player.x, 2, player.z, String(r.amount), blocked < 1 ? '#c9d6e8' : '#ff6b5b', false)
  battle.shake = blocked < 1 ? 0.1 : 0.25
  // đỡ được thì không giật người (giữ tư thế giơ khiên)
  if (blocked >= 1) playerFx.hit++
  battle.reveal()
  battle.onHurt?.(r.amount, false)
  return r.amount
}

// ─── Đạn ───

/** Cầu lửa nổ tại chỗ */
function burstShot(s: Shot, atk: number, crit: number) {
  fireBurst(s.x, s.z, s.explode)
  battle.shake = Math.max(battle.shake, 0.18)
  explode(s.x, s.z, s.explode, atk, s.mult, crit, 0, s.type)
}

/** Giọt axit rơi: để lại vũng 1.5 m trong 4 giây */
function splash(s: Shot) {
  if (s.puddle) addMark(s.x, s.z, 1.5, 4, 0, 0, s.puddle, true)
}

export function stepShots(dt: number, playerAtk: number, crit: number) {
  for (const s of battle.shots) {
    if (!s.alive) continue
    s.x += s.dx * s.speed * dt
    s.z += s.dz * s.speed * dt
    s.life -= dt
    if (s.life <= 0) {
      if (s.player && s.explode) burstShot(s, playerAtk, crit)
      splash(s)
      s.alive = false
      continue
    }
    const block = resolveCollisions(s.x, s.z, 0.05, 0)
    if (Math.abs(block.x - s.x) + Math.abs(block.z - s.z) > 1e-4) {
      if (s.player && s.explode) burstShot(s, playerAtk, crit)
      if (!s.player) battle.onBlock?.(s.x, s.z)
      splash(s)
      s.alive = false
      continue
    }
    if (s.player) {
      for (const m of battle.mobs) {
        if (m.state === 'dead') continue
        const r = 0.5 * MONSTERS[m.id].size * m.scale + 0.2
        if (Math.hypot(m.x - s.x, m.z - s.z) < r) {
          if (s.explode) burstShot(s, playerAtk, crit)
          else hitMob(m, playerAtk, s.mult, crit, { poison: s.poison, slow: s.slow, type: s.type })
          s.alive = false
          break
        }
      }
    } else if (Math.hypot(player.x - s.x, player.z - s.z) < 0.55) {
      hurtPlayer(s.atk, 1, s.x - s.dx, s.z - s.dz)
      splash(s)
      s.alive = false
    }
  }
}

export function explode(x: number, z: number, radius: number, atk: number, mult: number, crit: number, slow = 0, type?: DamageType) {
  for (const m of battle.mobs) if (m.state !== 'dead' && Math.hypot(m.x - x, m.z - z) < radius + 0.4 * MONSTERS[m.id].size) hitMob(m, atk, mult, crit, { slow, type })
}

// ─── Hồi sinh quái ngoại ô ───

export function stepRespawn(seedBase: number) {
  for (const m of battle.mobs) {
    if (m.state !== 'dead' || m.minion || m.roam || m.brain || battle.inDungeon || battle.time < m.respawnAt) continue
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
