import { Glyph } from '../Glyph'
import { useMemo, useState, type KeyboardEvent } from 'react'
import { itemDef, type ArmorKind } from '../../data/items'
import { type PriceKind, buy, buyBack, buyPrice, cannotSell, junkIndexes, needsConfirm, sell, sellMany, sellPrice } from '../../systems/economy'
import { canAddAll } from '../../systems/inventory'
import { equip } from '../../systems/character'
import { useRpg } from '../../systems/rpgStore'
import { questNeeds } from '../../systems/quests'
import { sfx } from '../../core/audio'
import type { Item } from '../../systems/state'
import { ConfirmBox, ItemDetail, ItemSlot, MainButton, QtyPicker, type Confirm } from '../components'
import { itemLabel } from '../labels'

/*
 * Tab Mua / Bán dùng chung: lưới đồ có tìm kiếm, lọc, sắp xếp; chi tiết + số lượng + nút chính bên phải.
 * Bấm đúp = mua / bán một món. Phím mũi tên chọn ô, Enter dùng nút chính.
 */

type Sort = 'name' | 'price-up' | 'price-down'
const COLS = 6

/** Di chuyển ô chọn bằng phím mũi tên */
function gridKeys(e: KeyboardEvent, sel: number, count: number, setSel: (i: number) => void, enter: () => void) {
  const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: COLS, ArrowUp: -COLS }[e.key]
  if (step !== undefined) {
    e.preventDefault()
    setSel(Math.max(0, Math.min(count - 1, (sel < 0 ? 0 : sel) + step)))
  } else if (e.key === 'Enter') enter()
}

function Toolbar({ q, setQ, sort, setSort, extra }: { q: string; setQ: (s: string) => void; sort: Sort; setSort: (s: Sort) => void; extra?: React.ReactNode }) {
  return (
    <div className="rpg-toolbar">
      <input placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
      <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort">
        <option value="name">Name</option>
        <option value="price-up">Price ↑</option>
        <option value="price-down">Price ↓</option>
      </select>
      {extra}
    </div>
  )
}

const SLOT_LABEL: Record<ArmorKind, string> = { head: 'Helm', body: 'Armor', feet: 'Boots' }

export function BuyTab({ stock, trader = false, armorDoll = false, quick }: { stock: string[]; trader?: PriceKind; armorDoll?: boolean; quick?: number[] }) {
  const game = useRpg((s) => s.game)
  const act = useRpg((s) => s.act)
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<Sort>('name')
  const [onlyAfford, setOnlyAfford] = useState(false)
  const [slot, setSlot] = useState<ArmorKind | null>(null)
  const [sel, setSel] = useState(-1)
  const [qty, setQty] = useState(1)
  const [confirm, setConfirm] = useState<Confirm>(null)
  const [justBought, setJustBought] = useState<number | null>(null)

  const list = useMemo(() => {
    let ids = stock.filter((id) => itemDef(id).name.toLowerCase().includes(q.toLowerCase()))
    if (slot) ids = ids.filter((id) => itemDef(id).slot === slot)
    if (onlyAfford) ids = ids.filter((id) => buyPrice(id, trader) <= game.gold)
    const price = (id: string) => buyPrice(id, trader)
    return [...ids].sort((a, b) => (sort === 'name' ? itemDef(a).name.localeCompare(itemDef(b).name) : sort === 'price-up' ? price(a) - price(b) : price(b) - price(a)))
  }, [stock, q, slot, onlyAfford, sort, trader, game.gold])

  const id = list[sel] ?? null
  const preview: Item | null = id ? { id, qty: 1, rarity: itemDef(id).kind === 'equipment' ? 'common' : undefined, plus: 0, affixes: [] } : null
  const stack = id ? itemDef(id).stack : 1
  const price = id ? buyPrice(id, trader) : 0
  const maxAfford = id ? Math.max(1, Math.min(stack > 1 ? 99 : 10, Math.floor(game.gold / Math.max(1, price)))) : 1
  const n = Math.min(qty, maxAfford)
  const total = price * n

  const reason = !id
    ? 'Select an item'
    : total > game.gold
      ? `Need ${total - game.gold} more gold`
      : id !== 'bag-expand' && !canAddAll(game.bag, stack > 1 ? [{ id, qty: n }] : Array.from({ length: n }, () => ({ id, qty: 1 })))
        ? 'Your bag is full'
        : ''

  const doBuy = (count = n) => {
    if (!id) return
    const run = () => {
      const r = act((g) => buy(g, id, count, trader), { save: true })
      sfx(r.ok ? 'coin' : 'error')
      if (r.ok && r.data?.uid !== undefined && itemDef(id).slot) setJustBought(r.data.uid)
    }
    if (needsConfirm(game, null, price * count, true)) setConfirm({ text: `Spend ${price * count} gold on ${count} × ${itemDef(id).name}? That is more than half your gold.`, ok: run })
    else run()
  }
  const boughtIndex = justBought === null ? -1 : game.bag.findIndex((x) => x?.uid === justBought)

  return (
    <div className="rpg-trade">
      <div className="rpg-trade-list">
        <Toolbar
          q={q}
          setQ={setQ}
          sort={sort}
          setSort={setSort}
          extra={
            <label className="rpg-check">
              <input type="checkbox" checked={onlyAfford} onChange={(e) => setOnlyAfford(e.target.checked)} /> Affordable
            </label>
          }
        />
        {armorDoll && (
          <div className="rpg-doll">
            <span className="rpg-doll-figure"><Glyph icon="🧍" /></span>
            {(['head', 'body', 'feet'] as ArmorKind[]).map((k) => (
              <button key={k} className={`rpg-btn small${slot === k ? ' on' : ''}`} onClick={() => setSlot(slot === k ? null : k)}>
                {SLOT_LABEL[k]}
                <small>{game.equip[k] ? itemLabel(game.equip[k]!) : 'empty'}</small>
              </button>
            ))}
          </div>
        )}
        <div className="rpg-grid" tabIndex={0} onKeyDown={(e) => gridKeys(e, sel, list.length, setSel, () => !reason && doBuy())}>
          {list.map((x, i) => (
            <div key={x} className="rpg-cell">
              <ItemSlot
                item={{ id: x, qty: 1, rarity: itemDef(x).kind === 'equipment' ? 'common' : undefined }}
                selected={i === sel}
                dim={buyPrice(x, trader) > game.gold}
                onClick={() => {
                  setSel(i)
                  setQty(1)
                }}
                onDoubleClick={() => {
                  setSel(i)
                  doBuy(1)
                }}
              />
              <span className="rpg-price">{buyPrice(x, trader)}</span>
            </div>
          ))}
          {!list.length && <p className="rpg-empty">Nothing matches. Clear the search or filters.</p>}
        </div>
        {quick && id && stack > 1 && (
          <div className="rpg-row">
            Quick buy:
            {quick.map((k) => (
              <button key={k} className="rpg-btn small" disabled={price * k > game.gold} onClick={() => doBuy(k)}>
                ×{k} ({price * k})
              </button>
            ))}
          </div>
        )}
      </div>
      <ItemDetail game={game} item={preview}>
        {id && (stack > 1 || itemDef(id).slot) && <QtyPicker value={n} max={maxAfford} onChange={setQty} />}
        {id && <p className="rpg-total">Total: {total} gold</p>}
        <MainButton label="Buy" reason={reason} onClick={() => doBuy()} />
        {boughtIndex >= 0 && (
          <button
            className="rpg-btn"
            onClick={() => {
              act((g) => equip(g, boughtIndex), { save: true })
              setJustBought(null)
            }}
          >
            Wear now
          </button>
        )}
      </ItemDetail>
      <ConfirmBox confirm={confirm} onClose={() => setConfirm(null)} />
    </div>
  )
}

export function SellTab({ trader = false, junkButton = false, empty }: { trader?: boolean; junkButton?: boolean; empty?: string }) {
  const game = useRpg((s) => s.game)
  const act = useRpg((s) => s.act)
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<Sort>('name')
  const [sel, setSel] = useState(-1)
  const [qty, setQty] = useState(1)
  const [confirm, setConfirm] = useState<Confirm>(null)
  const reserved = useMemo(() => questNeeds(game), [game])

  const list = useMemo(() => {
    const rows = game.bag
      .map((it, i) => ({ it, i }))
      .filter((r): r is { it: Item; i: number } => r.it !== null && (!trader || itemDef(r.it.id).kind === 'material'))
      .filter((r) => itemDef(r.it.id).name.toLowerCase().includes(q.toLowerCase()))
    const p = (it: Item) => sellPrice(game, it, trader)
    return rows.sort((a, b) => (sort === 'name' ? itemDef(a.it.id).name.localeCompare(itemDef(b.it.id).name) : sort === 'price-up' ? p(a.it) - p(b.it) : p(b.it) - p(a.it)))
  }, [game, q, sort, trader])

  const row = list[sel] ?? null
  const it = row?.it ?? null
  const n = it ? Math.min(qty, it.qty) : 1
  const each = it ? sellPrice(game, it, trader) : 0
  const reason = !it ? 'Select an item' : cannotSell(it, trader)

  const doSell = (count = n) => {
    if (!row || !it) return
    const run = () => {
      const r = act((g) => sell(g, row.i, count, trader), { save: true })
      sfx(r.ok ? 'coin' : 'error')
      setSel(-1)
    }
    if (reserved[it.id]) setConfirm({ text: `${itemDef(it.id).name} is needed for a quest. Sell anyway?`, ok: run })
    else if (needsConfirm(game, it, each * count, false)) setConfirm({ text: `Sell ${itemLabel(it)} for ${each * count} gold?`, ok: run })
    else run()
  }
  const sellJunk = () => {
    const idx = junkIndexes(game, reserved)
    if (!idx.length) return
    const total = idx.reduce((t, i) => t + sellPrice(game, game.bag[i]!, trader) * game.bag[i]!.qty, 0)
    const names = idx.map((i) => `${game.bag[i]!.qty} × ${itemDef(game.bag[i]!.id).name}`).join(', ')
    setConfirm({ text: `Sell all junk for ${total} gold? ${names}`, ok: () => sfx(act((g) => sellMany(g, idx, trader), { save: true }).ok ? 'coin' : 'error') })
  }

  return (
    <div className="rpg-trade">
      <div className="rpg-trade-list">
        <Toolbar q={q} setQ={setQ} sort={sort} setSort={setSort} extra={junkButton && <button className="rpg-btn small" onClick={sellJunk}>Select all junk</button>} />
        <div className="rpg-grid" tabIndex={0} onKeyDown={(e) => gridKeys(e, sel, list.length, setSel, () => !reason && doSell())}>
          {list.map((r, i) => (
            <div key={r.i} className="rpg-cell">
              <ItemSlot
                item={r.it}
                selected={i === sel}
                dim={!!cannotSell(r.it, trader)}
                badge={reserved[r.it.id] ? 'Q' : undefined}
                title={reserved[r.it.id] ? 'Needed for a quest' : undefined}
                onClick={() => {
                  setSel(i)
                  setQty(r.it.qty)
                }}
                onDoubleClick={() => {
                  setSel(i)
                  doSell(1)
                }}
              />
              <span className="rpg-price">{sellPrice(game, r.it, trader) || '—'}</span>
            </div>
          ))}
          {!list.length && <p className="rpg-empty">{empty ?? 'Your bag has nothing to sell here.'}</p>}
        </div>
        {game.buyback.length > 0 && (
          <div className="rpg-buyback">
            <b>Buy back</b>
            <div className="rpg-row wrap">
              {game.buyback.map((b, i) => (
                <div key={i} className="rpg-cell">
                  <ItemSlot item={b.item} onDoubleClick={() => sfx(act((g) => buyBack(g, i), { save: true }).ok ? 'coin' : 'error')} title={`${itemLabel(b.item)} — double-click to buy back for ${b.price}`} />
                  <span className="rpg-price">{b.price}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      <ItemDetail game={game} item={it}>
        {it && reserved[it.id] && <p className="rpg-warn">Needed for a quest</p>}
        {it && it.qty > 1 && <QtyPicker value={n} max={it.qty} onChange={setQty} />}
        {it && <p className="rpg-total">You get: {each * n} gold</p>}
        <MainButton label="Sell" reason={reason} onClick={() => doSell()} />
      </ItemDetail>
      <ConfirmBox confirm={confirm} onClose={() => setConfirm(null)} />
    </div>
  )
}
