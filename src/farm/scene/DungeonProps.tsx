import { useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { useFarm } from '../state/farmStore'
import { DUNGEON } from '../../shared/engine/config'

/*
 * Prop xuất hiện ở giữa phòng khi hết quái:
 *  - Tầng %5 (5, 10, 15) + chưa nhận = chest KayKit
 *  - Các tầng khác = cầu thang xuống (stairs GLB)
 */

const CHEST_URL = '/assets/models/dungeon/kaykit_dungeon/Models/gltf/chest_rare.gltf.glb'
const STAIRS_URL = '/assets/models/dungeon/kaykit_dungeon/Models/gltf/stairs.gltf.glb'
useGLTF.preload(CHEST_URL)
useGLTF.preload(STAIRS_URL)

function CenterProp({ url, scale = 1 }: { url: string; scale?: number }) {
  const { scene } = useGLTF(url)
  const cloned = useMemo(() => {
    const s = scene.clone(true)
    s.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true
        o.receiveShadow = true
      }
    })
    return s
  }, [scene])
  return <primitive object={cloned} position={[DUNGEON.cx, 0, DUNGEON.cz]} scale={scale} />
}

export function DungeonProps() {
  const scene = useFarm((s) => s.scene)
  const monsters = useFarm((s) => s.monsters)
  const floor = useFarm((s) => s.floor)
  const claimedChests = useFarm((s) => s.claimedChestFloors)

  if (scene !== 'dungeon' || monsters.length > 0) return null

  const isChestFloor = floor % 5 === 0 && !claimedChests.includes(floor)
  if (isChestFloor) return <CenterProp url={CHEST_URL} scale={2.5} />
  return <CenterProp url={STAIRS_URL} scale={1.8} />
}
