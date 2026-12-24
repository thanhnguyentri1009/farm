import { useState, type MouseEvent } from 'react'
import { IS_MOBILE } from '../../shared/engine/config'
import { heldItem, heldRod, useFarm } from '../state/farmStore'
import { BAG_MAX, BAG_ROW, HOTBAR, itemInfo, unlockPrice, type Slot } from '../state/inventory'
import { RODS } from '../data/fish'
import { openBag } from '../state/panels'

/*
 * Thanh đồ (6 ô trên tay, phím 1–6) và bảng túi đồ (phím B).
 * Trong túi: click một ô để nhấc lên, click ô khác để đặt / gộp / đổi chỗ; Shift + click (hoặc nhấp đúp)
 * chuyển nhanh cả chồng giữa túi và tay. Ô khoá mở bằng tiền theo từng hàng.
 */

const fmt = (n: number) => n.toLocaleString()

function SlotView({ slot, className = '', label, onClick, onDoubleClick }: { slot: Slot | null; className?: string; label?: string; onClick?: (e: MouseEvent) => void; onDoubleClick?: () => void }) {
  const info = slot ? itemInfo(slot.item) : null
  return (
    <button className={`slot ${className}${slot ? '' : ' vacant'}`} onClick={onClick} onDoubleClick={onDoubleClick} title={info ? `${info.name} × ${slot!.n}` : undefined}>
      {label && <span className="key">{label}</span>}
      {info && (
        info.icon.startsWith('data:')
          ? <img className="icon" src={info.icon} alt={info.name} draggable={false} />
          : <span className="icon">{info.icon}</span>
      )}
      {slot && slot.n > 1 && <span className="count">{slot.n}</span>}
    </button>
  )
}

/** Thanh đồ dưới màn hình: 6 ô trên tay */
export function Hotbar() {
  const slots = useFarm((s) => s.slots)
  const hand = useFarm((s) => s.hand)
  const select = useFarm((s) => s.select)
  return (
    <div className="hotbar">
      {slots.slice(0, HOTBAR).map((slot, i) => (
        <SlotView key={i} slot={slot} className={hand === i ? 'active' : ''} label={IS_MOBILE ? undefined : String(i + 1)} onClick={() => select(hand === i ? null : i)} />
      ))}
      {/* máy tính mở túi bằng phím B; điện thoại không có bàn phím nên giữ nút này */}
      {IS_MOBILE && (
        <button className="slot bag-button" onClick={openBag} title="Inventory">
          <span className="icon">🎒</span>
        </button>
      )}
    </div>
  )
}

/** Dòng "Holding: …" phía trên thanh đồ */
export function Holding() {
  const item = useFarm(heldItem)
  if (!item) return null
  return <div className="holding">Holding: {itemInfo(item).name}</div>
}

/** Bảng túi đồ */
export function InventoryPanel() {
  const slots = useFarm((s) => s.slots)
  const bagSize = useFarm((s) => s.bagSize)
  const hand = useFarm((s) => s.hand)
  const coins = useFarm((s) => s.coins)
  const rod = useFarm(heldRod)
  const [pickedRaw, setPicked] = useState<number | null>(null)
  // ô đang nhấc mà đã trống (vd. vừa bán hết) thì coi như chưa nhấc gì
  const picked = pickedRaw !== null && slots[pickedRaw] ? pickedRaw : null
  const close = () => useFarm.getState().setShopOpen(null)

  const click = (i: number, e: MouseEvent) => {
    const s = useFarm.getState()
    if (e.shiftKey) {
      s.quickMoveItem(i)
      setPicked(null)
    } else if (picked === null) {
      if (slots[i]) setPicked(i)
    } else {
      s.moveItem(picked, i)
      setPicked(null)
    }
  }
  const cell = (i: number, label?: string) => (
    <SlotView
      key={i}
      slot={slots[i]}
      label={label}
      className={`${picked === i ? 'picked' : ''}${i === hand ? ' active' : ''}`}
      onClick={(e) => click(i, e)}
      onDoubleClick={() => {
        useFarm.getState().quickMoveItem(i)
        setPicked(null)
      }}
    />
  )

  const lockedRows = (BAG_MAX - bagSize) / BAG_ROW
  const price = unlockPrice(bagSize)
  const pickedInfo = picked !== null ? itemInfo(slots[picked]!.item) : null

  return (
    <div className="shop-backdrop" onClick={close}>
      <div className="shop inventory" onClick={(e) => e.stopPropagation()}>
        <div className="shop-head">
          <h2>🎒 Inventory</h2>
          <span className="coins">💰 {fmt(coins)} coins</span>
          <button className="shop-close" onClick={close} aria-label="Close">
            ✕
          </button>
        </div>

        <h3 className="shop-section">
          Backpack <small>({bagSize} slots)</small>
          <button className="sell-all" onClick={() => useFarm.getState().sortItems()}>
            Sort
          </button>
        </h3>
        <div className="inv-grid">
          {Array.from({ length: bagSize }, (_, k) => cell(HOTBAR + k))}
          {/* chỉ hiện hàng khoá kế tiếp, cho gọn */}
          {Array.from({ length: Math.min(1, lockedRows) * BAG_ROW }, (_, k) => (
            <div key={`lock-${k}`} className="slot locked">
              🔒
            </div>
          ))}
        </div>
        {lockedRows > 0 && (
          <button className="unlock-row" disabled={coins < price} onClick={() => useFarm.getState().unlockBagRow()}>
            🔓 Unlock {BAG_ROW} more slots · {fmt(price)} coins
            {lockedRows > 1 && <small> ({lockedRows - 1} more rows after this)</small>}
          </button>
        )}

        <h3 className="shop-section">
          In your hands <small>— keys 1–6 to hold an item</small>
        </h3>
        <div className="inv-grid hand-row">{Array.from({ length: HOTBAR }, (_, i) => cell(i, String(i + 1)))}</div>

        <p className="inv-status">
          {pickedInfo ? `Moving ${pickedInfo.name.toLowerCase()} — click a slot to put it there` : rod ? `🎣 Fishing rod: ${RODS[rod].name}` : '🎣 No fishing rod yet'}
        </p>
        <p className="shop-foot">
          Close: Esc / B · Click to pick up, click again to place · {IS_MOBILE ? 'Double-tap' : 'Shift + click or double-click'} to move between backpack and hands
        </p>
      </div>
    </div>
  )
}
