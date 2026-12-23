import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import {
  FARM_STALL,
  IS_MOBILE,
  PLAYER,
  SHOP_REACH,
  SUN_COLOR,
  SUN_DIRECTION,
  SUN_INTENSITY,
  TILE_SIZE,
} from '../game/config'
import { attachDesktopInput, input } from '../game/input'
import { getHeight } from '../game/terrain'
import { resolveCollisions } from '../game/colliders'
import { gridIndex, heldBike, heldPlantable, heldRod, tileCenter, useFarm, type ShopKind } from '../game/store'
import { ANIMALS, type Animal } from '../game/animals'
import { motions } from '../game/animalMotion'
import { allIds, areaRect, canPlace, defOf, distToRect, dropOrWarn, live, usePlacement, type BuildingId, type Rect } from '../game/placement'
import { ChibiFarmer, WORK_TIME, type BikeMotion, type ChibiMotion } from './ChibiFarmer'
import { Bicycle } from './Bicycle'
import { BIKES } from '../game/bikes'
import { WHEEL_R } from '../game/bikeModel'
import { TOWN_SHOP_RECTS } from '../game/town'
import { keepOnIsland } from '../game/island'
import { PIER, RIVER, inWater, onPier, riverCenterX } from '../game/river'
import { useFishing } from '../game/fishing'
import { FishingLine } from './Fishing'

const PLAYER_RADIUS = 0.3 // bề ngang nhân vật khi va chạm
const CAMERA_TARGET_HEIGHT = 1.1 // camera nhìn vào khoảng vai nhân vật
const GEAR = 2.4 // bánh xe quay bao nhiêu vòng mỗi vòng đạp
const TOWN_SHOPS = Object.entries(TOWN_SHOP_RECTS) as [ShopKind, (typeof TOWN_SHOP_RECTS)['bike']][]
// Vùng tương tác của gian hàng nông trại (toạ độ thế giới)
const FARM_STALL_RECT: Rect = { cx: FARM_STALL.x, cz: FARM_STALL.z - 0.5, hw: 1.75, hd: 1.5, rot: 0 }

// Vị trí bắt đầu; có thể ghi đè bằng ?pos=x,z&yaw=độ&pitch=độ trên URL (tiện khi kiểm tra)
const params = new URLSearchParams(location.search)
const posParam = params.get('pos')?.split(',').map(Number)
const validPos = posParam?.length === 2 && posParam.every(Number.isFinite)
const START = { x: validPos ? posParam![0] : PLAYER.start.x, z: validPos ? posParam![1] : PLAYER.start.z }
if (params.has('yaw')) input.yaw = (Number(params.get('yaw')) * Math.PI) / 180 || 0
if (params.has('dist')) input.distance = Number(params.get('dist')) || input.distance
if (params.has('pitch')) input.pitch = (Number(params.get('pitch')) * Math.PI) / 180 || input.pitch
// ?carry=house|barn|shop: nhấc sẵn công trình đó (tiện khi kiểm tra)
const carryParam = params.get('carry') as BuildingId | null
if (carryParam && carryParam in live) {
  const b = usePlacement.getState()
  b.setTarget(carryParam)
  b.pickUp()
}

/**
 * Ô đất ngay trước mặt nhân vật (ở đâu trong vườn cũng được), hoặc null.
 * Tay không thì chỉ nhắm vào ô đã có đất (để thu hoạch); không nhắm chỗ có công trình.
 */
function tileInFront(x: number, z: number, facing: number, holding: boolean, plots: unknown[]): number | null {
  const i = gridIndex(x + Math.sin(facing) * 0.9, z + Math.cos(facing) * 0.9)
  if (i === null) return null
  if (plots[i]) return i
  if (!holding) return null
  const [cx, cz] = tileCenter(i)
  for (const id of allIds()) if (distToRect(cx, cz, areaRect(id, live[id])) < TILE_SIZE * 0.5) return null
  return i
}

/** Con vật gần điểm ngay trước mặt nhân vật, hoặc null */
function animalInFront(x: number, z: number, facing: number, animals: Animal[]): number | null {
  const fx = x + Math.sin(facing) * 0.7
  const fz = z + Math.cos(facing) * 0.7
  let best: number | null = null
  let bestD = 0.9
  for (const a of animals) {
    const m = motions.get(a.id)
    if (!m) continue
    const d = Math.hypot(m.x - fx, m.z - fz) - ANIMALS[a.kind].radius
    if (d < bestD) {
      bestD = d
      best = a.id
    }
  }
  return best
}

/** Mặt đất dưới chân: trên cầu câu thì là mặt ván */
function groundAt(x: number, z: number) {
  const h = getHeight(x, z)
  return onPier(x, z) ? Math.max(h, PIER.deckY) : h
}

/** Không lội xuống sông: trên cầu câu thì không bước ra khỏi mép ván, trên bờ thì dừng ở mép nước */
function keepOutOfRiver(p: THREE.Vector3, oldX: number, oldZ: number) {
  if (onPier(p.x, p.z) || !inWater(p.x, p.z, 0.15)) return
  if (onPier(oldX, oldZ)) {
    p.z = Math.max(PIER.z - PIER.halfW + 0.05, Math.min(PIER.z + PIER.halfW - 0.05, p.z))
    p.x = Math.max(PIER.x0 + 0.05, p.x)
    if (onPier(p.x, p.z)) return
  }
  const c = riverCenterX(p.z)
  p.x = c + Math.sign(p.x - c || 1) * (RIVER.halfWidth + 0.15)
}

/** Chỗ thả phao trước mặt (mặt nước cách 2–4.5 m), hoặc null nếu không đứng trước sông */
function castSpot(x: number, z: number, facing: number) {
  for (const d of [3.2, 2.4, 4.2]) {
    const tx = x + Math.sin(facing) * d
    const tz = z + Math.cos(facing) * d
    if (inWater(tx, tz, -0.6)) return { x: tx, z: tz }
  }
  return null
}

/** Chế độ xây dựng, mỗi khung hình */
function updateBuild(p: THREE.Vector3, build: ReturnType<typeof usePlacement.getState>) {
  if (build.carrying) {
    // công trình đi theo trước mặt (theo hướng camera), bám lưới 0.5 m
    const id = build.carrying
    const a = defOf(id).area
    const reach = Math.max(a.w, a.d) / 2 + 1.4
    const l = live[id]
    // camera nằm phía sau theo hướng yaw → phía trước mặt là hướng ngược lại
    l.x = Math.round((p.x - Math.sin(input.yaw) * reach) * 2) / 2
    l.z = Math.round((p.z - Math.cos(input.yaw) * reach) * 2) / 2
    const ok = canPlace(id, l)
    if (ok !== build.valid) build.setValid(ok)
    return
  }
  let best: BuildingId | null = null
  let bestD = 3.5 // đứng cách công trình trong khoảng này là bấm G nhấc được
  for (const id of allIds()) {
    const d = distToRect(p.x, p.z, areaRect(id, live[id]))
    if (d < bestD) {
      bestD = d
      best = id
    }
  }
  if (build.target !== best) build.setTarget(best)
}


/** Nhân vật góc nhìn thứ ba: đi trên mặt đất, camera bám sau lưng, cuốc ô đất trước mặt */
export function Player() {
  const gl = useThree((st) => st.gl)
  const body = useRef<THREE.Group>(null)
  const sun = useRef<THREE.DirectionalLight>(null)
  const rodTip = useRef<THREE.Group>(null)
  const state = useRef<ChibiMotion & BikeMotion & { pos: THREE.Vector3; facing: number; camPos: THREE.Vector3 }>({
    pos: new THREE.Vector3(START.x, getHeight(START.x, START.z), START.z),
    // hướng mặt nhân vật: mặc định quay lưng về camera (?face=độ để đặt khác khi kiểm tra)
    facing: params.has('face') ? (Number(params.get('face')) * Math.PI) / 180 || 0 : input.yaw + Math.PI,
    speed: 0,
    busy: 0, // đang làm động tác cuốc (giây còn lại)
    camPos: new THREE.Vector3(),
    fishing: 'idle',
    holdingRod: null,
    riding: null,
    pedal: 0,
    wheel: 0,
  })

  useEffect(() => {
    if (IS_MOBILE) return
    return attachDesktopInput(gl.domElement)
  }, [gl])

  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const s = state.current
    const p = s.pos

    // Hướng di chuyển tính theo hướng camera
    const farm = useFarm.getState()
    // Đang mở cửa hàng thì đứng yên
    const len = farm.shopOpen ? 0 : Math.min(1, Math.hypot(input.moveX, input.moveZ))
    // Câu cá: đi chỗ khác là thu cần
    const fishing = useFishing.getState()
    fishing.tick(performance.now())
    if (len > 0.3 && fishing.phase !== 'idle') fishing.cancel()
    const fishingState = useFishing.getState()
    s.fishing = fishingState.phase
    // khi đang câu mà đã bỏ cần khỏi tay: giữ màu từ castRod để rod không đổi màu giữa chừng
    s.holdingRod = heldRod(farm) ?? (fishingState.phase !== 'idle' ? fishingState.castRod : null)
    s.busy = Math.max(0, s.busy - dt)
    // cầm xe đạp trên tay = đang đạp xe
    s.riding = heldBike(farm)
    const top = s.riding ? BIKES[s.riding].speed : input.run ? PLAYER.runSpeed : PLAYER.walkSpeed
    const target = len > 0.05 && s.busy === 0 ? top * len : 0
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
      // xe đạp ôm cua rộng hơn đi bộ
      s.facing += diff * Math.min(1, dt * (s.riding ? 5 : 10))
    }
    if (s.riding) {
      s.wheel += (s.speed * dt) / WHEEL_R
      s.pedal = s.wheel / GEAR
    }
    if (s.speed > 0.01) {
      const oldX = p.x
      const oldZ = p.z
      p.x += Math.sin(s.facing) * s.speed * dt
      p.z += Math.cos(s.facing) * s.speed * dt
      // Đi khắp đảo, dừng ở mép nước bãi biển
      keepOnIsland(p, 0.6)
      // Không đi xuyên vật thể (nhà, kho, quầy hàng, đá, đồ đạc)
      const out = resolveCollisions(p.x, p.z, PLAYER_RADIUS)
      p.x = out.x
      p.z = out.z
      keepOutOfRiver(p, oldX, oldZ)
    }
    p.y += (groundAt(p.x, p.z) - p.y) * Math.min(1, dt * 15)

    if (body.current) {
      body.current.position.copy(p)
      body.current.rotation.y = s.facing
    }

    // Camera bám sau lưng: xoay quanh nhân vật theo yaw / pitch, không chui xuống đất
    const look = new THREE.Vector3(p.x, p.y + CAMERA_TARGET_HEIGHT, p.z)
    const d = input.distance
    const want = new THREE.Vector3(
      look.x + Math.sin(input.yaw) * Math.cos(input.pitch) * d,
      look.y - Math.sin(input.pitch) * d,
      look.z + Math.cos(input.yaw) * Math.cos(input.pitch) * d,
    )
    want.y = Math.max(want.y, Math.max(groundAt(want.x, want.z), RIVER.waterY) + 0.4)
    if (s.camPos.lengthSq() === 0) s.camPos.copy(want)
    s.camPos.lerp(want, Math.min(1, dt * 12))
    camera.position.copy(s.camPos)
    camera.lookAt(look)

    if (import.meta.env.DEV) (window as unknown as { __player: unknown }).__player = s
    const build = usePlacement.getState()
    // Con vật ngay trước mặt (để thu trứng / len / sữa) được ưu tiên hơn ô đất
    const movingSoil = farm.carryPlot !== null
    // đang đạp xe thì không làm ruộng, không cho ăn, không câu cá
    const riding = s.riding !== null
    const pet = build.carrying || movingSoil || riding ? null : animalInFront(p.x, p.z, s.facing, farm.animals)
    if (farm.aimAnimal !== pet) farm.setAimAnimal(pet)
    // Ô ruộng trước mặt nhân vật
    const aim = build.carrying || pet !== null || riding ? null : tileInFront(p.x, p.z, s.facing, heldPlantable(farm) !== null || movingSoil, farm.plots)
    if (farm.aimTile !== aim) farm.setAim(aim)
    // Đứng sát quầy (phía nào cũng được) thì vào được cửa hàng đó
    let near: ShopKind | null = null
    if (!build.carrying) {
      if (distToRect(p.x, p.z, FARM_STALL_RECT) < SHOP_REACH) near = 'farmstall'
      for (const [k, r] of TOWN_SHOPS) if (distToRect(p.x, p.z, r) < SHOP_REACH) near = k
    }
    if (farm.nearShop !== near) farm.setNearShop(near)
    // Đứng trước sông, tay không làm gì khác: có thể quăng cần
    const spot = build.carrying || movingSoil || riding || pet !== null || aim !== null || near ? null : castSpot(p.x, p.z, s.facing)
    if (fishing.canCast !== !!spot) useFishing.setState({ canCast: !!spot })

    // luôn biết công trình đang đứng gần, để bấm G là nhấc lên ngay
    updateBuild(p, build)

    if (input.actionQueued) {
      input.actionQueued = false
      // đang khiêng công trình: bấm chuột = đặt xuống
      if (build.carrying) dropOrWarn()
      // đang dời ô đất: bấm chuột = đặt xuống
      else if (movingSoil) farm.dropPlot(aim)
      // Đang câu: bấm để giật cần / kéo cá
      else if (useFishing.getState().phase !== 'idle') useFishing.getState().action()
      // Thu sản phẩm của con vật trước mặt
      else if (!farm.shopOpen && pet !== null) farm.collect(pet)
      // Quăng cần xuống sông trước mặt
      else if (!farm.shopOpen && spot) useFishing.getState().cast(p.x, p.z, spot.x, spot.z)
      // Đặt đất / gieo hạt / thu hoạch ô trước mặt (kèm động tác cuốc)
      else if (!farm.shopOpen && aim !== null && s.busy === 0 && farm.useTile(aim)) s.busy = WORK_TIME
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
      <group ref={body} visible={!params.has("hideplayer")}>
        <ChibiFarmer motion={state} rodTip={rodTip} />
        <Bicycle motion={state} />
      </group>
      <FishingLine rodTip={rodTip} />
      <directionalLight
        ref={sun}
        color={SUN_COLOR}
        intensity={SUN_INTENSITY}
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
