import { useFarm } from './farmStore'

/** Mở túi đồ: nhả chuột khỏi game để bấm được vào các ô */
export const openBag = () => {
  document.exitPointerLock?.()
  useFarm.getState().setShopOpen('bag')
}

/** Phím B: mở / đóng túi đồ (đang mở cửa hàng thì thôi) */
export const toggleBag = () => {
  const s = useFarm.getState()
  if (s.shopOpen === 'bag') s.setShopOpen(null)
  else if (!s.shopOpen) openBag()
}
