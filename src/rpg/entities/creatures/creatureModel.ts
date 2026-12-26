import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { IS_MOBILE } from '../../../shared/engine/config'

/*
 * Model quái (dựng bằng scripts/heroes/monsters.mjs + animals.mjs): một lưới, một vật liệu, chuyển động nướng sẵn thành
 * texture ma trận xương. Shader tự đọc khung hình của từng con nên cả bầy cùng loài là một InstancedMesh.
 */

const DIR = '/assets/models/creatures'
export type ClipName = 'idle' | 'walk' | 'attack' | 'death' | 'cast'
/** at: hàng đầu trong texture; strike: thời điểm trúng đòn (0..1); stride: mét mỗi chu kỳ bước ở cỡ gốc */
export type MoveClip = { at: number; frames: number; time: number; strike?: number; stride?: number }
export type Moves = { height: number; bones: number; normal?: number; clips: Partial<Record<ClipName, MoveClip>> & { idle: MoveClip; walk: MoveClip; attack: MoveClip; death: MoveClip } }
export type Creature = { moves: Moves; geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial }

/** Đọc file .bin: đầu JSON rồi tới các hàng ma trận 3×4 (số thực 16 bit) */
export function readMoves(buf: ArrayBuffer): { moves: Moves; data: Uint16Array; rows: number } {
  const n = new DataView(buf).getUint32(0, true)
  const moves = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as Moves
  const data = new Uint16Array(buf, 4 + n)
  return { moves, data, rows: data.length / (moves.bones * 12) }
}

/** iRows = (hàng đứng yên, hàng bước đi, hàng động tác, sáng loá), iMix = (mức đi, mức động tác) */
function skinned(s: { vertexShader: string; uniforms: Record<string, THREE.IUniform> }, moves: THREE.DataTexture) {
  s.uniforms.uMoves = { value: moves }
  s.uniforms.uTexel = { value: new THREE.Vector2(1 / moves.image.width, 1 / moves.image.height) }
  s.vertexShader = s.vertexShader
    .replace(
      '#include <common>',
      /* glsl */ `#include <common>
      uniform highp sampler2D uMoves; uniform vec2 uTexel;
      attribute vec4 skinIndex; attribute vec4 skinWeight; attribute vec4 iRows; attribute vec2 iMix; varying float vGlow;
      vec4 mA, mB, mC;
      void addPose(float row, float k){
        if (k < .002) return;
        float y = (row + .5) * uTexel.y;
        for (int i = 0; i < 4; i++) {
          float w = skinWeight[i] * k;
          if (w < .002) continue;
          float x = (skinIndex[i] * 3. + .5) * uTexel.x;
          mA += w * texture2D(uMoves, vec2(x, y)); mB += w * texture2D(uMoves, vec2(x + uTexel.x, y)); mC += w * texture2D(uMoves, vec2(x + 2. * uTexel.x, y));
        }
      }`,
    )
    .replace(
      '#include <uv_vertex>',
      /* glsl */ `#include <uv_vertex>
      mA = mB = mC = vec4(0.); vGlow = iRows.w;
      addPose(iRows.x, (1. - iMix.x) * (1. - iMix.y)); addPose(iRows.y, iMix.x * (1. - iMix.y)); addPose(iRows.z, iMix.y);`,
    )
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = vec3(dot(mA.xyz, objectNormal), dot(mB.xyz, objectNormal), dot(mC.xyz, objectNormal));')
    .replace('#include <begin_vertex>', 'vec4 rp = vec4(position, 1.); vec3 transformed = vec3(dot(mA, rp), dot(mB, rp), dot(mC, rp));')
}

const loader = new GLTFLoader()
async function texture(id: string, kind: 'color' | 'normal' | 'orm') {
  const l = new THREE.ImageBitmapLoader()
  const half = IS_MOBILE && kind !== 'orm' ? { resizeWidth: 512, resizeHeight: 512, resizeQuality: 'high' as const } : {}
  l.setOptions({ premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...half })
  const t = new THREE.Texture(await l.loadAsync(`${DIR}/${id}_${kind}.webp`))
  t.flipY = false
  t.anisotropy = IS_MOBILE ? 2 : 4
  if (kind === 'color') t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}

async function load(id: string): Promise<Creature> {
  const res = await fetch(`${DIR}/${id}.bin`)
  if (!res.ok) throw new Error(`${id}.bin: ${res.status}`)
  const { moves, data, rows } = readMoves(await res.arrayBuffer())
  // điện thoại bỏ ảnh pháp tuyến cho nhẹ bộ nhớ
  const [gltf, map, normalMap, orm] = await Promise.all([loader.loadAsync(`${DIR}/${id}.glb`), texture(id, 'color'), moves.normal && !IS_MOBILE ? texture(id, 'normal') : null, texture(id, 'orm')])
  const tex = new THREE.DataTexture(data, moves.bones * 3, rows, THREE.RGBAFormat, THREE.HalfFloatType)
  // nội suy giữa hai khung hình nhờ bộ lọc của GPU
  tex.minFilter = tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  const material = new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, alphaTest: 0.42, side: THREE.DoubleSide })
  material.onBeforeCompile = (s) => {
    skinned(s, tex)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow;')
      // kênh đỏ của ảnh ORM tối = chỗ tự phát sáng (khe dung nham)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (vGlow + max(0., .85 - texelRoughness.r) * 2.6);')
      .replace('#include <opaque_fragment>', 'float rimK = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.0);\noutgoingLight += diffuseColor.rgb * rimK * 0.14;\n#include <opaque_fragment>')
  }
  material.customProgramCacheKey = () => 'creature-v1'
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.42 })
  depth.onBeforeCompile = (s) => skinned(s, tex)
  depth.customProgramCacheKey = () => 'creature-depth-v1'
  return { moves, geometry: (gltf.scene.getObjectByName('body') as THREE.Mesh).geometry, material, depth }
}

const pending = new Map<string, Promise<Creature | null>>()
const ready = new Map<string, Creature | null>()
/** undefined = đang nạp (gọi lần đầu thì bắt đầu nạp), null = lỗi mạng → bên gọi vẽ hình dựng sẵn */
export function creature(id: string): Creature | null | undefined {
  if (!pending.has(id)) {
    pending.set(id, load(id).then((c) => c, (e: unknown) => {
      console.warn(`creature ${id}`, e)
      return null
    }))
    void pending.get(id)!.then((c) => ready.set(id, c))
  }
  return ready.get(id)
}

/** Bản hình riêng cho một InstancedMesh: chung đỉnh, thêm thuộc tính theo con */
export function instancedCreature(c: Creature, max: number) {
  const g = new THREE.BufferGeometry()
  g.setIndex(c.geometry.index)
  for (const k of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) g.setAttribute(k, c.geometry.getAttribute(k))
  for (const [k, n] of [['iRows', 4], ['iMix', 2]] as const) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage))
  return g
}
