import { Suspense, useLayoutEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useCharacter } from '../../shared/character/useCharacter'
import type { ModelId } from '../../shared/character/kaykitAssets'
import { CITIZENS, NPCS } from '../data/town'
import { useRpg } from '../systems/rpgStore'
import { citizens, stepCitizens } from './citizenMotion'
import { player } from './playerState'

/*
 * NPC thị trấn bằng nhân vật KayKit (không cầm vũ khí): chủ tiệm / lính gác đứng yên, dân thường đi theo tuyến.
 * Mỗi người 1 SkinnedMesh (phần thân đã gộp). Xa camera > 30 m: animation chỉ cập nhật 10 lần / giây, bỏ đổ bóng.
 */

const FAR = 30
const SHADOW_NEAR = 22
const CITIZEN_MODELS: ModelId[] = ['Rogue', 'Barbarian', 'Rogue_Hooded', 'Mage', 'Ranger', 'Knight']

function useLod(ch: ReturnType<typeof useCharacter>) {
  const meshes = useMemo(() => {
    const list: THREE.Mesh[] = []
    ch.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) list.push(o as THREE.Mesh)
    })
    return list
  }, [ch])
  return (camera: THREE.Camera, x: number, z: number) => {
    const d = Math.hypot(camera.position.x - x, camera.position.z - z)
    ch.animator.interval = d > FAR ? 0.1 : 0
    const cast = d < SHADOW_NEAR
    if (meshes[0] && meshes[0].castShadow !== cast) for (const m of meshes) m.castShadow = cast
  }
}

function Keeper({ i }: { i: number }) {
  const n = NPCS[i]
  const ch = useCharacter(n.model, { npc: true })
  const lod = useLod(ch)
  useLayoutEffect(() => {
    ch.root.position.set(n.x, 0, n.z)
    ch.root.rotation.y = n.rotY
  }, [ch, n])
  useFrame(({ camera }, dt) => {
    lod(camera, n.x, n.z)
    ch.animator.update(Math.min(dt, 0.1))
  })
  return <primitive object={ch.root} />
}

function Citizen({ i }: { i: number }) {
  const ch = useCharacter(CITIZEN_MODELS[i % CITIZEN_MODELS.length], { npc: true })
  const lod = useLod(ch)
  useFrame(({ camera }, dt) => {
    const s = citizens[i]
    ch.root.position.set(s.x, 0, s.z)
    ch.root.rotation.y = s.facing
    ch.animator.setMotion(s.stopped ? 0 : CITIZENS[i].speed)
    lod(camera, s.x, s.z)
    ch.animator.update(Math.min(dt, 0.1))
  })
  return <primitive object={ch.root} />
}

/** Bước di chuyển của dân (một lần mỗi khung cho cả đám) */
function CitizenMotion() {
  useFrame((_, rawDt) => {
    const st = useRpg.getState()
    const talking = st.dialogue && st.near?.kind === 'citizen' ? st.near.index : -1
    stepCitizens(Math.min(rawDt, 0.05), player.x, player.z, talking)
  })
  return null
}

export function TownNpcs() {
  return (
    <>
      <CitizenMotion />
      <Suspense fallback={null}>
        {NPCS.map((n, i) => (
          <Keeper key={n.id} i={i} />
        ))}
        {CITIZENS.map((_, i) => (
          <Citizen key={i} i={i} />
        ))}
      </Suspense>
    </>
  )
}
