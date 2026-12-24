import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { canvasTexture } from '../../shared/engine/meshUtils'
import { battle } from './battle'
import { pc } from './playerCombat'
import { player } from './playerState'
import { clearFx, FX_COLORS, FX_KINDS, FX_SIZE, fxAlive, fxPools, spark, stepFx, type FxKind } from './skillFx'

/*
 * Vẽ hiệu ứng kỹ năng: mỗi hình dạng một InstancedMesh (tối đa 6 draw call, 0 khi không có gì), không đổ bóng, không thêm đèn.
 * Cộng thêm khiên Iron Guard bám theo người chơi và vệt sáng sau đạn.
 */

const glowTex = canvasTexture(64, 64, (g) => {
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  r.addColorStop(0, '#fff')
  r.addColorStop(0.25, 'rgba(255,255,255,0.75)')
  r.addColorStop(0.6, 'rgba(255,255,255,0.18)')
  r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 64, 64)
})

const runeTex = canvasTexture(256, 256, (g) => {
  g.translate(128, 128)
  g.strokeStyle = g.fillStyle = '#fff'
  const circle = (r: number, w: number) => {
    g.lineWidth = w
    g.beginPath()
    g.arc(0, 0, r, 0, Math.PI * 2)
    g.stroke()
  }
  circle(122, 5)
  circle(98, 3)
  circle(46, 3)
  g.lineWidth = 3
  // hai tam giác lồng nhau
  for (const o of [0, Math.PI]) {
    g.beginPath()
    for (let i = 0; i <= 3; i++) g.lineTo(Math.sin(o + (i * Math.PI * 2) / 3) * 98, Math.cos(o + (i * Math.PI * 2) / 3) * 98)
    g.stroke()
  }
  g.font = '700 18px serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const glyphs = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊ'
  ;[...glyphs].forEach((ch, i) => {
    g.save()
    g.rotate((i / glyphs.length) * Math.PI * 2)
    g.fillText(ch, 0, -110)
    g.restore()
  })
})

/** Dải tam giác từ hai hàng điểm (kiếm khí, tia sét) */
function strip(n: number, at: (i: number) => [number, number, number, number, number, number]) {
  const pos: number[] = []
  const idx: number[] = []
  for (let i = 0; i < n; i++) {
    pos.push(...at(i))
    if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  return g
}

/** Trăng khuyết nằm ngang, bụng hướng +z, nhọn dần hai đầu */
const SLASH_GEO = strip(25, (i) => {
  const u = (i / 24) * 2 - 1
  const a = u * 1.35
  const r = 1 - 0.34 * Math.cos((u * Math.PI) / 2)
  return [Math.sin(a), 0, Math.cos(a), Math.sin(a) * r, 0, Math.cos(a) * r]
})

const ZIG = [0, 0.09, -0.07, 0.12, -0.04, 0.08, -0.11, 0.05, 0]
const BOLT_GEO = strip(ZIG.length, (i) => [ZIG[i] - 0.05, i / (ZIG.length - 1), 0, ZIG[i] + 0.05, i / (ZIG.length - 1), 0])

const SPIKE_GEO = (() => {
  const g = new THREE.ConeGeometry(1, 1, 5, 1, true).translate(0, 0.5, 0)
  // chân đậm, đỉnh sáng: có khối mà không cần ánh sáng
  const p = g.getAttribute('position')
  const col = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) col.fill(p.getY(i) > 0.5 ? 1.5 : 0.45 + 0.25 * ((i % 5) / 4), i * 3, i * 3 + 3)
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
})()

/** Sóng xung kích: mép ngoài sáng, tan dần vào trong (cộng sáng nên đen = trong suốt) */
const RING_GEO = (() => {
  const g = new THREE.RingGeometry(0.62, 1, 40, 1).rotateX(-Math.PI / 2)
  const n = g.getAttribute('position').count
  const col = new Float32Array(n * 3).fill(0)
  col.fill(1, (n / 2) * 3) // nửa sau là vòng đỉnh ngoài
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
})()

const glow = (o: THREE.MeshBasicMaterialParameters = {}) =>
  new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false, ...o })

const GEO: Record<FxKind, THREE.BufferGeometry> = {
  spark: new THREE.PlaneGeometry(1, 1),
  ring: RING_GEO,
  rune: new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
  slash: SLASH_GEO,
  bolt: BOLT_GEO,
  spike: SPIKE_GEO,
}
const MAT: Record<FxKind, THREE.Material> = {
  spark: glow({ map: glowTex }),
  ring: glow({ vertexColors: true }),
  rune: glow({ map: runeTex }),
  slash: glow(),
  bolt: glow(),
  spike: glow({ vertexColors: true, blending: THREE.NormalBlending, opacity: 0.88 }),
}
const SHIELD_GEO = new THREE.IcosahedronGeometry(1.15, 1)
const SHIELD_MAT = glow({ color: '#ffc53d', wireframe: true, opacity: 0.45 })

const TRAIL_STEP = 1 / 45
const UP = new THREE.Vector3(0, 1, 0)

/** Vệt sáng sau đạn của người chơi + luồng gió khi đang Wind Step */
function emitTrails() {
  const base = player.y
  for (const s of battle.shots) {
    if (!s.alive || !s.player) continue
    const c = s.explode ? FX_COLORS.fire : s.poison ? FX_COLORS.venom : s.kind === 2 ? FX_COLORS.arcane : FX_COLORS.leaf
    const j = () => (Math.random() - 0.5) * (s.explode ? 1.6 : 0.5)
    spark(s.x, base + s.y, s.z, j(), j(), j(), 0, s.explode ? 0.4 : 0.25, s.explode ? 1.1 : 0.45, c)
    if (s.explode) spark(s.x, base + s.y, s.z, 0, 0, 0, 0, 0.08, 1.5, FX_COLORS.ember)
  }
  if (pc.windUntil > battle.time) spark(player.x + (Math.random() - 0.5) * 0.6, base + Math.random() * 1.2, player.z + (Math.random() - 0.5) * 0.6, 0, 0.4, 0, 0, 0.5, 0.3, FX_COLORS.wind)
}

export function SkillFxView() {
  const meshes = useRef<Partial<Record<FxKind, THREE.InstancedMesh | null>>>({})
  const shield = useRef<THREE.Mesh>(null)
  const trail = useRef(0)
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(0, 0, 0, 'YXZ'), p: new THREE.Vector3(), s: new THREE.Vector3(), c: new THREE.Color() }), [])

  useLayoutEffect(() => {
    clearFx()
    // tạo sẵn màu theo instance để shader không phải biên dịch lại ở lần tung chiêu đầu
    for (const k of FX_KINDS) {
      const mesh = meshes.current[k]
      if (!mesh) continue
      for (let i = 0; i < FX_SIZE[k]; i++) mesh.setColorAt(i, FX_COLORS.white)
      mesh.count = 0
    }
  }, [])

  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    trail.current += dt
    if (trail.current >= TRAIL_STEP) {
      trail.current %= TRAIL_STEP
      emitTrails()
    }
    stepFx(dt)
    const { m, q, e, p, s, c } = tmp
    for (const k of FX_KINDS) {
      const mesh = meshes.current[k]
      if (!mesh) continue
      let n = 0
      for (const f of fxPools[k]) {
        if (!fxAlive(f)) continue
        const u = f.t / f.dur
        const size = f.s0 + (f.s1 - f.s0) * (1 - (1 - u) * (1 - u))
        let fade = 1 - u * u
        if (k === 'spark') {
          q.copy(camera.quaternion)
          s.setScalar(size)
        } else if (k === 'bolt') {
          // quay quanh trục đứng về phía camera; lật trái phải để tia sét nhấp nháy
          q.setFromAxisAngle(UP, Math.atan2(camera.position.x - f.x, camera.position.z - f.z))
          s.set((Math.floor(f.t * 40 + f.rot) % 2 ? 1 : -1) * size * 1.6, f.h, 1)
        } else if (k === 'spike') {
          e.set(f.tilt, f.rot, 0)
          q.setFromEuler(e)
          // gai băng vọt lên rồi tan; mũi tên (h < 0) giữ nguyên cỡ
          const g = f.h < 0 ? 1 : Math.min(1, f.t / 0.1) * Math.min(1, (1 - u) / 0.3)
          s.set(size * g, f.h * g, size * g)
          fade = 1
        } else {
          e.set(0, f.rot, f.tilt)
          q.setFromEuler(e)
          s.setScalar(size)
          if (k === 'rune') fade = Math.min(1, u * 8) * Math.min(1, (1 - u) * 2.5)
        }
        m.compose(p.set(f.x, f.y, f.z), q, s)
        mesh.setMatrixAt(n, m)
        mesh.setColorAt(n, c.setRGB(f.r * fade, f.g * fade, f.b * fade))
        n++
      }
      // không có gì để vẽ: khỏi gửi lại buffer lên GPU
      if (n === 0 && mesh.count === 0) continue
      mesh.count = n
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
    const sh = shield.current
    if (sh) {
      sh.visible = pc.guardUntil > battle.time
      sh.position.set(player.x, player.y + 0.95, player.z)
      sh.rotation.y += dt * 0.9
    }
  })

  return (
    <>
      {FX_KINDS.map((k) => (
        <instancedMesh
          key={k}
          ref={(r) => {
            meshes.current[k] = r
          }}
          args={[GEO[k], MAT[k], FX_SIZE[k]]}
          frustumCulled={false}
          renderOrder={k === 'spark' ? 3 : 2}
        />
      ))}
      <mesh ref={shield} geometry={SHIELD_GEO} material={SHIELD_MAT} visible={false} />
    </>
  )
}
