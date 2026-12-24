import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useCharacter } from '../../../shared/character/useCharacter'
import { CLASSES, CLASS_ORDER, type ClassId } from '../../data/classes'
import { lobby, reducedMotion, useFlow } from './flow'

/*
 * Sảnh guild buổi tối cho màn hình chính / chọn class: sàn, tường, cột, đuốc, 3 bục đá.
 * Cảnh riêng rất nhẹ (vài mesh + 3 nhân vật), không tải thị trấn.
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

const slotX = (id: ClassId) => (CLASS_ORDER.indexOf(id) - 1) * SPACING

function Hero({ id }: { id: ClassId }) {
  const c = CLASSES[id]
  const ch = useCharacter(c.modelId, { weapons: true })
  const seen = useRef({ attack: lobby.attack, cheer: lobby.cheer })
  const z = useRef(0)
  useEffect(() => ch.setWeapon(c.weaponType), [ch, c])
  useFrame((_, dt) => {
    const selected = useFlow.getState().classId === id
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
    const tx = screen === 'title' || screen === 'slots' ? 0 : slotX(classId) + 0.9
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

export function LobbyScene() {
  return (
    <>
      <color attach="background" args={['#1b130d']} />
      <fog attach="fog" args={['#1b130d', 7, 16]} />
      <ambientLight intensity={0.35} color="#ffd9b0" />
      <hemisphereLight args={['#6a5a8a', '#2a1a10', 0.35]} />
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
      {CLASS_ORDER.map((id) => (
        <group key={id}>
          <mesh geometry={G.pedestal} material={M.stone} position={[slotX(id), 0.15, 0.3]} receiveShadow castShadow />
          <Hero id={id} />
        </group>
      ))}
    </>
  )
}
