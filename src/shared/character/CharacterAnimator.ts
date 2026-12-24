import * as THREE from 'three'
import { CHARACTER_ANIMATIONS, CLIP_SPEED, PRIORITY, type CharState } from './characterAnimations'

/*
 * Điều khiển animation của một nhân vật: một AnimationMixer, chuyển clip bằng crossfade.
 * Ưu tiên: death > hit > roll > attack > interact / mine / cheer > run / walk > idle.
 * Clip không lặp chạy xong thì quay về di chuyển / đứng yên (trừ death, giữ khung cuối).
 */

type Locomotion = 'idle' | 'walk' | 'run'
const ONE_SHOT: CharState[] = ['roll', 'attack', 'hit', 'death', 'interact', 'cheer']

export class CharacterAnimator {
  readonly mixer: THREE.AnimationMixer
  readonly clips: Map<string, THREE.AnimationClip>
  private actions = new Map<CharState, THREE.AnimationAction>()
  private raw: THREE.AnimationAction | null = null
  private base: Locomotion = 'idle'
  private speed = 0
  private oneShot: CharState | null = null
  private holding = false
  private dead = false
  private current: CharState | null = null
  private jitter = 1
  /** cập nhật thưa (NPC xa camera): giây giữa hai lần cập nhật, 0 = mỗi khung */
  interval = 0
  private acc = 0

  constructor(root: THREE.Object3D, clips: Map<string, THREE.AnimationClip>, opts: { randomStart?: boolean; timeJitter?: number } = {}) {
    this.mixer = new THREE.AnimationMixer(root)
    this.clips = clips
    if (opts.timeJitter) this.jitter = 1 - opts.timeJitter + Math.random() * opts.timeJitter * 2
    for (const [state, spec] of Object.entries(CHARACTER_ANIMATIONS) as [CharState, (typeof CHARACTER_ANIMATIONS)[CharState]][]) {
      const clip = clips.get(spec.clip)
      if (!clip) continue // thiếu clip: trạng thái này rơi về idle
      const a = this.mixer.clipAction(clip)
      a.setLoop(spec.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity)
      a.clampWhenFinished = !spec.loop
      this.actions.set(state, a)
    }
    this.mixer.addEventListener('finished', this.onFinished)
    this.resolve()
    // NPC: bắt đầu ở thời điểm ngẫu nhiên để hai người cùng model không cử động y hệt
    const idle = this.actions.get('idle')
    if (opts.randomStart && idle) idle.time = Math.random() * idle.getClip().duration
  }

  private onFinished = (e: { action: THREE.AnimationAction }) => {
    if (this.dead || !this.oneShot || e.action !== this.actions.get(this.oneShot)) return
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
    this.oneShot = state
    const a = this.actions.get(state)
    if (a && this.current === state) a.reset().play()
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

  /** Trang thử: phát thẳng một clip gốc theo tên */
  playRaw(name: string | null) {
    this.raw?.fadeOut(0.2)
    this.raw = null
    if (name) {
      const clip = this.clips.get(name)
      if (!clip) return
      this.raw = this.mixer.clipAction(clip).reset().fadeIn(0.2).play()
      this.actions.get(this.current ?? 'idle')?.fadeOut(0.2)
    } else {
      this.current = null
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
    if (!this.actions.has(next)) next = 'idle'
    if (next === this.current) return
    const to = this.actions.get(next)
    if (!to) return
    const from = this.current ? this.actions.get(this.current) : null
    const spec = CHARACTER_ANIMATIONS[next]
    to.reset()
    to.enabled = true
    to.setEffectiveWeight(1)
    to.play()
    if (from && from !== to) from.crossFadeTo(to, spec.fade, false)
    this.current = next
    this.applySpeed()
  }

  private applySpeed() {
    const s = this.current
    const a = s && this.actions.get(s)
    if (!a) return
    const spec = CHARACTER_ANIMATIONS[s]
    let k = spec.speed ?? 1
    if (s === 'walk') k = THREE.MathUtils.clamp(this.speed / CLIP_SPEED.walk, 0.7, 1.4)
    else if (s === 'run') k = THREE.MathUtils.clamp(this.speed / CLIP_SPEED.run, 0.7, 1.4)
    a.timeScale = k * this.jitter
  }

  /** Gọi đúng một lần mỗi khung hình */
  update(dt: number) {
    if (this.interval > 0) {
      this.acc += dt
      if (this.acc < this.interval) return
      dt = this.acc
      this.acc = 0
    }
    if (this.current === 'walk' || this.current === 'run') this.applySpeed()
    this.mixer.update(dt)
  }

  dispose() {
    this.mixer.removeEventListener('finished', this.onFinished)
    // không uncacheRoot: StrictMode gắn lại effect và restart() cần dùng lại các action này.
    // Mixer thuộc riêng instance nên được dọn cùng instance.
    this.mixer.stopAllAction()
    this.current = null
  }

  /** Bật lại sau dispose (React StrictMode gỡ rồi gắn lại effect) */
  restart() {
    this.mixer.addEventListener('finished', this.onFinished)
    this.current = null
    this.resolve()
  }
}
