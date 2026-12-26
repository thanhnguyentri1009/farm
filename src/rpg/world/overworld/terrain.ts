import * as THREE from 'three'
import { BIOMES, ROAD_HALF, biomeWeights, heightAt, roadDist } from '../../data/world'
import { trailDist } from '../../data/dungeons/forest'
import { treeDensity } from './cells'

/*
 * Nền thế giới lớn: chia ô vuông TILE m, mỗi ô một lưới riêng với 3 mức chi tiết (2 / 4 / 8 m) theo khoảng cách.
 * Dựng một ô là việc nặng (~5k điểm × độ cao + vùng + đường), nên chia thành "job" chạy từng hàng trong ngân sách
 * thời gian mỗi khung (không giật). Mép ô có váy thả xuống che khe hở giữa hai ô khác mức chi tiết.
 * Thuộc tính: color = màu cỏ theo vùng, aMix = (đất dưới tán, đường, đá sườn dốc).
 */

export const TILE = 128
export const LOD_STEPS = [2, 4, 8] as const
const SKIRT = 3

const TINT: Record<(typeof BIOMES)[number], THREE.Color> = {
  meadow: new THREE.Color('#c9d6a8'),
  forest: new THREE.Color('#9fbd84'),
  mountain: new THREE.Color('#aeb19c'),
  marsh: new THREE.Color('#8c9c74'),
  volcanic: new THREE.Color('#8c7f6c'),
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export type TileJob = {
  key: string
  ix: number
  iz: number
  step: number
  seg: number
  /** hàng tiếp theo cần tính (lưới có viền 1 điểm để tính pháp tuyến) */
  row: number
  h: Float32Array
  col: Float32Array
  mix: Float32Array
  geo: THREE.BufferGeometry | null
}

export const tileKey = (ix: number, iz: number, step: number) => `${ix},${iz},${step}`

export function tileJob(ix: number, iz: number, step: number): TileJob {
  const seg = TILE / step
  const n = seg + 3
  const v = (seg + 1) * (seg + 1)
  return { key: tileKey(ix, iz, step), ix, iz, step, seg, row: 0, h: new Float32Array(n * n), col: new Float32Array(v * 3), mix: new Float32Array(v * 3), geo: null }
}

const w5 = [0, 0, 0, 0, 0]
const c = new THREE.Color()

/** Chạy job tới khi hết ngân sách (ms) hoặc xong; trả về true khi geometry đã sẵn sàng */
export function stepTile(job: TileJob, budgetMs: number): boolean {
  if (job.geo) return true
  const t0 = performance.now()
  const { seg, step } = job
  const n = seg + 3
  const x0 = job.ix * TILE
  const z0 = job.iz * TILE
  while (job.row < n) {
    const j = job.row
    const z = z0 + (j - 1) * step
    for (let i = 0; i < n; i++) {
      const x = x0 + (i - 1) * step
      job.h[j * n + i] = heightAt(x, z)
      // điểm trong ô (bỏ viền): màu + hệ số pha
      if (i >= 1 && i <= seg + 1 && j >= 1 && j <= seg + 1) {
        const k = (j - 1) * (seg + 1) + (i - 1)
        const w = biomeWeights(x, z, w5)
        c.setRGB(0, 0, 0)
        for (let b = 0; b < 5; b++) {
          const t = TINT[BIOMES[b]]
          c.r += t.r * w[b]
          c.g += t.g * w[b]
          c.b += t.b * w[b]
        }
        job.col[k * 3] = c.r
        job.col[k * 3 + 1] = c.g
        job.col[k * 3 + 2] = c.b
        const noise = Math.sin(x * 0.21 + z * 0.13) * 0.06 + Math.sin(x * 0.07 - z * 0.19) * 0.08
        job.mix[k * 3] = smooth(0.18, 0.55, treeDensity(x, z, w) + noise)
        job.mix[k * 3 + 1] = 1 - smooth(ROAD_HALF - 0.8 + noise * 3, ROAD_HALF + 1.2 + noise * 4, Math.min(roadDist(x, z), trailDist(x, z) + 1.1))
      }
    }
    job.row++
    if (performance.now() - t0 > budgetMs) return false
  }
  job.geo = assemble(job)
  return true
}

function assemble(job: TileJob): THREE.BufferGeometry {
  const { seg, step, h } = job
  const n = seg + 3
  const side = seg + 1
  const x0 = job.ix * TILE
  const z0 = job.iz * TILE
  const interior = side * side
  const skirtN = seg * 4
  const total = interior + skirtN * 2
  const pos = new Float32Array(total * 3)
  const nor = new Float32Array(total * 3)
  const col = new Float32Array(total * 3)
  const mix = new Float32Array(total * 3)
  const uv = new Float32Array(total * 2)
  const H = (i: number, j: number) => h[(j + 1) * n + (i + 1)]
  for (let j = 0; j < side; j++)
    for (let i = 0; i < side; i++) {
      const k = j * side + i
      const x = x0 + i * step
      const z = z0 + j * step
      const y = H(i, j)
      pos.set([x, y, z], k * 3)
      const dx = (H(i + 1, j) - H(i - 1, j)) / (2 * step)
      const dz = (H(i, j + 1) - H(i, j - 1)) / (2 * step)
      const l = Math.hypot(dx, 1, dz)
      nor.set([-dx / l, 1 / l, -dz / l], k * 3)
      col.set(job.col.subarray(k * 3, k * 3 + 3), k * 3)
      // đá ở sườn dốc (độ dốc từ pháp tuyến)
      const rock = smooth(0.55, 0.95, Math.hypot(dx, dz))
      mix.set([job.mix[k * 3] * (1 - rock), job.mix[k * 3 + 1] * (1 - rock), rock], k * 3)
      uv.set([x / 4, z / 4], k * 2)
    }
  const idx: number[] = []
  for (let j = 0; j < seg; j++)
    for (let i = 0; i < seg; i++) {
      const a = j * side + i
      const b = a + side
      const cc = a + 1
      const d = b + 1
      idx.push(a, b, cc, cc, b, d)
    }
  // váy mép: vòng điểm mép theo thứ tự + bản sao hạ thấp, nối thành dải hai mặt
  const ring: number[] = []
  for (let i = 0; i < seg; i++) ring.push(i)
  for (let j = 0; j < seg; j++) ring.push(j * side + seg)
  for (let i = seg; i > 0; i--) ring.push(seg * side + i)
  for (let j = seg; j > 0; j--) ring.push(j * side)
  ring.forEach((src, r) => {
    for (const [o, dy] of [[interior + r, 0], [interior + skirtN + r, -SKIRT]] as const) {
      pos.set([pos[src * 3], pos[src * 3 + 1] + dy, pos[src * 3 + 2]], o * 3)
      nor.set(nor.subarray(src * 3, src * 3 + 3), o * 3)
      col.set(col.subarray(src * 3, src * 3 + 3), o * 3)
      mix.set(mix.subarray(src * 3, src * 3 + 3), o * 3)
      uv.set(uv.subarray(src * 2, src * 2 + 2), o * 2)
    }
  })
  for (let r = 0; r < skirtN; r++) {
    const a = interior + r
    const b = interior + ((r + 1) % skirtN)
    const a2 = a + skirtN
    const b2 = b + skirtN
    idx.push(a, a2, b, b, a2, b2, a, b, a2, b, b2, a2)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.setAttribute('aMix', new THREE.BufferAttribute(mix, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeBoundingSphere()
  return g
}

type GroundMaps = { grass: THREE.Texture; dirt: THREE.Texture; rock: THREE.Texture }

/**
 * Vật liệu nền thế giới: cỏ nhuộm màu vùng, đất rừng dưới tán, đường đất nén, đá sườn dốc.
 * Lấy mẫu texture theo toạ độ thế giới riêng (không dùng repeat của texture vì texture dùng chung với scene khác).
 */
export function worldGroundMaterial(m: GroundMaps) {
  const mat = new THREE.MeshStandardMaterial({ map: m.grass, vertexColors: true, roughness: 0.95 })
  const uniforms = {
    uDirt: { value: m.dirt },
    uRock: { value: m.rock },
    uFloorTint: { value: new THREE.Color('#9a8668') },
    uTrailTint: { value: new THREE.Color('#d8c29a').multiplyScalar(1.35) },
    uRockTint: { value: new THREE.Color('#b8b2a8') },
  }
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aMix;\nvarying vec3 vMix;\nvarying vec2 vWorld;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMix = aMix;\nvWorld = position.xz;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vMix;\nvarying vec2 vWorld;\nuniform sampler2D uDirt;\nuniform sampler2D uRock;\nuniform vec3 uFloorTint;\nuniform vec3 uTrailTint;\nuniform vec3 uRockTint;',
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        // cỏ lấy mẫu hai tỉ lệ rồi trộn để bớt lặp hoạ tiết khi nhìn xa
        vec3 gTex = mix(texture2D(map, vWorld / 3.0).rgb, texture2D(map, vWorld / 11.0).rgb, 0.4);
        vec3 dTex = texture2D(uDirt, vWorld / 3.5).rgb;
        vec3 rTex = mix(texture2D(uRock, vWorld / 5.0).rgb, texture2D(uRock, vWorld / 19.0).rgb, 0.5);
        // nhạt vàng của ảnh gốc kéo về xanh cho khớp cỏ mọc bên trên, loang theo mảng lớn
        float patchy = texture2D(uDirt, vWorld / 47.0).g;
        vec3 col = gTex * mix(vec3(0.44, 0.60, 0.30), vec3(0.62, 0.72, 0.42), smoothstep(0.15, 0.5, patchy));
        col = mix(col, dTex * uFloorTint / max(vColor.rgb, vec3(0.2)), vMix.x);
        col = mix(col, dTex * uTrailTint / max(vColor.rgb, vec3(0.2)), vMix.y);
        col = mix(col, rTex * uRockTint / max(vColor.rgb, vec3(0.2)), vMix.z);
        diffuseColor.rgb *= col;`,
      )
  }
  mat.customProgramCacheKey = () => 'world-ground'
  return mat
}
