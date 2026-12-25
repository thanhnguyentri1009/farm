import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { windTime } from '../../shared/engine/ezTree'
import { canvasTexture } from '../../shared/engine/meshUtils'
import { mulberry32 } from '../../shared/engine/random'
import { OUT, trailX, type Outskirts } from '../data/outskirts'

/*
 * Hình học của rừng ngoại ô (không JSX): nền pha cỏ / đất rừng / đường mòn, tấm dương xỉ và cỏ cao, đá gồ ghề.
 * Mọi thứ dựng một lần theo bố cục đã sinh (seed), dùng lại khi vào scene lần sau.
 */

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Khoảng cách tới đường mòn (chỉ phía nam cổng) */
export const trailDist = (x: number, z: number) => (z < 1 ? Math.abs(x - trailX(z)) : 99)

// ─── nền ───

/** Lưới nền 2 m / ô; thuộc tính aMix = (độ đất rừng, độ đường mòn) theo từng đỉnh để pha texture mềm */
export function groundGeometry(l: Outskirts, w: number, d: number, cz: number) {
  const g = new THREE.PlaneGeometry(w, d, Math.round(w / 2), Math.round(d / 2)).rotateX(-Math.PI / 2).translate(0, 0, cz)
  const pos = g.attributes.position
  const mix = new Float32Array(pos.count * 2)
  const holes = [...l.camps.map((c) => ({ x: c.x, z: c.z, r: 5 })), { x: l.landmark.x, z: l.landmark.z, r: 6 }]
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const dt = trailDist(x, z)
    // nhiễu thấp tần cho mép rừng / mép đường không thẳng tắp
    const n = Math.sin(x * 0.21 + z * 0.13) * 0.5 + Math.sin(x * 0.07 - z * 0.19) * 0.7
    let forest = smooth(5 + n, 12 + n * 2, dt)
    for (const h of holes) forest *= smooth(h.r, h.r + 4, Math.hypot(x - h.x, z - h.z))
    if (z > -6) forest *= smooth(-2, -6, z) // bãi cỏ trước cổng
    if (x < OUT.x0 || x > OUT.x1 || z < OUT.z0) forest = 1
    const trail = 1 - smooth(1.3 + n * 0.25, 2.6 + n * 0.35, dt)
    mix[i * 2] = forest
    mix[i * 2 + 1] = trail
  }
  g.setAttribute('aMix', new THREE.BufferAttribute(mix, 2))
  return g
}

type GroundMaps = { grass: THREE.Texture; grassNor: THREE.Texture; dirt: THREE.Texture }

/** Vật liệu nền: cỏ PBR, dưới tán pha đất rừng (lá mục), đường mòn là đất nén sáng màu */
export function groundMaterial(m: GroundMaps, grassTint: string) {
  const mat = new THREE.MeshStandardMaterial({ map: m.grass, normalMap: m.grassNor, roughness: 0.95 })
  const uniforms = {
    uDirt: { value: m.dirt },
    uGrassTint: { value: new THREE.Color(grassTint) },
    uFloorTint: { value: new THREE.Color('#9a8668') },
    uTrailTint: { value: new THREE.Color('#d8c29a') },
  }
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aMix;\nvarying vec2 vMix;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMix = aMix;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vMix;\nuniform sampler2D uDirt;\nuniform vec3 uGrassTint;\nuniform vec3 uFloorTint;\nuniform vec3 uTrailTint;')
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        vec3 gTex = texture2D(map, vMapUv).rgb * uGrassTint;
        vec3 dTex = texture2D(uDirt, vMapUv * 0.9).rgb;
        vec3 col = mix(gTex, dTex * uFloorTint, vMix.x);
        col = mix(col, dTex * uTrailTint, vMix.y);
        diffuseColor.rgb *= col;`,
      )
  }
  mat.customProgramCacheKey = () => 'forest-ground'
  return mat
}

// ─── tầng thấp: dương xỉ + cỏ cao (tấm chéo, canvas 256 px) ───

function drawFern(g: CanvasRenderingContext2D) {
  const S = 256
  g.clearRect(0, 0, S, S)
  const rand = mulberry32(41)
  // 7 lá kép xoè từ gốc; mỗi lá là cuống cong + các lá chét nhỏ dần về ngọn
  for (let f = 0; f < 7; f++) {
    const a = -1.25 + (f / 6) * 2.5 + (rand() - 0.5) * 0.2
    const len = 150 + rand() * 70
    const bend = (a > 0 ? 1 : -1) * (0.25 + rand() * 0.25)
    g.save()
    g.translate(128, S - 4)
    for (let i = 0; i < 24; i++) {
      const t = i / 24
      const segA = a * (0.55 + t * 0.6) + bend * t * t
      const x = Math.sin(segA) * len * t
      const y = -Math.cos(segA) * len * t * 0.95
      const w = (1 - t) * 26 + 4
      const shade = 0.75 + rand() * 0.25
      g.fillStyle = `rgb(${Math.round(58 * shade)}, ${Math.round(112 * shade)}, ${Math.round(42 * shade)})`
      for (const side of [-1, 1]) {
        g.save()
        g.translate(x, y)
        g.rotate(segA + side * 1.05)
        g.beginPath()
        g.ellipse(0, -w / 2, 3.6 * (1 - t * 0.5), w / 2, 0, 0, Math.PI * 2)
        g.fill()
        g.restore()
      }
    }
    g.strokeStyle = '#3d5e26'
    g.lineWidth = 2.4
    g.beginPath()
    g.moveTo(0, 0)
    for (let i = 1; i <= 24; i++) {
      const t = i / 24
      const segA = a * (0.55 + t * 0.6) + bend * t * t
      g.lineTo(Math.sin(segA) * len * t, -Math.cos(segA) * len * t * 0.95)
    }
    g.stroke()
    g.restore()
  }
}

function drawGrass(g: CanvasRenderingContext2D) {
  const S = 256
  g.clearRect(0, 0, S, S)
  const rand = mulberry32(17)
  for (let i = 0; i < 60; i++) {
    const x0 = 40 + rand() * 176
    const h = 110 + rand() * 140
    const lean = (rand() - 0.5) * 90
    const w = 3 + rand() * 4
    const grd = g.createLinearGradient(0, S, 0, S - h)
    const k = 0.75 + rand() * 0.35
    grd.addColorStop(0, `rgb(${Math.round(52 * k)}, ${Math.round(82 * k)}, ${Math.round(34 * k)})`)
    grd.addColorStop(1, `rgb(${Math.round(150 * k)}, ${Math.round(170 * k)}, ${Math.round(88 * k)})`)
    g.fillStyle = grd
    g.beginPath()
    g.moveTo(x0 - w, S)
    g.quadraticCurveTo(x0 + lean * 0.4, S - h * 0.5, x0 + lean, S - h)
    g.quadraticCurveTo(x0 + lean * 0.4 + w * 0.4, S - h * 0.5, x0 + w, S)
    g.fill()
  }
}

/** 3 tấm chéo nhau 60°; pháp tuyến hướng lên để sáng đều; gốc ở y = 0 */
function cardsGeometry(w: number, h: number) {
  const parts = [0, 1, 2].map((i) => new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0).rotateY((i * Math.PI) / 3))
  const g = mergeGeometries(parts)!
  parts.forEach((p) => p.dispose())
  const n = g.attributes.normal
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0)
  return g
}

function cardsMaterial(map: THREE.Texture, sway: number) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9 })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windTime
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        float ph = instanceMatrix[3].x * 1.3 + instanceMatrix[3].z * 0.9;
        float k = uv.y * uv.y; // gốc đứng yên, ngọn lay
        transformed.x += sin(uTime * 1.5 + ph) * ${sway.toFixed(3)} * k;
        transformed.z += cos(uTime * 1.2 + ph) * ${(sway * 0.8).toFixed(3)} * k;`,
      )
  }
  m.customProgramCacheKey = () => `forest-cards-${sway}`
  return m
}

export type Undergrowth = { geometry: THREE.BufferGeometry; material: THREE.Material; matrices: THREE.Matrix4[] }

/** Rải dương xỉ và cỏ cao: dày dưới tán, thưa ở mép đường, chừa lòng đường, điểm hái / đào và trại quái */
export function undergrowth(l: Outskirts, count: number): { fern: Undergrowth; grass: Undergrowth } {
  const rand = mulberry32(l.zone * 977 + 13)
  const keep = [...l.ores.map((o) => ({ x: o.x, z: o.z, r: 1.6 })), ...l.herbs.map((h) => ({ x: h.x, z: h.z, r: 1.1 })), ...l.camps.map((c) => ({ x: c.x, z: c.z, r: 3.5 })), ...l.spots.map((s) => ({ x: s.x, z: s.z, r: 1.5 }))]
  const blocked = (x: number, z: number) => keep.some((k) => Math.abs(k.x - x) < k.r && Math.abs(k.z - z) < k.r) || l.logs.some((g) => Math.hypot(g.x - x, g.z - z) < 1.2)
  const fern: THREE.Matrix4[] = []
  const grass: THREE.Matrix4[] = []
  const q = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  for (let i = 0; i < count * 3 && fern.length + grass.length < count; i++) {
    const x = OUT.x0 + 2 + rand() * (OUT.x1 - OUT.x0 - 4)
    const z = OUT.z0 + 2 + rand() * (-8 - OUT.z0)
    const dt = trailDist(x, z)
    if (dt < 2.4 || (dt < 5 && rand() > 0.35) || blocked(x, z)) continue
    q.setFromAxisAngle(up, rand() * Math.PI)
    const deep = dt > 9
    const isFern = deep ? rand() < 0.62 : rand() < 0.3
    const s = isFern ? 0.75 + rand() * 0.7 : 0.7 + rand() * 0.6
    ;(isFern ? fern : grass).push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s * (0.85 + rand() * 0.3), s)))
  }
  return {
    fern: { geometry: cardsGeometry(1.2, 0.9), material: cardsMaterial(canvasTexture(256, 256, drawFern), 0.05), matrices: fern },
    grass: { geometry: cardsGeometry(0.8, 0.75), material: cardsMaterial(canvasTexture(256, 256, drawGrass), 0.07), matrices: grass },
  }
}

let kit: { fern: Omit<Undergrowth, 'matrices'>; grass: Omit<Undergrowth, 'matrices'> } | null = null

/** Hình + vật liệu dương xỉ / cỏ cao dùng chung (thế giới lớn rải theo ô); dựng một lần, giữ suốt phiên */
export function undergrowthKit() {
  if (!kit)
    kit = {
      fern: { geometry: cardsGeometry(1.2, 0.9), material: cardsMaterial(canvasTexture(256, 256, drawFern), 0.05) },
      grass: { geometry: cardsGeometry(0.8, 0.75), material: cardsMaterial(canvasTexture(256, 256, drawGrass), 0.07) },
    }
  return kit
}

// ─── đá ───

/** Khối đá tròn gồ ghề (icosahedron chia 1 lần, đẩy đỉnh theo nhiễu cố định), đáy hơi bẹt */
export function rockGeometry(seed: number, flat = 0.7) {
  const g = new THREE.IcosahedronGeometry(0.6, 1)
  const pos = g.attributes.position
  const rand = mulberry32(seed)
  // các đỉnh trùng vị trí phải đẩy giống nhau, nếu không mặt đá bị hở
  const offs = new Map<string, number>()
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`
    let k = offs.get(key)
    if (k === undefined) offs.set(key, (k = 0.78 + rand() * 0.38))
    pos.setXYZ(i, pos.getX(i) * k, Math.max(-0.25, pos.getY(i) * k * flat), pos.getZ(i) * k)
  }
  g.computeVertexNormals()
  return g
}
