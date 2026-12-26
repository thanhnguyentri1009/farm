import { cityOf } from '../data/cities'
import { itemDef } from '../data/items'
import { NPCS } from '../data/town'
import { sfx } from '../core/audio'
import { consumeItem, drawFromHand, equip, holdHand } from '../systems/character'
import { readReturnScroll } from '../systems/dungeon'
import { countOf } from '../systems/inventory'
import { useRpg } from '../systems/rpgStore'
import { castHook, startCast } from '../world/dungeons/caveRooms'
import { leaveCave } from '../world/dungeons/caveRun'
import { leaveDungeon } from '../world/dungeonRun'
import { travelTo, useWorld } from '../world/travel'

/*
 * Dùng một món từ phím nhanh Q / R, ô tiện ích 1–5 hay túi đồ: cùng một đường đi để luật (hồi chiêu thuốc…) giống nhau.
 */

/** Hồi chiêu chung theo loại thuốc (máu / mana): 8 giây, dù uống từ Q/R, ô tiện ích hay túi */
const POTION_CD = 8000
const potionReady = { hp: 0, mp: 0 }

export function drinkItem(id: string) {
  const st = useRpg.getState()
  const d = itemDef(id)
  if (!d.heal) return
  const group = d.heal.hp ? 'hp' : 'mp'
  const now = performance.now()
  if (now < potionReady[group]) return st.notify(`Potion cooldown: ${Math.ceil((potionReady[group] - now) / 1000)}s`, true)
  const r = st.act((g) => consumeItem(g, id))
  if (r.ok) {
    potionReady[group] = now + POTION_CD
    sfx('magic')
  }
}

/** Cuộn giấy về thành: về nhà trọ của thành phố hiện tại */
export function returnHome() {
  const st = useRpg.getState()
  if (useWorld.getState().scene === 'cave') {
    // trong hầm mới: niệm 4 giây, chỉ tốn cuộn khi niệm xong
    if (countOf(st.game.bag, 'scroll-return') < 1) return st.notify('No return scroll left', true)
    castHook.done = () => {
      if (useRpg.getState().act(readReturnScroll, { save: true }).ok) leaveCave('plaza')
    }
    st.openPanel(null)
    const why = startCast()
    return why ? st.notify(why, true) : undefined
  }
  const r = st.act(readReturnScroll, { save: true })
  if (!r.ok) return
  st.openPanel(null)
  if (useWorld.getState().scene === 'dungeon') return leaveDungeon()
  const inn = NPCS.find((n) => n.service === 'inn')!
  travelTo('town', { x: inn.talk.x, z: inn.talk.z, facing: 0 }, cityOf(st.game.city).name)
}

/** Dùng món theo loại: thuốc / đồ ăn → uống, cuộn giấy → đọc, trang bị → mặc (đổi vũ khí nhanh), cúp → tự dùng khi đào */
export function applyItem(id: string) {
  const st = useRpg.getState()
  const d = itemDef(id)
  const i = st.game.bag.findIndex((x) => x?.id === id)
  if (i < 0) return st.notify(`No ${d.name} left`, true)
  if (d.heal) return drinkItem(id)
  if (id === 'scroll-return') return returnHome()
  if (d.slot) return st.act((g) => equip(g, i), { save: true })
  if (d.pick !== undefined) return st.notify('Hold the pickaxe and click a rock to mine it')
  st.notify(`${d.name} cannot be used`, true)
}

/** Ô tiện ích: vũ khí thì trang bị và rút ra luôn; món khác thì chọn ô `i`, bấm lại đúng ô đang cầm (hoặc F) thì dùng món đó */
export function pressHand(i: number, applyIfHeld = true) {
  const st = useRpg.getState()
  const id = st.game.hand[i]
  if (id && itemDef(id).weapon && countOf(st.game.bag, id) > 0) return void st.act((g) => drawFromHand(g, i), { save: true })
  if (st.game.held !== i) {
    st.act((g) => holdHand(g, i), { quiet: true })
    return
  }
  if (applyIfHeld) applyHeld()
}

export function applyHeld() {
  const g = useRpg.getState().game
  const id = g.hand[g.held]
  if (id) applyItem(id)
}
