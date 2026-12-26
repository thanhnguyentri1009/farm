import { Suspense, useEffect, useMemo, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { useCharacter } from '../../shared/character/useCharacter'
import type { CharacterInstance, WeaponKind } from '../../shared/character/characterLoader'
import type { LookId } from '../../shared/character/rig/looks'
import { CHARACTER_ANIMATIONS, type CharState } from '../../shared/character/characterAnimations'

/*
 * Trang thử nhân vật (chỉ bản dev, mở bằng ?dev=characters): xoay quanh, bấm từng trạng thái,
 * phát clip gốc, kéo tốc độ di chuyển, bật hiển thị xương.
 */

const CAST: { model: LookId; weapon: WeaponKind | null; label: string }[] = [
  { model: 'warrior', weapon: 'sword', label: 'Warrior' },
  { model: 'ranger', weapon: 'bow', label: 'Archer' },
  { model: 'mage', weapon: 'staff', label: 'Mage' },
  { model: 'assassin', weapon: 'dagger', label: 'Assassin' },
  { model: 'guardian', weapon: 'mace', label: 'Guardian' },
  { model: 'summoner', weapon: 'tome', label: 'Summoner' },
  { model: 'healer', weapon: 'holy', label: 'Priest' },
  { model: 'guard', weapon: null, label: 'Guard' },
  { model: 'armorer', weapon: null, label: 'Armorer' },
  { model: 'elder', weapon: null, label: 'Elder' },
  { model: 'matron', weapon: null, label: 'Matron' },
  { model: 'smith', weapon: null, label: 'Smith' },
  { model: 'merchant', weapon: null, label: 'Merchant' },
  { model: 'scholar', weapon: null, label: 'Scholar' },
  { model: 'traveler', weapon: null, label: 'Traveler' },
  { model: 'villager', weapon: null, label: 'Villager' },
  { model: 'villager2', weapon: null, label: 'Villager 2' },
]
const STATES = Object.keys(CHARACTER_ANIMATIONS) as CharState[]
type Lab = { speed: number; inst: (CharacterInstance | null)[] }

function LabCharacter({ i, lab, selected, bones }: { i: number; lab: Lab; selected: boolean; bones: boolean }) {
  const c = CAST[i]
  const ch = useCharacter(c.model)
  const helper = useMemo(() => new THREE.SkeletonHelper(ch.root), [ch])
  useEffect(() => {
    ch.setWeapon(c.weapon)
    ch.root.position.set((i - 1) * 1.1, 0, 0)
    lab.inst[i] = ch
  }, [ch, c, i, lab])
  useFrame((_, dt) => {
    if (selected) ch.animator.setMotion(lab.speed)
    ch.animator.update(dt)
  })
  return (
    <>
      <primitive object={ch.root} />
      {bones && selected && <primitive object={helper} />}
    </>
  )
}

export default function CharacterLab() {
  const [lab] = useState<Lab>(() => ({ speed: 0, inst: CAST.map(() => null) }))
  const [sel, setSel] = useState(0)
  const [speed, setSpeed] = useState(0)
  const [bones, setBones] = useState(false)
  const [clips, setClips] = useState<string[]>([])
  const cur = () => lab.inst[sel]
  useEffect(() => {
    const t = setInterval(() => {
      const a = lab.inst[0]?.animator
      if (a) {
        setClips([...a.clips.keys()].sort())
        clearInterval(t)
      }
    }, 200)
    return () => clearInterval(t)
  }, [lab])
  return (
    <>
      <Canvas shadows camera={{ position: [0, 1.6, 5], fov: 45 }}>
        <color attach="background" args={['#2b2f36']} />
        <hemisphereLight args={['#fff4e0', '#404040', 0.9]} />
        <directionalLight position={[3, 6, 4]} intensity={2} castShadow />
        <mesh rotation-x={-Math.PI / 2} receiveShadow>
          <planeGeometry args={[20, 20]} />
          <meshStandardMaterial color="#6a6458" />
        </mesh>
        <gridHelper args={[20, 20, '#888', '#555']} position-y={0.002} />
        {/* mốc 1.75 m để so chiều cao */}
        <mesh position={[2.6, 0.875, 0]}>
          <boxGeometry args={[0.05, 1.75, 0.05]} />
          <meshBasicMaterial color="#ffd34d" />
        </mesh>
        <Suspense fallback={null}>
          {CAST.map((_, i) => (
            <LabCharacter key={i} i={i} lab={lab} selected={i === sel} bones={bones} />
          ))}
        </Suspense>
        <OrbitControls target={[0, 0.9, 0]} />
      </Canvas>
      <div className="rpg-lab">
        <h3>Character lab</h3>
        <div>
          {CAST.map((c, i) => (
            <button key={c.model} className={i === sel ? 'on' : ''} onClick={() => setSel(i)}>{c.label}</button>
          ))}
        </div>
        <h4>States</h4>
        <div>
          {STATES.map((s) => (
            <button key={s} onClick={() => (s === 'mine' ? cur()?.animator.setHolding(true) : cur()?.animator.play(s))}>{s}</button>
          ))}
          <button onClick={() => { cur()?.animator.setHolding(false); cur()?.animator.revive() }}>reset</button>
        </div>
        <h4>Move speed: {speed.toFixed(1)} m/s</h4>
        <input type="range" min={0} max={6.5} step={0.1} value={speed} onChange={(e) => { lab.speed = Number(e.target.value); setSpeed(lab.speed) }} />
        <label><input type="checkbox" checked={bones} onChange={(e) => setBones(e.target.checked)} /> Show bones</label>
        <h4>Raw clips</h4>
        <div className="clips">
          {clips.map((c) => (
            <button key={c} onClick={() => cur()?.animator.playRaw(c)}>{c}</button>
          ))}
          <button onClick={() => cur()?.animator.playRaw(null)}>back to states</button>
        </div>
      </div>
    </>
  )
}
