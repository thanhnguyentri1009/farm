import { Environment } from '@react-three/drei'
import { FOG_COLOR, SKY_HDRI } from '../shared/engine/config'
import { PerfProbe } from '../shared/engine/PerfProbe'
import { RpgPlayer } from './entities/RpgPlayer'
import { TownScene } from './world/TownScene'
import { Outskirts } from './world/Outskirts'
import { DungeonScene } from './world/DungeonScene'
import { CaveScene } from './world/dungeons/CaveScene'
import { WorldScene } from './world/overworld/WorldScene'
import { useWorld } from './world/travel'
import { DayNight } from './world/DayNight'

const PERF = new URLSearchParams(location.search).has('perf')

/** Thế giới RPG: một scene tại một thời điểm (thị trấn / ngoại ô / hầm ngục), đổi qua `travelTo` */
export function RpgScene() {
  const scene = useWorld((s) => s.scene)
  const epoch = useWorld((s) => s.epoch)
  const outdoor = scene !== 'dungeon' && scene !== 'cave'
  return (
    <>
      {outdoor && <Environment files={SKY_HDRI} background backgroundIntensity={0.45} environmentIntensity={0.6} />}
      {/* rừng ngoại ô: sương gần hơn cho có chiều sâu, cũng che mép vùng rừng đang sinh (OutskirtsForest LOAD) */}
      {outdoor && <fog key={scene} attach="fog" args={scene === 'outskirts' ? [FOG_COLOR, 26, 100] : scene === 'world' ? [FOG_COLOR, 40, 190] : [FOG_COLOR, 70, 220]} />}
      {/* ngày đêm: chỉnh cường độ trời / sương / đèn mỗi khung hình (30 phút thật = 1 ngày) */}
      {outdoor && <DayNight />}
      {PERF && <PerfProbe />}
      <RpgPlayer outdoor={outdoor} />
      {scene === 'town' && <TownScene key={epoch} />}
      {scene === 'outskirts' && <Outskirts key={epoch} />}
      {scene === 'dungeon' && <DungeonScene key={epoch} />}
      {scene === 'cave' && <CaveScene key={epoch} />}
      {scene === 'world' && <WorldScene key={epoch} />}
    </>
  )
}
