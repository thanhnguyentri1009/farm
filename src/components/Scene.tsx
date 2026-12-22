import { Environment } from '@react-three/drei'
import { FOG_COLOR, SHOW_TREES, SKY_HDRI } from '../game/config'
import { Terrain } from './Terrain'
import { FarmPlots } from './FarmPlots'
import { Trees } from './Trees'
import { Fence } from './Fence'
import { Grass } from './Grass'
import { Player } from './Player'
import { Shop, SHOP_COLLIDERS } from './Shop'
import { Barn, BARN_COLLIDERS } from './Barn'
import { House, HOUSE_COLLIDERS } from './House'
import { PerfProbe } from './PerfProbe'
import { Placed } from './Placed'
import { Market, MARKET_COLLIDERS } from './Market'
import { Animals } from './Animals'
import { Pens } from './Pens'
import { River } from './River'
import { RiverPath } from './RiverPath'
import { Town } from './Town'
import { Water } from './Water'
import { HorizonTrees } from './HorizonTrees'

const PERF = new URLSearchParams(location.search).has('perf')

export function Scene() {
  return (
    <>
      {/* Bầu trời hoàng hôn thật (HDRI) làm nền và nguồn ánh sáng môi trường */}
      <Environment files={SKY_HDRI} background backgroundIntensity={0.55} environmentIntensity={0.6} />
      {/* Sương biển: tan dần từ 70 m, chân trời mờ ở 400 m */}
      <fog attach="fog" args={[FOG_COLOR, 70, 400]} />

      {/* Nhân vật kèm đèn mặt trời đi theo để luôn có bóng đổ quanh chỗ đứng */}
      {PERF && <PerfProbe />}
      <Player />
      <Terrain />
      <Grass />
      <FarmPlots />
      {/* Công trình: dời được bằng chế độ xây dựng (phím B) */}
      <Placed id="shop" colliders={SHOP_COLLIDERS}>
        <Shop />
      </Placed>
      <Placed id="barn" colliders={BARN_COLLIDERS}>
        <Barn />
      </Placed>
      <Placed id="house" colliders={HOUSE_COLLIDERS}>
        <House />
      </Placed>
      <Placed id="market" colliders={MARKET_COLLIDERS}>
        <Market />
      </Placed>
      {/* Sông sau nhà: câu cá ở cầu câu hoặc trên bờ */}
      <River />
      <RiverPath />
      {/* Chuồng nuôi (mua ở chợ) và gà, cừu, bò trong chuồng */}
      <Pens />
      <Animals />
      {/* Thị trấn ngoài cổng phía nam: tiệm xe đạp, sạp nông sản theo mùa, tiệm cá */}
      <Town />
      {/* Rừng cây phần còn lại của đảo, biển bao quanh */}
      <HorizonTrees />
      <Water />
      <Fence />
      {SHOW_TREES && <Trees />}
    </>
  )
}
