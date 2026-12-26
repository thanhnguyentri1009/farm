import { TownTrees } from './TownTrees'
import { TownFlowers } from './TownFlowers'
import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { sfx } from '../core/audio'
import { AdventurersGuild } from '../../shared/guild/AdventurersGuild'
import { GUILD_FLOOR } from '../data/town'
import { resetBattle } from '../entities/battle'
import { BattleFx, WorldLabels } from '../entities/BattleFx'
import { resetPlayerCombat } from '../entities/playerCombat'
import { player } from '../entities/playerState'
import { TownNpcs } from '../entities/TownNpcs'
import { onInteract } from '../systems/interact'
import { useRpg } from '../systems/rpgStore'
import { cityOf } from '../data/cities'
import { gateSpawn } from '../data/cityFields'
import { floorAt } from './ground'
import { Town } from './Town'
import { GATE_SPOT, townRuntime } from './townRuntime'
import { runtime } from './runtime'
import { setMapProvider, townLayer } from './mapData'
import { FORESTS, campSpawn } from '../data/dungeons/forest'
import { travelTo } from './travel'

/** Hiệu ứng kỹ năng nằm trên tầng người chơi đang đứng (hội mạo hiểm có nhiều tầng) */
const fxFloor = (x: number, z: number) => floorAt(x, z, player.y)

/** Cổng nam tự mở: đi tới cổng là ra thế giới lớn, ngay ngoài thành này. Chỉ kích hoạt sau khi đã đi xa cổng
 *  (vừa vào thành, đứng ngay sau cổng thì không bị đẩy ra lại) */
function GateExit() {
  const armed = useRef(false)
  useFrame(() => {
    const d = Math.hypot(player.x - GATE_SPOT.x, player.z - GATE_SPOT.z)
    if (d > 5.5) armed.current = true
    if (d > 2.2 || !armed.current) return
    armed.current = false
    const city = useRpg.getState().game.city
    sfx('door')
    travelTo('world', gateSpawn(city), `${cityOf(city).name} — The Five Realms`)
  })
  return null
}

/** Thị trấn của thành phố hiện tại: hội mạo hiểm, chợ, dân; cổng nam ra ngoại ô, cổng đá vào hầm ngục */
export function TownScene() {
  useEffect(() => {
    runtime.current = townRuntime
    // dọn đạn / đồ rơi / hồi chiêu còn sót từ ngoại ô hoặc hầm ngục
    resetBattle(0, false, 1)
    resetPlayerCombat()
    setMapProvider(townLayer)
    return onInteract('exit', (t) => {
      if (t.kind !== 'exit') return
      const st = useRpg.getState()
      if (t.id !== 'dungeon') return
      // thành đã có rừng hầm ngục: cổng đá dẫn ra đường mòn (đã biết trại thì tới thẳng trại)
      const city = st.game.city
      const f = FORESTS[city]
      if (!f) return st.openPanel('dungeon')
      const start = f.trails[0].pts[0]
      travelTo('world', st.game.camps.includes(city) ? campSpawn(city)! : { x: start.x, z: start.z + 3, facing: 0 }, f.name)
    })
  }, [])
  return (
    <>
      <GateExit />
      <Town />
      <TownTrees />
      <TownFlowers />
      <AdventurersGuild floorY={GUILD_FLOOR} />
      <TownNpcs />
      <BattleFx floorAt={fxFloor} />
      <WorldLabels floorAt={fxFloor} />
    </>
  )
}
