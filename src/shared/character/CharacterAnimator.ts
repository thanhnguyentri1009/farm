import * as THREE from 'three'
import { CHARACTER_ANIMATIONS, CLIP_SPEED, PRIORITY, type CharState } from './characterAnimations'
import { STYLE_FALLBACK } from './rig/clips'

/*
 * Điều khiển animation của một nhân vật: một AnimationMixer, chuyển clip bằng crossfade.
 * Ưu tiên: death > hit > roll > attack > interact / mine / cheer > run / walk > idle.
 * Clip không lặp chạy xong thì quay về di chuyển / đứng yên (trừ death, giữ khung cuối).
 * Kiểu cầm đồ (`setStyle`) chọn biến thể clip `${clip}_${style}` nếu có (đứng thủ kiếm, chém, kéo cung…).
 * Vừa đánh vừa di chuyển: tách hai lớp — thân trên phát đòn, thân dưới (hông, chân) vẫn chạy clip đi / chạy.
 */

type Locomotion = 'idle' | 'walk' | 'run'
const ONE_SHOT: CharState[] = ['roll', 'attack', 'hit', 'death', 'interact', 'cheer']
/** Động tác chỉ của thân trên: đang di chuyển thì chân vẫn bước */
const UPPER: CharState[] = ['attack', 'hit', 'interact']
/** Xương thuộc thân dưới (cả track dời hông) */
const LOWER = new Set(['root', 'hips', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'toeL', 'toeR'])

type Part = 'upper' | 'lower'
const parts = new WeakMap<THREE.AnimationClip, Record<Part, THREE.AnimationClip>>()
/** Bản clip chỉ giữ track của thân trên / thân dưới (cache theo clip gốc, dùng chung mọi nhân vật; giữ nguyên tên) */
function partOf(clip: THREE.AnimationClip, part: Part): THREE.AnimationClip {
  let p = parts.get(clip)
  if (!p) {
    const lower = (t: THREE.KeyframeTrack) => LOWER.has(t.name.split('.')[0])
    p = {
      upper: new THREE.AnimationClip(clip.name, clip.duration, clip.tracks.filter((t) => !lower(t))),
      lower: new THREE.AnimationClip(clip.name, clip.duration, clip.tracks.filter(lower)),
    }
    parts.set(clip, p)
  }
  return p[part]
}

export class CharacterAnimator {
  readonly mixer: THREE.AnimationMixer
  readonly clips: Map<string, THREE.AnimationClip>
  private raw: THREE.AnimationAction | null = null
  private base: Locomotion = 'idle'
  private speed = 0
  private oneShot: CharState | null = null
  private holding = false
  private dead = false
  private current: CharState | null = null
  private currentAction: THREE.AnimationAction | null = null
  /** lớp chân khi đang đánh mà vẫn di chuyển (null = không tách lớp) */
  private legAction: THREE.AnimationAction | null = null
  private style: string | null = null
  private jitter = 1
  /** cập nhật thưa (NPC xa camera): giây giữa hai lần cập nhật, 0 = mỗi khung */
  interval = 0
  private acc = 0
  /** gọi mỗi lần cập nhật (chớp mắt…) */
  onTick: ((dt: number) => void) | null = null
  /** Dừng clip `name` ở thời điểm `t` (giữ tư thế, ví dụ cung đã kéo căng) cho tới khi bỏ (null) */
  hold: { name: string; t: number } | null = null
  private held: THREE.AnimationAction | null = null

  constructor(root: THREE.Object3D, clips: Map<string, THREE.AnimationClip>, opts: { randomStart?: boolean; timeJitter?: number } = {}) {
    this.mixer = new THREE.AnimationMixer(root)
    this.clips = clips
    if (opts.timeJitter) this.jitter = 1 - opts.timeJitter + Math.random() * opts.timeJitter * 2
    this.mixer.addEventListener('finished', this.onFinished)
    this.resolve()
    // NPC: bắt đầu ở thời điểm ngẫu nhiên để hai người cùng ngoại hình không cử động y hệt
    const idle = this.actionOf('idle')
    if (opts.randomStart && idle) idle.time = Math.random() * idle.getClip().duration
  }

  /** Clip đang phát + thời điểm (để đồng bộ đạo cụ như dây cung) */
  get clipName(): string | null {
    return this.currentAction?.getClip().name ?? null
  }

  get clipTime(): number {
    return this.currentAction?.time ?? 0
  }

  get isDead() {
    return this.dead
  }

  /** Action của một trạng thái theo kiểu cầm đồ hiện tại (mixer tự cache action theo clip) */
  private actionOf(state: CharState, part?: Part): THREE.AnimationAction | null {
    const spec = CHARACTER_ANIMATIONS[state]
    const st = this.style
    const alt = st ? STYLE_FALLBACK[st] : undefined
    const full = (st && this.clips.get(`${spec.clip}_${st}`)) || (alt && this.clips.get(`${spec.clip}_${alt}`)) || this.clips.get(spec.clip)
    if (!full) return null
    const clip = part ? partOf(full, part) : full
    const a = this.mixer.clipAction(clip)
    a.setLoop(spec.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity)
    a.clampWhenFinished = !spec.loop
    return a
  }

  private onFinished = (e: { action: THREE.AnimationAction }) => {
    if (this.dead || !this.oneShot || e.action !== this.currentAction) return
    this.oneShot = null
    this.resolve()
  }

  /** Tốc độ di chuyển thật (m/s): chọn đi / chạy và chỉnh tốc độ phát để chân không trượt */
  setMotion(speed: number, running = speed > (CLIP_SPEED.walk + CLIP_SPEED.run) / 2) {
    this.speed = speed
    const base: Locomotion = speed < 0.15 ? 'idle' : running ? 'run' : 'walk'
    if (base !== this.base) {
      this.base = base
      this.resolve()
    }
  }

  /** Kiểu cầm đồ: 'sword' | 'bow' | 'staff' | 'pick' | null */
  setStyle(style: string | null) {
    if (style === this.style) return
    this.style = style
    this.resolve()
  }

  /** Phát một động tác một lần (đánh, trúng đòn, lăn…). Cùng động tác gọi lại thì phát lại từ đầu (chuỗi đòn) */
  play(state: CharState) {
    if (this.dead) return
    if (state === 'death') {
      this.dead = true
      this.oneShot = 'death'
      this.resolve()
      return
    }
    if (!ONE_SHOT.includes(state)) return
    if (this.oneShot && PRIORITY[this.oneShot] > PRIORITY[state]) return
    const again = this.current === state
    this.oneShot = state
    if (again && this.currentAction) this.currentAction.reset().play()
    this.resolve()
  }

  /** Giữ trạng thái lặp (đào quặng) */
  setHolding(on: boolean) {
    if (on === this.holding) return
    this.holding = on
    this.resolve()
  }

  revive() {
    this.dead = false
    this.oneShot = null
    this.resolve()
  }

  /** Trang thử: phát thẳng một clip theo tên */
  playRaw(name: string | null) {
    this.raw?.fadeOut(0.2)
    this.raw = null
    if (name) {
      const clip = this.clips.get(name)
      if (!clip) return
      this.raw = this.mixer.clipAction(clip).reset().fadeIn(0.2).play()
      this.currentAction?.fadeOut(0.2)
    } else {
      this.current = null
      this.currentAction = null
      this.resolve()
    }
  }

  get state(): CharState {
    return this.current ?? 'idle'
  }

  private desired(): CharState {
    if (this.dead) return 'death'
    if (this.oneShot) return this.oneShot
    if (this.holding) return 'mine'
    return this.base
  }

  private resolve() {
    let next = this.desired()
    // đánh / trúng đòn trong lúc đi, chạy: thân trên phát đòn, chân giữ nhịp bước
    const layered = !this.dead && this.oneShot !== null && UPPER.includes(this.oneShot) && this.base !== 'idle'
    let to = this.actionOf(next, layered ? 'upper' : undefined)
    if (!to) {
      next = 'idle'
      to = this.actionOf('idle')
    }
    const legs = layered ? this.actionOf(this.base, 'lower') : null
    const fade = CHARACTER_ANIMATIONS[next].fade
    // pha bước chân nối tiếp giữa clip đầy đủ và lớp chân (không giật chân khi bắt đầu / kết thúc đòn)
    const stride = this.legAction ?? (this.current === 'walk' || this.current === 'run' ? this.currentAction : null)
    if (legs !== this.legAction) {
      if (legs) {
        legs.reset()
        if (stride && stride.getClip().name === legs.getClip().name) legs.time = stride.time
        legs.enabled = true
        legs.setEffectiveWeight(1)
        legs.play()
        legs.fadeIn(fade)
      }
      this.legAction?.fadeOut(fade)
      this.legAction = legs
    }
    if (!to || to === this.currentAction) {
      this.current = next
      this.applySpeed()
      return
    }
    const from = this.currentAction
    to.reset()
    if (!layered && stride && (next === 'walk' || next === 'run') && stride.getClip().name === to.getClip().name) to.time = stride.time
    to.enabled = true
    to.setEffectiveWeight(1)
    to.play()
    if (from) from.crossFadeTo(to, fade, false)
    this.current = next
    this.currentAction = to
    this.applySpeed()
  }

  /** Tốc độ phát của clip đi / chạy theo tốc độ thật (chân không trượt) */
  private strideScale(s: CharState) {
    if (s === 'walk') return THREE.MathUtils.clamp(this.speed / CLIP_SPEED.walk, 0.7, 1.4)
    if (s === 'run') return THREE.MathUtils.clamp(this.speed / CLIP_SPEED.run, 0.7, 1.4)
    return CHARACTER_ANIMATIONS[s].speed ?? 1
  }

  private applySpeed() {
    const s = this.current
    const a = this.currentAction
    if (s && a) a.timeScale = this.strideScale(s) * this.jitter
    if (this.legAction) this.legAction.timeScale = this.strideScale(this.base) * this.jitter
  }

  /** Gọi đúng một lần mỗi khung hình */
  update(dt: number) {
    if (this.interval > 0) {
      this.acc += dt
      if (this.acc < this.interval) return
      dt = this.acc
      this.acc = 0
    }
    if (this.current === 'walk' || this.current === 'run' || this.legAction) this.applySpeed()
    this.mixer.update(dt)
    const a = this.currentAction
    const h = this.hold
    if (a && h && a.getClip().name === h.name && a.time >= h.t) {
      a.time = h.t
      a.paused = true
      this.held = a
    } else if (this.held && (this.held !== a || !h || this.held.getClip().name !== h.name)) {
      this.held.paused = false
      this.held = null
    }
    this.onTick?.(dt)
  }

  dispose() {
    this.mixer.removeEventListener('finished', this.onFinished)
    // không uncacheRoot: StrictMode gắn lại effect và restart() cần dùng lại các action này
    this.mixer.stopAllAction()
    this.current = null
    this.currentAction = null
    this.legAction = null
  }

  /** Bật lại sau dispose (React StrictMode gỡ rồi gắn lại effect) */
  restart() {
    this.mixer.addEventListener('finished', this.onFinished)
    this.current = null
    this.currentAction = null
    this.legAction = null
    this.resolve()
  }
}
