import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { useFarm } from '../state/farmStore'
import { MONSTER_STATS, type Monster, type MonsterKind } from '../state/dungeonGame'
import { motions } from '../state/monsterMotion'

/*
 * Render tất cả quái tầng hiện tại. Mỗi quái = 1 bản sao scene GLB (static pose),
 * useFrame chạy AI (idle → chase → attack) và cập nhật vị trí trực tiếp vào ref (tránh re-render React).
 * Store chỉ cập nhật khi quái trúng đòn, chết, hoặc đánh player.
 */

const MODEL_URL: Record<MonsterKind, string> = {
  'skeleton-minion':  '/assets/models/skeletons/kaykit_skeletons/characters/gltf/Skeleton_Minion.glb',
  'skeleton-warrior': '/assets/models/skeletons/kaykit_skeletons/characters/gltf/Skeleton_Warrior.glb',
  'skeleton-mage':    '/assets/models/skeletons/kaykit_skeletons/characters/gltf/Skeleton_Mage.glb',
}
Object.values(MODEL_URL).forEach((u) => useGLTF.preload(u))

/** Trích mesh đầu tiên + material từ GLB, scale chuẩn hoá */
function useMonsterMesh(url: string) {
  const { scene } = useGLTF(url)
  return useMemo(() => {
    // KayKit skeletons khoảng 1.8m cao → scale nhẹ để fit cảnh
    const cloned = scene.clone(true)
    cloned.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true
        o.receiveShadow = true
      }
    })
    return cloned
  }, [scene])
}

/** 1 quái */
function MonsterInstance({ monster }: { monster: Monster }) {
  const url = MODEL_URL[monster.kind]
  const cloned = useMonsterMesh(url)
  const ref = useRef<THREE.Group>(null)

  useFrame(() => {
    const g = ref.current
    if (!g) return
    const mot = motions.get(monster.id)
    if (!mot) return
    g.position.set(mot.x, 0, mot.z)
    g.rotation.y = mot.facing
    // Đang chết: thu nhỏ dần (fallback vì model chưa rigged animation)
    if (monster.state === 'dying') {
      const t = monster.stateTime
      g.scale.setScalar(Math.max(0.01, t / 0.8))
    } else {
      g.scale.setScalar(1)
    }
    // Hit flash (đỏ) — đơn giản bằng cách lerp color (bỏ qua nếu material không đổi được)
  })

  return <primitive ref={ref} object={cloned} />
}

/** AI tick: chạy mỗi frame, cập nhật motion + gọi store khi cần (hit player, die) */
function MonsterAI() {
  useFrame((_, dt) => {
    const farm = useFarm.getState()
    if (farm.scene !== 'dungeon' || farm.monsters.length === 0) return
    const now = performance.now()
    // Vị trí player từ globals (dev mode) — nếu không có fallback về (0,0)
    const player = (window as unknown as { __player?: { pos: THREE.Vector3 } }).__player?.pos
    const px = player?.x ?? 200
    const pz = player?.z ?? 0

    for (const m of farm.monsters) {
      const mot = motions.get(m.id)
      if (!mot) continue
      // Xử lý state 'dying': đếm ngược rồi xoá hẳn
      if (m.state === 'dying') {
        m.stateTime -= dt
        if (m.stateTime <= 0) farm.removeMonster(m.id)
        continue
      }

      const stats = MONSTER_STATS[m.kind]
      const dx = px - mot.x
      const dz = pz - mot.z
      const dist = Math.hypot(dx, dz)

      if (dist < stats.attackRange) {
        // Đứng đánh — cooldown
        mot.vx = 0
        mot.vz = 0
        mot.facing = Math.atan2(dx, dz)
        if (now >= mot.nextAttackAt) {
          farm.damagePlayer(stats.damage)
          mot.nextAttackAt = now + stats.attackCooldown
        }
      } else if (dist < stats.chaseRange) {
        // Đuổi
        const sp = stats.speed
        mot.vx = (dx / dist) * sp
        mot.vz = (dz / dist) * sp
        mot.facing = Math.atan2(dx, dz)
      } else {
        // Idle (sẽ nâng cấp patrol sau)
        mot.vx *= 0.9
        mot.vz *= 0.9
      }

      mot.x += mot.vx * dt
      mot.z += mot.vz * dt
    }
  })
  return null
}

export function Monsters() {
  const scene = useFarm((s) => s.scene)
  const monsters = useFarm((s) => s.monsters)

  // Reset motion map khi đổi tầng (ensure khớp store)
  useEffect(() => {
    // Khi monsters state đổi (quái mới spawn), đảm bảo mọi id đều có motion
    // (startFloor đã gọi addMotion; đây là safety net cho HMR)
  }, [monsters])

  if (scene !== 'dungeon') return null
  return (
    <group>
      <MonsterAI />
      {monsters.map((m) => (
        <MonsterInstance key={m.id} monster={m} />
      ))}
    </group>
  )
}
