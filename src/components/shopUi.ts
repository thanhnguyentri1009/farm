import { IS_MOBILE } from '../game/config'
import { countOf, type ItemKey } from '../game/items'
import { useFarm, type ShopKind } from '../game/store'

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
  shop: '🏪 Open shop',
  market: '🐄 Open livestock market',
  fish: '🎣 Open fish shop',
  bike: '🚲 Open bicycle shop',
  produce: '🧺 Open seasonal produce',
}
