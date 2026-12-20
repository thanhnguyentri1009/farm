import { defOf, dropOrWarn, PENS, usePlacement, type BuildingId } from '../game/placement'
import { buyAnimal, buyPen, penCount, pensOf, sellPen } from '../game/ranch'
import { useEffect, useState } from 'react'
import { IS_MOBILE } from '../game/config'
import { CROPS, CROP_IDS, cropProgress } from '../game/crops'
import { itemName, itemPrice, useFarm, type ItemId, type ShopKind } from '../game/store'
import { ANIMAL_IDS, ANIMALS, GOOD_IDS, GOODS, MAX_ANIMALS, plural, sellBackPrice } from '../game/animals'
import { useNow } from '../game/useNow'

const HOTBAR: ItemId[] = ['soil', ...CROP_IDS]
const itemIcon = (item: ItemId) => (item === 'soil' ? '🟫' : CROPS[item].icon)
const actionKey = IS_MOBILE ? 'Tap Use' : 'Click'

const openShop = (kind: ShopKind) => {
  document.exitPointerLock?.()
  useFarm.getState().setShopOpen(kind)
}
const closeShop = () => useFarm.getState().setShopOpen(null)

/** Gợi ý việc có thể làm với ô trước mặt */
function useActionHint(): string | null {
  const aim = useFarm((s) => s.aimTile)
  const plot = useFarm((s) => (s.aimTile !== null ? s.plots[s.aimTile] : null))
  const selected = useFarm((s) => s.selected)
  const pet = useFarm((s) => s.animals.find((a) => a.id === s.aimAnimal))
  const now = useNow(500)
  if (pet) {
    const info = ANIMALS[pet.kind]
    const good = GOODS[info.good]
    const left = Math.ceil((pet.readyAt - now) / 1000)
    return left <= 0
      ? `${actionKey}: collect ${good.name.toLowerCase()} ${good.icon}`
      : `${info.icon} ${info.name} — next ${good.name.toLowerCase()} in ${left}s`
  }
  if (aim === null) return null
  if (!plot) return selected === 'soil' ? `${actionKey}: place soil` : 'Select Soil (1) to place soil here'
  if (plot.crop) {
    const p = cropProgress(plot, now)
    const info = CROPS[plot.crop]
    return p >= 1 ? `${actionKey}: harvest ${info.name.toLowerCase()} (+${info.sellPrice} coins)` : `${info.name} is growing… ${Math.floor(p * 100)}%`
  }
  return selected && selected !== 'soil'
    ? `${actionKey}: plant ${CROPS[selected].name.toLowerCase()}`
    : 'Empty soil — select seeds (2–4) to plant'
}

function ShopPanel() {
  const coins = useFarm((s) => s.coins)
  const inventory = useFarm((s) => s.inventory)
  const buy = useFarm((s) => s.buy)
  return (
    <div className="shop-backdrop" onClick={closeShop}>
      <div className="shop" onClick={(e) => e.stopPropagation()}>
        <div className="shop-head">
          <h2>🏪 Farm Shop</h2>
          <span className="coins">💰 {coins} coins</span>
          <button className="shop-close" onClick={closeShop} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="shop-list">
          {HOTBAR.map((item) => {
            const price = itemPrice(item)
            const info = item === 'soil' ? null : CROPS[item]
            return (
              <div className="shop-item" key={item}>
                <div className="shop-icon">{itemIcon(item)}</div>
                <div className="shop-info">
                  <b>{itemName(item)}</b>
                  <small>
                    {info
                      ? `Grows in ${info.growSec}s · sells for ${info.sellPrice} coins`
                      : 'Place on the field to grow crops'}
                  </small>
                  <small>Owned: {inventory[item]}</small>
                </div>
                <div className="shop-buy">
                  <button disabled={coins < price} onClick={() => buy(item, 1)}>
                    Buy 1 · {price} coins
                  </button>
                  <button disabled={coins < price * 5} onClick={() => buy(item, 5)}>
                    Buy 5 · {price * 5} coins
                  </button>
                </div>
              </div>
            )
          })}
        </div>
        <p className="shop-foot">Close: Esc / E · Ripe crops are sold automatically when harvested</p>
      </div>
    </div>
  )
}

/** Chợ gia súc gia cầm: mua / bán chuồng, vật nuôi, bán trứng, len, sữa */
function MarketPanel() {
  const coins = useFarm((s) => s.coins)
  const animals = useFarm((s) => s.animals)
  const goods = useFarm((s) => s.goods)
  const pens = usePlacement((s) => s.pens)
  const full = animals.length >= MAX_ANIMALS
  return (
    <div className="shop-backdrop" onClick={closeShop}>
      <div className="shop" onClick={(e) => e.stopPropagation()}>
        <div className="shop-head">
          <h2>🐄 Livestock Market</h2>
          <span className="coins">💰 {coins} coins</span>
          <button className="shop-close" onClick={closeShop} aria-label="Close">
            ✕
          </button>
        </div>

        <h3 className="shop-section">
          Pens <small>— animals live in pens, buy one first</small>
        </h3>
        <div className="shop-list">
          {ANIMAL_IDS.map((kind) => {
            const def = PENS[kind]
            const owned = pensOf(kind, pens)
            const used = owned.reduce((n, id) => n + penCount(id, animals), 0)
            return (
              <div className="shop-item" key={kind}>
                <div className="shop-icon">🏡</div>
                <div className="shop-info">
                  <b>{def.name}</b>
                  <small>
                    Wooden fenced pen · holds {def.capacity} {plural(kind)}
                  </small>
                  <small>
                    Owned: {owned.length}
                    {owned.length ? ` · ${used}/${owned.length * def.capacity} places used` : ''}
                  </small>
                </div>
                <div className="shop-buy">
                  <button disabled={coins < def.price} onClick={() => buyPen(kind)}>
                    Buy · {def.price} coins
                  </button>
                  <button disabled={!owned.length} onClick={() => sellPen(kind)}>
                    Sell empty · {Math.round(def.price * 0.5)} coins
                  </button>
                </div>
              </div>
            )
          })}
        </div>

        <h3 className="shop-section">
          Animals <small>({animals.length}/{MAX_ANIMALS} on your farm)</small>
        </h3>
        <div className="shop-list">
          {ANIMAL_IDS.map((kind) => {
            const info = ANIMALS[kind]
            const good = GOODS[info.good]
            const owned = animals.filter((a) => a.kind === kind).length
            const penList = pensOf(kind, pens)
            const room = penList.reduce((n, id) => n + PENS[kind].capacity - penCount(id, animals), 0)
            return (
              <div className="shop-item" key={kind}>
                <div className="shop-icon">{info.icon}</div>
                <div className="shop-info">
                  <b>{info.name}</b>
                  <small>
                    1 {good.name.toLowerCase()} {good.icon} every {info.produceSec}s · sells for {good.sellPrice} coins
                  </small>
                  <small>
                    Owned: {owned} · {penList.length ? `${room} free place${room === 1 ? '' : 's'} in pens` : `needs a ${PENS[kind].name.toLowerCase()}`}
                  </small>
                </div>
                <div className="shop-buy">
                  <button disabled={coins < info.price || full || room <= 0} onClick={() => buyAnimal(kind)}>
                    Buy · {info.price} coins
                  </button>
                  <button disabled={!owned} onClick={() => useFarm.getState().sellAnimal(kind)}>
                    Sell 1 · {sellBackPrice(kind)} coins
                  </button>
                </div>
              </div>
            )
          })}
        </div>

        <h3 className="shop-section">Sell produce</h3>
        <div className="shop-list">
          {GOOD_IDS.map((id) => {
            const good = GOODS[id]
            const n = goods[id]
            return (
              <div className="shop-item" key={id}>
                <div className="shop-icon">{good.icon}</div>
                <div className="shop-info">
                  <b>{good.name}</b>
                  <small>{good.sellPrice} coins each</small>
                  <small>You have: {n}</small>
                </div>
                <div className="shop-buy">
                  <button disabled={!n} onClick={() => useFarm.getState().sellGoods(id)}>
                    Sell all · {n * good.sellPrice} coins
                  </button>
                </div>
              </div>
            )
          })}
        </div>
        <p className="shop-foot">Close: Esc / E · Walk into a pen and click an animal to collect its produce</p>
      </div>
    </div>
  )
}

/** Trứng / len / sữa đang có trong túi */
function GoodsBar() {
  const goods = useFarm((s) => s.goods)
  const hasAnimals = useFarm((s) => s.animals.length > 0)
  if (!hasAnimals && GOOD_IDS.every((g) => !goods[g])) return null
  return (
    <p className="goods">
      {GOOD_IDS.map((g) => (
        <span key={g}>
          {GOODS[g].icon} {goods[g]}
        </span>
      ))}
    </p>
  )
}

function Hotbar() {
  const inventory = useFarm((s) => s.inventory)
  const selected = useFarm((s) => s.selected)
  const select = useFarm((s) => s.select)
  return (
    <div className="hotbar">
      {HOTBAR.map((item, i) => (
        <button
          key={item}
          className={`slot${selected === item ? ' active' : ''}${inventory[item] ? '' : ' empty'}`}
          onClick={() => select(selected === item ? null : item)}
          title={itemName(item)}
        >
          {!IS_MOBILE && <span className="key">{i + 1}</span>}
          <span className="icon">{itemIcon(item)}</span>
          <span className="count">{inventory[item]}</span>
        </button>
      ))}
    </div>
  )
}

function Toast() {
  const toast = useFarm((s) => s.toast)
  const [hiddenId, setHiddenId] = useState(0)
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setHiddenId(toast.id), 1800)
    return () => clearTimeout(t)
  }, [toast])
  if (!toast || hiddenId === toast.id) return null
  return <div className="toast">{toast.text}</div>
}

/**
 * Mã phím chữ cái, kể cả khi đang bật bộ gõ tiếng Việt / Caps Lock (e.code có thể rỗng hoặc e.key là 'Process')
 */
function keyOf(e: KeyboardEvent) {
  if (e.code.startsWith('Key')) return e.code
  if (/^[a-z]$/i.test(e.key)) return `Key${e.key.toUpperCase()}`
  if (e.keyCode >= 65 && e.keyCode <= 90) return `Key${String.fromCharCode(e.keyCode)}`
  return e.code
}

/** Dời công trình: G nhấc lên (đứng gần) / đặt xuống, R xoay, Esc huỷ */
function buildKey(code: string) {
  const b = usePlacement.getState()
  const f = useFarm.getState()
  if (code === 'KeyG') {
    if (f.carryPlot !== null) f.dropPlot(f.aimTile)
    else if (b.carrying) dropOrWarn()
    else if (f.shopOpen) return
    // đứng trước ô đất: dời ô đất; không thì dời công trình gần nhất
    else if (f.aimTile !== null && f.plots[f.aimTile]) f.pickPlot(f.aimTile)
    else if (b.target) b.pickUp()
  } else if (code === 'Escape' && f.carryPlot !== null) f.cancelPlot()
  else if (!b.carrying) return
  else if (code === 'KeyR') b.rotate()
  else if (code === 'Escape') b.cancel()
}

/** Bảng điều khiển lúc đang khiêng công trình (bấm được trên điện thoại) */
function BuildPanel({ carrying }: { carrying: BuildingId }) {
  const valid = usePlacement((s) => s.valid)
  const key = (k: string) => (IS_MOBILE ? '' : ` (${k})`)
  return (
    <div className="build-panel">
      <div className="action-hint">
        {valid
          ? `Moving ${defOf(carrying).name.toLowerCase()} — look where to put it, then place it`
          : `Can't place the ${defOf(carrying).name.toLowerCase()} here`}
      </div>
      <div className="build-buttons">
        <button className="shop-prompt" disabled={!valid} onClick={dropOrWarn}>
          ✅ Place{key('G')}
        </button>
        <button className="shop-prompt" onClick={() => usePlacement.getState().rotate()}>
          🔄 Rotate{key('R')}
        </button>
        <button className="shop-prompt" onClick={() => usePlacement.getState().cancel()}>
          ↩️ Cancel{key('Esc')}
        </button>
      </div>
    </div>
  )
}

/** Bảng điều khiển lúc đang dời ô đất */
function SoilPanel() {
  const aim = useFarm((s) => s.aimTile)
  const ok = useFarm((s) => s.aimTile !== null && (!s.plots[s.aimTile] || s.aimTile === s.carryPlot))
  const key = (k: string) => (IS_MOBILE ? '' : ` (${k})`)
  return (
    <div className="build-panel">
      <div className="action-hint">
        {ok ? 'Moving soil — walk to an empty spot, then place it' : aim === null ? 'Face an empty spot in your garden' : 'There is already soil here'}
      </div>
      <div className="build-buttons">
        <button className="shop-prompt" disabled={!ok} onClick={() => useFarm.getState().dropPlot(useFarm.getState().aimTile)}>
          ✅ Place{key('G')}
        </button>
        <button className="shop-prompt" onClick={() => useFarm.getState().cancelPlot()}>
          ↩️ Cancel{key('Esc')}
        </button>
      </div>
    </div>
  )
}

export function Hud() {
  const carryPlot = useFarm((s) => s.carryPlot)
  const aimSoil = useFarm((s) => s.aimTile !== null && !!s.plots[s.aimTile])
  const target = usePlacement((s) => s.target)
  const carrying = usePlacement((s) => s.carrying)
  const coins = useFarm((s) => s.coins)
  const nearShop = useFarm((s) => s.nearShop)
  const shopOpen = useFarm((s) => s.shopOpen)
  const selected = useFarm((s) => s.selected)
  const hint = useActionHint()
  const [locked, setLocked] = useState(false)

  useEffect(() => {
    const onChange = () => setLocked(document.pointerLockElement !== null)
    document.addEventListener('pointerlockchange', onChange)
    return () => document.removeEventListener('pointerlockchange', onChange)
  }, [])

  // Phím tắt: 1–4 chọn đồ, E vào / ra cửa hàng, Esc đóng cửa hàng
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useFarm.getState()
      const n = Number(e.key)
      if (n >= 1 && n <= HOTBAR.length) {
        const item = HOTBAR[n - 1]
        s.select(s.selected === item ? null : item)
      } else if (keyOf(e) === 'KeyE') {
        if (s.shopOpen) closeShop()
        else if (s.nearShop) openShop(s.nearShop)
      } else if (e.code === 'Escape' && s.shopOpen) closeShop()
      else buildKey(keyOf(e))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      <div className="hud">
        <h1>Farm 3D</h1>
        <p className="coins">💰 {coins} coins</p>
        <GoodsBar />
        <p className="hint">
          {IS_MOBILE
            ? 'Drag left side to move · Swipe right side to look around'
            : 'WASD: move · Shift: run · Mouse: look · 1–4: select item · Click: use · E: shop · G: move soil / building'}
        </p>
      </div>

      {!shopOpen && (
        <div className="bottom-ui">
          {carryPlot !== null ? (
            <SoilPanel />
          ) : carrying ? (
            <BuildPanel carrying={carrying} />
          ) : nearShop ? (
            <button className="shop-prompt" onClick={() => openShop(nearShop)}>
              {nearShop === 'market' ? '🐄 Open livestock market' : '🏪 Open shop'} {IS_MOBILE ? '' : '(E)'}
            </button>
          ) : (
            hint && <div className="action-hint">{hint}</div>
          )}
          {/* Đứng gần nhà ở / nhà kho / cửa hàng: nút dời đi (phím G) */}
          {carryPlot === null && !carrying && aimSoil && (
            <button className="build-toggle" onClick={() => useFarm.getState().pickPlot(useFarm.getState().aimTile!)}>
              ✋ Move soil {IS_MOBILE ? '' : '(G)'}
            </button>
          )}
          {carryPlot === null && !carrying && !aimSoil && target && (
            <button className="build-toggle" onClick={() => usePlacement.getState().pickUp()}>
              ✋ Move {defOf(target).name.toLowerCase()} {IS_MOBILE ? '' : '(G)'}
            </button>
          )}
          {selected && <div className="holding">Holding: {itemName(selected)}</div>}
          <Hotbar />
        </div>
      )}

      {shopOpen === 'shop' && <ShopPanel />}
      {shopOpen === 'market' && <MarketPanel />}
      <Toast />
      {!IS_MOBILE && !locked && !shopOpen && <div className="click-to-play">Click the screen to control your character</div>}
    </>
  )
}
