import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useGLTF } from '@react-three/drei'
import { PLAYER } from '../engine/config'
import { extractGaits, sampleGait, type GaitPose } from './gait'
import { hairCapGeometry, hairLockGeometries, hairMaterials as HAIR } from './farmerHair'
import type { FishPhase } from '../../farm/state/fishingStore'
import { type RodId } from '../../farm/data/fish'
import type { BikeId } from '../../farm/data/bikes'
import { CRANK, GRIP, SADDLE } from '../../farm/world/bikeModel'
import { EYE, browGeometry, eyeballGeometry, faceMaterials as F, headGeometry, onFace } from './farmerHead'

/** Xe đang đạp; `pedal`: góc giò đạp, `wheel`: góc bánh xe (radian, tăng khi đi tới) */
export type BikeMotion = { riding: BikeId | null; pedal: number; wheel: number }
/** Trạng thái chuyển động mà Player cập nhật mỗi khung hình */
export type ChibiMotion = { speed: number; busy: number; fishing?: FishPhase; holdingRod?: RodId | null } & Partial<BikeMotion>
/** Thời gian một nhát cuốc (giây) */
export const WORK_TIME = 0.8

// ---------- Vật liệu & texture vẽ bằng canvas ----------

function canvasTexture(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, rx = 1, ry = 1) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  draw(c.getContext('2d')!, size)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(rx, ry)
  t.anisotropy = 8
  return t
}

// Vải caro đỏ của áo
const plaidTex = canvasTexture(
  64,
  (g, s) => {
    g.fillStyle = '#cf3b30'
    g.fillRect(0, 0, s, s)
    g.fillStyle = 'rgba(110,18,18,0.5)'
    g.fillRect(0, 22, s, 14)
    g.fillRect(22, 0, 14, s)
    g.fillStyle = 'rgba(255,235,225,0.45)'
    g.fillRect(0, 48, s, 3)
    g.fillRect(48, 0, 3, s)
    g.fillStyle = 'rgba(70,10,10,0.35)'
    g.fillRect(0, 4, s, 3)
    g.fillRect(4, 0, 3, s)
  },
  3,
  2,
)

// Vải bò của quần yếm
const denimTex = canvasTexture(
  64,
  (g, s) => {
    g.fillStyle = '#4673b9'
    g.fillRect(0, 0, s, s)
    for (let i = 0; i < 500; i++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(20,40,90,0.12)'
      g.fillRect(Math.random() * s, Math.random() * s, 2, 1)
    }
  },
  2,
  2,
)

// Rơm đan của mũ
const strawTex = canvasTexture(
  128,
  (g, s) => {
    g.fillStyle = '#e6c27a'
    g.fillRect(0, 0, s, s)
    g.lineWidth = 2
    for (let i = 0; i < s; i += 6) {
      g.strokeStyle = i % 12 ? 'rgba(150,100,40,0.35)' : 'rgba(255,244,200,0.45)'
      g.beginPath()
      g.moveTo(0, i)
      g.lineTo(s, i)
      g.stroke()
    }
    g.lineWidth = 1
    for (let i = 0; i < s; i += 8) {
      g.strokeStyle = 'rgba(140,95,35,0.25)'
      g.beginPath()
      g.moveTo(i, 0)
      g.lineTo(i, s)
      g.stroke()
    }
  },
  8,
  2,
)

const mat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra })

const M = {
  denim: mat('#ffffff', { map: denimTex }),
  patch: mat('#86a8dc'),
  plaid: mat('#ffffff', { map: plaidTex }),
  boot: mat('#f4b81e', { roughness: 0.45 }),
  sole: mat('#8a5a2b'),
  glove: mat('#dcd4c2'),
  straw: mat('#ffffff', { map: strawTex, side: THREE.DoubleSide }),
  band: mat('#c62f2a', { roughness: 0.6 }),
  chick: mat('#ffd83d', { roughness: 0.7 }),
  beak: mat('#f39221', { roughness: 0.5 }),
  leaf: mat('#5dbb4f', { roughness: 0.6 }),
  button: mat('#e2b443', { metalness: 0.6, roughness: 0.35 }),
  wood: mat('#9a6a3c'),
  metal: mat('#9aa3a8', { metalness: 0.7, roughness: 0.35 }),
  cork: mat('#c9a06a', { roughness: 0.9 }),
  rod: mat('#3d5a8a', { roughness: 0.4 }), // fiberglass (mặc định)
  rodBamboo:     mat('#c8955c', { roughness: 0.85 }),
  rodFiberglass: mat('#4c8ae0', { roughness: 0.40 }),
  rodGolden:     mat('#f0d050', { roughness: 0.10, metalness: 0.65 }),
  black: mat('#1b1b1b', { roughness: 0.3 }),
}

// Vành mũ hơi cụp xuống
const BRIM_PROFILE = [
  new THREE.Vector2(0.16, 0.005),
  new THREE.Vector2(0.28, -0.005),
  new THREE.Vector2(0.4, -0.03),
  new THREE.Vector2(0.48, -0.075),
  new THREE.Vector2(0.495, -0.09),
]

// Chi tiết mặt đặt bám theo bề mặt đầu đã nặn
const EYE_SIDES = ([1, -1] as const).map((side) => {
  const socket = onFace(EYE.x * side, EYE.y)
  return {
    side,
    center: [socket.x, socket.y, socket.z - EYE.radius * 0.42] as [number, number, number],
    brow: browGeometry(side),
    nostril: onFace(0.011 * side, -0.089, -0.0035),
  }
})
const EYEBALL = eyeballGeometry(EYE.radius)
// Hai đốm sáng trên mắt (to phía trên-ngoài, nhỏ phía dưới), nằm sát mặt nhãn cầu, dưới mí mắt
const SPARKLES = [
  { x: 0.32, y: 0.36, r: 0.24 },
  { x: -0.28, y: -0.3, r: 0.1 },
].map(({ x, y, r }) => {
  const n = new THREE.Vector3(x, y, Math.sqrt(1 - x * x - y * y))
  return {
    pos: n.clone().multiplyScalar(EYE.radius * 1.012),
    rot: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n),
    r: r * EYE.radius,
  }
})
const LID_OPEN = 0.78 // mép mí trên tính từ đỉnh nhãn cầu (radian)
const LID_BLINK = 1.45 // góc xoay thêm khi nhắm mắt

// ---------- Tư thế & hoạt ảnh ----------

const REST = {
  hipY: 0,
  hipZ: 0,
  lean: 0,
  twist: 0,
  legL: 0,
  legR: 0,
  kneeL: 0,
  kneeR: 0,
  armL: 0,
  armR: 0,
  elbowL: -0.15,
  elbowR: -0.15,
  spreadL: 0.12,
  spreadR: -0.12,
  headX: 0,
  headY: 0,
  headZ: 0,
}
type Pose = typeof REST
type PartName =
  | 'hips'
  | 'torso'
  | 'head'
  | 'legL'
  | 'legR'
  | 'kneeL'
  | 'kneeR'
  | 'armL'
  | 'armR'
  | 'elbowL'
  | 'elbowR'
  | 'hoe'
  | 'rod'
  | 'eyeL'
  | 'eyeR'
  | 'lidL'
  | 'lidR'
  | 'chick'
  | 'chickHead'

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const hash = (n: number) => {
  const v = Math.sin(n * 12.9898) * 43758.5453
  return v - Math.floor(v)
}

const HIP_HEIGHT = 0.5
// Chiều dài chân: hông → gối, gối → đế ủng (để tính chân đặt lên bàn đạp)
const THIGH = 0.17
const SHIN = 0.33
const RIDE_LEAN = 0.35 // cúi người tới tay lái
const RIDE_HIP = { y: SADDLE.y, z: SADDLE.z }

/**
 * Góc đùi và gối để đế ủng chạm điểm (fy, fz) khi hông ở (hy, hz): IK hai đoạn trong mặt phẳng dọc.
 * Ghi vào out[0] (đùi, âm = đưa tới trước) và out[1] (gối, dương = gập ra sau).
 */
const ik: [number, number] = [0, 0]
function legIk(hy: number, hz: number, fy: number, fz: number) {
  const down = hy - fy
  const fwd = fz - hz
  const d = Math.min(THIGH + SHIN - 0.005, Math.max(SHIN - THIGH + 0.01, Math.hypot(down, fwd)))
  const phi = Math.atan2(fwd, down)
  const alpha = Math.acos((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d))
  const beta = Math.acos((THIGH * THIGH + SHIN * SHIN - d * d) / (2 * THIGH * SHIN))
  ik[0] = -(phi + alpha)
  ik[1] = Math.PI - beta
  return ik
}

// Dáng đi / chạy: hoạt ảnh motion-capture (rig Mixamo) chỉ dùng để lấy góc khớp, không hiển thị model
const GAIT_URL = '/assets/models/farmer-anims.glb'
// Quãng đường mỗi chu kỳ bước (m) của chibi: chỉnh để chân không trượt so với tốc độ di chuyển
const STRIDE = { walk: 1.35, run: 2.1 }
const LIMB_KEYS = ['legL', 'legR', 'kneeL', 'kneeR', 'armL', 'armR', 'elbowL', 'elbowR', 'twist'] as const
const gw = {} as GaitPose
const gr = {} as GaitPose
const gm = {} as GaitPose
function mixGait(a: GaitPose, b: GaitPose, k: number) {
  for (const key in a) gm[key as keyof GaitPose] = mix(a[key as keyof GaitPose], b[key as keyof GaitPose], k)
  return gm
}

/** Nhân vật chibi nông dân dựng bằng khối 3D, có hoạt ảnh đứng / đi / chạy / cuốc đất. Quay mặt về +z, gốc ở chân. */
export function ChibiFarmer({ motion, rodTip }: { motion: RefObject<ChibiMotion>; rodTip?: RefObject<THREE.Group | null> }) {
  const root = useRef<THREE.Group>(null)
  const parts = useRef<Partial<Record<PartName, THREE.Object3D>>>({})
  const anim = useRef({ time: 0, phase: 0, pose: { ...REST }, lookX: 0, lookY: 0, fishPhase: 'idle' as FishPhase, fishT: 0 })
  const rodBody = useRef<THREE.Mesh>(null)
  const gaitSrc = useGLTF(GAIT_URL)
  const gaits = useMemo(() => extractGaits(gaitSrc.scene, gaitSrc.animations), [gaitSrc])
  // độ nghiêng thân trung bình lúc đi: coi là thẳng lưng, chỉ giữ phần dao động + nghiêng thêm khi chạy
  const gaitRestLean = useMemo(() => gaits.Walk.frames.reduce((s, f) => s + f.lean, 0) / gaits.Walk.frames.length, [gaits])
  const part = (name: PartName) => (o: THREE.Object3D | null) => {
    if (o) parts.current[name] = o
  }

  useEffect(() => {
    root.current?.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true
    })
  }, [])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const a = anim.current
    const m = motion.current
    const p = parts.current
    a.time += dt
    const t = a.time

    const tgt: Pose = { ...REST }
    const moving = clamp01((m.speed - 0.15) / 0.6)
    const runK = clamp01((m.speed - PLAYER.walkSpeed) / (PLAYER.runSpeed - PLAYER.walkSpeed))
    let follow = 16 // tốc độ bám theo tư thế đích
    const fish = m.fishing ?? 'idle'
    if (fish !== a.fishPhase) {
      a.fishPhase = fish
      a.fishT = 0
    }
    a.fishT += dt

    if (m.riding) {
      // Đạp xe: ngồi trên yên, chân bám theo bàn đạp, tay nắm ghi đông
      tgt.hipY = RIDE_HIP.y - HIP_HEIGHT
      tgt.hipZ = RIDE_HIP.z
      tgt.lean = RIDE_LEAN
      const c = m.pedal ?? 0
      const py = Math.cos(c) * CRANK.arm
      const pz = Math.sin(c) * CRANK.arm
      // bàn đạp trái (x > 0) ở nửa vòng ngược với bàn đạp phải
      const l = legIk(RIDE_HIP.y, RIDE_HIP.z, CRANK.y - py + 0.01, CRANK.z - pz)
      tgt.legL = l[0]
      tgt.kneeL = l[1]
      const r = legIk(RIDE_HIP.y, RIDE_HIP.z, CRANK.y + py + 0.01, CRANK.z + pz)
      tgt.legR = r[0]
      tgt.kneeR = r[1]
      // vai (đã cúi người) → tay nắm
      const sy = RIDE_HIP.y + 0.31 * Math.cos(RIDE_LEAN)
      const sz = RIDE_HIP.z + 0.31 * Math.sin(RIDE_LEAN)
      const arm = -(Math.atan2(GRIP.z - sz, sy - GRIP.y) + RIDE_LEAN)
      tgt.armL = tgt.armR = arm
      tgt.elbowL = tgt.elbowR = -0.15
      tgt.spreadL = tgt.spreadR = 0
      tgt.headX = -0.2
      follow = 40
    } else if (fish !== 'idle' && m.busy === 0) {
      // Câu cá: tay phải cầm cần chĩa ra trước, tay trái đặt ở ống cuộn dây
      let arm = -1.0
      if (fish === 'casting') {
        // vung cần ra sau đầu rồi quăng tới
        const u = a.fishT / 0.65
        arm = mix(mix(-1.0, -2.6, smooth(0, 0.3, u)), -0.9, smooth(0.35, 0.65, u))
        follow = 30
      } else if (fish === 'waiting') arm = -1.0 + Math.sin(t * 1.5) * 0.03
      else if (fish === 'bite') arm = -1.05 + Math.sin(t * 38) * 0.07
      else if (fish === 'reel') {
        arm = -1.3 + Math.sin(t * 7) * 0.08
        tgt.lean = -0.12
      }
      tgt.armR = arm
      tgt.elbowR = -0.5
      tgt.spreadR = 0.05
      tgt.armL = fish === 'reel' ? -0.95 + Math.sin(t * 14) * 0.18 : -0.85
      tgt.elbowL = -0.9
      tgt.spreadL = 0.35
      tgt.headX = 0.12
      tgt.hipY = Math.sin(t * 2.2) * 0.004
    } else if (m.busy > 0) {
      // Cuốc đất: giơ cuốc qua đầu → bổ xuống → giữ → về tư thế đứng
      const u = 1 - m.busy / WORK_TIME
      const raise = smooth(0, 0.4, u)
      const strike = smooth(0.42, 0.55, u)
      const back = smooth(0.82, 1, u)
      const arm = mix(mix(mix(-0.3, -2.7, raise), -0.85, strike), 0, back)
      const down = strike * (1 - back)
      tgt.armL = tgt.armR = arm
      tgt.elbowL = tgt.elbowR = -0.2
      tgt.spreadL = -0.25
      tgt.spreadR = 0.25
      tgt.lean = mix(mix(0, -0.12, raise), 0.38, strike) * (1 - back)
      tgt.legL = tgt.legR = -0.3 * down
      tgt.kneeL = tgt.kneeR = 0.5 * down
      tgt.hipY = -0.04 * down
      tgt.headX = 0.25 * down - 0.1 * raise * (1 - strike)
      follow = 30
    } else {
      // Đi / chạy: góc khớp lấy từ motion-capture (Walk / Run), nhịp bước theo tốc độ thật
      const stride = mix(STRIDE.walk, STRIDE.run, runK) // mét mỗi chu kỳ 2 bước
      a.phase += moving > 0 ? (dt * m.speed) / stride : 0
      const g = mixGait(sampleGait(gaits.Walk, a.phase, gw), sampleGait(gaits.Run, a.phase, gr), runK)
      for (const key of LIMB_KEYS) tgt[key] = mix(tgt[key], g[key], moving)
      tgt.hipY = g.hipY * HIP_HEIGHT * moving
      tgt.lean = (g.lean - gaitRestLean) * moving
      tgt.headX = -0.1 * runK
      follow = mix(16, 40, moving)

      // Đứng yên: thở, đung đưa tay, nhìn quanh
      const idle = 1 - moving
      const breath = Math.sin(t * 2.2)
      tgt.hipY += breath * 0.005 * idle
      tgt.spreadL += breath * 0.03 * idle
      tgt.spreadR -= breath * 0.03 * idle
      tgt.headY = Math.sin(t * 0.45) * 0.3 * idle
      tgt.headX += Math.sin(t * 0.7) * 0.05 * idle
      tgt.headZ = Math.sin(t * 0.33) * 0.06 * idle
    }

    const k = 1 - Math.exp(-dt * follow)
    const pose = a.pose
    for (const key in pose) {
      const kk = key as keyof Pose
      pose[kk] += (tgt[kk] - pose[kk]) * k
    }

    // Gán tư thế vào các khớp
    if (p.hips) p.hips.position.set(0, HIP_HEIGHT + pose.hipY, pose.hipZ)
    p.torso?.rotation.set(pose.lean, pose.twist, 0)
    p.head?.rotation.set(pose.headX - pose.lean * 0.4, pose.headY - pose.twist * 0.6, pose.headZ)
    p.legL?.rotation.set(pose.legL, 0, 0)
    p.legR?.rotation.set(pose.legR, 0, 0)
    p.kneeL?.rotation.set(pose.kneeL, 0, 0)
    p.kneeR?.rotation.set(pose.kneeR, 0, 0)
    p.armL?.rotation.set(pose.armL, 0, pose.spreadL)
    p.armR?.rotation.set(pose.armR, 0, pose.spreadR)
    p.elbowL?.rotation.set(pose.elbowL, 0, 0)
    p.elbowR?.rotation.set(pose.elbowR, 0, 0)
    if (p.hoe) p.hoe.visible = m.busy > 0
    if (p.rod) p.rod.visible = (fish !== 'idle' || !!m.holdingRod) && m.busy === 0
    if (rodBody.current) {
      const want = m.holdingRod === 'bamboo' ? M.rodBamboo : m.holdingRod === 'golden' ? M.rodGolden : M.rodFiberglass
      if (rodBody.current.material !== want) rodBody.current.material = want
    }

    // Chớp mắt: mí trên sập xuống rồi mở lại
    // (lệch pha 1.3s để không đang nhắm mắt ngay khung hình đầu; nhịp chớp hơi thất thường)
    const bt = (t + 1.3) % 3.7 + (hash(Math.floor((t + 1.3) / 3.7)) > 0.2 ? 0 : 1)
    const blink = bt < 0.18 ? Math.sin((bt / 0.18) * Math.PI) : 0
    p.lidL?.rotation.set(blink * LID_BLINK, 0, 0)
    p.lidR?.rotation.set(blink * LID_BLINK, 0, 0)

    // Đảo mắt: mỗi lúc liếc một hướng, liếc nhanh rồi giữ
    const glance = Math.floor(t / 1.9)
    const wantY = (hash(glance) - 0.5) * 0.25 + pose.headY * 0.15
    const wantX = (hash(glance + 0.37) - 0.5) * 0.1
    const ek = 1 - Math.exp(-dt * 25)
    a.lookY += (wantY - a.lookY) * ek
    a.lookX += (wantX - a.lookX) * ek
    p.eyeL?.rotation.set(a.lookX, a.lookY, 0)
    p.eyeR?.rotation.set(a.lookX, a.lookY, 0)

    // Gà con trên mũ: thỉnh thoảng nhảy, quay đầu, nảy theo bước chân
    if (p.chick) {
      const hop = Math.max(0, Math.sin(t * 1.3)) ** 14 * 0.05 * (1 - moving)
      p.chick.position.y = 0.245 + hop + Math.abs(Math.sin(a.phase * Math.PI * 2)) * 0.015 * moving
      p.chick.rotation.z = Math.sin(a.phase * Math.PI * 2) * 0.12 * moving
    }
    p.chickHead?.rotation.set(0, Math.sin(t * 0.9) ** 3 * 0.8, 0)
  })

  return (
    <group ref={root}>
      <group ref={part('hips')} position-y={HIP_HEIGHT}>
        {/* Chân: đùi → gối → ống chân + ủng vàng */}
        {([1, -1] as const).map((side) => (
          <group key={side} ref={part(side > 0 ? 'legL' : 'legR')} position-x={0.1 * side}>
            <mesh position-y={-0.07} material={M.denim}>
              <capsuleGeometry args={[0.08, 0.06, 4, 12]} />
            </mesh>
            <group ref={part(side > 0 ? 'kneeL' : 'kneeR')} position-y={-0.17}>
              <mesh position-y={-0.05} material={M.denim}>
                <capsuleGeometry args={[0.075, 0.05, 4, 12]} />
              </mesh>
              {side > 0 && (
                <mesh position={[0.01, -0.04, 0.07]} rotation-x={-0.2} material={M.patch}>
                  <boxGeometry args={[0.07, 0.07, 0.01]} />
                </mesh>
              )}
              <mesh position-y={-0.22} material={M.boot}>
                <cylinderGeometry args={[0.09, 0.085, 0.14, 16]} />
              </mesh>
              <mesh position-y={-0.15} rotation-x={Math.PI / 2} material={M.boot}>
                <torusGeometry args={[0.088, 0.02, 8, 18]} />
              </mesh>
              <mesh position={[0, -0.285, 0.04]} scale={[1, 0.6, 1.3]} material={M.boot}>
                <sphereGeometry args={[0.09, 16, 12]} />
              </mesh>
              <mesh position={[0, -0.325, 0.03]} material={M.sole}>
                <cylinderGeometry args={[0.092, 0.092, 0.02, 16]} />
              </mesh>
            </group>
          </group>
        ))}

        {/* Thân: quần yếm xanh + áo caro đỏ */}
        <group ref={part('torso')}>
          <mesh position-y={0.06} scale={[1, 0.8, 0.85]} material={M.denim}>
            <sphereGeometry args={[0.2, 20, 14]} />
          </mesh>
          <mesh position-y={0.1} scale={[1, 1, 0.85]} material={M.denim}>
            <cylinderGeometry args={[0.2, 0.205, 0.12, 20]} />
          </mesh>
          <mesh position-y={0.24} scale={[1, 1, 0.85]} material={M.plaid}>
            <cylinderGeometry args={[0.17, 0.2, 0.22, 20]} />
          </mesh>
          <mesh position-y={0.34} scale={[1, 0.5, 0.85]} material={M.plaid}>
            <sphereGeometry args={[0.175, 20, 12]} />
          </mesh>
          {/* yếm trước ngực, túi vá, nút */}
          <mesh position={[0, 0.22, 0.155]} rotation-x={-0.08} material={M.denim}>
            <boxGeometry args={[0.22, 0.17, 0.04]} />
          </mesh>
          <mesh position={[0.035, 0.2, 0.178]} rotation-x={-0.08} material={M.patch}>
            <boxGeometry args={[0.08, 0.065, 0.01]} />
          </mesh>
          {([1, -1] as const).map((side) => (
            <group key={side}>
              <mesh position={[0.08 * side, 0.29, 0.172]} rotation-x={Math.PI / 2} material={M.button}>
                <cylinderGeometry args={[0.018, 0.018, 0.012, 12]} />
              </mesh>
              {/* dây đeo vắt qua vai */}
              <mesh position={[0.085 * side, 0.335, 0.11]} rotation-x={-0.7} material={M.denim}>
                <boxGeometry args={[0.045, 0.12, 0.02]} />
              </mesh>
              <mesh position={[0.085 * side, 0.27, -0.145]} rotation-x={0.25} material={M.denim}>
                <boxGeometry args={[0.045, 0.2, 0.02]} />
              </mesh>
            </group>
          ))}

          {/* Tay: vai → khuỷu → cẳng tay + găng */}
          {([1, -1] as const).map((side) => (
            <group key={side} ref={part(side > 0 ? 'armL' : 'armR')} position={[0.2 * side, 0.31, 0]}>
              <mesh position-y={-0.08} material={M.plaid}>
                <capsuleGeometry args={[0.055, 0.1, 4, 12]} />
              </mesh>
              <group ref={part(side > 0 ? 'elbowL' : 'elbowR')} position-y={-0.16}>
                <mesh position-y={-0.04} material={M.plaid}>
                  <capsuleGeometry args={[0.05, 0.06, 4, 12]} />
                </mesh>
                <mesh position-y={-0.095} material={M.glove}>
                  <cylinderGeometry args={[0.058, 0.055, 0.035, 14]} />
                </mesh>
                <mesh position-y={-0.15} scale={[0.9, 1, 0.8]} material={M.glove}>
                  <sphereGeometry args={[0.065, 14, 12]} />
                </mesh>
                <mesh position={[-0.04 * side, -0.13, 0.04]} material={M.glove}>
                  <sphereGeometry args={[0.026, 10, 8]} />
                </mesh>
                {side < 0 && (
                  // Cần câu, chỉ hiện khi đang câu cá; đầu cần (rodTip) để buộc dây câu
                  <group ref={part('rod')} position-y={-0.15} rotation-x={-0.77} visible={false}>
                    <mesh position-y={-0.02} material={M.cork}>
                      <cylinderGeometry args={[0.022, 0.022, 0.22, 8]} />
                    </mesh>
                    <mesh position={[0.035, -0.06, 0]} rotation-z={Math.PI / 2} material={M.metal}>
                      <cylinderGeometry args={[0.035, 0.035, 0.03, 12]} />
                    </mesh>
                    <mesh ref={rodBody} position-y={-0.75} material={M.rod}>
                      <cylinderGeometry args={[0.009, 0.02, 1.3, 6]} />
                    </mesh>
                    <group ref={rodTip} position-y={-1.4} />
                  </group>
                )}
                {side < 0 && (
                  // Cái cuốc, chỉ hiện khi đang cuốc đất
                  <group ref={part('hoe')} position-y={-0.15} rotation-x={-0.34} visible={false}>
                    <mesh position-y={-0.275} material={M.wood}>
                      <cylinderGeometry args={[0.018, 0.018, 0.95, 8]} />
                    </mesh>
                    <mesh position={[0, -0.74, -0.03]} material={M.metal}>
                      <cylinderGeometry args={[0.03, 0.03, 0.06, 8]} />
                    </mesh>
                    <mesh position={[0, -0.75, -0.1]} material={M.metal}>
                      <boxGeometry args={[0.17, 0.02, 0.14]} />
                    </mesh>
                  </group>
                )}
              </group>
            </group>
          ))}

          {/* Đầu */}
          <group ref={part('head')} position-y={0.58}>
            <mesh geometry={headGeometry} material={F.skin} />
            {EYE_SIDES.map(({ side, center, brow, nostril }) => (
              <group key={side}>
                {/* tai: vành ngoài + lõm trong */}
                <group position={[0.252 * side, -0.035, -0.005]} rotation-y={0.35 * side}>
                  <mesh scale={[0.42, 1, 0.78]} material={F.ear}>
                    <sphereGeometry args={[0.055, 16, 12]} />
                  </mesh>
                  <mesh position-x={0.013 * side} scale={[0.25, 0.75, 0.55]} material={F.earInner}>
                    <sphereGeometry args={[0.055, 14, 10]} />
                  </mesh>
                </group>
                {/* mắt: nhãn cầu xoay được + mí trên (chớp) + mí dưới */}
                <group position={center} scale={[1, 1.12, 0.85]}>
                  <mesh ref={part(side > 0 ? 'eyeL' : 'eyeR')} geometry={EYEBALL} material={F.eye} />
                  {/* đốm sáng long lanh: cố định theo hốc mắt, không xoay theo nhãn cầu */}
                  {SPARKLES.map((sp, i) => (
                    <mesh key={i} position={sp.pos} quaternion={sp.rot} material={F.sparkle}>
                      <circleGeometry args={[sp.r, 16]} />
                    </mesh>
                  ))}
                  <group ref={part(side > 0 ? 'lidL' : 'lidR')}>
                    <mesh material={F.lid}>
                      <sphereGeometry args={[EYE.radius * 1.08, 32, 12, 0, Math.PI * 2, 0, LID_OPEN]} />
                    </mesh>
                    <mesh
                      position-y={EYE.radius * 1.08 * Math.cos(LID_OPEN)}
                      rotation-x={Math.PI / 2}
                      material={F.lash}
                    >
                      <torusGeometry args={[EYE.radius * 1.08 * Math.sin(LID_OPEN), 0.0035, 6, 32, Math.PI]} />
                    </mesh>
                  </group>
                  <mesh rotation-x={Math.PI} material={F.lid}>
                    <sphereGeometry args={[EYE.radius * 1.06, 32, 10, 0, Math.PI * 2, 0, 0.78]} />
                  </mesh>
                </group>
                {/* lông mày */}
                <mesh geometry={brow} material={F.brow} />
                {/* lỗ mũi */}
                <mesh position={nostril} rotation={[0.6, 0, 0.5 * side]} scale={[1, 0.5, 0.8]} material={F.nostril}>
                  <sphereGeometry args={[0.0065, 10, 8]} />
                </mesh>
              </group>
            ))}

            {/* Tóc: lớp tóc ôm đầu + các lọn mái, tóc mai, đuôi gáy */}
            <mesh geometry={hairCapGeometry} material={HAIR.cap} />
            {hairLockGeometries.map((g, i) => (
              <mesh key={i} geometry={g} material={HAIR.lock} />
            ))}

            {/* Mũ rơm: vành cụp, dải đỏ, chồi lá, gà con trên đỉnh */}
            <group position={[0, 0.15, -0.01]} rotation-x={-0.18}>
              <mesh material={M.straw}>
                <latheGeometry args={[BRIM_PROFILE, 40]} />
              </mesh>
              <mesh position-y={0.05} material={M.straw}>
                <cylinderGeometry args={[0.2, 0.235, 0.1, 28]} />
              </mesh>
              <mesh position-y={0.1} scale={[1, 0.8, 1]} material={M.straw}>
                <sphereGeometry args={[0.2, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
              </mesh>
              <mesh position-y={0.035} material={M.band}>
                <cylinderGeometry args={[0.226, 0.238, 0.055, 28]} />
              </mesh>
              <group position={[0.2, 0.07, 0.08]} rotation-z={-0.3}>
                <mesh position-y={0.04} material={M.leaf}>
                  <cylinderGeometry args={[0.006, 0.008, 0.08, 6]} />
                </mesh>
                <mesh position={[0.03, 0.085, 0]} rotation-z={-0.5} scale={[1, 0.35, 0.55]} material={M.leaf}>
                  <sphereGeometry args={[0.035, 10, 8]} />
                </mesh>
                <mesh position={[-0.025, 0.075, 0]} rotation-z={0.6} scale={[1, 0.35, 0.55]} material={M.leaf}>
                  <sphereGeometry args={[0.03, 10, 8]} />
                </mesh>
              </group>
              <group ref={part('chick')} position={[0, 0.245, 0.02]}>
                <mesh position-y={0.05} scale={[1, 0.85, 1.1]} material={M.chick}>
                  <sphereGeometry args={[0.065, 16, 12]} />
                </mesh>
                {([1, -1] as const).map((side) => (
                  <mesh key={side} position={[0.06 * side, 0.05, -0.005]} scale={[0.4, 0.7, 1]} material={M.chick}>
                    <sphereGeometry args={[0.032, 10, 8]} />
                  </mesh>
                ))}
                <mesh position={[0, 0.07, -0.07]} rotation-x={-1.1} material={M.chick}>
                  <coneGeometry args={[0.025, 0.05, 8]} />
                </mesh>
                <group ref={part('chickHead')} position={[0, 0.11, 0.03]}>
                  <mesh material={M.chick}>
                    <sphereGeometry args={[0.045, 14, 12]} />
                  </mesh>
                  <mesh position={[0, -0.005, 0.05]} rotation-x={Math.PI / 2} material={M.beak}>
                    <coneGeometry args={[0.014, 0.03, 8]} />
                  </mesh>
                  {([1, -1] as const).map((side) => (
                    <mesh key={side} position={[0.022 * side, 0.01, 0.037]} material={M.black}>
                      <sphereGeometry args={[0.008, 8, 6]} />
                    </mesh>
                  ))}
                  <mesh position={[0, 0.05, 0]} rotation-z={0.3} material={M.chick}>
                    <coneGeometry args={[0.012, 0.035, 6]} />
                  </mesh>
                </group>
              </group>
            </group>
          </group>
        </group>
      </group>
    </group>
  )
}

useGLTF.preload(GAIT_URL)
