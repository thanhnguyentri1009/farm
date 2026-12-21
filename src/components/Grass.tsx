import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { GRASS_COUNT, PLAY_RADIUS, SEED } from '../game/config'
import { FENCE_HALF_D, FENCE_HALF_W, getGroundWeights, getHeight, mulberry32, smoothstep } from '../game/terrain'
import { FIELD_RECT, plotMask } from '../game/plotMask'
import { BUILDING_IDS, BUILDINGS, live } from '../game/placement'
import { inCropField } from '../game/countryside'
import { inWater, onPier } from '../game/river'

const SEGMENTS = 3
const BLADES_PER_CLUMP = 6
const CLUMP_RADIUS = 0.11 // các lá trong một cụm toả ra trong bán kính này (m)
/** Lớp riêng cho cỏ: camera chính thấy, camera phản chiếu của mặt nước thì không (đỡ phải vẽ cỏ 2 lần) */
export const GRASS_LAYER = 1
const FADE_START = 20 // cỏ bắt đầu thu nhỏ từ khoảng cách này tới camera (m)
const FADE_END = 32 // xa hơn thì ẩn hẳn
const TILE = 8 // cạnh mỗi ô cỏ (m), để bỏ qua ô ngoài khung nhìn

/**
 * Một cụm cỏ thật kích thước (mét): vài lá mảnh, cong, thon dần lên ngọn.
 * Pháp tuyến nghiêng sang hai mép lá để lá có độ tròn (một bên sáng, một bên tối) thay vì phẳng như giấy.
 */
function clumpGeometry() {
  const rand = mulberry32(SEED + 11)
  const pos: number[] = []
  const nor: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const base = new THREE.Color('#26360f')
  const mid = new THREE.Color('#4d7322')
  const tip = new THREE.Color('#a9bb57')
  const dryTip = new THREE.Color('#c9b46a')
  const c = new THREE.Color()

  for (let b = 0; b < BLADES_PER_CLUMP; b++) {
    const a = rand() * Math.PI * 2
    const r = Math.sqrt(rand()) * CLUMP_RADIUS
    const ox = Math.cos(a) * r
    const oz = Math.sin(a) * r
    const rot = rand() * Math.PI // hướng mặt lá
    const h = 0.2 + rand() * 0.22
    const w = 0.009 + rand() * 0.006 // nửa bề rộng gốc lá
    const lean = (0.25 + rand() * 0.45) * h // ngọn ngả ra xa
    const leanDir = a + (rand() - 0.5) * 0.8 // ngả ra ngoài cụm
    const dry = rand() < 0.15
    const wx = Math.cos(rot) // trục bề rộng lá
    const wz = Math.sin(rot)
    const fx = -wz // pháp tuyến mặt lá
    const fz = wx
    const start = pos.length / 3
    for (let i = 0; i <= SEGMENTS; i++) {
      const t = i / SEGMENTS
      const half = w * Math.pow(1 - t, 0.7)
      const bend = t * t * lean
      const bx = ox + Math.cos(leanDir) * bend
      const bz = oz + Math.sin(leanDir) * bend
      const y = h * (t - t * t * 0.18)
      if (t < 0.5) c.copy(base).lerp(mid, t * 2)
      else c.copy(mid).lerp(dry ? dryTip : tip, (t - 0.5) * 2)
      const pts = i < SEGMENTS ? [-1, 1] : [0]
      for (const side of pts) {
        pos.push(bx + wx * half * side, y, bz + wz * half * side)
        // mép trái / phải nghiêng pháp tuyến ra hai bên → lá trông tròn
        const nx = fx * 0.55 + wx * side * 0.5
        const nz = fz * 0.55 + wz * side * 0.5
        const ny = 0.65
        const l = Math.hypot(nx, ny, nz)
        nor.push(nx / l, ny / l, nz / l)
        col.push(c.r, c.g, c.b)
      }
    }
    for (let i = 0; i < SEGMENTS - 1; i++) {
      const k = start + i * 2
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    }
    const last = start + (SEGMENTS - 1) * 2
    idx.push(last, last + 1, last + 2)
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  geo.setIndex(idx)
  return geo
}

export function Grass() {
  const group = useRef<THREE.Group>(null)
  const tiles = useRef<{ mesh: THREE.InstancedMesh; center: THREE.Vector3 }[]>([])
  const timeUniform = useMemo(() => ({ value: 0 }), [])
  const bldUniform = useMemo(() => ({ value: BUILDING_IDS.map(() => new THREE.Vector4()) }), [])
  const bldSizeUniform = useMemo(() => ({ value: BUILDING_IDS.map(() => new THREE.Vector2()) }), [])
  const geometry = useMemo(() => clumpGeometry(), [])
  const camera = useThree((s) => s.camera)

  // Cỏ nằm ở lớp riêng; bật lớp đó cho camera chính
  useEffect(() => {
    camera.layers.enable(GRASS_LAYER)
  }, [camera])

  const material = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 })
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = timeUniform
      shader.uniforms.uPlots = { value: plotMask }
      shader.uniforms.uField = { value: FIELD_RECT }
      shader.uniforms.uBld = bldUniform
      shader.uniforms.uBldSize = bldSizeUniform
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform sampler2D uPlots;\nuniform vec4 uField;\nuniform vec4 uBld[' + BUILDING_IDS.length + '];\nuniform vec2 uBldSize[' + BUILDING_IDS.length + '];')
        .replace(
          '#include <project_vertex>',
          /* glsl */ `
          vec3 blade = transformed;
          #ifdef USE_INSTANCING
            // Ẩn cụm cỏ mọc trên ô đã đặt đất trồng
            vec2 fuv = ((instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz - uField.xy) / uField.zw;
            if (all(greaterThanEqual(fuv, vec2(0.0))) && all(lessThan(fuv, vec2(1.0)))) {
              blade *= 1.0 - step(0.5, texture2D(uPlots, fuv).r);
            }
            // Ẩn cỏ dưới nền các công trình (dời nhà đi thì chỗ cũ có cỏ lại)
            vec2 gp = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;
            for (int i = 0; i < ${BUILDING_IDS.length}; i++) {
              vec2 d = gp - uBld[i].xy;
              vec2 l = vec2(d.x * uBld[i].z - d.y * uBld[i].w, d.x * uBld[i].w + d.y * uBld[i].z);
              if (abs(l.x) < uBldSize[i].x && abs(l.y) < uBldSize[i].y) blade = vec3(0.0);
            }
          #endif
          #ifdef USE_INSTANCING
            // Xa camera thì thu nhỏ dần rồi ẩn (đỡ vẽ những cụm cỏ chỉ còn vài điểm ảnh)
            float camDist = distance((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, cameraPosition);
            blade *= 1.0 - smoothstep(${FADE_START.toFixed(1)}, ${FADE_END.toFixed(1)}, camDist);
          #endif
          vec4 mvPosition = vec4(blade, 1.0);
          #ifdef USE_INSTANCING
            mvPosition = instanceMatrix * mvPosition;
          #endif
          // Gió: ngọn lay nhiều, gốc đứng yên; sóng gió lan qua bãi cỏ
          float k = clamp(position.y / 0.4, 0.0, 1.0);
          k *= k;
          float gust = sin(uTime * 1.1 + mvPosition.x * 0.15 + mvPosition.z * 0.1) * 0.5 + 0.5;
          float sway = sin(uTime * 2.4 + mvPosition.x * 1.7 + mvPosition.z * 1.3);
          mvPosition.x += (gust * 0.09 + sway * 0.025) * k;
          mvPosition.z += (gust * 0.04 + sway * 0.02) * k;
          mvPosition = modelViewMatrix * mvPosition;
          gl_Position = projectionMatrix * mvPosition;`,
        )
      // Không lật pháp tuyến ở mặt sau lá (giữ độ tròn giả)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal = normalize(vNormal);',
      )
    }
    return mat
  }, [timeUniform, bldUniform, bldSizeUniform])

  // Chia cỏ thành từng ô vuông TILE mét: ô nào ngoài khung nhìn hoặc xa quá thì bỏ qua không vẽ
  useLayoutEffect(() => {
    const rand = mulberry32(SEED + 10)
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    const p = new THREE.Vector3()
    const s = new THREE.Vector3()
    const c = new THREE.Color()
    const R = PLAY_RADIUS - 6
    const buckets = new Map<string, { m: number[]; c: number[] }>()
    let n = 0
    let tries = 0
    while (n < GRASS_COUNT && tries < GRASS_COUNT * 8) {
      tries++
      // Dày ở giữa đảo (nơi camera nhìn nhiều nhất), thưa dần ra bờ
      const r = R * Math.pow(rand(), 0.62)
      const a = rand() * Math.PI * 2
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      if (inCropField(x, z)) continue // ruộng nhà hàng xóm
      if (inWater(x, z, 0.6) || onPier(x, z)) continue // dưới sông, trên bến câu
      const h = getHeight(x, z)
      const [g] = getGroundWeights(x, z, h)
      if (rand() > g) continue

      // Khu ruộng: cỏ đã cắt thấp, cao dần ra ngoài
      const out = Math.max(Math.abs(x) - FENCE_HALF_W, Math.abs(z) - FENCE_HALF_D)
      const mowed = 0.55 + 0.45 * smoothstep(-1, 2, out)
      const size = (0.65 + rand() * 0.6) * (0.6 + g * 0.4) * mowed
      p.set(x, h - 0.02, z)
      e.set((rand() - 0.5) * 0.2, rand() * Math.PI * 2, (rand() - 0.5) * 0.2)
      q.setFromEuler(e)
      s.set(size, size * (0.8 + rand() * 0.4), size)
      m.compose(p, q, s)
      // Màu từng cụm hơi khác nhau (nhân với màu lá)
      const v = 0.85 + rand() * 0.25
      c.setRGB(v * (0.92 + rand() * 0.16), v, v * (0.85 + rand() * 0.2))
      const key = `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`
      let b = buckets.get(key)
      if (!b) buckets.set(key, (b = { m: [], c: [] }))
      b.m.push(...m.elements)
      b.c.push(c.r, c.g, c.b)
      n++
    }

    const root = group.current!
    const list: typeof tiles.current = []
    for (const [key, b] of buckets) {
      const [tx, tz] = key.split(',').map(Number)
      const count = b.c.length / 3
      const mesh = new THREE.InstancedMesh(geometry, material, count)
      mesh.instanceMatrix.array.set(b.m)
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(b.c), 3)
      mesh.receiveShadow = true
      mesh.layers.set(GRASS_LAYER)
      mesh.computeBoundingSphere()
      root.add(mesh)
      list.push({ mesh, center: new THREE.Vector3((tx + 0.5) * TILE, 0, (tz + 0.5) * TILE) })
    }
    tiles.current = list
    return () => {
      for (const t of list) {
        root.remove(t.mesh)
        t.mesh.dispose()
      }
    }
  }, [geometry, material])

  useFrame((_, dt) => {
    timeUniform.value += dt
    // nền công trình theo vị trí hiện tại (kể cả lúc đang khiêng)
    BUILDING_IDS.forEach((id, i) => {
      const p = live[id]
      const f = BUILDINGS[id].floor
      const c = Math.cos(p.rotY)
      const s = Math.sin(p.rotY)
      bldUniform.value[i].set(p.x + f.z * s, p.z + f.z * c, c, s)
      bldSizeUniform.value[i].set(f.w / 2 + 0.1, f.d / 2 + 0.1)
    })
    // Ô cỏ đã nằm hẳn ngoài vùng hiện cỏ thì tắt luôn
    const cx = camera.position.x
    const cz = camera.position.z
    for (const t of tiles.current) t.mesh.visible = Math.hypot(t.center.x - cx, t.center.z - cz) < FADE_END + TILE * 0.75
  })

  return <group ref={group} />
}
