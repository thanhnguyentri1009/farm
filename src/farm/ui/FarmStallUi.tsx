import type { CSSProperties } from 'react'
import { useState, useMemo } from 'react'
import { useFarm, MAX_STALL_SLOTS, STALL_MAX_QTY, type StallListing } from '../state/farmStore'
import { itemInfo, type ItemKey } from '../state/inventory'
import { closeShop, fmt } from './shopUi'

/*
 * Bảng HUD cho gian hàng nông trại: hiển thị 6 ô bày bán dạng lưới.
 * Nhấn E mở / đóng; ô trống cho phép thêm đồ; ô có hàng: xem giá hoặc gỡ xuống.
 */

/** Render emoji text hoặc <img> cho icon dạng SVG data URI (xe đạp dùng SVG) */
function Icon({ v, size = 26 }: { v: string; size?: number }) {
  if (v.startsWith('data:') || v.startsWith('/') || v.startsWith('http')) {
    return <img src={v} style={{ width: size, height: size, objectFit: 'contain' }} alt="" />
  }
  return <span style={{ fontSize: size, lineHeight: 1 }}>{v}</span>
}

// Styles dùng chung
const BACKDROP: CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(20,10,0,0.78)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 50,
}
const PANEL: CSSProperties = {
  background: 'linear-gradient(160deg, #fdf0d0 0%, #f4dfa8 100%)',
  border: '3px solid #c8973a',
  borderRadius: 18,
  boxShadow: '0 10px 48px rgba(80,40,0,0.55)',
  width: 500,
  maxWidth: '96vw',
  maxHeight: '92vh',
  overflowY: 'auto',
  fontFamily: 'Georgia, serif',
}
const HEAD: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '14px 18px 12px',
  borderBottom: '2px solid #d4a040',
  background: 'rgba(200,150,50,0.14)',
  borderRadius: '15px 15px 0 0',
  gap: 10,
}
const CLOSE_BTN: CSSProperties = {
  background: 'none',
  border: 'none',
  fontSize: 18,
  cursor: 'pointer',
  color: '#8a6030',
  padding: '2px 6px',
  borderRadius: 6,
  lineHeight: 1,
}
const BACK_BTN: CSSProperties = {
  background: 'rgba(200,150,50,0.22)',
  border: '1px solid #c8973a',
  borderRadius: 7,
  padding: '5px 12px',
  cursor: 'pointer',
  color: '#5a3a10',
  fontSize: 13,
  fontFamily: 'Georgia, serif',
}
const SLOT_GRID: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(3, 1fr)',
  gap: 10,
  padding: '10px 16px 14px',
}
const SLOT_BASE: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 5,
  padding: '12px 8px',
  borderRadius: 12,
  minHeight: 120,
  textAlign: 'center',
}
const SLOT_FILLED: CSSProperties = {
  ...SLOT_BASE,
  background: 'rgba(255,245,210,0.95)',
  border: '2px solid #c8973a',
  boxShadow: '0 2px 10px rgba(180,120,0,0.18)',
}
const SLOT_EMPTY: CSSProperties = {
  ...SLOT_BASE,
  background: 'rgba(255,250,230,0.5)',
  border: '2px dashed #c8b080',
  cursor: 'pointer',
  transition: 'background 0.12s',
}
const SLOT_LOCKED: CSSProperties = {
  ...SLOT_BASE,
  background: 'rgba(230,218,196,0.4)',
  border: '2px dashed #b8a080',
  opacity: 0.55,
}
const REMOVE_BTN: CSSProperties = {
  padding: '3px 9px',
  fontSize: 11,
  background: 'rgba(200,80,50,0.1)',
  border: '1px solid #c86050',
  borderRadius: 5,
  cursor: 'pointer',
  color: '#8a3020',
}
const BUY_BTN: CSSProperties = {
  padding: '3px 9px',
  fontSize: 11,
  background: 'rgba(60,160,60,0.12)',
  border: '1px solid #3a9040',
  borderRadius: 5,
  cursor: 'pointer',
  color: '#1a6020',
}
const BTN_ROW: CSSProperties = { display: 'flex', gap: 5, marginTop: 2 }
const ITEM_GRID: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(4, 1fr)',
  gap: 7,
  padding: '8px 16px 12px',
  maxHeight: 220,
  overflowY: 'auto',
}
const ITEM_CARD: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 3,
  padding: '8px 4px',
  borderRadius: 9,
  cursor: 'pointer',
  background: 'rgba(255,245,210,0.65)',
  border: '2px solid transparent',
  transition: 'background 0.1s',
}
const ITEM_CARD_SEL: CSSProperties = {
  ...ITEM_CARD,
  background: 'rgba(255,228,140,0.9)',
  border: '2px solid #c8973a',
}
const INPUT_ROW: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'flex-end',
  gap: 12,
  padding: '10px 16px 14px',
  borderTop: '1px solid #d4c090',
  background: 'rgba(200,150,50,0.07)',
}
const LABEL: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  fontSize: 12,
  color: '#5a3a10',
  fontWeight: 'bold',
}
const INPUT_S: CSSProperties = {
  width: 64,
  padding: '4px 7px',
  borderRadius: 6,
  border: '1.5px solid #c8973a',
  background: '#fff8e8',
  color: '#3a2000',
  fontSize: 14,
  fontFamily: 'Georgia, serif',
}
const LIST_BTN: CSSProperties = {
  padding: '7px 20px',
  borderRadius: 9,
  border: 'none',
  background: '#c8973a',
  color: '#fff',
  fontWeight: 'bold',
  cursor: 'pointer',
  fontSize: 14,
  fontFamily: 'Georgia, serif',
}
const FOOT: CSSProperties = {
  padding: '6px 16px 10px',
  color: '#a08050',
  fontSize: 11,
  margin: 0,
  borderTop: '1px solid #d4c090',
  textAlign: 'center',
}
const stopProp = (e: React.MouseEvent) => e.stopPropagation()

type View = 'grid' | 'add'

export function FarmStallPanel() {
  const coins = useFarm((s) => s.coins)
  const stallListings = useFarm((s) => s.stallListings)
  const slots = useFarm((s) => s.slots)

  const [view, setView] = useState<View>('grid')
  const [pickItem, setPickItem] = useState<ItemKey | null>(null)
  const [qty, setQty] = useState(1)
  const [price, setPrice] = useState(10)

  const inventory = useMemo(() => {
    const seen = new Map<ItemKey, number>()
    for (const slot of slots) {
      if (!slot) continue
      seen.set(slot.item, (seen.get(slot.item) ?? 0) + slot.n)
    }
    return [...seen.entries()]
  }, [slots])

  const pickOwned = inventory.find(([k]) => k === pickItem)?.[1] ?? 0
  const pickMax = Math.min(pickOwned, STALL_MAX_QTY)

  const goAdd = () => {
    setPickItem(null)
    setQty(1)
    setPrice(10)
    setView('add')
  }

  const doList = () => {
    useFarm.getState().listItem(pickItem!, qty, price)
    setView('grid')
    setPickItem(null)
  }

  // ── Chế độ thêm đồ ──────────────────────────────────────────────────────────
  if (view === 'add') {
    return (
      <div style={BACKDROP} onClick={closeShop}>
        <div style={PANEL} onClick={stopProp}>
          <div style={HEAD}>
            <button style={BACK_BTN} onClick={() => setView('grid')}>← Back</button>
            <span style={{ fontWeight: 'bold', fontSize: 17, color: '#3a2000' }}>Add to Stand</span>
            <button style={CLOSE_BTN} onClick={closeShop}>✕</button>
          </div>

          <p style={{ padding: '8px 16px 4px', color: '#6a4020', fontSize: 13, margin: 0 }}>
            Choose an item from your inventory:
          </p>
          <div style={ITEM_GRID}>
            {inventory.length === 0 ? (
              <p style={{ gridColumn: '1/-1', textAlign: 'center', color: '#a07040', fontSize: 13 }}>
                Inventory is empty
              </p>
            ) : (
              inventory.map(([item, owned]) => {
                const info = itemInfo(item)
                const sel = pickItem === item
                return (
                  <div
                    key={item}
                    style={sel ? ITEM_CARD_SEL : ITEM_CARD}
                    onClick={() => { setPickItem(item); setQty(1) }}
                  >
                    <Icon v={info.icon} size={26} />
                    <div style={{ fontSize: 11, fontWeight: 'bold', color: '#3a2000', lineHeight: 1.2 }}>
                      {info.name}
                    </div>
                    <div style={{ fontSize: 11, color: '#8a6030' }}>×{owned}</div>
                  </div>
                )
              })
            )}
          </div>

          {pickItem && (
            <div style={INPUT_ROW} onClick={stopProp}>
              <label style={LABEL}>
                Qty <small style={{ color: '#a07040' }}>(max {pickMax})</small>
                <input
                  type="number" min={1} max={pickMax} value={qty} style={INPUT_S}
                  onChange={(e) => setQty(Math.max(1, Math.min(pickMax, Number(e.target.value))))}
                />
              </label>
              <label style={LABEL}>
                Price per item
                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <input
                    type="number" min={1} value={price} style={INPUT_S}
                    onChange={(e) => setPrice(Math.max(1, Number(e.target.value)))}
                  />
                  <span style={{ color: '#8a6030', fontSize: 16 }}>🪙</span>
                </div>
              </label>
              <button
                style={{ ...LIST_BTN, opacity: qty < 1 || qty > pickMax || price < 1 ? 0.5 : 1 }}
                disabled={qty < 1 || qty > pickMax || price < 1}
                onClick={doList}
              >
                List on Stand
              </button>
            </div>
          )}

          <p style={FOOT}>
            Max {STALL_MAX_QTY} per slot · Close: Esc / E
          </p>
        </div>
      </div>
    )
  }

  // ── Chế độ xem lưới (mặc định) ──────────────────────────────────────────────
  return (
    <div style={BACKDROP} onClick={closeShop}>
      <div style={PANEL} onClick={stopProp}>
        <div style={HEAD}>
          <span style={{ fontSize: 20, fontWeight: 'bold', color: '#3a2000' }}>🏪 Farm Stand</span>
          <span style={{ color: '#6a4020', fontSize: 14, fontWeight: 'bold' }}>💰 {fmt(coins)}</span>
          <button style={CLOSE_BTN} onClick={closeShop}>✕</button>
        </div>

        <p style={{ padding: '6px 16px 2px', color: '#8a6030', fontSize: 12, margin: 0 }}>
          Your items for sale — {stallListings.length}/{MAX_STALL_SLOTS} slots used
        </p>

        <div style={SLOT_GRID}>
          {Array.from({ length: MAX_STALL_SLOTS }, (_, i) => {
            const listing: StallListing | undefined = stallListings[i]
            if (listing) {
              const info = itemInfo(listing.item)
              return (
                <div key={i} style={SLOT_FILLED}>
                  <Icon v={info.icon} size={34} />
                  <div style={{ fontSize: 12, fontWeight: 'bold', color: '#3a1e00' }}>{info.name}</div>
                  <div style={{ fontSize: 12, color: '#6a4020' }}>
                    <b>{fmt(listing.price)} 🪙</b> each
                  </div>
                  <div style={{ fontSize: 11, color: '#8a6030' }}>Qty: {listing.qty}</div>
                  <div style={BTN_ROW}>
                    <button style={BUY_BTN} onClick={() => useFarm.getState().stallBuy(i)}>
                      🛒 Buy 1
                    </button>
                    <button style={REMOVE_BTN} onClick={() => useFarm.getState().unlistItem(i)}>
                      ↩ Remove
                    </button>
                  </div>
                </div>
              )
            }
            const isFull = stallListings.length >= MAX_STALL_SLOTS
            return (
              <div
                key={i}
                style={isFull ? SLOT_LOCKED : SLOT_EMPTY}
                onClick={!isFull ? goAdd : undefined}
              >
                {!isFull ? (
                  <>
                    <div style={{ fontSize: 28, color: '#c8973a', opacity: 0.7, lineHeight: 1 }}>+</div>
                    <div style={{ fontSize: 12, color: '#a07040' }}>Add item</div>
                  </>
                ) : (
                  <div style={{ fontSize: 11, color: '#b09070' }}>Stand full</div>
                )}
              </div>
            )
          })}
        </div>

        <p style={FOOT}>
          Close: Esc / E · Visitors to your farm can buy these items
        </p>
      </div>
    </div>
  )
}
