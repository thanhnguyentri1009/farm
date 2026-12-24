import { useEffect } from 'react'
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
import { OUT_SPAWN } from '../data/outskirts'
import { floorAt } from './ground'
import { Town } from './Town'
import { townRuntime } from './townRuntime'
import { runtime } from './runtime'
import { setMapProvider, townLayer } from './mapData'
import { travelTo } from './travel'

/** Hiệu ứng kỹ năng nằm trên tầng người chơi đang đứng (hội mạo hiểm có nhiều tầng) */
const fxFloor = (x: number, z: number) => floorAt(x, z, player.y)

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
      if (t.id === 'outskirts') travelTo('outskirts', OUT_SPAWN, `${cityOf(st.game.city).name} outskirts`)
      else if (t.id === 'dungeon') st.openPanel('dungeon')
    })
  }, [])
  return (
    <>
      <Town />
      <AdventurersGuild floorY={GUILD_FLOOR} />
      <TownNpcs />
      <BattleFx floorAt={fxFloor} />
      <WorldLabels floorAt={fxFloor} />
    </>
  )
}
