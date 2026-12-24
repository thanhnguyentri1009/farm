import { Environment } from '@react-three/drei'
import { FOG_COLOR, SKY_HDRI } from '../shared/engine/config'
import { PerfProbe } from '../shared/engine/PerfProbe'
import { RpgPlayer } from './entities/RpgPlayer'
import { TownScene } from './world/TownScene'
import { Outskirts } from './world/Outskirts'
import { DungeonScene } from './world/DungeonScene'
import { useWorld } from './world/travel'

const PERF = new URLSearchParams(location.search).has('perf')

/** Thế giới RPG: một scene tại một thời điểm (thị trấn / ngoại ô / hầm ngục), đổi qua `travelTo` */
export function RpgScene() {
  const scene = useWorld((s) => s.scene)
  const epoch = useWorld((s) => s.epoch)
  const outdoor = scene !== 'dungeon'
  return (
    <>
      {outdoor && <Environment files={SKY_HDRI} background backgroundIntensity={0.45} environmentIntensity={0.6} />}
      {outdoor && <fog attach="fog" args={[FOG_COLOR, 70, 220]} />}
      {outdoor && <hemisphereLight args={['#fff1d6', '#5a5040', 0.35]} />}
      {PERF && <PerfProbe />}
      <RpgPlayer outdoor={outdoor} />
      {scene === 'town' && <TownScene key={epoch} />}
      {scene === 'outskirts' && <Outskirts key={epoch} />}
      {scene === 'dungeon' && <DungeonScene key={epoch} />}
    </>
  )
}
