import type { Rng } from '../../core/rng'
import { rollEliteAffixes, type AffixId } from '../../data/dungeons/affixes'
import { HARD, phasesOf, roleStats, statsAt } from '../../data/dungeons/rules'
import type { Difficulty, DungeonDef, Role } from '../../data/dungeons/types'
import { rosterOf } from '../../data/dungeons'
import { ELITE } from '../../data/monsters'
import type { MobKind } from '../../systems/dungeons/loot'
import { addNum, battle, killMob, spawnMob, type Mob } from '../battle'
import { player } from '../playerState'

/*
 * "Bộ não" của quái hầm ngục: số liệu theo cấp tầng, đặc tính tinh anh, trạng thái đòn đang ra.
 * Phần nhận sát thương (khiên, điểm yếu, sơ hở, đổi pha) nằm ở đây; cách di chuyển và ra đòn ở roleAI / bossAI.
 */

export type Brain = {
  role: Role
  kind: MobKind
  room: number
  xp: number
  mat: string
  bossMat?: string
  title: string
  affixes: AffixId[]
  /** đòn đang ra ('' = không) và đồng hồ của nó */
  act: string
  t: number
  dx: number
  dz: number
  hit: boolean
  /** chờ trước khi ra đòn kế */
  cd: number
  /** 0.5 giây giật mình trước khi lao vào */
  alert: number
  /** đường vòng khi kẹt */
  stuck: number
  detour: number
  detourT: number
  shield: number
  shieldAt: number
  split: boolean
  thunderT: number
  trailT: number
  /** nhận thêm 25% sát thương tới lúc này */
  openUntil: number
  immuneUntil: number
  phase: number
  /** dùng riêng cho trùm / kén: đồng hồ phụ, đòn trước, số lần lặp */
  t2: number
  last: string
  repeat: number
  heal: number
  /** còn vỏ cây: giảm 60% sát thương (Lợn Rừng Vỏ Cây) */
  bark: boolean
  /** thân kia của Slime Song Sinh (chung thanh máu) */
  twin: Mob | null
}

/** Nhận thêm khi đánh đúng điểm yếu / khi trùm sơ hở */
export const WEAK_BONUS = 1.2
export const OPEN_BONUS = 1.25
const PHASE_IMMUNE = 1.2

const makeBrain = (o: Pick<Brain, 'role' | 'kind' | 'room' | 'xp' | 'mat' | 'title'> & Partial<Brain>): Brain => ({
  affixes: [], act: '', t: 0, dx: 0, dz: 1, hit: false, cd: 0.6 + battle.rand() * 1.2, alert: -1, stuck: 0, detour: 0, detourT: 0, shield: 0, shieldAt: 0,
  split: false, thunderT: 4, trailT: 0, openUntil: 0, immuneUntil: 0, phase: 1, t2: 0, last: '', repeat: 0, heal: 0, bark: false, twin: null, ...o,
})

export type SpawnOpts = { level: number; room: number; difficulty: Difficulty; elite?: number; rand?: Rng; minion?: boolean }

/** Sinh quái thường / tinh anh theo cấp tầng */
export function spawnRoster(id: string, x: number, z: number, o: SpawnOpts): Mob {
  const m = rosterOf(id)!
  const s = roleStats(m.role, o.level)
  const hard = o.difficulty === 'hard'
  const e = !!o.elite
  const affixes = o.elite ? rollEliteAffixes(o.rand ?? battle.rand, o.elite) : []
  const hp = Math.round(s.hp * (e ? ELITE.hp : 1) * (hard ? HARD.hp : 1))
  const mob = spawnMob(id, x, z, {
    elite: e, minion: o.minion, level: o.level,
    stats: { hp, atk: Math.round(s.atk * (e ? ELITE.atk : 1) * (hard ? HARD.atk : 1)), def: Math.round(s.def * (affixes.includes('stone') ? 1.4 : 1)) },
    brain: makeBrain({ role: m.role, kind: e ? 'elite' : 'normal', room: o.room, xp: s.xp * (e ? ELITE.xp : 1), mat: m.mat.id, title: m.name, affixes }),
  })
  if (affixes.includes('ward')) mob.brain!.shield = Math.round(hp * 0.2)
  return mob
}

/** Sinh trùm: Song Sinh là hai thân chung thanh máu */
export function spawnBoss(d: DungeonDef, which: 'mid' | 'final', x: number, z: number, room: number, difficulty: Difficulty): Mob[] {
  const b = which === 'mid' ? d.midBoss : d.finalBoss
  const hard = difficulty === 'hard'
  const stats = { hp: Math.round(b.hp * (hard ? HARD.hp : 1)), atk: Math.round(b.atk * (hard ? HARD.atk : 1)), def: b.def }
  const brain = () => makeBrain({ role: 'brute', kind: which, room, xp: b.xp, mat: d.roster[0].mat.id, bossMat: b.mat?.id, title: b.name, cd: 1.2, bark: b.id === 'bark-boar' })
  if (b.id === 'twin-slime') {
    const red = spawnMob('twin-red', x - 4, z, { level: b.level, stats, brain: brain() })
    const blue = spawnMob('twin-blue', x + 4, z, { level: b.level, stats, brain: brain() })
    red.brain!.twin = blue
    blue.brain!.twin = red
    return [red, blue]
  }
  return [spawnMob(b.id, x, z, { level: b.level, stats, brain: brain() })]
}

/** Kén nhầy: đứng yên, phá được; cứ 12 giây nở một Slime con */
export function spawnCocoon(x: number, z: number, room: number, level: number, difficulty: Difficulty): Mob {
  const hp = Math.round(statsAt(level).hp * 1.4 * (difficulty === 'hard' ? HARD.hp : 1))
  return spawnMob('cocoon', x, z, { level, stats: { hp, atk: 0, def: 0 }, brain: makeBrain({ role: 'support', kind: 'normal', room, xp: 0, mat: '', title: 'Slime Cocoon', t2: 12 }) })
}

/** Nụ hồi máu của Mộc Tinh: đứng yên, HP bằng 8% HP trùm */
export function spawnBud(boss: Mob, x: number, z: number): Mob {
  const hp = Math.max(1, Math.round(boss.max * 0.08))
  return spawnMob('heal-bud', x, z, { level: boss.level, minion: true, stats: { hp, atk: 0, def: 0 }, brain: makeBrain({ role: 'support', kind: 'normal', room: boss.brain!.room, xp: 0, mat: '', title: 'Healing Bud' }) })
}

/** Vật đứng yên phá được, không phải quái */
export const isProp = (m: Mob) => m.id === 'cocoon' || m.id === 'heal-bud'
export const armed = (m: Mob) => m.state !== 'dead' && !isProp(m)
const SHELL = 0.4
/** Bọ gỗ giơ mai: người chơi đứng phía trước và nó không đang cắn */
const shelled = (m: Mob, b: Brain) => m.id === 'bark-beetle' && !b.act && m.state !== 'recover' && (player.x - m.x) * Math.sin(m.facing) + (player.z - m.z) * Math.cos(m.facing) > 0.35 * Math.hypot(player.x - m.x, player.z - m.z)
/** Gọi khi quái bị đánh trúng điểm yếu (ghi sổ quái) */
export const codexHook = { weak: null as ((id: string) => void) | null }

battle.onHit = (m, amount, type) => {
  const b = m.brain!
  const t = battle.time
  if (b.immuneUntil > t) {
    addNum(m.x, 2.4, m.z, 'Immune', '#cfd6df')
    return 0
  }
  let k = 1
  const known = rosterOf(m.id)
  if (known?.weak === type) {
    k = WEAK_BONUS
    addNum(m.x, 2.3, m.z, 'Weak!', '#ffb347')
    codexHook.weak?.(m.id)
  }
  if (b.openUntil > t) k *= OPEN_BONUS
  if (b.bark || shelled(m, b)) {
    k *= SHELL
    addNum(m.x, 2.5, m.z, b.bark ? 'Bark' : 'Shell', '#c9a06a')
  }
  if (b.act === 'cast') {
    // trúng đòn khi đang niệm: hỏng phép hồi máu
    b.act = ''
    b.cd = 6
    m.state = 'chase'
    addNum(m.x, 2.4, m.z, 'Interrupted!', '#ffe27a')
  }
  // bị đánh thì bỏ mầm, quay sang người chơi
  if (!m.boss) b.last = 'angry'
  let left = Math.max(1, Math.round(amount * k))
  if (b.shield > 0) {
    const used = Math.min(b.shield, left)
    b.shield -= used
    left -= used
    addNum(m.x, 2.2, m.z, b.shield > 0 ? 'Shield' : 'Shield broken', '#8fd0ff')
    if (b.shield <= 0) b.shieldAt = t + 15
    if (left <= 0) return 0
  }
  // trùm cuối: chạm mốc HP thì dừng đúng mốc, đổi pha rồi mới mất máu tiếp
  const gate = b.kind === 'final' ? phasesOf(m.id)[b.phase - 1] : undefined
  if (gate !== undefined && m.hp - left <= m.max * gate) {
    left = Math.max(0, m.hp - Math.ceil(m.max * gate))
    b.phase++
    b.act = ''
    b.immuneUntil = t + PHASE_IMMUNE
    b.t2 = 20
  }
  // Song Sinh: hai thân một thanh máu, thân này trúng thì thân kia mất theo
  if (b.twin && b.twin.state !== 'dead') {
    b.twin.hp = m.hp - left
    b.twin.flash = 0.15
    if (b.twin.hp <= 0) {
      const other = b.twin
      b.twin = null
      other.brain!.twin = null
      // thân kia không cho thưởng lần hai
      other.minion = true
      killMob(other)
    }
  }
  return left
}

/** Tự hồi / mất máu theo giây cho cả cặp Song Sinh */
export function healMob(m: Mob, amount: number) {
  m.hp = Math.min(m.max, m.hp + amount)
  if (m.brain?.twin) m.brain.twin.hp = m.hp
}
