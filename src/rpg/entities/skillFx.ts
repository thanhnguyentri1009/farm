import * as THREE from 'three'
import { IS_MOBILE } from '../../shared/engine/config'
import { sfx } from '../core/audio'
import type { Skill } from '../data/skills'
import { runtime } from '../world/runtime'
import { player } from './playerState'

/*
 * Hiệu ứng phép thuật của kỹ năng: công thức phát hạt cho từng chiêu + bước mô phỏng. Phần vẽ ở SkillFxView.tsx.
 * Mọi hạt nằm trong pool cố định theo hình dạng (mỗi hình = 1 InstancedMesh); đầy thì ghi đè hạt cũ nhất.
 * Chỉ là hình ảnh, không ảnh hưởng sát thương, nên dùng Math.random được.
 */

export type FxKind = 'spark' | 'ring' | 'rune' | 'slash' | 'bolt' | 'spike'
export type Fx = {
  /** tuổi; âm = đang chờ, >= dur = đã tắt */
  t: number; dur: number
  x: number; y: number; z: number
  vx: number; vy: number; vz: number
  grav: number
  s0: number; s1: number
  /** chiều cao riêng (bolt, spike); âm = lộn ngược */
  h: number
  rot: number; spin: number; tilt: number
  r: number; g: number; b: number
}

/** Điện thoại: ít hạt hơn */
const Q = IS_MOBILE ? 0.5 : 1
export const FX_SIZE: Record<FxKind, number> = { spark: Math.round(420 * Q), ring: 16, rune: 6, slash: 12, bolt: 24, spike: 48 }
export const FX_KINDS = Object.keys(FX_SIZE) as FxKind[]

const blank = (): Fx => ({ t: 1, dur: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grav: 0, s0: 1, s1: 1, h: 1, rot: 0, spin: 0, tilt: 0, r: 1, g: 1, b: 1 })
const pool = (k: FxKind) => Array.from({ length: FX_SIZE[k] }, blank)
export const fxPools: Record<FxKind, Fx[]> = { spark: pool('spark'), ring: pool('ring'), rune: pool('rune'), slash: pool('slash'), bolt: pool('bolt'), spike: pool('spike') }
const cursor: Record<FxKind, number> = { spark: 0, ring: 0, rune: 0, slash: 0, bolt: 0, spike: 0 }

const C = {
  fire: new THREE.Color('#ff5a14'), ember: new THREE.Color('#ffb02e'), ice: new THREE.Color('#58c8ff'), snow: new THREE.Color('#d6f4ff'),
  volt: new THREE.Color('#8f7bff'), white: new THREE.Color('#ffffff'), leaf: new THREE.Color('#57ff7a'), venom: new THREE.Color('#9dff2e'),
  gold: new THREE.Color('#ffc53d'), wind: new THREE.Color('#6ff5e0'), moon: new THREE.Color('#a98bff'), arcane: new THREE.Color('#4f8dff'),
  steel: new THREE.Color('#cfe0f2'), rage: new THREE.Color('#ff4a3a'), earth: new THREE.Color('#9a7448'), dust: new THREE.Color('#d8c3a0'),
  shade: new THREE.Color('#9a4dff'), blood: new THREE.Color('#ff3f7a'),
}
export const FX_COLORS = C

export const fxAlive = (f: Fx) => f.t >= 0 && f.t < f.dur

/** Lấy một ô trong pool, đặt giá trị chung; bên gọi chỉnh thêm trường riêng */
function put(kind: FxKind, x: number, y: number, z: number, dur: number, s0: number, s1: number, c: THREE.Color, delay = 0): Fx {
  const list = fxPools[kind]
  const f = list[cursor[kind]]
  cursor[kind] = (cursor[kind] + 1) % list.length
  f.t = -delay
  f.dur = dur
  f.x = x
  f.y = y
  f.z = z
  f.vx = f.vy = f.vz = f.grav = f.rot = f.spin = f.tilt = 0
  f.h = 1
  f.s0 = s0
  f.s1 = s1
  f.r = c.r
  f.g = c.g
  f.b = c.b
  return f
}

/** Hạt sáng bay theo vận tốc (dùng cả cho vệt đạn, gọi mỗi nhịp nên không nhận object) */
export function spark(x: number, y: number, z: number, vx: number, vy: number, vz: number, grav: number, dur: number, size: number, c: THREE.Color, delay = 0) {
  const f = put('spark', x, y, z, dur, size, size * 0.2, c, delay)
  f.vx = vx
  f.vy = vy
  f.vz = vz
  f.grav = grav
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a)
const groundY = () => runtime.current.floorAt(player.x, player.z, player.y)

/** Chùm hạt nổ tung ra mọi phía */
function burst(x: number, y: number, z: number, n: number, speed: number, size: number, c: THREE.Color, delay = 0, grav = -9) {
  for (let i = 0; i < n * Q; i++) {
    const a = Math.random() * Math.PI * 2
    const v = speed * rnd(0.35, 1)
    spark(x, y, z, Math.sin(a) * v, rnd(0.2, 1) * speed * 0.8, Math.cos(a) * v, grav, rnd(0.35, 0.75), size * rnd(1, 2), c, delay)
  }
}

/** Chớp sáng tại chỗ */
function flash(x: number, y: number, z: number, size: number, c: THREE.Color, delay = 0) {
  put('spark', x, y, z, 0.22, size * 0.5, size, c, delay)
}

function ring(x: number, y: number, z: number, r: number, dur: number, c: THREE.Color, delay = 0) {
  put('ring', x, y + 0.07, z, dur, r * 0.15, r, c, delay)
}

/** Vòng phép cổ tự xoay dưới đất */
function rune(x: number, y: number, z: number, r: number, dur: number, c: THREE.Color) {
  put('rune', x, y + 0.06, z, dur, r * 0.7, r, c).spin = 1.6
}

function slash(x: number, y: number, z: number, size: number, dur: number, rot: number, c: THREE.Color, delay = 0) {
  const f = put('slash', x, y, z, dur, size * 0.75, size, c, delay)
  f.rot = rot
  return f
}

/** Hạt bay vòng quanh rồi dâng lên (gió, hồi máu) */
function swirl(x: number, y: number, z: number, r: number, n: number, c: THREE.Color) {
  for (let i = 0; i < n * Q; i++) {
    const u = i / (n * Q)
    const a = u * Math.PI * 6
    spark(x + Math.sin(a) * r, y + 0.1 + u * 0.6, z + Math.cos(a) * r, Math.cos(a) * 1.6, rnd(1.6, 2.8), -Math.sin(a) * 1.6, 0, 0.8, 0.3, c, u * 0.35)
  }
}

/** Cầu lửa nổ: BÙM */
export function fireBurst(x: number, z: number, r: number) {
  const y = groundY()
  flash(x, y + 0.9, z, r * 2.6, C.ember)
  flash(x, y + 0.9, z, r * 1.6, C.white)
  ring(x, y, z, r * 1.25, 0.45, C.fire)
  burst(x, y + 0.6, z, 34, 6.5, 0.6, C.fire)
  burst(x, y + 0.6, z, 18, 8, 0.32, C.ember)
  sfx('boom')
}

/** Tia lửa khi quái trúng đòn */
export function hitFx(x: number, z: number, size: number, crit: boolean, poison: boolean) {
  const y = groundY() + 0.7 * size
  const c = poison ? C.venom : C.gold
  flash(x, y, z, crit ? 1.8 : 1, c)
  burst(x, y, z, crit ? 12 : 6, 4, 0.22, c)
}

/** Khói tím bùng ở một chỗ (rời đi / hiện ra khi Bước Bóng, Ẩn Thân) */
export function blinkFx(x: number, z: number) {
  const y = groundY()
  flash(x, y + 0.9, z, 2, C.shade)
  burst(x, y + 0.5, z, 16, 3, 0.4, C.shade, 0, 1)
}

/** Vệt khói thấp dọc đường lướt */
export function glideFx(x: number, z: number, dx: number, dz: number) {
  const y = groundY()
  for (let i = 0; i < 10 * Q; i++) {
    const d = (i / (10 * Q)) * 3
    spark(x + dx * d + rnd(-0.2, 0.2), y + rnd(0.1, 0.6), z + dz * d + rnd(-0.2, 0.2), -dx, rnd(0.2, 0.7), -dz, 0, 0.35, 0.3, C.shade, d / 10)
  }
}

/** Một nhát trong chuỗi Death Blossom: lưỡi chém đổi góc liên tục như cánh hoa */
export function flurryFx(x: number, z: number, facing: number, r: number, i: number) {
  const y = groundY() + 0.5 + (i % 3) * 0.3
  const a = facing + i * 2.4
  const f = slash(x, y, z, r, 0.25, a, i % 2 ? C.white : C.blood)
  f.spin = 9
  f.tilt = ((i % 3) - 1) * 0.3
  burst(x + Math.sin(a) * r * 0.6, y, z + Math.cos(a) * r * 0.6, 5, 3, 0.25, C.blood, 0, -3)
}

/** Hiệu ứng lúc tung chiêu, theo hướng `facing` của người chơi */
export function castFx(sk: Skill, x: number, z: number, facing: number) {
  const y = groundY()
  const e = sk.effect
  const dx = Math.sin(facing)
  const dz = Math.cos(facing)
  const ahead = e.type === 'zone' ? e.ahead : 0
  const cx = x + dx * ahead
  const cz = z + dz * ahead
  const r = 'radius' in e ? e.radius : 1
  switch (sk.id) {
    case 'whirl':
      // bốn lưỡi kiếm khí quét tròn
      for (let i = 0; i < 4; i++) slash(x, y + 0.55 + i * 0.18, z, r, 0.5, facing + (i * Math.PI) / 2, i % 2 ? C.white : C.wind, i * 0.05).spin = 15
      ring(x, y, z, r * 1.1, 0.5, C.wind)
      burst(x, y + 0.3, z, 20, 5, 0.3, C.wind)
      break
    case 'lunge': {
      for (let i = 0; i < 30 * Q; i++) {
        const d = (i / (30 * Q)) * 5
        spark(x + dx * d + rnd(-0.25, 0.25), y + rnd(0.3, 1.3), z + dz * d + rnd(-0.25, 0.25), -dx * 2, rnd(0, 1), -dz * 2, 0, 0.45, 0.45, i % 3 ? C.gold : C.white, d / 16)
      }
      const f = slash(x + dx, y + 0.8, z + dz, 1.8, 0.3, facing, C.gold)
      f.vx = dx * 12
      f.vz = dz * 12
      sfx('zap')
      break
    }
    case 'guard':
      rune(x, y, z, 1.7, 0.9, C.gold)
      ring(x, y, z, 2.2, 0.5, C.gold)
      flash(x, y + 1, z, 3, C.gold)
      swirl(x, y, z, 0.9, 24, C.gold)
      break
    case 'moon': {
      // kiếm khí trăng khuyết khổng lồ bay tới
      for (let i = 0; i < 3; i++) {
        const f = slash(x + dx * 0.6, y + 0.5 + i * 0.35, z + dz * 0.6, r * (1.05 - i * 0.12), 0.5, facing, i === 1 ? C.white : C.moon, i * 0.03)
        f.vx = dx * 9
        f.vz = dz * 9
        f.tilt = (i - 1) * 0.35
      }
      ring(cx, y, cz, r, 0.55, C.moon, 0.12)
      flash(cx, y + 0.8, cz, r * 1.7, C.moon, 0.12)
      burst(cx, y + 0.4, cz, 34, 7, 0.42, C.moon, 0.12)
      sfx('boom')
      break
    }
    case 'multi':
      flash(x + dx * 0.6, y + 1.1, z + dz * 0.6, 1.6, C.leaf)
      ring(x, y, z, 1.3, 0.35, C.leaf)
      burst(x + dx * 0.6, y + 1.1, z + dz * 0.6, 14, 3.5, 0.28, C.leaf, 0, -2)
      sfx('pew')
      break
    case 'venom':
      flash(x + dx * 0.6, y + 1.1, z + dz * 0.6, 1.8, C.venom)
      burst(x + dx * 0.6, y + 1, z + dz * 0.6, 12, 2.5, 0.35, C.venom, 0, 1)
      sfx('pew')
      break
    case 'wind':
      rune(x, y, z, 1.5, 0.8, C.wind)
      ring(x, y, z, 2.4, 0.5, C.wind)
      swirl(x, y, z, 0.8, 36, C.wind)
      break
    case 'rain':
      rune(cx, y, cz, r * 1.1, 1.2, C.leaf)
      for (let i = 0; i < 30 * Q; i++) {
        const a = Math.random() * Math.PI * 2
        const d = Math.sqrt(Math.random()) * r
        const px = cx + Math.sin(a) * d
        const pz = cz + Math.cos(a) * d
        const delay = rnd(0, 0.55)
        // mũi tên ánh sáng rơi 7 m trong 0.25 giây rồi toé ở mặt đất
        const f = put('spike', px, y + 7.6, pz, 0.25, 0.09, 0.09, C.leaf, delay)
        f.vy = -28
        f.h = -1.3
        flash(px, y + 0.3, pz, 1, C.leaf, delay + 0.24)
        burst(px, y + 0.15, pz, 2, 3, 0.2, C.gold, delay + 0.24)
      }
      sfx('pew')
      sfx('boom')
      break
    case 'fireball':
      rune(x, y, z, 1.3, 0.6, C.fire)
      flash(x + dx * 0.7, y + 1.1, z + dz * 0.7, 2, C.ember)
      burst(x + dx * 0.7, y + 1.1, z + dz * 0.7, 10, 3, 0.3, C.fire)
      sfx('pew')
      break
    case 'frost': {
      rune(x, y, z, r, 1.3, C.ice)
      ring(x, y, z, r * 1.1, 0.5, C.snow)
      // gai băng mọc lan từ trong ra ngoài
      const n = Math.round(36 * Q)
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n
        const a = i * 2.4
        const d = 0.8 + u * (r - 0.8)
        const w = rnd(0.14, 0.26)
        const f = put('spike', x + Math.sin(a) * d, y, z + Math.cos(a) * d, 1.1, w, w, i % 3 ? C.ice : C.snow, u * 0.22)
        f.h = rnd(0.7, 1.5)
        f.rot = a
        f.tilt = 0.35
      }
      burst(x, y + 0.5, z, 36, 5, 0.28, C.snow, 0.05, -4)
      sfx('ice')
      break
    }
    case 'mend':
      rune(x, y, z, 1.8, 1.3, C.leaf)
      ring(x, y, z, 2, 0.6, C.leaf)
      swirl(x, y, z, 0.9, 40, C.leaf)
      flash(x, y + 1, z, 2.6, C.leaf)
      break
    case 'storm':
      rune(x, y, z, r, 1.4, C.volt)
      ring(x, y, z, r * 1.1, 0.6, C.volt)
      for (let i = 0; i < 12; i++) {
        const a = i * 2.4
        const d = Math.sqrt((i + 0.6) / 12) * r * 0.95
        const px = x + Math.sin(a) * d
        const pz = z + Math.cos(a) * d
        const delay = i * 0.055
        for (const [w, c] of [[1.5, C.volt], [0.5, C.white]] as const) {
          const f = put('bolt', px, y, pz, 0.28, w, w, c, delay)
          f.h = 9
          f.rot = i
        }
        flash(px, y + 0.4, pz, 2.4, C.volt, delay)
        burst(px, y + 0.2, pz, 6, 5, 0.26, C.snow, delay)
      }
      sfx('zap')
      sfx('boom')
      break
    // ─── Hộ vệ ───
    case 'bash': {
      // bụi tung dọc đường lao + tia thép lóe ở mặt khiên
      for (let i = 0; i < 18 * Q; i++) {
        const d = (i / (18 * Q)) * 4
        spark(x + dx * d + rnd(-0.3, 0.3), y + 0.1, z + dz * d + rnd(-0.3, 0.3), rnd(-1, 1), rnd(0.5, 1.6), rnd(-1, 1), -3, 0.5, 0.35, C.dust, d / 14)
      }
      flash(x + dx * 4.2, y + 1, z + dz * 4.2, 2.2, C.steel, 0.25)
      burst(x + dx * 4.2, y + 1, z + dz * 4.2, 14, 4, 0.22, C.steel, 0.25)
      sfx('swing')
      break
    }
    case 'taunt':
      // tiếng hô: vòng đỏ lan ra tới hết tầm
      for (let i = 0; i < 3; i++) ring(x, y + 0.05, z, r * (0.45 + i * 0.3), 0.45, C.rage, i * 0.1)
      flash(x, y + 1.6, z, 2.2, C.rage)
      burst(x, y + 1.6, z, 16, 3, 0.25, C.rage, 0, -2)
      sfx('crit')
      break
    case 'bulwark':
      rune(x, y, z, 1.6, 1, C.steel)
      ring(x, y, z, 1.9, 0.6, C.white)
      swirl(x, y, z, 1, 32, C.steel)
      flash(x, y + 1, z, 3, C.white)
      sfx('magic')
      break
    case 'quake': {
      // đá trồi lên thành vòng lan ra, bụi đất toé
      ring(x, y, z, r, 0.7, C.earth)
      const n = Math.round(40 * Q)
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n
        const a = i * 2.4
        const d = 0.9 + u * (r - 0.9)
        const w = rnd(0.25, 0.45)
        const f = put('spike', x + Math.sin(a) * d, y, z + Math.cos(a) * d, 0.9, w, w, i % 3 ? C.earth : C.dust, u * 0.3)
        f.h = rnd(0.5, 1.1)
        f.rot = a
        f.tilt = 0.2
      }
      burst(x, y + 0.3, z, 40, 6, 0.32, C.dust, 0.05, -6)
      sfx('boom')
      break
    }
    // ─── Sát thủ ───
    case 'shadowstep':
      // hiện ra sau lưng mục tiêu, chém ngay
      blinkFx(x, z)
      slash(x + dx * 0.8, y + 0.9, z + dz * 0.8, 1.6, 0.3, facing, C.blood, 0.04)
      sfx('zap')
      break
    case 'knives':
      flash(x + dx * 0.6, y + 1.1, z + dz * 0.6, 1.4, C.venom)
      burst(x + dx * 0.6, y + 1, z + dz * 0.6, 12, 3, 0.25, C.venom, 0, -1)
      sfx('pew')
      break
    case 'vanish':
      blinkFx(x, z)
      ring(x, y, z, 1.8, 0.5, C.shade)
      swirl(x, y, z, 0.7, 28, C.shade)
      sfx('magic')
      break
    case 'blossom':
      // cánh hoa đỏ bung ra; từng nhát chém vẽ ở flurryFx
      rune(x, y, z, r, 0.9, C.blood)
      ring(x, y, z, r * 1.1, 0.5, C.blood)
      burst(x, y + 0.6, z, 24, 5, 0.35, C.blood, 0, -2)
      sfx('crit')
      break
  }
}

export function stepFx(dt: number) {
  for (const k of FX_KINDS)
    for (const f of fxPools[k]) {
      if (f.t >= f.dur) continue
      f.t += dt
      if (f.t < 0) continue
      f.vy += f.grav * dt
      f.x += f.vx * dt
      f.y += f.vy * dt
      f.z += f.vz * dt
      f.rot += f.spin * dt
    }
}

export function clearFx() {
  for (const k of FX_KINDS) for (const f of fxPools[k]) f.t = f.dur
}
