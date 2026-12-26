import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { windTime } from '../../shared/engine/ezTree'
import { canvasTexture } from '../../shared/engine/meshUtils'
import { mulberry32 } from '../../shared/engine/random'
import type { HerbNode } from '../data/outskirts'
import { nodeReady } from '../systems/gathering'
import { useRpg } from '../systems/rpgStore'

/*
 * Bụi thảo dược hái được: Moonleaf (lá bạc), Sunroot (hoa cam), Frostcap (cụm nấm 3D xanh băng).
 * Lá / hoa là tấm chéo vẽ canvas (như dương xỉ trong rừng); nấm dựng khối tiện (lathe) gộp một geometry màu đỉnh.
 * Mỗi loại một InstancedMesh; phát sáng nhẹ nhấp nháy để nhận ra giữa cỏ. Hái xong thì ẩn tới khi mọc lại.
 */

type Kind = 'herb-moonleaf' | 'herb-sunroot' | 'herb-frostcap'

// ─── vẽ lá ───

function leaf(g: CanvasRenderingContext2D, x: number, y: number, a: number, len: number, w: number, c0: string, c1: string, vein: string) {
  g.save()
  g.translate(x, y)
  g.rotate(a)
  const grd = g.createLinearGradient(0, 0, 0, -len)
  grd.addColorStop(0, c0)
  grd.addColorStop(1, c1)
  g.fillStyle = grd
  g.beginPath()
  g.moveTo(0, 0)
  g.bezierCurveTo(w, -len * 0.25, w * 0.9, -len * 0.75, 0, -len)
  g.bezierCurveTo(-w * 0.9, -len * 0.75, -w, -len * 0.25, 0, 0)
  g.fill()
  // gân giữa + gân phụ
  g.strokeStyle = vein
  g.lineWidth = 1.6
  g.beginPath()
  g.moveTo(0, 0)
  g.lineTo(0, -len * 0.95)
  g.stroke()
  g.lineWidth = 0.9
  for (let i = 1; i < 6; i++) {
    const t = i / 6
    g.beginPath()
    g.moveTo(0, -len * t)
    g.lineTo(w * 0.6 * (1 - t * 0.5), -len * (t + 0.1))
    g.moveTo(0, -len * t)
    g.lineTo(-w * 0.6 * (1 - t * 0.5), -len * (t + 0.1))
    g.stroke()
  }
  g.restore()
}

/** Moonleaf: khóm lá rộng màu xanh bạc, mép sáng */
function drawMoonleaf(g: CanvasRenderingContext2D) {
  g.clearRect(0, 0, 256, 256)
  const rand = mulberry32(5)
  for (let i = 0; i < 11; i++) {
    const a = -1.1 + (i / 10) * 2.2 + (rand() - 0.5) * 0.25
    const len = 120 + rand() * 90
    leaf(g, 128 + (rand() - 0.5) * 20, 252, a, len, 24 + rand() * 10, '#4f7a5a', i % 3 ? '#cfe9dc' : '#b6dcc8', 'rgba(235, 255, 245, 0.75)')
  }
}

/** Sunroot: lá mũi mác xanh đậm + chùm hoa cam vàng trên cuống, gốc củ cam lộ khỏi đất */
function drawSunroot(g: CanvasRenderingContext2D) {
  g.clearRect(0, 0, 256, 256)
  const rand = mulberry32(9)
  for (let i = 0; i < 9; i++) {
    const a = -0.9 + (i / 8) * 1.8 + (rand() - 0.5) * 0.3
    leaf(g, 128 + (rand() - 0.5) * 24, 248, a, 90 + rand() * 50, 14 + rand() * 6, '#2f5a22', '#6a9a3a', 'rgba(20, 40, 10, 0.55)')
  }
  // cuống hoa
  const heads: [number, number][] = [
    [96, 52],
    [150, 38],
    [124, 84],
    [178, 76],
  ]
  g.lineCap = 'round'
  for (const [hx, hy] of heads) {
    g.strokeStyle = '#4a6e2a'
    g.lineWidth = 3
    g.beginPath()
    g.moveTo(128, 240)
    g.quadraticCurveTo((128 + hx) / 2 + (rand() - 0.5) * 20, (240 + hy) / 2, hx, hy + 6)
    g.stroke()
  }
  // chùm hoa nhỏ: nhiều chấm cam / vàng
  for (const [hx, hy] of heads) {
    for (let k = 0; k < 26; k++) {
      const r = rand() * 16
      const a = rand() * Math.PI * 2
      const col = ['#ffb02e', '#ff8a1e', '#ffd34a', '#f06a12'][Math.floor(rand() * 4)]
      g.fillStyle = col
      g.beginPath()
      g.arc(hx + Math.cos(a) * r, hy + Math.sin(a) * r * 0.7, 3 + rand() * 2.5, 0, Math.PI * 2)
      g.fill()
    }
  }
  // củ cam ở gốc
  const root = g.createRadialGradient(124, 244, 2, 128, 248, 26)
  root.addColorStop(0, '#ffb04a')
  root.addColorStop(1, '#b4521a')
  g.fillStyle = root
  g.beginPath()
  g.ellipse(128, 250, 26, 12, 0, Math.PI, 0)
  g.fill()
}

/** 4 tấm chéo 45°, pháp tuyến hướng lên (sáng đều như bụi cây), gốc y = 0 */
function cards(w: number, h: number) {
  const parts = [0, 1, 2, 3].map((i) => new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0).rotateY((i * Math.PI) / 4))
  const g = mergeGeometries(parts)!
  parts.forEach((p) => p.dispose())
  const n = g.attributes.normal
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0)
  return g
}

function cardMaterial(map: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.12 })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windTime
    // tấm lá hai mặt: giữ nguyên pháp tuyến đã đặt, nếu không mặt sau quay xuống đất và đen kịt
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        float ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 1.1;
        float k = uv.y * uv.y;
        transformed.x += sin(uTime * 1.7 + ph) * 0.03 * k;
        transformed.z += cos(uTime * 1.4 + ph) * 0.025 * k;`,
      )
  }
  m.customProgramCacheKey = () => 'herb-cards'
  return m
}

// ─── nấm Frostcap (khối 3D) ───

function colored(g: THREE.BufferGeometry, color: (y: number, x: number, z: number) => THREE.Color) {
  const geo = g.index ? g.toNonIndexed() : g
  const p = geo.attributes.position
  const arr = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const c = color(p.getY(i), p.getX(i), p.getZ(i))
    arr.set([c.r, c.g, c.b], i * 3)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3))
  if (geo.attributes.uv) geo.deleteAttribute('uv')
  return geo
}

/** Một cụm 5 cây nấm: thân trắng ngà hơi cong, mũ vòm xanh băng mép loe, đốm trắng trên mũ */
function mushroomCluster() {
  const rand = mulberry32(31)
  const cap = new THREE.Color('#6fb6e0')
  const capTop = new THREE.Color('#bfe6ff')
  const spot = new THREE.Color('#f4fbff')
  const stem = new THREE.Color('#e8e2d0')
  const gill = new THREE.Color('#d6d0c0')
  const parts: THREE.BufferGeometry[] = []
  const capProfile = [
    [0.0, 0.0],
    [0.95, 0.02],
    [1.0, 0.1],
    [0.9, 0.35],
    [0.62, 0.62],
    [0.3, 0.8],
    [0.0, 0.85],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  const spots: [number, number, number][] = []
  for (let i = 0; i < 9; i++) {
    const a = rand() * Math.PI * 2
    const r = 0.25 + rand() * 0.55
    spots.push([Math.cos(a) * r, Math.sin(a) * r, 0.1 + rand() * 0.08])
  }
  const layout = [
    [0, 0, 0.26, 0],
    [0.13, 0.06, 0.18, 0.15],
    [-0.11, 0.09, 0.15, -0.2],
    [0.05, -0.12, 0.13, 0.25],
    [-0.08, -0.1, 0.1, -0.1],
  ]
  for (const [x, z, h, tilt] of layout) {
    const r = h * 0.5
    const st = new THREE.CylinderGeometry(r * 0.22, r * 0.3, h, 8).translate(0, h / 2, 0)
    parts.push(colored(st, () => stem))
    const c = new THREE.LatheGeometry(capProfile, 14).scale(r, r * 0.9, r).translate(0, h - r * 0.05, 0)
    parts.push(
      colored(c, (y, px, pz) => {
        const ly = (y - h) / r
        if (ly < 0.06) return gill // mặt dưới mũ
        const u = Math.atan2(pz, px)
        const rr = Math.hypot(px, pz) / r
        // đốm trắng: so với vài điểm cố định trên mũ
        for (const [sx, sz, sr] of spots) if (Math.hypot(Math.cos(u) * rr - sx, Math.sin(u) * rr - sz) < sr) return spot
        return cap.clone().lerp(capTop, Math.min(1, ly * 1.1))
      }),
    )
    for (const g of parts.slice(-2)) g.rotateZ(tilt).rotateX(tilt * 0.6).translate(x, 0, z)
  }
  const g = mergeGeometries(parts)!
  parts.forEach((p) => p.dispose())
  return g
}

const MUSH_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, emissive: '#3a86c0', emissiveIntensity: 0.18 })

// ─── component ───

type Art = { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial; size: [number, number] }

function buildArt(): Record<Kind, Art> {
  return {
    'herb-moonleaf': { geometry: cards(0.7, 0.62), material: cardMaterial(canvasTexture(256, 256, drawMoonleaf)), size: [0.9, 1.15] },
    'herb-sunroot': { geometry: cards(0.66, 0.66), material: cardMaterial(canvasTexture(256, 256, drawSunroot)), size: [0.9, 1.15] },
    'herb-frostcap': { geometry: mushroomCluster(), material: MUSH_MAT, size: [1.1, 1.5] },
  }
}

function HerbKind({ art, list }: { art: Art; list: HerbNode[] }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const nodes = useRpg((s) => s.game.nodes)
  const clock = useRpg((s) => Math.floor(s.game.clock / 10))
  // tỉ lệ / hướng cố định theo vị trí (không đổi giữa các lần hái)
  const base = useMemo(
    () =>
      list.map((h) => {
        const r = mulberry32(Math.round(h.x * 131 + h.z * 71))
        return { s: art.size[0] + r() * (art.size[1] - art.size[0]), rot: r() * Math.PI * 2 }
      }),
    [list, art],
  )
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const g = useRpg.getState().game
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const up = new THREE.Vector3(0, 1, 0)
    list.forEach((h, i) => {
      // đã hái: thu về 0 (ẩn) tới khi mọc lại
      const s = nodeReady(g, h.key) ? base[i].s : 0
      q.setFromAxisAngle(up, base[i].rot)
      mesh.setMatrixAt(i, m.compose(new THREE.Vector3(h.x, h.y ?? 0, h.z), q, new THREE.Vector3(s, s, s)))
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [list, base, nodes, clock])
  return <instancedMesh ref={ref} args={[art.geometry, art.material, list.length]} castShadow={art.material === MUSH_MAT} receiveShadow />
}

export function Herbs({ herbs }: { herbs: HerbNode[] }) {
  const art = useMemo(() => buildArt(), [])
  useLayoutEffect(
    () => () => {
      for (const a of Object.values(art)) {
        a.geometry.dispose()
        if (a.material !== MUSH_MAT) {
          a.material.map?.dispose()
          a.material.dispose()
        }
      }
    },
    [art],
  )
  const groups = useMemo(() => {
    const out = new Map<Kind, HerbNode[]>()
    for (const h of herbs) {
      const k = (h.herb in art ? h.herb : 'herb-moonleaf') as Kind
      out.set(k, [...(out.get(k) ?? []), h])
    }
    return [...out]
  }, [herbs, art])
  // phát sáng nhấp nháy nhẹ: chỉ đổi một số trên vài vật liệu
  useFrame(({ clock }) => {
    const k = 0.5 + Math.sin(clock.elapsedTime * 2.2) * 0.5
    art['herb-moonleaf'].material.emissiveIntensity = 0.08 + k * 0.12
    art['herb-sunroot'].material.emissiveIntensity = 0.08 + k * 0.12
    MUSH_MAT.emissiveIntensity = 0.12 + k * 0.2
  })
  return (
    <>
      {groups.map(([k, list]) => (
        <HerbKind key={k} art={art[k]} list={list} />
      ))}
    </>
  )
}
