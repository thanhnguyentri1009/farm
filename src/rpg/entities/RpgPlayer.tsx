import { Suspense, useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { IS_MOBILE, PLAYER, SUN_COLOR, SUN_DIRECTION, SUN_INTENSITY } from '../../shared/engine/config'
import { attachDesktopInput, input } from '../../shared/engine/input'
import { pointBlocked, resolveCollisions } from '../../shared/engine/colliders'
import { RpgAvatar } from './RpgAvatar'
import { playerFx } from './playerFx'
import { PLAZA } from '../data/town'
import { MAX_STAMINA } from '../data/progression'
import { DODGE } from '../data/skills'
import { useRpg, uiBlocking, type Interactable } from '../systems/rpgStore'
import { interact } from '../systems/interact'
import { runtime } from '../world/runtime'
import { combatInput, pc, stepPlayerCombat } from './playerCombat'
import { battle, stepShots } from './battle'
import { stepMobs } from './mobAI'
import { attackPower } from '../systems/combat'
import { playerStats } from '../systems/stats'
import { settings } from '../core/settings'
import { player, teleport } from './playerState'
import { CLASSES } from '../data/classes'

/*
 * Người chơi góc nhìn thứ ba trong thị trấn: bước mô phỏng cố định 60 Hz (đặc tả mục 18), camera bám sau lưng
 * và tự kéo lại khi bị tường che, tìm điểm tương tác gần nhất mỗi bước.
 */

const STEP = 1 / 60
const RADIUS = 0.3
const EYE = 1.1
const TURN_RATE = 12 // rad/s, xoay theo hướng ngắn nhất
const SPRINT_COST = 18 // thể lực / giây khi chạy
const STAMINA_REGEN = 22

const params = new URLSearchParams(location.search)
const pos = params.get('pos')?.split(',').map(Number)
const hasPos = pos?.length === 2 && pos.every(Number.isFinite)
// mặc định: đứng ở mép bắc quảng trường, nhìn về phía hội mạo hiểm
const START = hasPos ? { x: pos![0], z: pos![1] } : { x: PLAZA.cx, z: PLAZA.cz + 10 }
input.yaw = params.has('yaw') ? (Number(params.get('yaw')) * Math.PI) / 180 || 0 : Math.PI
if (params.has('pitch')) input.pitch = (Number(params.get('pitch')) * Math.PI) / 180 || input.pitch
if (params.has('dist')) input.distance = Number(params.get('dist')) || input.distance

const sameNear = (a: Interactable | null, b: Interactable | null) =>
  a === b || (!!a && !!b && a.kind === b.kind && a.label === b.label && (a.kind !== 'citizen' || (b.kind === 'citizen' && a.index === b.index)))

/** Trạng thái mô phỏng + camera (biến module: đổi mỗi khung hình, không qua React) */
const st = { acc: 0, stamina: MAX_STAMINA, stam: { value: MAX_STAMINA }, look: new THREE.Vector3(), want: new THREE.Vector3(), cam: new THREE.Vector3(), camReady: false }

/** Một bước mô phỏng cố định */
function step(dt: number, m: { speed: number }) {
  const rpg = useRpg.getState()
  const blocked = uiBlocking(rpg)
  const rt = runtime.current
  const mx = blocked ? 0 : input.moveX
  const mz = blocked ? 0 : input.moveZ
  const len = Math.min(1, Math.hypot(mx, mz))
  // hướng di chuyển theo camera (thế giới)
  const sin = Math.sin(input.yaw)
  const cos = Math.cos(input.yaw)
  const dirX = mx * cos - mz * sin
  const dirZ = -mx * sin - mz * cos
  st.stam.value = st.stamina
  let speedK = 1
  if (!blocked) {
    speedK = stepPlayerCombat(dt, st.stam, dirX, dirZ)
    battle.time += dt
    if (rt.combat) {
      const g = rpg.game
      const ps = playerStats(g)
      battle.pdef = ps.def
      stepMobs(dt)
      stepShots(dt, attackPower(g), ps.crit)
    } else {
      // thị trấn không có quái: chỉ cho đạn bay và vùng kỹ năng tan dần, khỏi tính chỉ số mỗi bước
      stepMobs(dt)
      stepShots(dt, 0, 0)
    }
  }
  st.stamina = st.stam.value
  if (speedK === 0) {
    // đang lăn né / lao: đi theo vector cố định, bỏ qua điều khiển
    player.x += pc.dodgeX * DODGE.speed * dt
    player.z += pc.dodgeZ * DODGE.speed * dt
    player.facing = Math.atan2(pc.dodgeX, pc.dodgeZ)
  } else {
    const sprint = input.run && len > 0.05 && st.stamina > 1 && !combatInput.block
    st.stamina = Math.max(0, Math.min(MAX_STAMINA, st.stamina + (sprint ? -SPRINT_COST : STAMINA_REGEN) * dt))
    const target = len > 0.05 ? (sprint ? PLAYER.runSpeed : PLAYER.walkSpeed * 1.25) * len * speedK : 0
    // tăng tốc tới tối đa trong ~0.15 s, dừng trong ~0.12 s (tuyến tính, không trôi)
    const rate = target > m.speed ? PLAYER.runSpeed / 0.15 : PLAYER.runSpeed / 0.12
    m.speed += Math.max(-rate * dt, Math.min(rate * dt, target - m.speed))
    if (len > 0.05) {
      const want = Math.atan2(dirX, dirZ)
      const diff = Math.atan2(Math.sin(want - player.facing), Math.cos(want - player.facing))
      player.facing += Math.max(-TURN_RATE * dt, Math.min(TURN_RATE * dt, diff))
    }
    if (m.speed > 0.01) {
      player.x += Math.sin(player.facing) * m.speed * dt
      player.z += Math.cos(player.facing) * m.speed * dt
    }
  }
  const out = resolveCollisions(player.x, player.z, RADIUS, player.y)
  player.x = out.x
  player.z = out.z
  rt.bound?.(player)
  player.y += (rt.floorAt(player.x, player.z, player.y) - player.y) * Math.min(1, dt * 15)
}

export function RpgPlayer({ outdoor }: { outdoor: boolean }) {
  const gl = useThree((s) => s.gl)
  const classId = useRpg((s) => s.game.classId)
  const body = useRef<THREE.Group>(null)
  const sun = useRef<THREE.DirectionalLight>(null)
  const motion = useRef({ speed: 0 })

  useEffect(() => {
    st.camReady = false
    player.x = START.x
    player.z = START.z
    player.y = runtime.current.floorAt(START.x, START.z, 0)
    player.facing = input.yaw + Math.PI
  }, [])

  // chuột phải: đỡ (kiếm) / ngắm (cung, gậy)
  useEffect(() => {
    if (IS_MOBILE) return
    const el = gl.domElement
    const down = (e: MouseEvent) => {
      if (e.button === 2) combatInput.block = true
    }
    const up = (e: MouseEvent) => {
      if (e.button === 2) combatInput.block = false
    }
    const menu = (e: Event) => e.preventDefault()
    el.addEventListener('mousedown', down)
    window.addEventListener('mouseup', up)
    el.addEventListener('contextmenu', menu)
    return () => {
      el.removeEventListener('mousedown', down)
      window.removeEventListener('mouseup', up)
      el.removeEventListener('contextmenu', menu)
    }
  }, [gl])

  useEffect(() => {
    if (IS_MOBILE) return
    return attachDesktopInput(gl.domElement)
  }, [gl])

  useFrame(({ camera }, rawDt) => {
    if (teleport.next) {
      const t = teleport.next
      player.x = t.x
      player.y = t.y
      player.z = t.z
      if (t.facing !== undefined) player.facing = t.facing
      motion.current.speed = 0
      playerFx.dead = false
      st.camReady = false
      teleport.next = null
    }
    st.acc = Math.min(st.acc + rawDt, 0.25)
    while (st.acc >= STEP) {
      step(STEP, motion.current)
      st.acc -= STEP
    }

    const rpg = useRpg.getState()
    const stamina = Math.round(st.stamina)
    if (rpg.stamina !== stamina) useRpg.setState({ stamina })
    const rt = runtime.current
    const area = rt.area(player.x, player.y, player.z)
    if (rpg.area !== area) useRpg.setState({ area })
    const near = rt.findNear()
    if (!sameNear(rpg.near, near)) rpg.setNear(near)
    // click khi đã khoá chuột / nút cảm ứng: nơi có quái = đánh, nơi khác = tương tác
    if (input.actionQueued) {
      input.actionQueued = false
      if (rt.combat && !uiBlocking(rpg)) combatInput.attack = true
      else interact()
    }

    if (body.current) {
      body.current.position.set(player.x, player.y, player.z)
      body.current.rotation.y = player.facing
    }

    // camera quay quanh nhân vật; kéo lại gần khi bị tường / mái che
    const look = st.look.set(player.x, player.y + EYE, player.z)
    const d = input.distance
    const want = st.want.set(
      look.x + Math.sin(input.yaw) * Math.cos(input.pitch) * d,
      look.y - Math.sin(input.pitch) * d,
      look.z + Math.cos(input.yaw) * Math.cos(input.pitch) * d,
    )
    want.y = Math.max(want.y, rt.floorAt(want.x, want.z, player.y) + 0.35)
    rt.clampCamera?.(look, want)
    for (let i = 1; i <= 12; i++) {
      const u = i / 12
      if (pointBlocked(look.x + (want.x - look.x) * u, look.y + (want.y - look.y) * u, look.z + (want.z - look.z) * u)) {
        want.lerpVectors(look, want, Math.max(0, (i - 1.5) / 12))
        break
      }
    }
    if (!st.camReady) {
      st.cam.copy(want)
      st.camReady = true
    }
    st.cam.lerp(want, Math.min(1, rawDt * 12))
    camera.position.copy(st.cam)
    // rung màn hình khi trúng đòn (tắt được trong cài đặt)
    if (battle.shake > 0) {
      battle.shake = Math.max(0, battle.shake - rawDt)
      if (settings.shake) camera.position.addScalar((Math.random() - 0.5) * battle.shake * 0.4)
    }
    camera.lookAt(look)

    // mặt trời theo người chơi (làm tròn 4 m để bóng không rung)
    const s = sun.current
    if (s) {
      const sx = Math.round(player.x / 4) * 4
      const sz = Math.round(player.z / 4) * 4
      s.target.position.set(sx, 0, sz)
      s.position.set(sx + SUN_DIRECTION[0] * 100, SUN_DIRECTION[1] * 100, sz + SUN_DIRECTION[2] * 100)
      s.target.updateMatrixWorld()
    }
    if (import.meta.env.DEV) (window as unknown as { __player: unknown }).__player = player
  })

  return (
    <>
      <group ref={body} visible={!params.has('hideplayer')}>
        <Suspense fallback={null}>
          <RpgAvatar model={CLASSES[classId].modelId} motion={motion} />
        </Suspense>
      </group>
      <directionalLight
        ref={sun}
        visible={outdoor}
        color={SUN_COLOR}
        intensity={SUN_INTENSITY}
        castShadow
        shadow-mapSize={IS_MOBILE ? [1024, 1024] : [2048, 2048]}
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
