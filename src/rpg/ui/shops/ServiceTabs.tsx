import { ItemIcon } from '../ItemIcon'
import { useMemo, useState } from 'react'
import { itemDef, type EquipSlot } from '../../data/items'
import { questDef } from '../../data/quests'
import { buy, buyPrice, dailyOrders, fulfillOrder, sell, sellPrice, traderFactor, TRADER_BUY_RATE } from '../../systems/economy'
import { itemAt, respec, respecCost, socket, type ItemRef } from '../../systems/crafting'
import { countOf } from '../../systems/inventory'
import { setHotkey } from '../../systems/character'
import { questNeeds } from '../../systems/quests'
import { itemStats } from '../../systems/stats'
import { useRpg } from '../../systems/rpgStore'
import { dayOf } from '../../systems/state'
import { sfx } from '../../core/audio'
import { ConfirmBox, ItemSlot, MainButton, type Confirm } from '../components'
import { STAT_NAME, itemLabel } from '../labels'

/*
 * Tab riêng: khảm ngọc, tẩy điểm, sạp thu mua, đơn hàng, phím nhanh thuốc, hành trang gợi ý.
 */

export function SocketTab() {
  const game = useRpg((s) => s.game)
  const act = useRpg((s) => s.act)
  const [gearKey, setGearKey] = useState<string | null>(null)
  const [gem, setGem] = useState<number>(-1)
  const [confirm, setConfirm] = useState<Confirm>(null)
  const gear: { key: string; ref: ItemRef }[] = [
    ...(Object.keys(game.equip) as EquipSlot[]).filter((k) => game.equip[k] && k !== 'relic').map((k) => ({ key: `e-${k}`, ref: { equip: k } as ItemRef })),
    ...game.bag.map((it, i) => ({ it, i })).filter((x) => x.it && itemDef(x.it.id).kind === 'equipment' && itemDef(x.it.id).slot !== 'relic').map((x) => ({ key: `b-${x.i}`, ref: { bag: x.i } as ItemRef })),
  ]
  const gems = game.bag.map((it, i) => ({ it, i })).filter((x) => x.it && itemDef(x.it.id).kind === 'gem')
  const g = gear.find((x) => x.key === gearKey) ?? null
  const it = g ? itemAt(game, g.ref) : null
  const gemIt = game.bag[gem]
  const preview = it && gemIt && itemDef(gemIt.id).kind === 'gem' ? itemStats({ ...it, gem: gemIt.id }) : null
  const reason = !it ? 'Choose a piece of gear' : !gemIt || itemDef(gemIt.id).kind !== 'gem' ? 'Choose a gem from your bag' : ''
  const run = () => g && sfx(act((s) => socket(s, g.ref, gem), { save: true }).ok ? 'magic' : 'error')
  return (
    <div className="rpg-craft">
      <div className="rpg-list">
        <b>Gear</b>
        <div className="rpg-grid">
          {gear.map((x) => (
            <ItemSlot key={x.key} item={itemAt(game, x.ref)} selected={x.key === gearKey} onClick={() => setGearKey(x.key)} badge={'equip' in x.ref ? 'E' : undefined} />
          ))}
        </div>
        <b>Gems</b>
        <div className="rpg-grid">
          {gems.map((x) => (
            <ItemSlot key={x.i} item={x.it} selected={x.i === gem} onClick={() => setGem(x.i)} />
          ))}
          {!gems.length && <p className="rpg-empty">You have no gems. Buy one in the Buy tab.</p>}
        </div>
      </div>
      <div className="rpg-detail">
        <h3>Socket</h3>
        {it && <p>{itemLabel(it)} — current gem: {it.gem ? itemDef(it.gem).name : 'none'}</p>}
        {preview && (
          <ul className="rpg-stats">
            {(Object.keys(preview) as (keyof typeof preview)[]).filter((k) => preview[k]).map((k) => (
              <li key={k}>
                {STAT_NAME[k]} {Math.round(preview[k] * 10) / 10}
              </li>
            ))}
          </ul>
        )}
        <MainButton label="Set gem" reason={reason} onClick={() => (it?.gem ? setConfirm({ text: `Replace ${itemDef(it.gem).name}? The old gem will be destroyed.`, ok: run }) : run())} />
      </div>
      <ConfirmBox confirm={confirm} onClose={() => setConfirm(null)} />
    </div>
  )
}

export function RespecTab() {
  const game = useRpg((s) => s.game)
  const act = useRpg((s) => s.act)
  const [confirm, setConfirm] = useState<Confirm>(null)
  const spent = game.alloc.str + game.alloc.vit + game.alloc.agi + game.alloc.int
  const cost = respecCost(game)
  const reason = spent === 0 ? 'You have no points to reset' : cost > game.gold ? `Need ${cost - game.gold} more gold` : ''
  return (
    <div className="rpg-detail rpg-center">
      <h3>Reset stat points</h3>
      <p>
        STR {game.alloc.str} · VIT {game.alloc.vit} · AGI {game.alloc.agi} · INT {game.alloc.int}
      </p>
      <p>{cost === 0 ? 'Your first reset is free.' : `Cost: ${cost} gold (50 × level)`}</p>
      <MainButton label="Reset points" reason={reason} onClick={() => setConfirm({ text: `Return all ${spent} points${cost ? ` for ${cost} gold` : ''}?`, ok: () => sfx(act(respec, { save: true }).ok ? 'magic' : 'error') })} />
      <ConfirmBox confirm={confirm} onClose={() => setConfirm(null)} />
    </div>
  )
}

/** Bảng bán nguyên liệu: tên, số lượng, giá hôm nay, biến động so với giá gốc */
export function MaterialTable() {
  const game = useRpg((s) => s.game)
  const act = useRpg((s) => s.act)
  const [keepQuest, setKeepQuest] = useState(true)
  const needs = useMemo(() => questNeeds(game), [game])
  const rows = game.bag.map((it, i) => ({ it, i })).filter((x) => x.it && itemDef(x.it.id).kind === 'material')
  if (!rows.length) return <p className="rpg-empty">You have no materials. Mine ore and pick herbs in the fields outside the town gate.</p>
  return (
    <div className="rpg-table-wrap">
      <label className="rpg-check">
        <input type="checkbox" checked={keepQuest} onChange={(e) => setKeepQuest(e.target.checked)} /> Keep materials needed for quests
      </label>
      <table className="rpg-table">
        <thead>
          <tr>
            <th>Material</th>
            <th>Qty</th>
            <th>Today</th>
            <th>vs base</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map(({ it, i }) => {
            const price = sellPrice(game, it!, true)
            const pct = Math.round((traderFactor(game, it!.id) - 1) * 100)
            const held = keepQuest && needs[it!.id]
            return (
              <tr key={i}>
                <td>
                  <ItemIcon id={it!.id} /> {itemDef(it!.id).name} {needs[it!.id] ? <span className="rpg-tag">Needed for quest</span> : null}
                </td>
                <td>{it!.qty}</td>
                <td>{price}</td>
                <td className={pct >= 0 ? 'up' : 'down'}>{pct >= 0 ? `▲ +${pct}%` : `▼ ${pct}%`}</td>
                <td>
                  <button className="rpg-btn small" disabled={!!held} title={held ? 'Kept for a quest' : ''} onClick={() => sfx(act((g) => sell(g, i, it!.qty, true), { save: true }).ok ? 'coin' : 'error')}>
                    {held ? 'Kept' : `Sell all (${price * it!.qty})`}
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="rpg-muted">The trading post pays {TRADER_BUY_RATE * 100}% of base value, ±15% depending on the day.</p>
    </div>
  )
}

export function OrdersTab() {
  const game = useRpg((s) => s.game)
  const act = useRpg((s) => s.act)
  const list = game.orders.day === dayOf(game.clock) ? game.orders.list : dailyOrders(game)
  return (
    <div className="rpg-cards">
      {list.map((o) => {
        const have = countOf(game.bag, o.item)
        return (
          <div key={o.id} className={`rpg-card${o.done ? ' done' : ''}`}>
            <span className="rpg-card-icon"><ItemIcon id={o.item} /></span>
            <b>
              {o.qty} × {itemDef(o.item).name}
            </b>
            <p>
              Reward: {o.reward} gold · You have {have} / {o.qty}
            </p>
            {o.done ? <p className="rpg-muted">Delivered ✔</p> : <MainButton label="Deliver" reason={have < o.qty ? `Need ${o.qty - have} more` : ''} onClick={() => sfx(act((g) => fulfillOrder(g, o.id), { save: true }).ok ? 'coin' : 'error')} />}
          </div>
        )
      })}
      <p className="rpg-muted">New orders arrive every morning at 6:00.</p>
    </div>
  )
}

/** Tiệm thuốc: số lượng đang mang + ô phím nhanh Q / R */
export function PotionBelt() {
  const game = useRpg((s) => s.game)
  const act = useRpg((s) => s.act)
  const potions = ['pot-hp-s', 'pot-hp-m', 'pot-hp-l', 'pot-mp-s', 'pot-mp-m', 'pot-mp-l', 'food-bread', 'food-jerky'].filter((id) => countOf(game.bag, id) > 0)
  return (
    <div className="rpg-belt">
      {(['q', 'r'] as const).map((k) => (
        <div key={k} className="rpg-hotkey">
          <kbd>{k.toUpperCase()}</kbd>
          <select value={game.hotkeys[k] ?? ''} onChange={(e) => act((g) => setHotkey(g, k, e.target.value || null), { save: true })}>
            <option value="">— empty —</option>
            {potions.map((id) => (
              <option key={id} value={id}>
                {itemDef(id).name} ({countOf(game.bag, id)})
              </option>
            ))}
          </select>
        </div>
      ))}
    </div>
  )
}

/** Hành trang gợi ý theo nhiệm vụ đang nhận và đồ đang mang, có lý do; không tự thêm vào giỏ */
export function SuggestedPack() {
  const game = useRpg((s) => s.game)
  const act = useRpg((s) => s.act)
  const tips: { id: string; qty: number; why: string }[] = []
  const best = Math.max(...game.bag.filter((x) => x && itemDef(x.id).pick !== undefined).map((x) => itemDef(x!.id).pick!), -1)
  const kinds = game.quests.active.map((p) => questDef(p.id)).filter((d) => d !== null)
  if (kinds.some((d) => d.item?.startsWith('ore-')) && best < 1) tips.push({ id: 'pick-copper', qty: 1, why: 'You have a mining quest; a copper pickaxe also mines coal and iron later.' })
  if (countOf(game.bag, 'pot-hp-s') + countOf(game.bag, 'pot-hp-m') < 3) tips.push({ id: 'pot-hp-s', qty: 5, why: 'You carry fewer than 3 health potions.' })
  if (kinds.some((d) => d.combat) && countOf(game.bag, 'scroll-return') === 0) tips.push({ id: 'scroll-return', qty: 1, why: 'Your quest involves fighting; a return scroll gets you home safely.' })
  if (kinds.some((d) => d.city === 'ironpeak') && countOf(game.bag, 'torch') < 3) tips.push({ id: 'torch', qty: 3, why: 'The Forgotten Mine has dark tunnels.' })
  if (!tips.length) return null
  return (
    <div className="rpg-suggest">
      <b>Suggested pack</b>
      {tips.map((t) => (
        <div key={t.id} className="rpg-row">
          <span>
            <ItemIcon id={t.id} /> {t.qty} × {itemDef(t.id).name} — {t.why}
          </span>
          <button className="rpg-btn small" disabled={buyPrice(t.id) * t.qty > game.gold} onClick={() => sfx(act((g) => buy(g, t.id, t.qty), { save: true }).ok ? 'coin' : 'error')}>
            Buy ({buyPrice(t.id) * t.qty})
          </button>
        </div>
      ))}
    </div>
  )
}
