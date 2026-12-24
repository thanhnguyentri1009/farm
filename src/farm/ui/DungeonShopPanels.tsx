import type { CSSProperties } from 'react'
import { useFarm } from '../state/farmStore'
import { ORES, ORE_IDS, type OreId } from '../data/ores'
import { addItem, countOf, removeItem } from '../state/inventory'
import { closeShop, fmt } from './shopUi'

/*
 * 3 panel shop ngoài cửa hầm ngục.
 * - OreShopPanel: mua / bán 4 loại ore (hoạt động)
 * - WeaponShopPanel + PickaxeShopPanel: placeholder "Coming soon"
 */

// ─── Styles dùng chung ───────────────────────────────────────────────────

const BACKDROP: CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(20, 10, 0, 0.78)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 50,
}
const PANEL: CSSProperties = {
  background: 'linear-gradient(160deg, #fdf0d0 0%, #f4dfa8 100%)',
  border: '3px solid #c8973a',
  borderRadius: 18,
  boxShadow: '0 10px 48px rgba(80, 40, 0, 0.55)',
  width: 540,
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
  background: 'rgba(200, 150, 50, 0.14)',
  borderRadius: '15px 15px 0 0',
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
const ORE_ROW: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  padding: '10px 16px',
  borderBottom: '1px solid rgba(200, 150, 50, 0.3)',
}
const ORE_ICON: CSSProperties = { fontSize: 32, width: 40, textAlign: 'center' }
const ORE_NAME: CSSProperties = { flex: 1, color: '#3a2000', fontWeight: 'bold' }
const BTN: CSSProperties = {
  padding: '6px 12px',
  borderRadius: 8,
  border: 'none',
  cursor: 'pointer',
  fontWeight: 'bold',
  fontSize: 13,
  fontFamily: 'Georgia, serif',
}
const BUY_BTN: CSSProperties = { ...BTN, background: '#c8973a', color: '#fff' }
const SELL_BTN: CSSProperties = { ...BTN, background: '#60a060', color: '#fff' }
const DISABLED_BTN: CSSProperties = { ...BTN, background: '#ccc', color: '#888', cursor: 'not-allowed' }
const stopProp = (e: React.MouseEvent) => e.stopPropagation()

// ─── Ore Shop (hoạt động) ────────────────────────────────────────────────

export function OreShopPanel() {
  const coins = useFarm((s) => s.coins)
  const slots = useFarm((s) => s.slots)

  const buy = (ore: OreId) => {
    const s = useFarm.getState()
    const price = ORES[ore].buyPrice
    if (s.coins < price) return s.notify('Not enough coins')
    // Mua 1 cục
    const result = addItem(s.slots, ore, 1, s.bagSize)
    if (result.left > 0) return s.notify('Inventory full')
    useFarm.setState({ coins: s.coins - price, slots: result.slots })
    s.notify(`+1 ${ORES[ore].name.toLowerCase()}`)
  }
  const sell = (ore: OreId, qty: number) => {
    const s = useFarm.getState()
    if (countOf(s.slots, ore) < qty) return
    const totalPrice = ORES[ore].sellPrice * qty
    const result = removeItem(s.slots, ore, qty)
    if (!result) return
    useFarm.setState({ coins: s.coins + totalPrice, slots: result })
    s.notify(`+${fmt(totalPrice)} coins (sold ${qty} ${ORES[ore].name.toLowerCase()})`)
  }

  return (
    <div style={BACKDROP} onClick={closeShop}>
      <div style={PANEL} onClick={stopProp}>
        <div style={HEAD}>
          <span style={{ fontSize: 20, fontWeight: 'bold', color: '#3a2000' }}>⛏️ Ore Market</span>
          <span style={{ color: '#6a4020', fontSize: 14, fontWeight: 'bold' }}>💰 {fmt(coins)}</span>
          <button style={CLOSE_BTN} onClick={closeShop}>✕</button>
        </div>
        <p style={{ padding: '8px 16px 4px', color: '#8a6030', fontSize: 13, margin: 0 }}>
          Mine ores in the dungeon, sell them here, or buy if you're short on supply.
        </p>
        <div>
          {ORE_IDS.map((ore) => {
            const info = ORES[ore]
            const owned = countOf(slots, ore)
            return (
              <div key={ore} style={ORE_ROW}>
                <div style={ORE_ICON}>{info.icon}</div>
                <div style={ORE_NAME}>
                  <div>{info.name}</div>
                  <div style={{ fontSize: 11, color: '#8a6030', fontWeight: 'normal' }}>
                    You have: {owned} · Sell: {info.sellPrice} 🪙 · Buy: {info.buyPrice} 🪙
                  </div>
                </div>
                <button
                  style={coins >= info.buyPrice ? BUY_BTN : DISABLED_BTN}
                  disabled={coins < info.buyPrice}
                  onClick={() => buy(ore)}
                >
                  Buy 1
                </button>
                <button
                  style={owned >= 1 ? SELL_BTN : DISABLED_BTN}
                  disabled={owned < 1}
                  onClick={() => sell(ore, 1)}
                >
                  Sell 1
                </button>
                <button
                  style={owned >= 10 ? SELL_BTN : DISABLED_BTN}
                  disabled={owned < 10}
                  onClick={() => sell(ore, 10)}
                >
                  Sell 10
                </button>
              </div>
            )
          })}
        </div>
        <p style={{ padding: '10px 16px 12px', color: '#a07040', fontSize: 11, margin: 0, textAlign: 'center' }}>
          Close: Esc / E
        </p>
      </div>
    </div>
  )
}

// ─── Weapon Shop (placeholder) ───────────────────────────────────────────

export function WeaponShopPanel() {
  return (
    <div style={BACKDROP} onClick={closeShop}>
      <div style={PANEL} onClick={stopProp}>
        <div style={HEAD}>
          <span style={{ fontSize: 20, fontWeight: 'bold', color: '#3a2000' }}>⚔️ Weapons</span>
          <button style={CLOSE_BTN} onClick={closeShop}>✕</button>
        </div>
        <div style={{ padding: '40px 20px', textAlign: 'center', color: '#5a3a10' }}>
          <div style={{ fontSize: 64, marginBottom: 20 }}>🗡️</div>
          <div style={{ fontSize: 18, fontWeight: 'bold', marginBottom: 8 }}>Coming soon…</div>
          <div style={{ fontSize: 13, color: '#8a6030' }}>
            Swords, bows and armor crafted from the ores you mine.
            <br />
            Check back next update!
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Pickaxe Shop (placeholder) ──────────────────────────────────────────

export function PickaxeShopPanel() {
  return (
    <div style={BACKDROP} onClick={closeShop}>
      <div style={PANEL} onClick={stopProp}>
        <div style={HEAD}>
          <span style={{ fontSize: 20, fontWeight: 'bold', color: '#3a2000' }}>🔨 Mining Tools</span>
          <button style={CLOSE_BTN} onClick={closeShop}>✕</button>
        </div>
        <div style={{ padding: '40px 20px', textAlign: 'center', color: '#5a3a10' }}>
          <div style={{ fontSize: 64, marginBottom: 20 }}>⛏️</div>
          <div style={{ fontSize: 18, fontWeight: 'bold', marginBottom: 8 }}>Coming soon…</div>
          <div style={{ fontSize: 13, color: '#8a6030' }}>
            Upgraded pickaxes to mine harder ores faster.
            <br />
            For now, bare hands work on every rock.
          </div>
        </div>
      </div>
    </div>
  )
}

