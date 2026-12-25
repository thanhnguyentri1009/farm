import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { collectClips, loadModel } from '../../shared/character/characterLoader'

/** Xương cầm vũ khí của bộ KayKit Skeletons: three bỏ dấu chấm khi nạp (handslot.r → handslotr) nên dò cả hai tên */
const HAND_BONES: Record<'left' | 'right', string[]> = { right: ['handslot.r', 'handslotr'], left: ['handslot.l', 'handslotl'] }

/*
 * Quái có xương + animation: bộ Ultimate Monsters + Wolf (Quaternius, CC0) và KayKit Skeletons (CC0), trong public/assets.
 * Mỗi loại quái nạp model một lần (cache), mỗi con quái clone riêng (SkeletonUtils) với AnimationMixer riêng.
 * Trạng thái chiến đấu → clip: đứng / đi / chạy theo tốc độ, báo đòn → đòn đánh, trúng đòn, chết.
 */

const BASE = `${import.meta.env.BASE_URL}assets/models`
const UM = `${BASE}/monsters/ultimate_monsters`
const SK = `${BASE}/skeletons/kaykit_skeletons`

type Pack = 'big' | 'blob' | 'flying' | 'skeleton' | 'animal'
export type MonsterArt = {
  url: string
  pack: Pack
  /** chiều cao (m) khi size = 1 */
  h: number
  /** nhân màu vật liệu (nhuộm lại model cho hợp tên quái) */
  tint?: string
  /** clip đánh riêng (mặc định theo bộ) */
  attack?: string
  /** vũ khí KayKit Skeletons gắn tay phải / trái */
  weapons?: { right?: string; left?: string }
}

const big = (name: string, h = 1.5, extra: Partial<MonsterArt> = {}): MonsterArt => ({ url: `${UM}/Big/glTF/${name}.gltf`, pack: 'big', h, ...extra })
const blob = (name: string, h = 0.9, extra: Partial<MonsterArt> = {}): MonsterArt => ({ url: `${UM}/Blob/glTF/${name}.gltf`, pack: 'blob', h, ...extra })
const fly = (name: string, h = 1, extra: Partial<MonsterArt> = {}): MonsterArt => ({ url: `${UM}/Flying/glTF/${name}.gltf`, pack: 'flying', h, ...extra })
const skel = (name: string, extra: Partial<MonsterArt> = {}): MonsterArt => ({ url: `${SK}/characters/gltf/${name}.glb`, pack: 'skeleton', h: 1.7, ...extra })

/** Model của từng quái (chọn theo ảnh xem trước của bộ model). Quái không có ở đây dùng hình khối cũ */
export const MONSTER_ART: Record<string, MonsterArt> = {
  slime: blob('GreenBlob'),
  'slime-king': blob('GreenSpikyBlob'),
  'horn-rabbit': big('Bunny', 1.5, { attack: 'Weapon' }),
  // sói thật (bộ thú Quaternius), không dùng model chó của bộ quái
  'field-wolf': { url: `${BASE}/monsters/wolf/Wolf.glb`, pack: 'animal', h: 0.85 },
  'goblin-scout': big('Orc', 1.5, { attack: 'Weapon' }),
  'goblin-warrior': big('Orc_Skull', 1.5, { attack: 'Weapon' }),
  'goblin-chief': big('Tribal', 1.5),
  'forest-spider': fly('Armabee_Evolved', 1),
  'cave-bat': fly('Ghost', 0.9),
  'bone-miner': skel('Skeleton_Minion', { weapons: { right: 'Skeleton_Axe' } }),
  stoneman: blob('Yeti', 0.9, { tint: '#a9a59e' }),
  golem: big('Yeti', 1.5, { tint: '#a6a29a' }),
  'poison-frog': big('Frog', 1.5),
  phantom: fly('Ghost_Skull', 1),
  'hollow-knight': skel('Skeleton_Warrior', { weapons: { right: 'Skeleton_Blade', left: 'Skeleton_Shield_Large_A' } }),
  'swamp-witch': blob('Wizard', 0.9),
  'fire-salamander': big('Dino', 1.5, { tint: '#ffb08a' }),
  'horned-demon': big('Demon', 1.5),
  'lava-warden': big('BlueDemon', 1.5, { tint: '#d0704a', attack: 'Weapon' }),
  'abyss-dragon': fly('Dragon_Evolved', 1.4, { tint: '#9a86b0' }),
}

export type MobAnim = 'idle' | 'walk' | 'run' | 'attack' | 'hit' | 'death'

/** Tên clip theo bộ (đã bỏ tiền tố "CharacterArmature|") */
const CLIPS: Record<Pack, Record<MobAnim, string>> = {
  big: { idle: 'Idle', walk: 'Walk', run: 'Run', attack: 'Punch', hit: 'HitReact', death: 'Death' },
  blob: { idle: 'Idle', walk: 'Walk', run: 'Walk', attack: 'Bite_Front', hit: 'HitRecieve', death: 'Death' },
  flying: { idle: 'Flying_Idle', walk: 'Flying_Idle', run: 'Fast_Flying', attack: 'Headbutt', hit: 'HitReact', death: 'Death' },
  skeleton: { idle: 'Idle_A', walk: 'Walking_A', run: 'Running_A', attack: 'Throw', hit: 'Hit_A', death: 'Death_A' },
  animal: { idle: 'Idle', walk: 'Walk', run: 'Gallop', attack: 'Attack', hit: 'Idle_HitReact_Left', death: 'Death' },
}
const SKELETON_ANIMS = [`${SK}/Animations/gltf/Rig_Medium/Rig_Medium_General.glb`, `${SK}/Animations/gltf/Rig_Medium/Rig_Medium_MovementBasic.glb`]

type Prepared = { scene: THREE.Object3D; scale: number; footY: number; clips: Map<string, THREE.AnimationClip>; weapons: { hand: 'left' | 'right'; obj: THREE.Object3D }[] }

const stripName = (c: THREE.AnimationClip) => {
  c.name = c.name.split('|').pop() ?? c.name
  return c
}

let skeletonClips: Promise<Map<string, THREE.AnimationClip>> | null = null
function loadSkeletonClips() {
  skeletonClips ??= Promise.all(SKELETON_ANIMS.map((u) => loadModel(u))).then((list) => collectClips(list.map((g) => g.animations)))
  return skeletonClips
}

const prepared = new Map<string, Promise<Prepared>>()

/** Nạp + chuẩn bị model của một loại quái (một lần): đo chiều cao, nhuộm màu, gom clip */
export function prepareMonster(id: string): Promise<Prepared> | null {
  const art = MONSTER_ART[id]
  if (!art) return null
  let p = prepared.get(id)
  if (!p) {
    p = (async () => {
      const g = await loadModel(art.url)
      // file thú có cả bản 'Attack' lẫn 'AnimalArmature|Attack': ưu tiên bản có tiền tố armature (đúng tên xương)
      const own = [...g.animations].sort((a, b) => Number(a.name.includes('|')) - Number(b.name.includes('|')))
      const clips = art.pack === 'skeleton' ? await loadSkeletonClips() : new Map(own.map((c) => [stripName(c).name, c]))
      const scene = g.scene
      const tint = art.tint ? new THREE.Color(art.tint) : null
      const tinted = new Map<THREE.Material, THREE.Material>()
      scene.traverse((o) => {
        const m = o as THREE.Mesh
        if (!m.isMesh) return
        m.castShadow = true
        m.receiveShadow = true
        m.frustumCulled = false // khung bind lệch tư thế động: tránh bị cắt nhầm khi đang vung đòn
        const src = m.material as THREE.MeshStandardMaterial
        if (src.map) src.map.colorSpace = THREE.SRGBColorSpace
        if (tint) {
          let t = tinted.get(src)
          if (!t) {
            const c = src.clone()
            c.color.multiply(tint)
            tinted.set(src, (t = c))
          }
          m.material = t
        }
      })
      scene.updateMatrixWorld(true)
      const box = new THREE.Box3().setFromObject(scene, true)
      const height = box.max.y - box.min.y || 1
      const weapons: Prepared['weapons'] = []
      for (const hand of ['right', 'left'] as const) {
        const name = art.weapons?.[hand]
        if (!name) continue
        const w = await loadModel(`${SK}/assets/gltf/${name}.gltf`)
        w.scene.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) o.castShadow = true
        })
        weapons.push({ hand, obj: w.scene })
      }
      return { scene, scale: art.h / height, footY: box.min.y, clips, weapons }
    })()
    p.catch(() => prepared.delete(id))
    prepared.set(id, p)
  }
  return p
}

const findBone = (root: THREE.Object3D, names: string[]) => {
  let hit: THREE.Object3D | null = null
  root.traverse((o) => {
    if (!hit && names.includes(o.name)) hit = o
  })
  return hit as THREE.Object3D | null
}

/** Một con quái: model riêng + mixer; `play` đổi clip có chuyển mượt */
export class MonsterRig {
  readonly root = new THREE.Group()
  private mixer: THREE.AnimationMixer
  private actions = new Map<MobAnim, THREE.AnimationAction>()
  private current: MobAnim | null = null
  private oneShot = false

  constructor(p: Prepared, art: MonsterArt) {
    const inner = cloneSkinned(p.scene)
    inner.scale.setScalar(p.scale)
    inner.position.y = -p.footY * p.scale
    this.root.add(inner)
    for (const w of p.weapons) {
      const bone = findBone(inner, HAND_BONES[w.hand])
      if (bone) bone.add(w.obj.clone())
    }
    this.mixer = new THREE.AnimationMixer(inner)
    const names = CLIPS[art.pack]
    for (const anim of Object.keys(names) as MobAnim[]) {
      const clip = p.clips.get(anim === 'attack' && art.attack ? art.attack : names[anim])
      if (!clip) continue
      const a = this.mixer.clipAction(clip)
      const loop = anim === 'idle' || anim === 'walk' || anim === 'run'
      a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity)
      a.clampWhenFinished = !loop
      this.actions.set(anim, a)
    }
    this.mixer.addEventListener('finished', () => {
      if (this.current !== 'death') this.oneShot = false
    })
    // mỗi con lệch pha một chút để cả bầy không cử động y hệt
    this.play('idle')
    const idle = this.actions.get('idle')
    if (idle) idle.time = Math.random() * idle.getClip().duration
  }

  /** Độ dài clip (giây) để khớp đòn đánh với thời gian báo đòn */
  duration(anim: MobAnim) {
    return this.actions.get(anim)?.getClip().duration ?? 1
  }

  /** Vòng lặp (idle / walk / run) chỉ đổi khi không đang phát động tác một lần */
  loop(anim: 'idle' | 'walk' | 'run', timeScale = 1) {
    const a = this.actions.get(anim) ?? this.actions.get('idle')
    if (a) a.timeScale = timeScale
    if (this.oneShot || this.current === anim) return
    this.play(anim)
  }

  play(anim: MobAnim, timeScale = 1) {
    const to = this.actions.get(anim)
    if (!to) return
    const from = this.current ? this.actions.get(this.current) : null
    to.reset()
    to.timeScale = timeScale
    to.setEffectiveWeight(1)
    to.play()
    if (from && from !== to) from.crossFadeTo(to, anim === 'hit' || anim === 'attack' ? 0.08 : 0.2, false)
    this.current = anim
    this.oneShot = anim === 'attack' || anim === 'hit' || anim === 'death'
  }

  get anim() {
    return this.current
  }

  update(dt: number) {
    this.mixer.update(dt)
  }

  dispose() {
    this.mixer.stopAllAction()
    this.mixer.uncacheRoot(this.mixer.getRoot())
  }
}
