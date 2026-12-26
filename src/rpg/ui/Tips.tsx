import { Glyph } from './Glyph'
import { useMemo } from 'react'
import { CLASSES } from '../data/classes'
import { BACKSTABS, BLOCKS } from '../data/skills'
import { useWorld } from '../world/travel'
import { useRpg } from '../systems/rpgStore'
import { countOf } from '../systems/inventory'
import { clone, type GameState } from '../systems/state'

/*
 * Hướng dẫn theo tình huống (đặc tả mục 16): mỗi lần một ý, bỏ qua được, không hiện lại sau khi đã xong / bỏ qua.
 */

type Tip = { id: string; text: string | ((g: GameState) => string); when: (g: GameState) => boolean }
const TIPS: Tip[] = [
  {
    id: 'weapon',
    text: (g) => `You have no weapon yet. Buy ${CLASSES[g.classId].weaponNoun} at the ${CLASSES[g.classId].weaponShop}, then equip it from your bag (I).`,
    when: (g) => !g.equip.weapon,
  },
  { id: 'meet', text: 'Visit Lyra at the guild reception (north end of town) to start your adventure.', when: (g) => g.quests.active.length === 0 && g.quests.claimed.length === 0 },
  { id: 'accept', text: 'Open the Quest board tab in the guild window and accept a rank F quest.', when: (g) => g.talked.includes('guild-desk') && g.quests.active.length === 0 && g.quests.claimed.length === 0 },
  { id: 'gear', text: 'Buy health potions at the Apothecary and a copper pickaxe at the General Store.', when: (g) => g.quests.active.length > 0 && countOf(g.bag, 'pick-copper') === 0 && countOf(g.bag, 'pot-hp-s') < 3 },
  { id: 'mine', text: 'Walk out the south gate to the fields by the windmill. Hold a pickaxe and click an ore rock; rare ores need more strikes.', when: (g) => g.quests.active.some((p) => p.id === 'f-copper') && countOf(g.bag, 'ore-copper') === 0 },
  { id: 'sell', text: 'Sell spare materials at the Trading Post. Prices change every morning.', when: (g) => g.bag.filter((x) => x && x.id.startsWith('ore-')).length > 0 && g.buyback.length === 0 },
  { id: 'turnin', text: 'A quest is ready! Turn it in at any guild reception.', when: (g) => g.quests.active.some((p) => p.status === 'ready') },
  // class có phản đòn: nhắc cách giơ khiên đúng lúc (lấy từ dữ liệu class, không so classId)
  { id: 'parry', text: (g) => `${CLASSES[g.classId].passive?.name}: hold right click (or the shield button) to block. Raise it just before a melee hit to parry and strike back. Purple warnings cannot be blocked.`, when: (g) => !!g.equip.weapon && !!BLOCKS[CLASSES[g.classId].weaponType]?.parry },
  { id: 'backstab', text: (g) => `${CLASSES[g.classId].passive?.name}: strikes from behind a monster deal more damage. Right click (or the dash button) to dash around it.`, when: (g) => !!g.equip.weapon && !!BACKSTABS[CLASSES[g.classId].weaponType] },
  { id: 'points', text: 'You have stat points to spend. Press P to open your character sheet.', when: (g) => g.points > 0 },
]

export function Tips() {
  const game = useRpg((s) => s.game)
  const scene = useWorld((s) => s.scene)
  const setGame = useRpg((s) => s.setGame)
  const tip = useMemo(() => TIPS.find((t) => !game.tips.includes(t.id) && t.when(game)) ?? null, [game])
  const dismiss = (id: string) => {
    const g = clone(useRpg.getState().game)
    g.tips.push(id)
    setGame(g)
  }
  // trong hầm, chỗ này là tên tầng và thanh trùm: hoãn mẹo tới khi ra ngoài
  if (!tip || scene === 'cave') return null
  return (
    <div className="rpg-tip">
      <Glyph icon="💡" /> {typeof tip.text === 'function' ? tip.text(game) : tip.text}
      <button className="rpg-btn small" onClick={() => dismiss(tip.id)}>Got it</button>
    </div>
  )
}
