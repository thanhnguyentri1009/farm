import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { IS_MOBILE } from '../../engine/config'
import { GHOST_OPACITY } from '../rig/material'
import type { LookId } from '../rig/looks'
import type { RigShape } from '../rig/clips'
import { heroClips, loadHeroClips } from './heroClips'
import type { Gait } from '../characterAnimations'
import type { SkirtData } from './skirtSim'

/*
 * Model người thật của 7 class và dân làng (dựng bằng scripts/heroes từ kho MakeHuman): một lưới + một vật liệu mỗi người,
 * cùng tên xương và cùng tư thế gốc với nhân vật tự dựng nên vũ khí, kiểu cầm, áo choàng dùng chung mã.
 * Chưa nạp được (mạng lỗi) thì characterLoader lùi về nhân vật tự dựng.
 */

const DIR = '/assets/models/heroes'
export const HERO_LOOKS: readonly LookId[] = ['warrior', 'ranger', 'mage', 'assassin', 'guardian', 'summoner', 'healer']
/** Dân làng, chủ tiệm: bản nhẹ hơn (ảnh 1024, không có ảnh normal, khoảng 7 nghìn tam giác) vì nhiều người hiện cùng lúc */
export const TOWN_LOOKS: readonly LookId[] = ['guard', 'armorer', 'smith', 'merchant', 'scholar', 'elder', 'matron', 'traveler', 'villager', 'villager2']

type BoneRest = { name: string; parent: number; pos: THREE.Vector3; quat: THREE.Quaternion }
export type HeroAsset = {
  geometry: THREE.BufferGeometry
  inverses: THREE.Matrix4[]
  rest: BoneRest[]
  material: THREE.MeshStandardMaterial
  ghost: THREE.MeshStandardMaterial
  skirt: SkirtData | null
  clips: Map<string, THREE.AnimationClip>
  stride: Partial<Record<Gait, number>>
}

const loader = new GLTFLoader()
const pending = new Map<LookId, Promise<HeroAsset | null>>()
const ready = new Map<LookId, HeroAsset>()

/** Ảnh giải mã ngoài luồng chính; điện thoại thu ảnh màu còn một nửa để đỡ bộ nhớ GPU */
async function texture(id: LookId, kind: 'color' | 'normal' | 'orm') {
  const bitmap = new THREE.ImageBitmapLoader()
  const px = HERO_LOOKS.includes(id) ? 1024 : 512
  const half = IS_MOBILE && kind === 'color' ? { resizeWidth: px, resizeHeight: px, resizeQuality: 'high' as const } : {}
  bitmap.setOptions({ premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...half })
  const t = new THREE.Texture(await bitmap.loadAsync(`${DIR}/${id}_${kind}.webp`))
  t.flipY = false
  t.anisotropy = IS_MOBILE ? 2 : 4
  if (kind === 'color') t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}

function material(map: THREE.Texture, normalMap: THREE.Texture | null, orm: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, alphaTest: 0.42, side: THREE.DoubleSide })
  // viền sáng rất nhẹ để người tách khỏi nền cỏ / rừng (như vật liệu của nhân vật tự dựng)
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <opaque_fragment>',
      'float rimK = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.0);\noutgoingLight += diffuseColor.rgb * rimK * 0.12;\n#include <opaque_fragment>',
    )
  }
  m.customProgramCacheKey = () => 'hero-v1'
  return m
}

async function load(id: LookId): Promise<HeroAsset> {
  const [gltf, color, normal, orm, moves] = await Promise.all([loader.loadAsync(`${DIR}/${id}.glb`), texture(id, 'color'), TOWN_LOOKS.includes(id) ? null : texture(id, 'normal'), texture(id, 'orm'), loadHeroClips(`${DIR}/clips.bin`)])
  const body = gltf.scene.getObjectByName('body') as THREE.SkinnedMesh
  const bones = body.skeleton.bones
  const rest = bones.map((b) => ({ name: b.name, parent: bones.indexOf(b.parent as THREE.Bone), pos: b.position.clone(), quat: b.quaternion.clone() }))
  const at = (name: string) => {
    const p = new THREE.Vector3()
    for (let i = rest.findIndex((r) => r.name === name); i >= 0; i = rest[i].parent) p.add(rest[i].pos)
    return p
  }
  const mat = material(color, normal, orm)
  const ghost = material(color, normal, orm)
  ghost.transparent = true
  ghost.opacity = GHOST_OPACITY
  ghost.alphaTest = 0.42 * GHOST_OPACITY
  const shape: RigShape = { hips: at('hips').toArray(), shoulderY: at('upperArmL').y, make: () => makeHeroBones(rest) }
  const leg = at('thighL').y - at('footL').y
  const speed = (clip: string) => moves.clips[clip].speed! * leg
  const skirt = (body.userData.skirt as SkirtData | undefined) ?? null
  return {
    geometry: body.geometry,
    inverses: body.skeleton.boneInverses,
    rest,
    material: mat,
    ghost,
    skirt,
    clips: heroClips(moves, shape, leg, { robe: !!skirt }),
    stride: { walk: speed('stroll'), jog: speed('jog'), run: speed('run') },
  }
}

/** Nạp một người (một lần). Lỗi → null và giữ nguyên tới khi tải lại trang: nhân vật tự dựng thay thế */
export function loadHero(id: LookId): Promise<HeroAsset | null> {
  let p = pending.get(id)
  if (!p) {
    p = load(id).then(
      (a) => {
        ready.set(id, a)
        return a
      },
      (e: unknown) => {
        console.warn(`hero model ${id}`, e)
        return null
      },
    )
    pending.set(id, p)
  }
  return p
}
export const heroAsset = (id: LookId) => ready.get(id) ?? null

export function makeHeroBones(rest: BoneRest[]): THREE.Bone[] {
  const bones = rest.map((r) => {
    const b = new THREE.Bone()
    b.name = r.name
    b.position.copy(r.pos)
    b.quaternion.copy(r.quat)
    return b
  })
  rest.forEach((r, i) => r.parent >= 0 && bones[r.parent].add(bones[i]))
  return bones
}
