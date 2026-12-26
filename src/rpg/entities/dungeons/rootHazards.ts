import { addColliders } from '../../../shared/engine/colliders'
import { sfx } from '../../core/audio'
import { statsAt } from '../../data/dungeons/rules'
import type { FloorLayout } from '../../systems/dungeons/layout'
import { roomSdf } from '../../systems/dungeons/floorShape'
import { addMark, addNum, battle, hurtPlayer } from '../battle'
import { player } from '../playerState'
import { fireBurst } from '../skillFx'
import { hurtPct } from './hazards'

/*
 * Bẫy của hầm rễ: rễ quật từ đất, mây bào tử, đuốc, cột rễ phá được, mầm sáng cần bảo vệ (dungeons.md 8.2).
 * Rễ quật và quả rơi dùng chung một bể cố định; trùm cũng gọi `strike` nên hình và luật giống nhau.
 */

const LASH_EVERY = 3.4
const LASH_WARN = 0.9
/** rễ còn nhô khỏi đất bao lâu sau khi quật */
export const LASH_STAY = 0.45
const SPORE_BREATH = 0.75
export const TORCH_SECONDS = 30
const POST_BACK = 25
/** bám đuốc vào mây ở ổ: tản một lúc rồi ổ lại nhả ra */
const NEST_CLEAR = 9

export type Strike = { live: boolean; hit: boolean; x: number; z: number; r: number; t: number; warn: number; fruit: boolean; /** nổ khi rơi xuống (thùng thuốc) */ boom: boolean; atk: number; mult: number }
export type Cloud = { x: number; z: number; r: number; room: number; goneUntil: number; /** mây tạm: tan lúc này */ until: number; nest: boolean }
export type Post = { x: number; z: number; r: number; goneUntil: number; free: (() => void) | null }

export const roots = {
  strikes: Array.from({ length: 16 }, (): Strike => ({ live: false, hit: false, x: 0, z: 0, r: 1, t: 0, warn: 1, fruit: false, boom: false, atk: 0, mult: 1 })),
  clouds: [] as Cloud[],
  posts: [] as Post[],
  lashT: 2,
  /** giây còn lại của cây đuốc đang cầm */
  torch: 0,
  /** mầm sáng: quái chia nhau gặm khi `on` */
  ward: { on: false, x: 0, z: 0, hp: 1, max: 1, flash: 0 },
  /** đang bị dây leo kéo */
  pull: { t: 0, x: 0, z: 0 },
}
const TEMP = 8

export function clearRoots() {
  for (const p of roots.posts) p.free?.()
  roots.posts = []
  roots.clouds = []
}
export function resetRoots(l: FloorLayout) {
  clearRoots()
  for (const s of roots.strikes) s.live = false
  roots.clouds = l.clouds.map((c) => ({ ...c, goneUntil: 0, until: Infinity, nest: l.pois.some((p) => p.kind === 'spore-nest' && p.x === c.x && p.z === c.z) }))
  for (let i = 0; i < TEMP; i++) roots.clouds.push({ x: 0, z: 0, r: 0, room: -1, goneUntil: 0, until: -1, nest: false })
  roots.posts = l.posts.map((p) => ({ ...p, goneUntil: 0, free: null }))
  for (const p of roots.posts) raise(p)
  roots.lashT = 2
  roots.torch = 0
  roots.pull.t = 0
  roots.ward.on = false
}
const raise = (p: Post) => void (p.free = addColliders([{ kind: 'circle', x: p.x, z: p.z, r: p.r }]))

/** Đất nứt `warn` giây rồi rễ trồi lên (hoặc quả rơi xuống). atk = 0: đánh 12% HP tối đa như bẫy môi trường */
export function strike(x: number, z: number, r: number, warn: number, o: { atk?: number; mult?: number; fruit?: boolean; boom?: boolean } = {}) {
  const s = roots.strikes.find((q) => !q.live)
  if (!s) return
  Object.assign(s, { live: true, hit: false, x, z, r, t: 0, warn, fruit: !!o.fruit, boom: !!o.boom, atk: o.atk ?? 0, mult: o.mult ?? 1 })
  addMark(x, z, r, warn, 0, 0, 0, true)
}
/** Mây bào tử tạm (nấm nổ, thân Mộc Tinh) */
export function puff(x: number, z: number, r: number, seconds: number) {
  const c = roots.clouds.find((q) => q.room < 0 && q.until < battle.time)
  if (c) Object.assign(c, { x, z, r, goneUntil: 0, until: battle.time + seconds })
}
export const cloudOn = (c: Cloud) => c.goneUntil <= battle.time && c.until > battle.time

/** Trùm húc trúng cột rễ: cột gãy, 25 giây sau mọc lại */
export function crashPost(x: number, z: number, reach: number) {
  const p = roots.posts.find((q) => q.goneUntil <= battle.time && Math.hypot(q.x - x, q.z - z) < q.r + reach)
  if (!p) return false
  p.free?.()
  p.free = null
  p.goneUntil = battle.time + POST_BACK
  battle.shake = 0.5
  sfx('boom')
  return true
}

/** Vòng tròn người chơi đứng trong? */
const inside = (x: number, z: number, r: number) => (player.x - x) ** 2 + (player.z - z) ** 2 < r * r

export function stepRoots(l: FloorLayout, dt: number) {
  const t = battle.time
  const w = roots.ward
  w.flash = Math.max(0, w.flash - dt)
  if (roots.torch > 0) roots.torch = Math.max(0, roots.torch - dt)

  const p = roots.pull
  if (p.t > 0) {
    p.t -= dt
    player.x += p.x * dt
    player.z += p.z * dt
  }

  // rễ quật dưới chân người chơi trong phòng nguy hiểm
  if (l.lash.length && (roots.lashT -= dt) <= 0) {
    roots.lashT = LASH_EVERY
    if (l.lash.some((i) => roomSdf(l.rooms[i], player.x, player.z) < -1)) {
      strike(player.x, player.z, 1.25, LASH_WARN)
      const a = battle.rand() * 6.28
      strike(player.x + Math.sin(a) * 2.9, player.z + Math.cos(a) * 2.9, 1.25, LASH_WARN + 0.25)
      sfx('mine')
    }
  }
  for (const s of roots.strikes) {
    if (!s.live) continue
    s.t += dt
    if (!s.hit && s.t >= s.warn) {
      s.hit = true
      if (s.boom) fireBurst(s.x, s.z, s.r)
      if (inside(s.x, s.z, s.r + 0.2)) {
        if (s.atk) hurtPlayer(s.atk, s.mult, s.x, s.z, { unblockable: true })
        else hurtPct(0.12)
      }
    }
    if (s.t > s.warn + LASH_STAY) s.live = false
  }

  let breath = 1
  for (const c of roots.clouds) {
    if (!cloudOn(c) || !inside(c.x, c.z, c.r)) continue
    if (roots.torch > 0) {
      c.goneUntil = c.nest ? t + NEST_CLEAR : Infinity
      addNum(c.x, 1.6, c.z, 'Spores burned', '#ffb347')
      sfx('zap')
    } else breath = SPORE_BREATH
  }
  battle.breath = breath

  for (const q of roots.posts)
    if (!q.free && q.goneUntil <= t && !inside(q.x, q.z, q.r + 0.5) && !battle.mobs.some((m) => m.state !== 'dead' && Math.hypot(m.x - q.x, m.z - q.z) < q.r + 1)) raise(q)
}

// ─── mầm sáng ───

export function plantWard(x: number, z: number, level: number) {
  const max = Math.round(statsAt(level).atk * 16)
  Object.assign(roots.ward, { on: true, x, z, hp: max, max, flash: 0 })
}
export function biteWard(atk: number) {
  const w = roots.ward
  w.hp = Math.max(0, w.hp - atk)
  w.flash = 0.2
  addNum(w.x, 1.7, w.z, String(atk), '#ff9a7a')
}
