import { Glyph } from './Glyph'
import { ItemIcon } from './ItemIcon'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { RARITY, itemDef, type StatKey } from '../data/items'
import { compareWithEquipped, itemStats, itemValue, type PlayerStats } from '../systems/stats'
import type { GameState, Item } from '../systems/state'
import { STAT_NAME, itemLabel } from './labels'

/*
 * Thành phần giao diện dùng chung cho mọi cửa hàng / bảng: ô đồ, chi tiết, số lượng, xác nhận, vàng chạy số.
 */


/** Ô đồ: biểu tượng, số lượng, viền + ký hiệu độ hiếm, cấp cường hoá */
export function ItemSlot({ item, selected, onClick, onDoubleClick, dim, badge, title }: {
  item: Item | null
  selected?: boolean
  onClick?: (e: React.MouseEvent) => void
  onDoubleClick?: () => void
  dim?: boolean
  badge?: string
  title?: string
}) {
  if (!item) return <div className="rpg-slot empty" onClick={onClick} />
  const r = item.rarity ? RARITY[item.rarity] : null
  return (
    <button
      className={`rpg-slot${selected ? ' sel' : ''}${dim ? ' dim' : ''}`}
      style={r ? { borderColor: r.color } : undefined}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      title={title ?? itemLabel(item)}
    >
      <span className="rpg-slot-icon"><ItemIcon id={item.id} /></span>
      {item.qty > 1 && <span className="rpg-slot-qty">{item.qty}</span>}
      {item.plus ? <span className="rpg-slot-plus">+{item.plus}</span> : null}
      {r && item.rarity !== 'common' && <span className="rpg-slot-mark" style={{ color: r.color }}>{r.mark}</span>}
      {item.locked && <span className="rpg-slot-lock"><Glyph icon="🔒" /></span>}
      {badge && <span className="rpg-slot-badge">{badge}</span>}
    </button>
  )
}

const CMP: [keyof PlayerStats, string][] = [['atk', 'ATK'], ['matk', 'MATK'], ['def', 'DEF'], ['maxHp', 'Max HP'], ['maxMp', 'Max MP'], ['crit', 'Crit %'], ['aspd', 'Atk speed %']]

/** Chênh lệch chỉ số với đồ đang mặc: mũi tên + số (không chỉ dùng màu) */
export function CompareRows({ game, item }: { game: GameState; item: Item }) {
  const c = compareWithEquipped(game, item)
  if (!c) return null
  const rows = CMP.filter(([k]) => Math.abs(c.after[k] - c.before[k]) > 0.01)
  if (!rows.length) return <p className="rpg-muted">Same stats as your current gear.</p>
  return (
    <ul className="rpg-compare">
      {rows.map(([k, name]) => {
        const d = Math.round((c.after[k] - c.before[k]) * 10) / 10
        return (
          <li key={k} className={d > 0 ? 'up' : 'down'}>
            {name}: {Math.round(c.before[k] * 10) / 10} → {Math.round(c.after[k] * 10) / 10} <b>{d > 0 ? `▲ +${d}` : `▼ ${d}`}</b>
          </li>
        )
      })}
    </ul>
  )
}

/** Khối chi tiết món đồ: tên, độ hiếm, chỉ số, so sánh, mô tả */
export function ItemDetail({ game, item, children }: { game: GameState; item: Item | null; children?: ReactNode }) {
  if (!item) return <div className="rpg-detail rpg-muted">Select an item to see its details.</div>
  const d = itemDef(item.id)
  const r = item.rarity ? RARITY[item.rarity] : null
  const st = d.kind === 'equipment' ? itemStats(item) : null
  return (
    <div className="rpg-detail">
      <div className="rpg-detail-head">
        <span className="rpg-detail-icon"><ItemIcon id={item.id} /></span>
        <div>
          <b style={r ? { color: r.color } : undefined}>{itemLabel(item)}</b>
          <div className="rpg-muted">
            {r ? `${r.mark} ${r.name} · ` : ''}
            {d.kind === 'equipment' ? `Lv ${d.level} ${d.slot}` : d.kind}
          </div>
        </div>
      </div>
      {st && (
        <ul className="rpg-stats">
          {(Object.keys(st) as StatKey[]).filter((k) => st[k]).map((k) => (
            <li key={k}>{STAT_NAME[k]} +{Math.round(st[k] * 10) / 10}</li>
          ))}
          {item.gem && <li>Gem: {itemDef(item.gem).name}</li>}
        </ul>
      )}
      {d.kind === 'equipment' && <CompareRows game={game} item={item} />}
      {d.level && d.level > game.level && <p className="rpg-warn">Requires level {d.level}</p>}
      <p className="rpg-desc">{d.desc}</p>
      <p className="rpg-muted">Value: {itemValue(item)} gold</p>
      {children}
    </div>
  )
}

/** Chọn số lượng: −, +, ô nhập, Tối đa */
export function QtyPicker({ value, max, onChange }: { value: number; max: number; onChange: (n: number) => void }) {
  const clamp = (n: number) => Math.max(1, Math.min(Math.max(1, max), Math.floor(n) || 1))
  return (
    <div className="rpg-qty">
      <button onClick={() => onChange(clamp(value - 1))} disabled={value <= 1} aria-label="Less">−</button>
      <input type="number" min={1} max={max} value={value} onChange={(e) => onChange(clamp(Number(e.target.value)))} />
      <button onClick={() => onChange(clamp(value + 1))} disabled={value >= max} aria-label="More">+</button>
      <button onClick={() => onChange(clamp(max))} disabled={max <= 1}>Max</button>
    </div>
  )
}

/** Nút chính: không dùng được thì mờ và ghi lý do */
export function MainButton({ label, reason, onClick }: { label: string; reason?: string; onClick: () => void }) {
  return (
    <div className="rpg-main-btn">
      <button className="rpg-btn primary" disabled={!!reason} onClick={onClick}>
        {label}
      </button>
      {reason && <div className="rpg-reason">{reason}</div>}
    </div>
  )
}

export type Confirm = { text: string; ok: () => void } | null

/** Hộp xác nhận ngay trong cửa sổ */
export function ConfirmBox({ confirm, onClose }: { confirm: Confirm; onClose: () => void }) {
  if (!confirm) return null
  return (
    <div className="rpg-confirm-back" onClick={onClose}>
      <div className="rpg-confirm" onClick={(e) => e.stopPropagation()}>
        <p>{confirm.text}</p>
        <div className="rpg-row">
          <button className="rpg-btn" onClick={onClose}>Cancel</button>
          <button
            className="rpg-btn primary"
            autoFocus
            onClick={() => {
              confirm.ok()
              onClose()
            }}
          >
            Confirm
          </button>
        </div>
      </div>
    </div>
  )
}

/** Số vàng chạy dần tới giá trị mới (chỉ chạy rAF khi đang đổi) */
export function GoldCounter({ value }: { value: number }) {
  const [shown, setShown] = useState(value)
  const from = useRef(value)
  useEffect(() => {
    const start = performance.now()
    const a = from.current
    let id = 0
    const tick = (t: number) => {
      const u = Math.min(1, (t - start) / 450)
      const v = Math.round(a + (value - a) * u)
      setShown(v)
      from.current = v
      if (u < 1) id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [value])
  return <span className="rpg-gold-count"><Glyph icon="🪙" /> {shown.toLocaleString('en-US')}</span>
}
