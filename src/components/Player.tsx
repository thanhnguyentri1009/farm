import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useAnimations, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { IS_MOBILE, PLAYER, PLOT_COLS, PLOT_ROWS, SUN_DIRECTION, TILE_SIZE } from '../game/config'
import { attachDesktopInput, input } from '../game/input'
import { getHeight } from '../game/terrain'
import { useFarm } from '../game/store'

const MODEL_URL = '/assets/models/character.glb'
const MODEL_YAW_OFFSET = 0 // model gốc quay mặt về +z
const MODEL_SCALE = 0.72 // nhân vật chibi cao khoảng 1.6m
// Tên hoạt ảnh trong model KayKit
const ANIM = { idle: 'Idle', walk: 'Walking_A', run: 'Running_A', work: 'Interact' }
// Bỏ vũ khí đi kèm model gốc, chỉ giữ người
const HIDDEN_PARTS = ['Knife', 'Knife_Offhand', '1H_Crossbow', '2H_Crossbow', 'Throwable']
const WORLD_LIMIT = 330 // không cho đi quá chân núi
const WIDTH = PLOT_COLS * TILE_SIZE
const DEPTH = PLOT_ROWS * TILE_SIZE
const CAMERA_TARGET_HEIGHT = 1.1 // camera nhìn vào khoảng vai nhân vật

// Vị trí bắt đầu; có thể ghi đè bằng ?pos=x,z&yaw=độ&pitch=độ trên URL (tiện khi kiểm tra)
const params = new URLSearchParams(location.search)
const posParam = params.get('pos')?.split(',').map(Number)
const validPos = posParam?.length === 2 && posParam.every(Number.isFinite)
const START = { x: validPos ? posParam![0] : PLAYER.start.x, z: validPos ? posParam![1] : PLAYER.start.z }
if (params.has('yaw')) input.yaw = (Number(params.get('yaw')) * Math.PI) / 180 || 0
if (params.has('pitch')) input.pitch = (Number(params.get('pitch')) * Math.PI) / 180 || input.pitch

/** Ô ruộng ngay trước mặt nhân vật, hoặc null nếu không đứng cạnh ruộng */
function tileInFront(x: number, z: number, facing: number): number | null {
  const fx = x + Math.sin(facing) * 0.9
  const fz = z + Math.cos(facing) * 0.9
  const col = Math.floor((fx + WIDTH / 2) / TILE_SIZE)
  const row = Math.floor((fz + DEPTH / 2) / TILE_SIZE)
  if (col < 0 || row < 0 || col >= PLOT_COLS || row >= PLOT_ROWS) return null
  return row * PLOT_COLS + col
}

/** Nhân vật góc nhìn thứ ba: đi trên mặt đất, camera bám sau lưng, cuốc ô đất trước mặt */
export function Player() {
  const gl = useThree((st) => st.gl)
  const body = useRef<THREE.Group>(null)
  const sun = useRef<THREE.DirectionalLight>(null)
  const state = useRef({
    pos: new THREE.Vector3(START.x, getHeight(START.x, START.z), START.z),
    // hướng mặt nhân vật: mặc định quay lưng về camera (?face=độ để đặt khác khi kiểm tra)
    facing: params.has('face') ? (Number(params.get('face')) * Math.PI) / 180 || 0 : input.yaw + Math.PI,
    speed: 0,
    anim: '' as string,
    busy: 0, // đang làm động tác cuốc (giây còn lại)
    camPos: new THREE.Vector3(),
  })

  const { scene, animations } = useGLTF(MODEL_URL)
  const { actions } = useAnimations(animations, body)

  useEffect(() => {
    scene.traverse((o) => {
      if (HIDDEN_PARTS.includes(o.name)) o.visible = false
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true
        o.receiveShadow = true
      }
    })
  }, [scene])

  useEffect(() => {
    if (IS_MOBILE) return
    return attachDesktopInput(gl.domElement)
  }, [gl])

  const play = (name: string, once = false) => {
    const s = state.current
    const next = actions[name]
    if (!next) return
    // Hoạt ảnh lặp có thể bị dừng từ bên ngoài (vd. StrictMode dọn effect), nên kiểm tra nó còn chạy không
    if (s.anim === name && (once || next.isRunning())) return
    const prev = s.anim && s.anim !== name ? actions[s.anim] : null
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity)
    next.clampWhenFinished = once
    next.reset().setEffectiveWeight(1).fadeIn(0.2).play()
    prev?.fadeOut(0.25)
    s.anim = name
  }

  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const s = state.current
    const p = s.pos

    // Hướng di chuyển tính theo hướng camera
    const len = Math.min(1, Math.hypot(input.moveX, input.moveZ))
    s.busy = Math.max(0, s.busy - dt)
    const target = len > 0.05 && s.busy === 0 ? (input.run ? PLAYER.runSpeed : PLAYER.walkSpeed) * len : 0
    s.speed += (target - s.speed) * Math.min(1, dt * 8)
    if (len > 0.05 && s.busy === 0) {
      const sin = Math.sin(input.yaw)
      const cos = Math.cos(input.yaw)
      // camera ở phía +z cục bộ, nên "tiến" là -z theo hướng camera
      const dx = input.moveX * cos - input.moveZ * sin
      const dz = -input.moveX * sin - input.moveZ * cos
      const want = Math.atan2(dx, dz)
      // quay người mượt về hướng đi
      let diff = want - s.facing
      diff = Math.atan2(Math.sin(diff), Math.cos(diff))
      s.facing += diff * Math.min(1, dt * 10)
    }
    if (s.speed > 0.01) {
      p.x += Math.sin(s.facing) * s.speed * dt
      p.z += Math.cos(s.facing) * s.speed * dt
      const r = Math.hypot(p.x, p.z)
      if (r > WORLD_LIMIT) {
        p.x *= WORLD_LIMIT / r
        p.z *= WORLD_LIMIT / r
      }
    }
    p.y += (getHeight(p.x, p.z) - p.y) * Math.min(1, dt * 15)

    if (body.current) {
      body.current.position.copy(p)
      body.current.rotation.y = s.facing + MODEL_YAW_OFFSET
    }

    // Hoạt ảnh: cuốc / đứng / đi / chạy, tốc độ hoạt ảnh khớp tốc độ di chuyển
    if (s.busy > 0) play(ANIM.work, true)
    else if (s.speed < 0.3) play(ANIM.idle)
    else if (s.speed < PLAYER.walkSpeed + 0.8) play(ANIM.walk)
    else play(ANIM.run)
    const walkA = actions[ANIM.walk]
    const runA = actions[ANIM.run]
    if (walkA) walkA.timeScale = Math.max(0.5, s.speed / PLAYER.walkSpeed)
    if (runA) runA.timeScale = Math.max(0.6, s.speed / PLAYER.runSpeed)

    // Camera bám sau lưng: xoay quanh nhân vật theo yaw / pitch, không chui xuống đất
    const look = new THREE.Vector3(p.x, p.y + CAMERA_TARGET_HEIGHT, p.z)
    const d = input.distance
    const want = new THREE.Vector3(
      look.x + Math.sin(input.yaw) * Math.cos(input.pitch) * d,
      look.y - Math.sin(input.pitch) * d,
      look.z + Math.cos(input.yaw) * Math.cos(input.pitch) * d,
    )
    want.y = Math.max(want.y, getHeight(want.x, want.z) + 0.4)
    if (s.camPos.lengthSq() === 0) s.camPos.copy(want)
    s.camPos.lerp(want, Math.min(1, dt * 12))
    camera.position.copy(s.camPos)
    camera.lookAt(look)

    // Ô ruộng trước mặt nhân vật
    const aim = tileInFront(p.x, p.z, s.facing)
    const farm = useFarm.getState()
    if (farm.aimTile !== aim) farm.setAim(aim)
    if (input.actionQueued) {
      input.actionQueued = false
      if (aim !== null && s.busy === 0) {
        farm.toggleTile(aim)
        s.busy = 0.8
      }
    }

    // Mặt trời đi theo nhân vật để luôn có bóng đổ quanh chỗ đang đứng
    if (sun.current) {
      const sx = Math.round(p.x / 4) * 4
      const sz = Math.round(p.z / 4) * 4
      sun.current.target.position.set(sx, 0, sz)
      sun.current.position.set(sx + SUN_DIRECTION[0] * 100, SUN_DIRECTION[1] * 100, sz + SUN_DIRECTION[2] * 100)
      sun.current.target.updateMatrixWorld()
    }
  })

  return (
    <>
      <group ref={body} scale={MODEL_SCALE}>
        <primitive object={scene} />
      </group>
      <directionalLight
        ref={sun}
        color="#fff1dc"
        intensity={3.2}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-40}
        shadow-camera-right={40}
        shadow-camera-top={40}
        shadow-camera-bottom={-40}
        shadow-camera-near={1}
        shadow-camera-far={260}
        shadow-bias={-0.0003}
        shadow-normalBias={0.04}
      />
    </>
  )
}

useGLTF.preload(MODEL_URL)
