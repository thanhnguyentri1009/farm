import { cityOf } from '../data/cities'
import { dungeonOf, type DungeonId } from '../data/dungeons'
import { caveMouth } from '../data/dungeons/forest'
import { run } from '../entities/battle'
import { useRpg } from '../systems/rpgStore'
import { clone } from '../systems/state'
import { travelTo, useWorld } from '../world/travel'

/** Bản dev: tới thẳng trước cửa hầm. Đổi luôn thành hiện tại (bỏ qua hạng hội) để gục ngã / cuộn về thành đưa về đúng thành của hầm */
export function devGoToMouth(id: DungeonId) {
  const at = caveMouth(id)
  if (!at || useWorld.getState().fading) return
  const d = dungeonOf(id)
  const st = useRpg.getState()
  if (st.game.city !== d.city) {
    const g = clone(st.game)
    g.city = d.city
    g.buyback = [] // như enterCity: "Mua lại" chỉ giữ tới khi rời thành phố
    st.setGame(g, true)
  }
  run.loot = null // bỏ ngang lượt hầm đang chơi (nếu có)
  st.openPanel(null)
  // quay mặt vào cửa hầm (caveMouth cho hướng bước ra)
  travelTo('world', { ...at, facing: at.facing + Math.PI }, `${d.name} — ${cityOf(d.city).name}`)
}
