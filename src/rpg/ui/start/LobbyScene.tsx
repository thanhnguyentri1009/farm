import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useCharacter } from '../../../shared/character/useCharacter'
import { CLASSES, CLASS_ORDER, TITLE_TRIO, type ClassId } from '../../data/classes'
import { lobby, reducedMotion, useFlow } from './flow'

/*
 * Sảnh guild buổi tối cho màn hình chính / chọn class: sàn, tường, cột, đuốc, bục đá.
 * Màn hình chính: 3 nhân vật trên 3 bục. Chọn class: một nhân vật lớn ở bục giữa; chỉ dựng class đang chọn và
 * hai class kế bên (ẩn sẵn để đổi tức thì). Cảnh riêng rất nhẹ, không tải thị trấn.
 */

const SPACING = 1.9
const STEP = 0.6 // nhân vật được chọn bước lên trước
const CAM_TIME = 0.4

const M = {
  floor: new THREE.MeshStandardMaterial({ color: '#5a4636', roughness: 0.9 }),
  wall: new THREE.MeshStandardMaterial({ color: '#6e5a48', roughness: 0.95 }),
  stone: new THREE.MeshStandardMaterial({ color: '#8d877d', roughness: 0.85 }),
  wood: new THREE.MeshStandardMaterial({ color: '#4a3423', roughness: 0.8 }),
  flame: new THREE.MeshBasicMaterial({ color: '#ffb347', toneMapped: false }),
  banner: new THREE.MeshStandardMaterial({ color: '#7a2a22', roughness: 0.9 }),
}
const G = {
  floor: new THREE.PlaneGeometry(30, 20).rotateX(-Math.PI / 2),
  wall: new THREE.PlaneGeometry(30, 9),
  pillar: new THREE.CylinderGeometry(0.35, 0.4, 6, 10),
  pedestal: new THREE.CylinderGeometry(0.7, 0.8, 0.3, 20),
  flame: new THREE.ConeGeometry(0.12, 0.35, 6),
  bracket: new THREE.BoxGeometry(0.12, 0.4, 0.12),
  banner: new THREE.PlaneGeometry(1.2, 3),
}

const isTitle = () => {
  const s = useFlow.getState().screen
  return s === 'title' || s === 'slots'
}
/** Vị trí x của nhân vật: màn hình chính theo bục của bộ ba, chọn class thì ở giữa */
const slotX = (id: ClassId) => (isTitle() ? (TITLE_TRIO.indexOf(id) - 1) * SPACING : 0)
/** Ai đang hiện: bộ ba (màn hình chính) hoặc class đang chọn */
const shown = (id: ClassId) => (isTitle() ? TITLE_TRIO.includes(id) : useFlow.getState().classId === id)
/** Ai cần dựng: đang hiện + hai class kế bên class đang chọn */
function mountedIds(classId: ClassId, title: boolean): ClassId[] {
  const i = CLASS_ORDER.indexOf(classId)
  const near = [CLASS_ORDER[(i + CLASS_ORDER.length - 1) % CLASS_ORDER.length], classId, CLASS_ORDER[(i + 1) % CLASS_ORDER.length]]
  return [...new Set([...(title ? TITLE_TRIO : []), ...near])]
}

function Hero({ id }: { id: ClassId }) {
  const c = CLASSES[id]
  const ch = useCharacter(c.modelId)
  const seen = useRef({ attack: lobby.attack, cheer: lobby.cheer })
  const z = useRef(0)
  useEffect(() => ch.setWeapon(c.weaponType), [ch, c])
  useFrame((_, dt) => {
    const selected = useFlow.getState().classId === id
    ch.root.visible = shown(id)
    if (!ch.root.visible) return
    const want = selected ? STEP : 0
    z.current = reducedMotion() ? want : z.current + (want - z.current) * Math.min(1, dt * 8)
    ch.root.position.set(slotX(id), 0.3, z.current)
    ch.root.rotation.y = lobby.yaw[id]
    const s = seen.current
    if (selected && lobby.attack !== s.attack) ch.animator.play('attack')
    if (selected && lobby.cheer !== s.cheer) ch.animator.play('cheer')
    s.attack = lobby.attack
    s.cheer = lobby.cheer
    ch.animator.update(Math.min(dt, 0.1))
  })
  return <primitive object={ch.root} />
}

/** Camera nhìn vào nhân vật đang chọn, trượt sang trong 0.4 giây; kéo chuột ngang để xoay nhân vật */
function CameraRig() {
  const { camera, gl } = useThree()
  const look = useMemo(() => new THREE.Vector3(0, 1.1, 0), [])
  useEffect(() => {
    let drag: number | null = null
    const down = (e: PointerEvent) => (drag = e.clientX)
    const move = (e: PointerEvent) => {
      if (drag === null) return
      const id = useFlow.getState().classId
      lobby.yaw[id] += (e.clientX - drag) * 0.01
      drag = e.clientX
    }
    const up = () => (drag = null)
    const el = gl.domElement
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [gl])
  useFrame((_, dt) => {
    const { classId, screen } = useFlow.getState()
    // màn hình chính: nhìn cả ba; chọn class: lệch sang nhân vật được chọn (chừa chỗ bảng bên phải)
    // màn rộng: lệch camera sang phải chừa chỗ bảng thông tin; màn hẹp (bảng nằm trên) thì nhìn thẳng
    const side = gl.domElement.clientWidth > 760 ? 0.75 : 0
    const tx = screen === 'title' || screen === 'slots' ? 0 : slotX(classId) + side
    const k = reducedMotion() ? 1 : Math.min(1, dt / (CAM_TIME / 4))
    look.x += (tx - look.x) * k
    camera.position.set(look.x, 1.55, screen === 'title' || screen === 'slots' ? 6 : 4.4)
    camera.lookAt(look)
  })
  return null
}

function Torch({ x }: { x: number }) {
  return (
    <group position={[x, 2.6, -2.9]}>
      <mesh geometry={G.bracket} material={M.wood} />
      <mesh geometry={G.flame} material={M.flame} position-y={0.35} />
      <pointLight color="#ffb060" intensity={6} distance={7} decay={1.6} position-y={0.5} />
    </group>
  )
}

function Spot() {
  const light = useRef<THREE.SpotLight>(null)
  const target = useMemo(() => new THREE.Object3D(), [])
  useFrame((_, dt) => {
    const l = light.current
    if (!l) return
    const x = slotX(useFlow.getState().classId)
    target.position.x += (x - target.position.x) * Math.min(1, dt * 10)
    target.position.set(target.position.x, 0.8, STEP)
    l.position.set(target.position.x, 5, 3)
    target.updateMatrixWorld()
  })
  return (
    <>
      <primitive object={target} />
      <spotLight ref={light} target={target} color="#fff1d6" intensity={40} angle={0.32} penumbra={0.6} distance={12} castShadow shadow-mapSize={[1024, 1024]} />
    </>
  )
}

/** Bục đá: 3 bục ở màn hình chính, 1 bục giữa khi chọn class */
function Pedestals() {
  const title = useFlow((f) => f.screen === 'title' || f.screen === 'slots')
  return (
    <>
      {(title ? [-1, 0, 1] : [0]).map((k) => (
        <mesh key={k} geometry={G.pedestal} material={M.stone} position={[k * SPACING, 0.15, 0.3]} receiveShadow castShadow />
      ))}
    </>
  )
}

function Heroes() {
  const classId = useFlow((f) => f.classId)
  const title = useFlow((f) => f.screen === 'title' || f.screen === 'slots')
  // geometry nhân vật đã cache theo ngoại hình nên gắn lại class cũ rất rẻ
  const ids = useMemo(() => mountedIds(classId, title), [classId, title])
  return (
    <>
      {ids.map((id) => (
        <Hero key={id} id={id} />
      ))}
    </>
  )
}

export function LobbyScene() {
  return (
    <>
      <color attach="background" args={['#1b130d']} />
      <fog attach="fog" args={['#1b130d', 7, 16]} />
      <ambientLight intensity={0.35} color="#ffd9b0" />
      <hemisphereLight args={['#8a86b0', '#4a3222', 0.9]} />
      {/* đèn chính trước mặt + đèn viền sau lưng: cảnh không có HDRI nên thiếu chúng thì giáp thép đen thui */}
      <directionalLight color="#ffe2bd" intensity={1.5} position={[-2.5, 3, 5]} />
      <directionalLight color="#9db4ff" intensity={1.2} position={[3, 3.5, -3]} />
      <CameraRig />
      <Spot />
      <mesh geometry={G.floor} material={M.floor} receiveShadow />
      <mesh geometry={G.wall} material={M.wall} position={[0, 4.5, -3]} />
      {[-3.6, 3.6].map((x) => (
        <mesh key={x} geometry={G.pillar} material={M.stone} position={[x, 3, -2.4]} castShadow />
      ))}
      {[-1.9, 1.9].map((x) => (
        <mesh key={x} geometry={G.banner} material={M.banner} position={[x, 3.6, -2.95]} />
      ))}
      <Torch x={-2.8} />
      <Torch x={2.8} />
      <Pedestals />
      <Heroes />
    </>
  )
}
