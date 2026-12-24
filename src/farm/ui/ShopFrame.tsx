import type { ReactNode } from 'react'
import { useFarm } from '../state/farmStore'
import { closeShop, fmt } from './shopUi'

/** Biểu tượng món hàng: emoji hoặc ảnh SVG (data URI) */
export function ItemIcon({ icon, name }: { icon: string; name: string }) {
  return icon.startsWith('data:') ? <img src={icon} alt={name} draggable={false} /> : <>{icon}</>
}

/** Khung bảng cửa hàng: tiêu đề, tiền, nút đóng; bấm ra ngoài để đóng */
export function ShopFrame({ title, foot, children }: { title: string; foot: string; children: ReactNode }) {
  const coins = useFarm((s) => s.coins)
  return (
    <div className="shop-backdrop" onClick={closeShop}>
      <div className="shop" onClick={(e) => e.stopPropagation()}>
        <div className="shop-head">
          <h2>{title}</h2>
          <span className="coins">💰 {fmt(coins)} coins</span>
          <button className="shop-close" onClick={closeShop} aria-label="Close">
            ✕
          </button>
        </div>
        {children}
        <p className="shop-foot">{foot}</p>
      </div>
    </div>
  )
}
