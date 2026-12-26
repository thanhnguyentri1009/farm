import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { sfx } from '../../core/audio'
import { seedOf } from '../../core/rng'
import { CITY_FIELDS } from '../../data/cityFields'
import { cityOf } from '../../data/cities'
import { itemDef } from '../../data/items'
import { WORLD_WALK, biomeAt, heightAt, nearestCity, type Biome } from '../../data/world'
import { GATE_Z, STREET } from '../../data/town'
import { BattleDriver } from '../../entities/BattleDriver'
import { BattleFx, WorldLabels } from '../../entities/BattleFx'
import { MobViews } from '../../entities/MobViews'
import { player } from '../../entities/playerState'
import { explore, gatherHerb, nodeReady } from '../../systems/gathering'
import { onInteract } from '../../systems/interact'
import { useRpg, type Interactable } from '../../systems/rpgStore'
import { enterCity } from '../../systems/services'
import type { CityId } from '../../systems/state'
import { mining, nearestOre } from '../gather'
import { runtime, type SceneRuntime } from '../runtime'
import { setMapProvider, townLayer } from '../mapData'
import { travelTo } from '../travel'
import { GATES, activeSpots, gateLock, nearFields } from './fieldQuery'
import { CityWalls } from './CityWalls'
import { WorldFields } from './WorldFields'
import { DungeonWoods } from './DungeonWoods'
import { activateWoods, discoverCamp, woodsNear } from './woodsQuery'
import { FORESTS } from '../../data/dungeons/forest'
import { GrassField } from '../grass/GrassField'
import { worldGrass } from '../grass/worldGrass'
import { WorldForest } from './WorldForest'
import { WorldTerrain } from './WorldTerrain'
import { worldMapLayer } from './worldMap'
import { resetWorldMobs, stepWorldMobs } from './worldMobs'

/*
 * Thế giới lớn liền mạch: nền + rừng + đường + mốc 5 thành (streaming theo camera), cánh đồng quanh mỗi thành
 * (quặng, thảo dược, điểm nhiệm vụ), quái theo vùng + quái lang thang. Mỗi thành có tường bao 4 cổng; lại gần
 * cổng thì cửa tự mở, bước qua là vào thành, không cần bấm phím. Bản dev: `?scene=world` vào thẳng.
 */

const floorAt = (x: number, z: number) => heightAt(x, z)
/** Bước vào khe cổng (trong bán kính này quanh giữa vòm) là vào thành; cửa khoá thì chạm cánh cổng là báo chưa đủ hạng */
const GATE_R = 2

const BIOME_NAME: Record<Biome, string> = { meadow: 'Meadows', forest: 'Old Forest', mountain: 'Highlands', marsh: 'Marshes', volcanic: 'Ashlands' }

function findNear(): Interactable | null {
  const { x, z } = player
  const game = useRpg.getState().game
  const wood = woodsNear()
  if (wood) return wood
  for (const f of nearFields()) {
    for (const h of f.herbs) if (nodeReady(game, h.key) && Math.hypot(h.x - x, h.z - z) < 1.5) return { kind: 'node', id: h.key, label: `Pick ${itemDef(h.herb).name}` }
    for (const s of activeSpots(f)) if (Math.hypot(s.x - x, s.z - z) < 1.8) return { kind: 'node', id: `spot:${s.id}`, label: s.label }
  }
  return null
}

const worldRuntime: SceneRuntime = {
  combat: true,
  floorAt,
  findNear,
  area: (x, _y, z) => {
    for (const f of Object.values(FORESTS)) if (Math.hypot(x - f.wood.x, z - f.wood.z) < f.wood.r) return f.name
    const { site, dist } = nearestCity(x, z)
    const name = cityOf(site.id).name
    return dist < site.r ? name : `${name} ${BIOME_NAME[biomeAt(x, z)]}`
  },
  oreNear: (x, z, facing) => {
    for (const f of nearFields()) {
      const o = nearestOre(f.ores, x, z, facing)
      if (o) return o
    }
    return null
  },
  bound: (p) => {
    p.x = Math.max(-WORLD_WALK, Math.min(WORLD_WALK, p.x))
    p.z = Math.max(-WORLD_WALK, Math.min(WORLD_WALK, p.z))
  },
}

/** Vào thành tự động khi bước qua cổng. Chỉ kích hoạt sau khi đã rời xa mọi điểm
 *  vào thành (vừa bước ra khỏi cổng thì không bị kéo vào lại); chưa đủ hạng thì báo một lần. */
function CityEntry() {
  const armed = useRef(false)
  useFrame(() => {
    const { x, z } = player
    let hit: CityId | null = null
    let far = true
    for (const g of GATES) {
      const d = Math.hypot(x - g.door.x, z - g.door.z)
      if (d < GATE_R) hit = g.city
      if (d < GATE_R + 4) far = false
    }
    if (far) armed.current = true
    if (!hit || !armed.current) return
    armed.current = false
    const st = useRpg.getState()
    const why = gateLock(hit)
    if (why) {
      st.notify(why, true)
      sfx('error')
      return
    }
    const id = hit
    const r = st.act((g) => enterCity(g, id), { save: true })
    if (!r.ok) return sfx('error')
    sfx('door')
    travelTo('town', { x: STREET.cx, z: GATE_Z + 3.2, facing: 0 }, cityOf(id).name)
  })
  return null
}

/** Sinh / gỡ quái theo vị trí người chơi (đặt sau BattleDriver: trận đã reset) */
function WorldMobs() {
  useEffect(() => resetWorldMobs(), [])
  useEffect(() => {
    const t = setInterval(discoverCamp, 700)
    return () => clearInterval(t)
  }, [])
  useFrame((_, dt) => stepWorldMobs(Math.min(dt, 0.1)))
  return null
}

export function WorldScene() {
  useEffect(() => {
    runtime.current = worldRuntime
    const layer = worldMapLayer()
    // dấu ! của điểm nhiệm vụ đang nhận (ở mọi cánh đồng)
    setMapProvider(() => ({ ...layer, marks: Object.values(CITY_FIELDS).flatMap((f) => activeSpots(f).map((s) => ({ x: s.x, z: s.z, text: '!' as const }))) }))
    const offNode = onInteract('node', (t) => {
      if (t.kind !== 'node' || activateWoods(t.id)) return
      if (t.id.startsWith('spot:')) {
        const r = useRpg.getState().act((g) => explore(g, t.id.slice(5)), { save: true })
        if (r.ok) sfx('success')
        return
      }
      for (const f of Object.values(CITY_FIELDS)) {
        const h = f.herbs.find((n) => n.key === t.id)
        if (!h) continue
        const r = useRpg.getState().act((g) => gatherHerb(g, h.key, h.herb), { save: true })
        if (r.ok) sfx('pickup')
        return
      }
    })
    return () => {
      offNode()
      mining.key = ''
      setMapProvider(townLayer)
    }
  }, [])
  // tên thảo dược trên mặt đất (mọi cánh đồng; nhãn tự ẩn khi ở xa)
  const herbLabels = useMemo(() => Object.values(CITY_FIELDS).flatMap((f) => f.herbs.map((h) => ({ key: h.key, x: h.x, z: h.z, text: itemDef(h.herb).name }))), [])
  return (
    <>
      <BattleDriver zone={1} inDungeon={false} seed={seedOf('world')} />
      <WorldMobs />
      <WorldTerrain />
      <WorldForest />
      <GrassField sample={worldGrass} tint="#dfe8c8" step={0.75} />
      <WorldFields />
      <DungeonWoods />
      <CityWalls />
      <CityEntry />
      <MobViews floorAt={floorAt} />
      <BattleFx floorAt={floorAt} />
      <WorldLabels floorAt={floorAt} nodes={herbLabels} />
    </>
  )
}
