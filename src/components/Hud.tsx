import { defOf, dropOrWarn, PENS, usePlacement, type BuildingId } from '../game/placement'
import { buyAnimal, buyPen, penCount, pensOf, sellPen } from '../game/ranch'
import { useEffect, useState } from 'react'
import { IS_MOBILE } from '../game/config'
import { CROPS, CROP_IDS, cropStatus, plantName, type CropKind } from '../game/crops'
import { heldPlantable, heldRod, itemName, itemPrice, useFarm, type ItemId, type ShopKind } from '../game/store'
import { HOTBAR, countOf, itemInfo, type ItemKey } from '../game/items'
import { Holding, Hotbar, InventoryPanel } from './Inventory'
import { toggleBag } from '../game/panels'
import { ANIMAL_IDS, ANIMALS, GOOD_IDS, GOODS, MAX_ANIMALS, plural, sellBackPrice } from '../game/animals'
import { useNow } from '../game/useNow'
import { xpToNext } from '../game/level'
import { PlayerAvatar } from './PlayerAvatar'
import { currentUser, logout } from '../game/auth'
import { BAIT, FISH, FISH_IDS, ROD_IDS, RODS } from '../game/fish'
import { reelMarker, useFishing } from '../game/fishing'

/** Số món `key` đang có trong túi (chỉ render lại khi con số đổi) */
const useCount = (key: ItemKey) => useFarm((s) => countOf(s.slots, key))

const SHOP_GROUPS: { kind: CropKind; title: string; note: string }[] = [
  { kind: 'crop', title: 'Vegetables & grains', note: '— harvest once, then replant' },
  { kind: 'bush', title: 'Berry bushes', note: '— plant once, pick berries again and again' },
  { kind: 'tree', title: 'Fruit trees', note: '— plant once, blossoms then fruit every season' },
]
const itemIcon = (item: ItemId) => itemInfo(item).icon
/** Số tiền có dấu phân cách hàng nghìn: 200.000 */
const fmt = (n: number) => n.toLocaleString()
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
  const selected = useFarm(heldPlantable)
  const pet = useFarm((s) => s.animals.find((a) => a.id === s.aimAnimal))
  const now = useNow(500)
  const canCast = useFishing((s) => s.canCast)
  const rod = useFarm(heldRod)
  const hasAnyRod = useFarm((s) => ROD_IDS.some((id) => countOf(s.slots, id) > 0))
  const bait = useCount('bait')
  if (canCast && aim === null && !pet) {
    if (rod) return `${actionKey}: cast your line 🎣${bait ? ` (${bait} ${BAIT.icon} bait)` : ' — no bait'}`
    if (hasAnyRod) return 'Equip a fishing rod in your hotbar to fish 🎣'
    return 'Buy a fishing rod at the Fish Shop to fish here 🎣'
  }
  if (pet) {
    const info = ANIMALS[pet.kind]
    const good = GOODS[info.good]
    const left = Math.ceil((pet.readyAt - now) / 1000)
    return left <= 0
      ? `${actionKey}: collect ${good.name.toLowerCase()} ${good.icon}`
      : `${info.icon} ${info.name} — next ${good.name.toLowerCase()} in ${left}s`
  }
  if (aim === null) return null
  if (!plot) return selected === 'soil' ? `${actionKey}: place soil` : 'Hold Soil on your hotbar to place soil here'
  if (plot.crop) {
    const st = cropStatus(plot, now)
    const info = CROPS[plot.crop]
    if (st.ready) return `${actionKey}: harvest ${info.name.toLowerCase()} (+${fmt(info.sellPrice)} coins)`
    if (st.fruit === null || info.kind === 'crop') return `${plantName(plot.crop)} is growing… ${Math.floor(st.grow * 100)}%`
    return st.fruit < 0.2 ? `${plantName(plot.crop)} is blossoming 🌸 ${Math.floor(st.fruit * 100)}%` : `${info.name}s are ripening… ${Math.floor(st.fruit * 100)}%`
  }
  return selected && selected !== 'soil'
    ? `${actionKey}: plant ${plantName(selected).toLowerCase()}`
    : 'Empty soil — select seeds on your hotbar to plant'
}

function ShopRow({ item }: { item: ItemId }) {
  const coins = useFarm((s) => s.coins)
  const level = useFarm((s) => s.level)
  const owned = useCount(item)
  const buy = useFarm((s) => s.buy)
  const price = itemPrice(item)
  const info = item === 'soil' ? null : CROPS[item]
  const locked = !!info && level < info.level
  return (
    <div className={`shop-item${locked ? ' locked' : ''}`}>
      <div className="shop-icon">{itemIcon(item)}</div>
      <div className="shop-info">
        <b>{itemName(item)}</b>
        <small>
          {!info
            ? 'Place on the field to grow crops'
            : info.kind === 'crop'
              ? `Grows in ${info.growSec}s · sells for ${fmt(info.sellPrice)} coins`
              : `Grows in ${info.growSec}s · fruit every ${info.regrowSec}s · ${fmt(info.sellPrice)} coins a harvest`}
        </small>
        <small>{locked ? `🔒 Unlocks at level ${info.level}` : `Owned: ${owned}`}</small>
      </div>
      <div className="shop-buy">
        {locked ? (
          <button disabled>🔒 Level {info.level}</button>
        ) : (
          <button disabled={coins < price} onClick={() => buy(item, 1)}>
            Buy 1 · {fmt(price)} coins
          </button>
        )}
        {!locked && info?.kind !== 'tree' && (
          <button disabled={coins < price * 5} onClick={() => buy(item, 5)}>
            Buy 5 · {fmt(price * 5)} coins
          </button>
        )}
      </div>
    </div>
  )
}

function ShopPanel() {
  const coins = useFarm((s) => s.coins)
  return (
    <div className="shop-backdrop" onClick={closeShop}>
      <div className="shop" onClick={(e) => e.stopPropagation()}>
        <div className="shop-head">
          <h2>🏪 Farm Shop</h2>
          <span className="coins">💰 {fmt(coins)} coins</span>
          <button className="shop-close" onClick={closeShop} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="shop-list">
          <ShopRow item="soil" />
        </div>
        {SHOP_GROUPS.map((grp) => (
          <div key={grp.kind}>
            <h3 className="shop-section">
              {grp.title} <small>{grp.note}</small>
            </h3>
            <div className="shop-list">
              {CROP_IDS.filter((id) => CROPS[id].kind === grp.kind).map((id) => (
                <ShopRow key={id} item={id} />
              ))}
            </div>
          </div>
        ))}
        <p className="shop-foot">Close: Esc / E · Harvests are sold automatically · Level up to unlock more plants</p>
      </div>
    </div>
  )
}

/** Chợ gia súc gia cầm: mua / bán chuồng, vật nuôi, bán trứng, len, sữa */
function MarketPanel() {
  const coins = useFarm((s) => s.coins)
  const animals = useFarm((s) => s.animals)
  const slots = useFarm((s) => s.slots)
  const pens = usePlacement((s) => s.pens)
  const full = animals.length >= MAX_ANIMALS
  return (
    <div className="shop-backdrop" onClick={closeShop}>
      <div className="shop" onClick={(e) => e.stopPropagation()}>
        <div className="shop-head">
          <h2>🐄 Livestock Market</h2>
          <span className="coins">💰 {fmt(coins)} coins</span>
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
                    Buy · {fmt(def.price)} coins
                  </button>
                  <button disabled={!owned.length} onClick={() => sellPen(kind)}>
                    Sell empty · {fmt(Math.round(def.price * 0.5))} coins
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
                    1 {good.name.toLowerCase()} {good.icon} every {info.produceSec}s · sells for {fmt(good.sellPrice)} coins
                  </small>
                  <small>
                    Owned: {owned} · {penList.length ? `${room} free place${room === 1 ? '' : 's'} in pens` : `needs a ${PENS[kind].name.toLowerCase()}`}
                  </small>
                </div>
                <div className="shop-buy">
                  <button disabled={coins < info.price || full || room <= 0} onClick={() => buyAnimal(kind)}>
                    Buy · {fmt(info.price)} coins
                  </button>
                  <button disabled={!owned} onClick={() => useFarm.getState().sellAnimal(kind)}>
                    Sell 1 · {fmt(sellBackPrice(kind))} coins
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
            const n = countOf(slots, id)
            return (
              <div className="shop-item" key={id}>
                <div className="shop-icon">{good.icon}</div>
                <div className="shop-info">
                  <b>{good.name}</b>
                  <small>{fmt(good.sellPrice)} coins each</small>
                  <small>You have: {n}</small>
                </div>
                <div className="shop-buy">
                  <button disabled={!n} onClick={() => useFarm.getState().sellGoods(id)}>
                    Sell all · {fmt(n * good.sellPrice)} coins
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

/** Quầy cá: mua cần câu, mồi; bán cá */
function FishPanel() {
  const coins = useFarm((s) => s.coins)
  const level = useFarm((s) => s.level)
  const slots = useFarm((s) => s.slots)
  const bait = countOf(slots, 'bait')
  const fish = Object.fromEntries(FISH_IDS.map((id) => [id, countOf(slots, id)])) as Record<(typeof FISH_IDS)[number], number>
  const total = FISH_IDS.reduce((n, id) => n + fish[id] * FISH[id].price, 0)
  return (
    <div className="shop-backdrop" onClick={closeShop}>
      <div className="shop" onClick={(e) => e.stopPropagation()}>
        <div className="shop-head">
          <h2>🎣 Fish Shop</h2>
          <span className="coins">💰 {fmt(coins)} coins</span>
          <button className="shop-close" onClick={closeShop} aria-label="Close">
            ✕
          </button>
        </div>

        <h3 className="shop-section">
          Fishing rods <small>— equip in your hotbar, then click the river to fish</small>
        </h3>
        <div className="shop-list">
          {ROD_IDS.map((id) => {
            const info = RODS[id]
            const ownedCount = countOf(slots, id)
            const locked = level < info.level
            return (
              <div className={`shop-item${locked && !ownedCount ? ' locked' : ''}`} key={id}>
                <div className="shop-icon">
                  {info.icon.startsWith('data:')
                    ? <img src={info.icon} alt={info.name} draggable={false} />
                    : info.icon}
                </div>
                <div className="shop-info">
                  <b>{info.name}</b>
                  <small>{info.note}</small>
                  <small>
                    {ownedCount > 0 ? '✅ In inventory — equip in hotbar to fish' : locked ? `🔒 Unlocks at level ${info.level}` : 'Not owned'}
                  </small>
                </div>
                <div className="shop-buy">
                  {ownedCount > 0 ? (
                    <button disabled>✅ Owned</button>
                  ) : locked ? (
                    <button disabled>🔒 Level {info.level}</button>
                  ) : (
                    <button disabled={coins < info.price} onClick={() => useFarm.getState().buyRod(id)}>
                      Buy · {fmt(info.price)} coins
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        <h3 className="shop-section">
          Bait <small>— one worm per cast: faster bites, more rare fish</small>
        </h3>
        <div className="shop-list">
          <div className="shop-item">
            <div className="shop-icon">{BAIT.icon}</div>
            <div className="shop-info">
              <b>{BAIT.name}</b>
              <small>{fmt(BAIT.price)} coins each</small>
              <small>You have: {bait}</small>
            </div>
            <div className="shop-buy">
              <button disabled={coins < BAIT.price * 10} onClick={() => useFarm.getState().buyBait(10)}>
                Buy 10 · {fmt(BAIT.price * 10)} coins
              </button>
              <button disabled={coins < BAIT.price * 50} onClick={() => useFarm.getState().buyBait(50)}>
                Buy 50 · {fmt(BAIT.price * 50)} coins
              </button>
            </div>
          </div>
        </div>

        <h3 className="shop-section">
          Sell your catch{' '}
          <button className="sell-all" disabled={!total} onClick={() => useFarm.getState().sellAllFish()}>
            Sell everything · {fmt(total)} coins
          </button>
        </h3>
        <div className="shop-list">
          {FISH_IDS.map((id) => {
            const info = FISH[id]
            const n = fish[id]
            const locked = level < info.level
            return (
              <div className={`shop-item${locked ? ' locked' : ''}`} key={id}>
                <div className="shop-icon">{info.icon}</div>
                <div className="shop-info">
                  <b>
                    {info.name}
                    {info.rare ? ' ⭐' : ''}
                  </b>
                  <small>{fmt(info.price)} coins each</small>
                  <small>{locked ? `🔒 Bites from level ${info.level}` : `You have: ${n}`}</small>
                </div>
                <div className="shop-buy">
                  <button disabled={!n} onClick={() => useFarm.getState().sellFish(id)}>
                    Sell all · {fmt(n * info.price)} coins
                  </button>
                </div>
              </div>
            )
          })}
        </div>
        <p className="shop-foot">Close: Esc / E · Walk out the west gate to the river, face the water and {actionKey.toLowerCase()} to cast</p>
      </div>
    </div>
  )
}

/** Câu cá: trạng thái phao + mini-game kéo cần (bấm khi kim nằm trong vùng xanh) */
function FishingUi() {
  const phase          = useFishing((s) => s.phase)
  const zone           = useFishing((s) => s.zone)
  const fish           = useFishing((s) => s.fish)
  const reelHits       = useFishing((s) => s.reelHits)
  const reelHitsNeeded = useFishing((s) => s.reelHitsNeeded)
  const [marker, setMarker] = useState(0)
  useEffect(() => {
    if (phase !== 'reel') return
    let raf = 0
    const loop = () => {
      setMarker(reelMarker(performance.now()))
      raf = requestAnimationFrame(loop)
    }
    loop()
    return () => cancelAnimationFrame(raf)
  }, [phase])
  if (phase === 'idle') return null
  const act = () => useFishing.getState().action()
  const fi = fish ? FISH[fish] : null
  // ● = đã kéo thành công, ○ = còn lại
  const dots = Array.from({ length: reelHitsNeeded }, (_, i) => (i < reelHits ? '●' : '○')).join(' ')
  return (
    <div className="fishing-ui">
      {phase === 'casting' && <div className="action-hint">Casting… 🎣</div>}
      {phase === 'waiting' && <div className="action-hint">Waiting for a bite… <small>(walk away to cancel)</small></div>}
      {phase === 'bite' && (
        <button className="bite-alert" onClick={act}>
          {fi?.icon ?? '❗'} {fi?.rare ? 'Big one on the hook!' : `${fi?.name ?? 'Fish'} on the hook!`} · {actionKey}!
        </button>
      )}
      {phase === 'reel' && (
        <div className="reel">
          <div className="reel-title">
            {fi?.rare ? `${fi.icon} Fighting…` : `${fi?.icon ?? '🐟'} Reeling in…`}
            {reelHitsNeeded > 1 && <span className="reel-hits">{dots}</span>}
          </div>
          <div className="reel-bar" onClick={act}>
            <div className="reel-zone" style={{ left: `${(zone.center - zone.width / 2) * 100}%`, width: `${zone.width * 100}%` }} />
            <div className="reel-marker" style={{ left: `${marker * 100}%` }} />
          </div>
          {IS_MOBILE && (
            <button className="shop-prompt" onClick={act}>
              🎣 Pull!
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/** Cá trong giỏ + mồi câu */
function FishBar() {
  const n = useFarm((s) => FISH_IDS.reduce((sum, id) => sum + countOf(s.slots, id), 0))
  const bait = useCount('bait')
  const hasRod = useFarm((s) => ROD_IDS.some((id) => countOf(s.slots, id) > 0))
  if (!hasRod && !n) return null
  return (
    <p className="goods">
      <span>🐟 {n}</span>
      <span>
        {BAIT.icon} {bait}
      </span>
    </p>
  )
}

/** Trứng / len / sữa đang có trong túi */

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

/** Modal thông tin tài khoản (bấm avatar để mở) */
function ProfileModal({ onClose }: { onClose: () => void }) {
  const coins = useFarm((s) => s.coins)
  const level = useFarm((s) => s.level)
  const xp    = useFarm((s) => s.xp)
  const need  = xpToNext(level)
  return (
    <div className="profile-overlay" onClick={onClose}>
      <div className="profile-modal" onClick={(e) => e.stopPropagation()}>
        <div className="profile-avatar">
          <PlayerAvatar />
          <span className="level-badge">{level}</span>
        </div>
        <div className="profile-name">{currentUser}</div>
        <div className="profile-stats">
          <div className="profile-stat">
            <span className="profile-stat-label">Level</span>
            <span className="profile-stat-value">{level}</span>
          </div>
          <div className="profile-stat">
            <span className="profile-stat-label">XP</span>
            <span className="profile-stat-value">{xp} / {need}</span>
          </div>
          <div className="profile-stat">
            <span className="profile-stat-label">Coins</span>
            <span className="profile-stat-value">💰 {fmt(coins)}</span>
          </div>
        </div>
        <div className="profile-xp-bar">
          <div style={{ width: `${(xp / need) * 100}%` }} />
        </div>
        <button className="profile-logout" onClick={() => void logout()}>
          Log out
        </button>
        <button className="profile-close" onClick={onClose}>✕</button>
      </div>
    </div>
  )
}

/** Góc trên trái: avatar, tên, thanh XP, cấp độ, tiền */
function PlayerCard() {
  const coins = useFarm((s) => s.coins)
  const level = useFarm((s) => s.level)
  const xp    = useFarm((s) => s.xp)
  const need  = xpToNext(level)
  return (
    <div className="player-card">
      <div className="avatar">
        <PlayerAvatar />
        <span className="level-badge">{level}</span>
      </div>
      <div className="player-info">
        <div className="level-row">
          <b>{currentUser}</b>
          <small>{xp}/{need} XP</small>
        </div>
        <div className="xp-bar">
          <div style={{ width: `${(xp / need) * 100}%` }} />
        </div>
        <div className="level-below-xp">Level {level}</div>
        <div className="coins">💰 {fmt(coins)}</div>
      </div>
    </div>
  )
}

export function Hud() {
  const carryPlot = useFarm((s) => s.carryPlot)
  const aimSoil = useFarm((s) => s.aimTile !== null && !!s.plots[s.aimTile])
  const aimCrop = useFarm((s) => (s.aimTile !== null ? (s.plots[s.aimTile]?.crop ?? null) : null))
  const target = usePlacement((s) => s.target)
  const carrying = usePlacement((s) => s.carrying)
  const nearShop = useFarm((s) => s.nearShop)
  const shopOpen = useFarm((s) => s.shopOpen)
  const fishing = useFishing((s) => s.phase !== 'idle')
  const hint = useActionHint()
  const [locked, setLocked] = useState(false)
  const [showProfile, setShowProfile] = useState(false)

  useEffect(() => {
    const onChange = () => setLocked(document.pointerLockElement !== null)
    document.addEventListener('pointerlockchange', onChange)
    return () => document.removeEventListener('pointerlockchange', onChange)
  }, [])

  // Phím tắt: 1–6 chọn đồ, X nhổ cây, E vào / ra cửa hàng, I xem profile, Esc đóng
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (keyOf(e) === 'KeyI') {
        setShowProfile((v) => {
          if (!v) document.exitPointerLock?.()
          return !v
        })
        return
      }
      if (e.code === 'Escape') setShowProfile(false)
      const s = useFarm.getState()
      const n = Number(e.key)
      if (n >= 1 && n <= HOTBAR && s.shopOpen !== 'bag') {
        s.select(s.hand === n - 1 ? null : n - 1)
      } else if (keyOf(e) === 'KeyB') {
        toggleBag()
      } else if (keyOf(e) === 'KeyX' && !s.shopOpen && s.aimTile !== null && s.plots[s.aimTile]?.crop) {
        s.clearPlant(s.aimTile)
      } else if (keyOf(e) === 'KeyE') {
        if (s.shopOpen) closeShop()
        else if (s.nearShop) openShop(s.nearShop)
      } else if (e.code === 'Escape' && s.shopOpen) closeShop()
      else if (s.shopOpen === 'bag') return
      else buildKey(keyOf(e))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      <div className="hud">
        <PlayerCard />
        <FishBar />
      </div>
      {showProfile && <ProfileModal onClose={() => setShowProfile(false)} />}

      {!shopOpen && (
        <div className="bottom-ui">
          {fishing ? (
            <FishingUi />
          ) : carryPlot !== null ? (
            <SoilPanel />
          ) : carrying ? (
            <BuildPanel carrying={carrying} />
          ) : nearShop ? (
            <button className="shop-prompt" onClick={() => openShop(nearShop)}>
              {nearShop === 'market' ? '🐄 Open livestock market' : nearShop === 'fish' ? '🎣 Open fish shop' : '🏪 Open shop'} {IS_MOBILE ? '' : '(E)'}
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
          {carryPlot === null && !carrying && aimCrop && (
            <button className="build-toggle" onClick={() => useFarm.getState().clearPlant(useFarm.getState().aimTile!)}>
              🪓 Remove {plantName(aimCrop).toLowerCase()} {IS_MOBILE ? '' : '(X)'}
            </button>
          )}
          {carryPlot === null && !carrying && !aimSoil && target && (
            <button className="build-toggle" onClick={() => usePlacement.getState().pickUp()}>
              ✋ Move {defOf(target).name.toLowerCase()} {IS_MOBILE ? '' : '(G)'}
            </button>
          )}
          <Holding />
          <Hotbar />
        </div>
      )}

      {shopOpen === 'shop' && <ShopPanel />}
      {shopOpen === 'market' && <MarketPanel />}
      {shopOpen === 'fish' && <FishPanel />}
      {shopOpen === 'bag' && <InventoryPanel />}
      <Toast />
      {!IS_MOBILE && !locked && !shopOpen && <div className="click-to-play">Click the screen to control your character</div>}
    </>
  )
}
