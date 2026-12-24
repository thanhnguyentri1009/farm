import { useMemo } from 'react'
import * as THREE from 'three'
import { useFarm } from '../state/farmStore'
import { ORES } from '../data/ores'
import { nodePositions } from '../state/monsterMotion'

/*
 * Render cục đá/quặng trong hầm ngục: hình cầu biến dạng, màu theo loại ore.
 * Kích thước nhỏ dần khi HP giảm (thấy rõ đã đập mấy nhát).
 * Collider không cần (click qua không chặn đường đi).
 */

// Hình cầu biến dạng nhiều để trông như cục đá
const ROCK_GEO = (() => {
  const g = new THREE.SphereGeometry(1, 14, 10)
  const pos = g.attributes.position as THREE.BufferAttribute
  const p = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i)
    const n =
      Math.sin(p.x * 2.1) * Math.sin(p.y * 2.4) * Math.sin(p.z * 2.2) +
      0.5 * Math.sin(p.x * 4.3) * Math.sin(p.z * 3.7)
    p.multiplyScalar(1 + 0.18 * n)
    pos.setXYZ(i, p.x, p.y, p.z)
  }
  g.computeVertexNormals()
  return g
})()

export function OreNodes() {
  const scene = useFarm((s) => s.scene)
  const nodes = useFarm((s) => s.oreNodes)

  // Vật liệu mỗi loại ore (shared, module-level)
  const materials = useMemo(() => {
    const out = new Map<string, THREE.MeshStandardMaterial>()
    for (const k of Object.keys(ORES)) {
      out.set(k, new THREE.MeshStandardMaterial({ color: ORES[k as keyof typeof ORES].color, roughness: 0.85, metalness: 0.1 }))
    }
    return out
  }, [])

  if (scene !== 'dungeon') return null

  return (
    <group>
      {nodes.map((n) => {
        const pos = nodePositions.get(n.id)
        if (!pos) return null
        const hpRatio = n.hp / n.maxHp
        const baseR = 0.6
        const r = baseR * (0.7 + hpRatio * 0.3)   // thu nhỏ khi mất HP
        const mat = materials.get(n.kind)
        return (
          <mesh
            key={n.id}
            geometry={ROCK_GEO}
            material={mat}
            position={[pos.x, r * 0.7, pos.z]}
            scale={r}
            castShadow
            receiveShadow
          />
        )
      })}
    </group>
  )
}
