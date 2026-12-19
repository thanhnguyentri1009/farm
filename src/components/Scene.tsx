import { Environment } from '@react-three/drei'
import { SHOW_CITY, SHOW_TREES } from '../game/config'
import { Terrain } from './Terrain'
import { FarmPlots } from './FarmPlots'
import { Rocks } from './Nature'
import { Trees } from './Trees'
import { Grass } from './Grass'
import { Roads } from './Roads'
import { City } from './City'
import { Player } from './Player'

export function Scene() {
  return (
    <>
      {/* Bầu trời thật (HDRI) làm nền và nguồn ánh sáng môi trường */}
      <Environment files="/assets/hdri/farm_field_puresky_2k.hdr" background environmentIntensity={0.45} />
      {/* Sương mù khí quyển: núi và thành phố ở xa ngả xanh xám, mờ dần */}
      <fog attach="fog" args={['#b8c7d4', 120, 1900]} />

      <Player />
      <Terrain />
      <Roads />
      {SHOW_CITY && <City />}
      <Grass />
      <FarmPlots />
      {SHOW_TREES && <Trees />}
      <Rocks />
    </>
  )
}
