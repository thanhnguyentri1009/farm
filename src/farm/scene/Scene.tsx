import { useEffect } from 'react'
import { Environment } from '@react-three/drei'
import { FOG_COLOR, FOG_FAR, FOG_NEAR, SHOW_TREES, SKY_HDRI } from '../../shared/engine/config'
import { useFarm, type SceneKind } from '../state/farmStore'
import { Terrain } from './Terrain'
import { FarmPlots } from './FarmPlots'
import { Trees } from './Trees'
import { Fence } from './Fence'
import { Grass } from './Grass'
import { Player } from './Player'
import { Barn, BARN_COLLIDERS } from './Barn'
import { House, HOUSE_COLLIDERS } from './House'
import { PerfProbe } from '../../shared/engine/PerfProbe'
import { Placed } from './Placed'
import { FarmStall } from './FarmStall'
import { CaveEntrance } from './CaveEntrance'
import { Animals } from './Animals'
import { Pens } from './Pens'
import { River } from './River'
import { RiverPath } from './RiverPath'
import { Town } from './Town'
import { AdventurersGuild } from '../../shared/guild/AdventurersGuild'
import { Dungeon } from './Dungeon'
import { Monsters } from './Monsters'
import { DungeonProps } from './DungeonProps'
import { OreNodes } from './OreNodes'
import { DungeonShops } from './DungeonShops'

const PERF = new URLSearchParams(location.search).has('perf')

/**
 * Component rỗng đặt bên trong scene đã mount; sau khi mount + stabilize sẽ báo "scene đã sẵn sàng"
 * để HUD tắt loading overlay. useEffect chạy sau khi R3F dựng xong các mesh con → đủ tin cậy.
 */
function SceneReadyBeacon({ scene }: { scene: SceneKind }) {
  useEffect(() => {
    // 350 ms đủ để geometry mới (StaticMerge, InstancedMesh) ổn định + render vài frame
    const t = setTimeout(() => {
      const load = useFarm.getState().sceneLoading
      if (load && load.to === scene) useFarm.getState().finishSceneLoad()
    }, 350)
    return () => clearTimeout(t)
  }, [scene])
  return null
}

export function Scene() {
  const scene = useFarm((s) => s.scene)
  const isFarm = scene === 'farm'

  return (
    <>
      {/* Chỉ farm mới có HDRI + fog ngoài trời; dungeon dùng ambient + torch light riêng */}
      {isFarm && (
        <>
          <Environment files={SKY_HDRI} background backgroundIntensity={0.45} environmentIntensity={0.55} />
          <fog attach="fog" args={[FOG_COLOR, FOG_NEAR, FOG_FAR]} />
        </>
      )}
      {!isFarm && (
        <>
          {/* Dungeon: nền đen, không HDRI, không fog để nhìn rõ đuốc */}
          <color attach="background" args={[0x050507]} />
        </>
      )}

      {PERF && <PerfProbe />}
      {/* Player luôn render — biết tự xử lý theo scene qua store.scene */}
      <Player />

      {isFarm && (
        <>
          <SceneReadyBeacon scene="farm" />
          <Terrain />
          <Grass />
          <FarmPlots />
          <Placed id="barn" colliders={BARN_COLLIDERS}>
            <Barn />
          </Placed>
          <Placed id="house" colliders={HOUSE_COLLIDERS}>
            <House />
          </Placed>
          <FarmStall />
          <CaveEntrance />
          <DungeonShops />
          <River />
          <RiverPath />
          <Pens />
          <Animals />
          <Town />
          <AdventurersGuild />
          <Fence />
          {SHOW_TREES && <Trees />}
        </>
      )}

      {!isFarm && (
        <>
          <SceneReadyBeacon scene="dungeon" />
          <Dungeon />
          <Monsters />
          <OreNodes />
          <DungeonProps />
        </>
      )}
    </>
  )
}
