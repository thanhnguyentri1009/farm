import { create } from 'zustand'
import { guildAim, toggleDoor } from '../../shared/guild/doors'
import { ladderTarget } from '../../shared/guild/layout'
import { CITIZEN_LINES, GUILD_FLOOR, NPCS } from '../data/town'
import { teleport } from '../entities/playerState'
import { playerFx } from '../entities/playerFx'
import { sfx } from '../core/audio'
import { recordTalk } from './quests'
import { useRpg, type Interactable } from './rpgStore'
import { clone } from './state'

/*
 * Bấm E (hoặc nút "Use"): làm việc tương ứng với điểm đang đứng gần.
 * Gần chủ tiệm thì mở thẳng cửa hàng (đặc tả mục 7). Mỏ, cổng, đồ rơi… do scene đăng ký qua `onInteract`.
 */

type Handler = (target: Interactable) => void
const handlers: Partial<Record<Interactable['kind'], Handler>> = {}
/** Scene đăng ký xử lý cho một loại điểm tương tác; trả về hàm gỡ */
export function onInteract(kind: Interactable['kind'], fn: Handler) {
  handlers[kind] = fn
  return () => {
    if (handlers[kind] === fn) delete handlers[kind]
  }
}

/** Ghi nhận đã nói chuyện với NPC (tiến độ nhiệm vụ trò chuyện / giao hàng) */
function talkTo(npc: string) {
  const st = useRpg.getState()
  const g = clone(st.game)
  const note = recordTalk(g, npc)
  st.setGame(g, !!note)
  if (note) {
    st.notify(note)
    sfx('success')
  }
}

/** Thời gian giữ để mở rương */
export const HOLD_MS = 400
export const useHold = create<{ on: boolean }>()(() => ({ on: false }))
let holdTimer = 0

/** Nhấn xuống (phím E hoặc nút): việc thường làm ngay, việc cần giữ thì chờ đủ HOLD_MS */
export function pressInteract() {
  const st = useRpg.getState()
  const near = st.near
  if (st.dialogue || near?.kind !== 'node' || !near.hold) return interact()
  if (useHold.getState().on) return
  useHold.setState({ on: true })
  holdTimer = window.setTimeout(() => {
    useHold.setState({ on: false })
    // đã bước đi chỗ khác hoặc mở cửa sổ thì thôi
    const now = useRpg.getState()
    if (now.near?.kind === 'node' && now.near.id === near.id && !now.panel) interact()
  }, HOLD_MS)
}
export function releaseInteract() {
  if (!useHold.getState().on) return
  clearTimeout(holdTimer)
  useHold.setState({ on: false })
}

export function interact() {
  const st = useRpg.getState()
  if (st.dialogue) {
    st.advanceDialogue()
    return
  }
  const near = st.near
  if (!near) return
  switch (near.kind) {
    case 'npc': {
      if (near.id === 'guild-desk' || near.id === 'guild-board') {
        talkTo('guild-desk')
        sfx('open')
        return st.openShop('guild')
      }
      const n = NPCS.find((x) => x.id === near.id)
      if (!n) return
      talkTo(n.id)
      if (n.service) {
        sfx('open')
        return st.openShop(n.service)
      }
      handlers.npc?.(near)
      if (!useRpg.getState().dialogue) st.openDialogue(n.name, n.lines, n.role)
      return
    }
    case 'citizen':
      st.openDialogue('Townsfolk', [CITIZEN_LINES[near.index % CITIZEN_LINES.length]])
      return
    case 'door':
      if (guildAim.door >= 0) {
        toggleDoor(guildAim.door)
        sfx('door')
      }
      return
    case 'ladder':
      teleport.next = ladderTarget(guildAim.ladderUp, GUILD_FLOOR)
      return
    default:
      if (near.kind === 'node' || near.kind === 'pickup') playerFx.interact++
      handlers[near.kind]?.(near)
  }
}
