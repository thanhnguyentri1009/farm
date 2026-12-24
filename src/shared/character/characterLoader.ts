import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {
  ACCESSORY_MESHES, ANIMATION_URLS, CHARACTER_HEIGHT, HAND_BONES, MODEL_URL, MODEL_YAW, WEAPON_MOUNTS, WEAPON_URL,
  type ModelId, type WeaponId,
} from './kaykitAssets'
import { CharacterAnimator } from './CharacterAnimator'

/*
 * Nạp nhân vật KayKit: mỗi file tải một lần (cache promise; lỗi thì xoá để "Thử lại" được).
 * Model được chuẩn bị một lần: đo chiều cao, gộp các phần thân (cùng xương, cùng vật liệu) thành MỘT SkinnedMesh
 * → mỗi nhân vật 1 mesh (2 draw call). Mỗi lần tạo nhân vật chỉ clone bằng SkeletonUtils (dùng chung geometry).
 */

const loader = new GLTFLoader()
const files = new Map<string, Promise<GLTF>>()

function loadGltf(url: string, onLoaded?: () => void): Promise<GLTF> {
  let p = files.get(url)
  if (!p) {
    p = loader.loadAsync(url).catch((e: unknown) => {
      files.delete(url)
      throw e
    })
    files.set(url, p)
  }
  if (onLoaded) void p.then(onLoaded, () => undefined)
  return p
}

export type PreparedModel = { scene: THREE.Group; scale: number; footY: number }

/** Gộp các SkinnedMesh cùng xương + vật liệu + bindMatrix thành một (không gộp được thì để nguyên) */
function mergeParts(scene: THREE.Object3D) {
  const parts: THREE.SkinnedMesh[] = []
  scene.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) parts.push(o as THREE.SkinnedMesh)
  })
  if (parts.length < 2) return
  const first = parts[0]
  const same = parts.every(
    (p) => p.skeleton === first.skeleton && p.material === first.material && p.bindMatrix.equals(first.bindMatrix) && p.parent === first.parent && p.matrix.equals(first.matrix),
  )
  if (!same) return
  const geo = mergeGeometries(parts.map((p) => p.geometry))
  if (!geo) return
  const mesh = new THREE.SkinnedMesh(geo, first.material)
  mesh.name = 'body'
  mesh.position.copy(first.position)
  mesh.quaternion.copy(first.quaternion)
  mesh.scale.copy(first.scale)
  first.parent!.add(mesh)
  mesh.bind(first.skeleton, first.bindMatrix)
  for (const p of parts) p.removeFromParent()
}

/** Chiều cao + điểm thấp nhất khi đã ẩn phụ kiện (mũ, ống tên…), ở tư thế gốc */
function measure(scene: THREE.Object3D) {
  scene.updateMatrixWorld(true)
  const box = new THREE.Box3()
  scene.traverse((o) => {
    const m = o as THREE.SkinnedMesh
    if (!m.isSkinnedMesh || ACCESSORY_MESHES.some((a) => m.name.endsWith(`_${a}`))) return
    m.skeleton.update()
    m.computeBoundingBox()
    box.union(m.boundingBox!.clone().applyMatrix4(m.matrixWorld))
  })
  return { height: box.max.y - box.min.y, minY: box.min.y }
}

/** Chuẩn bị model một lần: đổ bóng, texture sRGB, đo chân, gộp phần thân. Thuần (test được trong Node) */
export function prepareScene(scene: THREE.Group, scale: number): PreparedModel {
  const { minY } = measure(scene)
  scene.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    m.castShadow = true
    m.receiveShadow = true
    const mat = m.material as THREE.MeshStandardMaterial
    if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace
  })
  mergeParts(scene)
  return { scene, scale, footY: minY }
}

/** Tỉ lệ để model cao đúng CHARACTER_HEIGHT (đo khi ẩn phụ kiện) */
export const scaleFor = (scene: THREE.Object3D) => CHARACTER_HEIGHT / measure(scene).height

const prepared = new Map<ModelId, Promise<PreparedModel>>()
/** Tỉ lệ chung cho cả bộ: đo theo Knight để mọi nhân vật cùng khổ người */
let setScale: Promise<number> | null = null

function kitScale(): Promise<number> {
  setScale ??= loadGltf(MODEL_URL('Knight')).then((g) => scaleFor(g.scene))
  setScale.catch(() => (setScale = null))
  return setScale
}

export function prepareModel(id: ModelId, onLoaded?: () => void): Promise<PreparedModel> {
  let p = prepared.get(id)
  if (!p) {
    p = Promise.all([loadGltf(MODEL_URL(id), onLoaded), kitScale()]).then(([g, scale]) => prepareScene(g.scene, scale))
    p.catch(() => prepared.delete(id))
    prepared.set(id, p)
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

let clips: Promise<Map<string, THREE.AnimationClip>> | null = null
/** Mọi clip của bộ (tên → clip). Bỏ phần dịch ngang của xương root để game tự điều khiển vị trí */
export function loadClips(onLoaded?: () => void): Promise<Map<string, THREE.AnimationClip>> {
  clips ??= Promise.all(ANIMATION_URLS.map((u) => loadGltf(u, onLoaded))).then((list) => collectClips(list.map((g) => g.animations)))
  clips.catch(() => (clips = null))
  return clips
}

export function loadWeapon(id: WeaponId, onLoaded?: () => void) {
  return loadGltf(WEAPON_URL(id), onLoaded).then((g) => {
    g.scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      m.castShadow = true
      const mat = m.material as THREE.MeshStandardMaterial
      if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace
    })
    return g.scene
  })
}

export type WeaponKind = keyof typeof WEAPON_MOUNTS

/** Nạp trước mọi thứ một nhân vật cần (cho thanh tiến độ: onProgress(đã xong, tổng)) */
export function preloadCharacter(models: ModelId[], weapons: WeaponKind[], onProgress?: (done: number, total: number) => void) {
  const weaponIds = [...new Set(weapons.flatMap((w) => WEAPON_MOUNTS[w].map((m) => m.id)))]
  const total = models.length + weaponIds.length + ANIMATION_URLS.length
  let done = 0
  const tick = () => onProgress?.(++done, total)
  return Promise.all([...models.map((m) => prepareModel(m, tick)), loadClips(tick), ...weaponIds.map((w) => loadWeapon(w, tick))])
}

function findBone(root: THREE.Object3D, names: string[]) {
  let hit: THREE.Object3D | undefined
  root.traverse((o) => {
    if (!hit && names.includes(o.name)) hit = o
  })
  return hit
}

export type CharacterInstance = {
  /** Group cha: code di chuyển chỉ đặt vị trí / góc xoay của group này */
  root: THREE.Group
  model: THREE.Object3D
  animator: CharacterAnimator
  setWeapon: (kind: WeaponKind | null) => void
  dispose: () => void
}

/**
 * Tạo một nhân vật từ model đã nạp. Vũ khí là file riêng gắn vào xương handslot.
 * Gọi sau khi preloadCharacter / prepareModel đã xong (dùng kết quả đồng bộ).
 */
export function createCharacter(
  model: PreparedModel,
  clipMap: Map<string, THREE.AnimationClip>,
  weapons: Partial<Record<WeaponId, THREE.Object3D>>,
  opts: { weapon?: WeaponKind | null; npc?: boolean } = {},
): CharacterInstance {
  const root = new THREE.Group()
  const inner = cloneSkinned(model.scene)
  inner.scale.setScalar(model.scale)
  inner.position.y = -model.footY * model.scale
  inner.rotation.y = MODEL_YAW
  root.add(inner)
  const animator = new CharacterAnimator(inner, clipMap, opts.npc ? { randomStart: true, timeJitter: 0.1 } : {})
  const attached: THREE.Object3D[] = []
  const setWeapon = (kind: WeaponKind | null) => {
    for (const a of attached) a.removeFromParent()
    attached.length = 0
    if (!kind) return
    for (const mount of WEAPON_MOUNTS[kind]) {
      const src = weapons[mount.id]
      const bone = findBone(inner, HAND_BONES[mount.hand])
      if (!src || !bone) continue
      const w = src.clone()
      if (mount.pos) w.position.set(...mount.pos)
      if (mount.rot) w.rotation.set(...mount.rot)
      bone.add(w)
      attached.push(w)
    }
  }
  setWeapon(opts.weapon ?? null)
  return {
    root,
    model: inner,
    animator,
    setWeapon,
    // geometry / vật liệu dùng chung trong cache nên không dispose; chỉ dừng mixer
    dispose: () => animator.dispose(),
  }
}

/** Lấy vũ khí đã nạp cho các loại cần dùng */
export async function loadWeaponSet(kinds: WeaponKind[]) {
  const out: Partial<Record<WeaponId, THREE.Object3D>> = {}
  for (const k of kinds) for (const m of WEAPON_MOUNTS[k]) out[m.id] = await loadWeapon(m.id)
  return out
}
