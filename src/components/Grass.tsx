import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { GRASS_COUNT, GRASS_RADIUS, SEED } from '../game/config'
import { FIELD_HALF_D, FIELD_HALF_W, getGroundWeights, getHeight, mulberry32, roadDistance } from '../game/terrain'

const SEGMENTS = 3
const BLADES_PER_CLUMP = 3
const timeUniform = { value: 0 }

/** Một cụm cỏ gồm vài ngọn, mỗi ngọn cao ~1 đơn vị, thon và cong dần lên ngọn */
function clumpGeometry() {
  const rand = mulberry32(SEED + 11)
  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const base = new THREE.Color('#1f3510')
  const tip = new THREE.Color('#86a83c')
  const c = new THREE.Color()

  for (let b = 0; b < BLADES_PER_CLUMP; b++) {
    const ox = (rand() - 0.5) * 2.4
    const oz = (rand() - 0.5) * 2.4
    const rot = rand() * Math.PI
    const h = 0.7 + rand() * 0.3
    const lean = 0.15 + rand() * 0.25
    const cos = Math.cos(rot)
    const sin = Math.sin(rot)
    const start = pos.length / 3
    for (let i = 0; i <= SEGMENTS; i++) {
      const t = i / SEGMENTS
      const w = 0.5 * Math.pow(1 - t, 0.85)
      const bend = t * t * lean
      c.copy(base).lerp(tip, Math.pow(t, 0.7))
      const pts = i < SEGMENTS ? [-w, w] : [0]
      for (const px of pts) {
        // xoay ngọn cỏ quanh trục đứng, đặt lệch trong cụm
        pos.push(ox + px * cos - bend * sin, t * h, oz + px * sin + bend * cos)
        col.push(c.r, c.g, c.b)
      }
    }
    for (let i = 0; i < SEGMENTS - 1; i++) {
      const a = start + i * 2
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
    const last = start + (SEGMENTS - 1) * 2
    idx.push(last, last + 1, last + 2)
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  // Pháp tuyến hướng lên trời để cỏ được chiếu sáng mềm và đều
  const normals = new Float32Array(pos.length)
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  geo.setIndex(idx)
  return geo
}

export function Grass() {
  const ref = useRef<THREE.InstancedMesh>(null)

  const geometry = useMemo(() => clumpGeometry(), [])

  const material = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 })
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = timeUniform
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace(
          '#include <project_vertex>',
          /* glsl */ `
          vec4 mvPosition = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            mvPosition = instanceMatrix * mvPosition;
          #endif
          // Gió: ngọn lay nhiều, gốc đứng yên; sóng gió lan qua cánh đồng
          float k = position.y * position.y;
          float gust = sin(uTime * 1.3 + mvPosition.x * 0.18 + mvPosition.z * 0.12) * 0.5 + 0.5;
          float sway = sin(uTime * 2.6 + mvPosition.x * 0.9 + mvPosition.z * 0.7) * 0.35;
          mvPosition.x += (gust * 0.16 + sway * 0.06) * k;
          mvPosition.z += (gust * 0.07 + sway * 0.04) * k;
          mvPosition = modelViewMatrix * mvPosition;
          gl_Position = projectionMatrix * mvPosition;`,
        )
      // Không lật pháp tuyến ở mặt sau ngọn cỏ
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal = normalize(vNormal);',
      )
    }
    return mat
  }, [])

  useLayoutEffect(() => {
    const mesh = ref.current!
    const rand = mulberry32(SEED + 10)
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    const p = new THREE.Vector3()
    const s = new THREE.Vector3()
    const c = new THREE.Color()
    const R = GRASS_RADIUS
    let n = 0
    let tries = 0
    while (n < GRASS_COUNT && tries < GRASS_COUNT * 8) {
      tries++
      // Mật độ cao gần nông trại (nơi camera nhìn nhiều nhất), thưa dần ra xa
      const r = R * Math.pow(rand(), 0.75)
      const a = rand() * Math.PI * 2
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      if (Math.abs(x) < FIELD_HALF_W + 0.1 && Math.abs(z) < FIELD_HALF_D + 0.1) continue
      if (roadDistance(x, z) < 0.8) continue
      const h = getHeight(x, z)
      const [g] = getGroundWeights(x, z)
      if (rand() > g * g) continue

      // cỏ thấp dần ở rìa vùng cỏ 3D để không lộ đường viền
      const edgeFade = 1 - Math.max(0, (r - R * 0.7) / (R * 0.3))
      const height = (0.28 + rand() * 0.35) * (0.55 + g * 0.5) * (0.25 + 0.75 * edgeFade)
      const width = 0.05 + rand() * 0.03
      p.set(x, h - 0.03, z)
      e.set((rand() - 0.5) * 0.25, rand() * Math.PI * 2, (rand() - 0.5) * 0.25)
      q.setFromEuler(e)
      s.set(width, height, width)
      m.compose(p, q, s)
      mesh.setMatrixAt(n, m)
      // Màu từng cụm hơi khác nhau, thỉnh thoảng có cụm ngả vàng
      const dry = rand() < 0.12
      c.setHSL(dry ? 0.15 + rand() * 0.04 : 0.24 + rand() * 0.05, 0.5 + rand() * 0.2, dry ? 0.55 : 0.4 + rand() * 0.15)
      mesh.setColorAt(n, c)
      n++
    }
    mesh.count = n
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [])

  useFrame((_, dt) => {
    timeUniform.value += dt
  })

  return <instancedMesh ref={ref} args={[geometry, material, GRASS_COUNT]} receiveShadow frustumCulled={false} />
}
