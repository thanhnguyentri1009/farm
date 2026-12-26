import { Glyph } from '../Glyph'
import { ItemIcon } from '../ItemIcon'
import { useState } from 'react'
import { CITIES, fare } from '../../data/cities'
import { RANKS } from '../../data/quests'
import { itemDef } from '../../data/items'
import {
  CONSIGN_FEE, CONSIGN_MAX, buyOffer, cancelListing, cannotTravel, claimListings, depositMaterials, deposit, eat, innPrice, listItem, marketOffers, moveGold, rest,
  sellChance, sortStorage, storageUpgradePrice, travel, upgradeStorage, wakeClock, withdraw,
} from '../../systems/services'
import { MEALS, itemValue, playerStats } from '../../systems/stats'
import { useRpg } from '../../systems/rpgStore'
import { dayOf } from '../../systems/state'
import { sfx } from '../../core/audio'
import { ConfirmBox, ItemDetail, ItemSlot, MainButton, type Confirm } from '../components'
import { clockText, itemLabel } from '../labels'
import { travelTo } from '../../world/travel'

/*
 * Kho đồ, quán trọ, trạm xe, nhà ký gửi.
 */


export function StorageTab() {
  const game = useRpg((s) => s.game)
  const act = useRpg((s) => s.act)
  const [sel, setSel] = useState<{ side: 'bag' | 'store'; i: number } | null>(null)
  const move = (side: 'bag' | 'store', i: number) => sfx(act((g) => (side === 'bag' ? deposit(g, i) : withdraw(g, i)), { save: true, quiet: false }).ok ? 'pickup' : 'error')
  const click = (side: 'bag' | 'store', i: number, e: React.MouseEvent) => (e.shiftKey ? move(side, i) : setSel({ side, i }))
  const it = sel ? (sel.side === 'bag' ? game.bag[sel.i] : game.storage[sel.i]) : null
  const up = storageUpgradePrice(game)
  return (
    <div className="rpg-storage">
      <div>
        <div className="rpg-row">
          <b>Bag</b>
          <button className="rpg-btn small" onClick={() => act(depositMaterials, { save: true })}>Store materials</button>
          <button className="rpg-btn small" onClick={() => act((g) => sortStorage(g, 'bag'))}>Sort</button>
        </div>
        <div className="rpg-grid">
          {game.bag.map((x, i) => (
            <ItemSlot key={i} item={x} selected={sel?.side === 'bag' && sel.i === i} onClick={(e) => x && click('bag', i, e)} onDoubleClick={() => x && move('bag', i)} />
          ))}
        </div>
      </div>
      <div>
        <div className="rpg-row">
          <b>
            Storage ({game.storage.filter(Boolean).length}/{game.storage.length})
          </b>
          <button className="rpg-btn small" onClick={() => act((g) => sortStorage(g, 'storage'))}>Sort</button>
          {up !== null && (
            <button className="rpg-btn small" disabled={up > game.gold} onClick={() => act(upgradeStorage, { save: true })}>
              +20 slots ({up})
            </button>
          )}
        </div>
        <div className="rpg-grid">
          {game.storage.map((x, i) => (
            <ItemSlot key={i} item={x} selected={sel?.side === 'store' && sel.i === i} onClick={(e) => x && click('store', i, e)} onDoubleClick={() => x && move('store', i)} />
          ))}
        </div>
      </div>
      <ItemDetail game={game} item={it}>
        {sel && it && <MainButton label={sel.side === 'bag' ? 'Store →' : '← Take'} onClick={() => move(sel.side, sel.i)} />}
        <p className="rpg-muted">Tip: Shift + click or double-click moves an item instantly. Storage is shared by every city.</p>
      </ItemDetail>
    </div>
  )
}

export function GoldVaultTab() {
  const game = useRpg((s) => s.game)
  const act = useRpg((s) => s.act)
  const [n, setN] = useState(100)
  return (
    <div className="rpg-detail rpg-center">
      <h3>Gold vault</h3>
      <p>
        Carried: {game.gold} · In storage: {game.storageGold}
      </p>
      <input type="number" min={1} value={n} onChange={(e) => setN(Math.max(1, Math.floor(Number(e.target.value)) || 1))} />
      <div className="rpg-row">
        <button className="rpg-btn" onClick={() => sfx(act((g) => moveGold(g, n, true), { save: true }).ok ? 'coin' : 'error')}>Deposit</button>
        <button className="rpg-btn" onClick={() => sfx(act((g) => moveGold(g, n, false), { save: true }).ok ? 'coin' : 'error')}>Withdraw</button>
        <button className="rpg-btn" onClick={() => game.gold > 0 && act((g) => moveGold(g, g.gold, true), { save: true })}>Deposit all</button>
      </div>
      <p className="rpg-muted">Gold in storage is never lost when you fall. It earns no interest.</p>
    </div>
  )
}

export function RestTab() {
  const game = useRpg((s) => s.game)
  const act = useRpg((s) => s.act)
  const [fade, setFade] = useState(false)
  const price = innPrice(game)
  const st = playerStats(game)
  const stable = game.gold < price
  const sleep = () => {
    setFade(true)
    setTimeout(() => {
      act(rest, { save: true })
      sfx('success')
      setTimeout(() => setFade(false), 700)
    }, 900)
  }
  return (
    <div className="rpg-detail rpg-center">
      <h3><Glyph icon="🛏️" /> A warm bed</h3>
      <p>Now: {clockText(game.clock)} → wake up {clockText(wakeClock(game.clock))}</p>
      <p>
        HP {game.hp}/{st.maxHp} · MP {game.mp}/{st.maxMp} → {stable ? 'recover 50%' : 'fully restored'}
      </p>
      <p>{stable ? 'You cannot afford a room, but the stable is free.' : `Price: ${price} gold`}</p>
      <MainButton label={stable ? 'Sleep in the stable' : `Rest (${price} gold)`} onClick={sleep} />
      <p className="rpg-muted">Resting also saves your game. An active meal ends when you sleep.</p>
      {fade && <div className="rpg-fade" />}
    </div>
  )
}

export function MealTab() {
  const game = useRpg((s) => s.game)
  const act = useRpg((s) => s.act)
  const [confirm, setConfirm] = useState<Confirm>(null)
  const cur = game.meal ? MEALS.find((m) => m.id === game.meal!.id) : null
  return (
    <div className="rpg-cards">
      {cur && (
        <p className="rpg-muted">
          Active: <Glyph icon={cur.icon} /> {cur.name} ({cur.desc}) — {Math.max(0, game.meal!.until - game.clock)} min left
        </p>
      )}
      {MEALS.map((m) => {
        const run = () => sfx(act((g) => eat(g, m.id), { save: true }).ok ? 'coin' : 'error')
        return (
          <div key={m.id} className="rpg-card">
            <span className="rpg-card-icon"><Glyph icon={m.icon} /></span>
            <b>{m.name}</b>
            <p>{m.desc} for 10 minutes</p>
            <MainButton label={`Order (${m.price})`} reason={m.price > game.gold ? `Need ${m.price - game.gold} more gold` : ''} onClick={() => (cur ? setConfirm({ text: `${m.name} will replace your ${cur.name}. Order anyway?`, ok: run }) : run())} />
          </div>
        )
      })}
      <ConfirmBox confirm={confirm} onClose={() => setConfirm(null)} />
    </div>
  )
}

export function CoachMap() {
  const game = useRpg((s) => s.game)
  const act = useRpg((s) => s.act)
  const close = useRpg((s) => s.openShop)
  const [sel, setSel] = useState(game.city)
  const c = CITIES.find((x) => x.id === sel)!
  const why = cannotTravel(game, sel)
  return (
    <div className="rpg-coach">
      <div className="rpg-map">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <polyline points={CITIES.map((x) => `${x.map.x},${x.map.y}`).join(' ')} fill="none" stroke="#8a5a34" strokeWidth="0.8" strokeDasharray="2 1.5" />
        </svg>
        {CITIES.map((x) => {
          const locked = !!cannotTravel(game, x.id) && x.id !== game.city
          return (
            <button key={x.id} className={`rpg-city${x.id === sel ? ' on' : ''}${locked ? ' locked' : ''}${x.id === game.city ? ' here' : ''}`} style={{ left: `${x.map.x}%`, top: `${x.map.y}%` }} onClick={() => setSel(x.id)}>
              <Glyph icon={x.id === game.city ? '📍' : locked ? '🔒' : '🏘️'} /> {x.name}
            </button>
          )
        })}
      </div>
      <div className="rpg-detail">
        <h3>{c.name}</h3>
        <p className="rpg-muted">{c.theme}</p>
        <ul className="rpg-stats">
          <li>Recommended level: {c.levels[0]}–{c.levels[1]}</li>
          <li>Guild rank required: {RANKS[c.rank]}</li>
          <li>
            Dungeon: {c.dungeon} ({c.floors} floors)
          </li>
          <li>Fare: {sel === game.city ? '—' : `${fare(game.city, sel)} gold`}</li>
        </ul>
        <MainButton
          label="Travel"
          reason={why}
          onClick={() => {
            const r = act((g) => travel(g, sel), { save: true })
            if (r.ok) {
              close(null)
              travelTo('town')
            }
          }}
        />
      </div>
    </div>
  )
}

export function ConsignBrowse() {
  const game = useRpg((s) => s.game)
  const act = useRpg((s) => s.act)
  const [sel, setSel] = useState(-1)
  const [kind, setKind] = useState<'all' | 'weapon' | 'armor'>('all')
  const offers = game.market.day === dayOf(game.clock) ? game.market.offers : marketOffers(game)
  const shown = offers.map((o, i) => ({ o, i })).filter(({ o }) => kind === 'all' || (kind === 'weapon' ? itemDef(o.item.id).slot === 'weapon' : itemDef(o.item.id).slot !== 'weapon'))
  const cur = offers[sel]
  return (
    <div className="rpg-trade">
      <div className="rpg-trade-list">
        <div className="rpg-toolbar">
          {(['all', 'weapon', 'armor'] as const).map((k) => (
            <button key={k} className={`rpg-btn small${kind === k ? ' on' : ''}`} onClick={() => setKind(k)}>
              {k}
            </button>
          ))}
        </div>
        <div className="rpg-grid">
          {shown.map(({ o, i }) => (
            <div key={i} className="rpg-cell">
              <ItemSlot item={o.item} selected={i === sel} dim={o.sold} onClick={() => setSel(i)} />
              <span className="rpg-price">{o.sold ? 'sold' : o.price}</span>
            </div>
          ))}
        </div>
      </div>
      <ItemDetail game={game} item={cur?.item ?? null}>
        {cur && <p className="rpg-total">Price: {cur.price} gold</p>}
        <MainButton label="Buy" reason={!cur ? 'Select an item' : cur.sold ? 'Already sold' : cur.price > game.gold ? `Need ${cur.price - game.gold} more gold` : ''} onClick={() => sfx(act((g) => buyOffer(g, sel), { save: true }).ok ? 'coin' : 'error')} />
      </ItemDetail>
    </div>
  )
}

export function ConsignPost() {
  const game = useRpg((s) => s.game)
  const act = useRpg((s) => s.act)
  const [sel, setSel] = useState(-1)
  const [rate, setRate] = useState(0.85)
  const it = game.bag[sel] ?? null
  const value = it ? itemValue(it) * it.qty : 0
  const price = Math.round(value * rate)
  const active = game.listings.filter((l) => l.status === 'selling').length
  const reason = !it ? 'Choose an item from your bag' : itemDef(it.id).kind === 'quest' || it.locked ? 'This item cannot be listed' : active >= CONSIGN_MAX ? `You already have ${CONSIGN_MAX} listings` : ''
  return (
    <div className="rpg-trade">
      <div className="rpg-trade-list rpg-grid">
        {game.bag.map((x, i) => (x ? <ItemSlot key={i} item={x} selected={i === sel} onClick={() => setSel(i)} /> : null))}
      </div>
      <ItemDetail game={game} item={it}>
        {it && (
          <>
            <label>
              Price: {Math.round(rate * 100)}% of value
              <input type="range" min={70} max={100} value={Math.round(rate * 100)} onChange={(e) => setRate(Number(e.target.value) / 100)} />
            </label>
            <ul className="rpg-stats">
              <li>Listing price: {price} gold</li>
              <li>Chance to sell within a day: {Math.round(sellChance(rate) * 100)}%</li>
              <li>Fee {CONSIGN_FEE * 100}% (only if sold): {Math.round(price * CONSIGN_FEE)}</li>
              <li>You receive: {price - Math.round(price * CONSIGN_FEE)} gold</li>
            </ul>
          </>
        )}
        <MainButton label="List item" reason={reason} onClick={() => act((g) => listItem(g, sel, rate), { save: true })} />
      </ItemDetail>
    </div>
  )
}

export function ConsignMine() {
  const game = useRpg((s) => s.game)
  const act = useRpg((s) => s.act)
  const label = { selling: 'On sale', sold: 'Sold', expired: 'Expired' }
  return (
    <div className="rpg-table-wrap">
      {!game.listings.length && <p className="rpg-empty">You have no listings. Use the Post tab to sell gear to other adventurers.</p>}
      <table className="rpg-table">
        <tbody>
          {game.listings.map((l, i) => (
            <tr key={i}>
              <td>
                <ItemIcon id={l.item.id} /> {itemLabel(l.item)}
              </td>
              <td>{l.price} gold</td>
              <td>{label[l.status]}</td>
              <td>{l.status === 'selling' && <button className="rpg-btn small" onClick={() => act((g) => cancelListing(g, i), { save: true })}>Cancel</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="rpg-btn primary" onClick={() => sfx(act(claimListings, { save: true }).ok ? 'coin' : 'error')}>Collect all</button>
      <p className="rpg-muted">Listings are settled one game day after posting.</p>
    </div>
  )
}
