import { IS_MOBILE } from '../../shared/engine/config'
import { countOf, type ItemKey } from '../state/inventory'
import { useFarm, type ShopKind } from '../state/farmStore'

/** Phần dùng chung của các bảng cửa hàng (HUD) */

/** Số món `key` đang có trong túi (chỉ render lại khi con số đổi) */
export const useCount = (key: ItemKey) => useFarm((s) => countOf(s.slots, key))

/** Số tiền có dấu phân cách hàng nghìn: 200.000 */
export const fmt = (n: number) => n.toLocaleString()
export const actionKey = IS_MOBILE ? 'Tap Use' : 'Click'

export const openShop = (kind: ShopKind) => {
  document.exitPointerLock?.()
  useFarm.getState().setShopOpen(kind)
}
export const closeShop = () => useFarm.getState().setShopOpen(null)

/** Nút mở cửa hàng khi đứng gần */
export const SHOP_PROMPT: Record<ShopKind, string> = {
  farmstall: '🏪 Open farm stand',
  cave: '🕳️ Enter dungeon',
  'dungeon-exit': '☀️ Return to farm',
  'dungeon-stairs': '⬇️ Descend to next floor',
  'dungeon-chest': '💰 Open chest',
  'ore-shop': '⛏️ Open ore market',
  'weapon-shop': '⚔️ Open weapon shop',
  'pickaxe-shop': '🔨 Open pickaxe shop',
  'guild-board': '📜 Read the quest board',
  'guild-desk': '🛎️ Talk to the receptionist',
  'guild-door': '🚪 Open / close door',
  'guild-ladder': '🪜 Climb the ladder',
  fish: '🎣 Open fish shop',
  bike: '🚲 Open bicycle shop',
  produce: '🧺 Open seasonal produce',
}
