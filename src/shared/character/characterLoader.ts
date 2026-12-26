import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { CharacterAnimator } from './CharacterAnimator'
import { Builder, warpChibi } from './rig/geo'
import { buildBody } from './rig/body'
import { buildHair } from './rig/hair'
import { faceGeometry, faceTexture } from './rig/face'
import { GHOST_OPACITY, RIG_GHOST_MATERIAL, RIG_MATERIAL, faceMaterial } from './rig/material'
import { rigClips } from './rig/clips'
import { makeBones, BONE_INDEX } from './rig/skeleton'
import { LOOKS, type LookId } from './rig/looks'
import { weaponParts, type WeaponKind, ANIM_STYLE } from './rig/weapons'
import { BodyLean } from './rig/bodyLean'
import { CapeSim } from './rig/capeSim'
import { FootPlant, type Floor } from './rig/footPlant'
import { BOW_DRAW } from './rig/clips'
import type { BowRig } from './rig/weapons'
import { heroAsset, loadHero, makeHeroBones, type HeroAsset } from './hero/heroModel'
import { SkirtSim } from './hero/skirtSim'

/*
 * Tạo nhân vật bằng model người thật (hero/, phải nạp trước bằng preloadCharacter hoặc useCharacter).
 * Ai chưa nạp được thì dùng nhân vật tự dựng: geometry mỗi ngoại hình dựng một lần rồi dùng chung,
 * mỗi nhân vật chỉ tạo bộ xương + 2 SkinnedMesh (thân một vật liệu, lớp mặt), không cần tải file.
 * Ở đây còn bộ nạp GLB dùng chung (đồ cầm tay, quái vật).
 */

export type { WeaponKind } from './rig/weapons'
export type { LookId } from './rig/looks'

// ─── GLB dùng chung ───

const loader = new GLTFLoader()
const files = new Map<string, Promise<GLTF>>()

/** Nạp một GLB / glTF qua bộ nhớ đệm (lỗi thì xoá để thử lại được) */
export function loadModel(url: string): Promise<GLTF> {
  let p = files.get(url)
  if (!p) {
    p = loader.loadAsync(url).catch((e: unknown) => {
      files.delete(url)
      throw e
    })
    files.set(url, p)
  }
  return p
}

/** Gom clip từ các file (tên → clip), bỏ dịch ngang của xương root. Thuần */
export function collectClips(lists: THREE.AnimationClip[][]) {
  const out = new Map<string, THREE.AnimationClip>()
  for (const list of lists)
    for (const c of list) {
      for (const t of c.tracks) {
        if (t.name !== 'root.position') continue
        for (let i = 0; i < t.values.length; i += 3) {
          t.values[i] = t.values[0]
          t.values[i + 2] = t.values[2]
        }
      }
      if (!out.has(c.name)) out.set(c.name, c)
    }
  return out
}

// ─── nhân vật ───

const geos = new Map<LookId, THREE.BufferGeometry>()

/** Geometry thân + tóc + trang phục của một ngoại hình (dựng một lần) */
export function lookGeometry(id: LookId): THREE.BufferGeometry {
  let g = geos.get(id)
  if (!g) {
    const b = new Builder()
    buildBody(b, LOOKS[id])
    buildHair(b, LOOKS[id])
    g = warpChibi(b.build())
    geos.set(id, g)
  }
  return g
}

/** Dựng trước geometry (thanh tiến độ ở màn hình tải: onProgress(đã xong, tổng)) */
export async function preloadCharacter(looks: LookId[], onProgress?: (done: number, total: number) => void) {
  const list = [...new Set(looks)]
  // tải song song, đếm tiến độ lần lượt
  const loads = list.map(loadHero)
  for (let i = 0; i < list.length; i++) {
    // model người thật thì nạp file; không nạp được thì dựng sẵn bản tự dựng để thay
    if (!(await loads[i])) lookGeometry(list[i])
    onProgress?.(i + 1, list.length)
    // nhường khung hình cho thanh tiến độ vẽ lại
    await new Promise((r) => setTimeout(r, 0))
  }
}

/** null = theo vũ khí đang gắn; 'none' = tay không / cầm đồ thường */
/** guard = đang giơ khiên đỡ đòn */
export type AnimStyle = WeaponKind | 'pick' | 'guard' | 'none' | null

export type CharacterInstance = {
  /** Group cha: code di chuyển chỉ đặt vị trí / góc xoay của group này */
  root: THREE.Group
  model: THREE.Object3D
  animator: CharacterAnimator
  setWeapon: (kind: WeaponKind | null) => void
  /** Đồ cầm tay phải (bình thuốc, cúp…) đo bằng mét; trong lúc cầm, vũ khí tay phải ẩn. null = bỏ đồ */
  setHeld: (obj: THREE.Object3D | null) => void
  /** Kiểu động tác theo đồ cầm (thủ kiếm, cầm gậy, bổ cúp…); null = theo vũ khí đang gắn */
  setStyle: (style: AnimStyle) => void
  /** Hiện mờ khi ẩn thân (người, mặt, vũ khí); đổi vật liệu chung nên không nhân bản gì */
  setGhost: (on: boolean) => void
  /** Cập nhật hoạt ảnh rồi đặt chân theo mặt đất `floor` (gọi thay cho animator.update) */
  updateOn: (dt: number, floor: Floor) => void
  dispose: () => void
}

const BOUNDS = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.35)

export function createCharacter(id: LookId, opts: { weapon?: WeaponKind | null; npc?: boolean } = {}): CharacterInstance {
  const hero = heroAsset(id)
  return hero ? createHero(hero, opts) : createProcedural(id, opts)
}

/** NPC đứng cạnh nhau không được cử động đều tăm tắp */
const NPC_MOTION = { randomStart: true, timeJitter: 0.1 }

type Figure = {
  root: THREE.Group
  body: THREE.SkinnedMesh
  bones: THREE.Bone[]
  animator: CharacterAnimator
  /** vật liệu thân lúc thường / lúc ẩn thân */
  solid: THREE.Material
  ghost: THREE.Material
  face?: THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  cape: CapeSim | null
  /** nghiêng theo quán tính (chỉ người chơi) */
  lean?: BodyLean
  /** đặt chân theo dốc (chỉ người chơi) */
  plant?: FootPlant
  skirt?: SkirtSim
  /** nhắm / mở mắt */
  blink: (closed: boolean) => void
  dispose?: () => void
}

/** Mí mắt trên khép lại quanh tâm nhãn cầu */
const LID_CLOSED = 0.42

function createHero(hero: HeroAsset, opts: { weapon?: WeaponKind | null; npc?: boolean }): CharacterInstance {
  const root = new THREE.Group()
  const bones = makeHeroBones(hero.rest)
  const find = (name: string) => bones.find((b) => b.name === name)!
  const body = new THREE.SkinnedMesh(hero.geometry, hero.material)
  body.name = 'body'
  body.add(bones[0])
  body.bind(new THREE.Skeleton(bones, hero.inverses), new THREE.Matrix4())
  body.castShadow = true
  body.receiveShadow = true
  body.boundingSphere = BOUNDS.clone()
  root.add(body)
  const lid = find('lid')
  return assemble({
    root,
    body,
    bones,
    animator: new CharacterAnimator(body, hero.clips, { stride: hero.stride, ...(opts.npc ? NPC_MOTION : {}) }),
    solid: hero.material,
    ghost: hero.ghost,
    lean: opts.npc ? undefined : new BodyLean(root, body),
    plant: opts.npc ? undefined : new FootPlant(find, root),
    cape: new CapeSim([find('cape'), find('cape2'), find('cape3')], root, [find('shinL'), find('shinR')]),
    skirt: hero.skirt ? new SkirtSim(find, hero.skirt) : undefined,
    blink: (closed) => (lid.rotation.x = closed ? LID_CLOSED : 0),
  }, opts.weapon ?? null)
}

function createProcedural(id: LookId, opts: { weapon?: WeaponKind | null; npc?: boolean }): CharacterInstance {
  const look = LOOKS[id]
  const root = new THREE.Group()
  const bones = makeBones()
  const body = new THREE.SkinnedMesh(lookGeometry(id), RIG_MATERIAL)
  body.name = 'body'
  body.add(bones[0])
  bones[0].updateMatrixWorld(true)
  const skeleton = new THREE.Skeleton(bones)
  body.bind(skeleton)
  body.castShadow = true
  body.receiveShadow = true
  body.boundingSphere = BOUNDS.clone()
  // lớp mặt: texture riêng mỗi người (dùng chung ảnh trên GPU) để chớp mắt độc lập
  const map = faceTexture(look).clone()
  const face = new THREE.SkinnedMesh(faceGeometry(), faceMaterial(map))
  face.name = 'face'
  face.bind(skeleton, body.bindMatrix)
  face.receiveShadow = true
  face.boundingSphere = BOUNDS.clone()
  face.renderOrder = 1
  // mũ trụ kín mặt: không hiện lớp mặt (nằm trong vỏ thép)
  face.visible = look.head !== 'greathelm'
  body.add(face)
  root.add(body)

  const animator = new CharacterAnimator(body, rigClips(), opts.npc ? NPC_MOTION : {})
  return assemble({
    root,
    body,
    bones,
    animator,
    solid: RIG_MATERIAL,
    ghost: RIG_GHOST_MATERIAL,
    face,
    cape: look.cape ? new CapeSim([bones[BONE_INDEX.cape], bones[BONE_INDEX.cape2], bones[BONE_INDEX.cape3]], root) : null,
    blink: (closed) => (map.offset.x = closed ? 0.5 : 0),
    dispose: () => {
      // vật liệu mặt là bản riêng của nhân vật này (geometry / ảnh dùng chung thì giữ)
      face.material.dispose()
      map.dispose()
    },
  }, opts.weapon ?? null)
}

/** Phần chung của mọi nhân vật: chớp mắt, vải bay, dây cung, vũ khí, đồ cầm tay, ẩn thân */
function assemble(f: Figure, startWeapon: WeaponKind | null): CharacterInstance {
  const { root, body, bones, animator, cape } = f
  // chớp mắt mỗi 2–5 giây, nhắm 0.12 s
  let blinkIn = 1 + Math.random() * 3
  let closed = 0
  let bow: BowRig | null = null
  const handPos = new THREE.Vector3()
  animator.onTick = (dt) => {
    f.lean?.step(dt)
    cape?.step(dt)
    f.skirt?.step(dt)
    if (bow) {
      // trong cửa sổ kéo dây của clip bắn cung: dây theo tay kéo (tay không cầm cung), có mũi tên
      const t = animator.clipTime
      const drawing = animator.clipName === 'attack_bow' && t >= BOW_DRAW.from && t < BOW_DRAW.release && !held
      if (drawing) body.updateMatrixWorld(true)
      bow.update(drawing ? slot.left.getWorldPosition(handPos) : null)
    }
    if (closed > 0) {
      closed -= dt
      if (closed <= 0) f.blink(false)
      return
    }
    blinkIn -= dt
    if (blinkIn <= 0 && !animator.isDead) {
      closed = 0.12
      f.blink(true)
      blinkIn = 2 + Math.random() * 3
    }
  }

  const slot = { right: bones[BONE_INDEX.handslotR], left: bones[BONE_INDEX.handslotL] }
  const attached: { obj: THREE.Object3D; hand: 'left' | 'right'; bow?: BowRig }[] = []
  let held: THREE.Object3D | null = null
  let weaponKind: WeaponKind | null = null
  // đang cầm món khác (bình thuốc, cúp…) thì cất cả vũ khí, kể cả khiên tay trái
  const showRight = () => {
    for (const a of attached) a.obj.visible = !held
  }
  let ghost = false
  const applyGhost = () => {
    const from = ghost ? RIG_MATERIAL : RIG_GHOST_MATERIAL
    const to = ghost ? RIG_GHOST_MATERIAL : RIG_MATERIAL
    body.material = ghost ? f.ghost : f.solid
    if (f.face) f.face.material.opacity = ghost ? GHOST_OPACITY : 1
    for (const a of attached)
      a.obj.traverse((o) => {
        if (o instanceof THREE.Mesh && o.material === from) o.material = to
      })
  }
  const setWeapon = (kind: WeaponKind | null) => {
    for (const a of attached) {
      a.obj.removeFromParent()
      a.bow?.dispose()
    }
    attached.length = 0
    bow = null
    weaponKind = kind
    if (kind)
      for (const p of weaponParts(kind)) {
        slot[p.hand].add(p.obj)
        attached.push(p)
        if (p.bow) bow = p.bow
      }
    if (ghost) applyGhost()
    showRight()
  }
  const setHeld = (obj: THREE.Object3D | null) => {
    held?.removeFromParent()
    held = obj
    if (obj) slot.right.add(obj)
    showRight()
  }
  setWeapon(startWeapon)
  return {
    root,
    model: body,
    animator,
    setWeapon,
    setHeld,
    updateOn: (dt, floor) => {
      f.plant?.undo()
      animator.update(dt)
      f.plant?.step(dt, floor, animator.state !== 'roll' && !animator.isDead)
    },
    setGhost: (on) => {
      if (on === ghost) return
      ghost = on
      applyGhost()
    },
    // vũ khí mới mượn bộ hoạt ảnh gần nhất (chùy như kiếm, sách / thánh trượng như gậy)
    setStyle: (style) => {
      const st = style ?? weaponKind
      animator.setStyle(st && st !== 'pick' && st !== 'guard' && st !== 'none' ? ANIM_STYLE[st] : st)
    },
    dispose: () => {
      animator.dispose()
      f.dispose?.()
    },
  }
}
