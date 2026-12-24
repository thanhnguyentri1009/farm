import { defOf, dropOrWarn, usePlacement, type BuildingId } from '../state/placement'
import { useEffect, useState } from 'react'
import { IS_MOBILE } from '../../shared/engine/config'
import { CROPS, cropStatus, plantName } from '../data/crops'
import { heldBike, heldPlantable, heldRod, useFarm } from '../state/farmStore'
import { HOTBAR, countOf } from '../state/inventory'
import { Holding, Hotbar, InventoryPanel } from './Inventory'
import { toggleBag } from '../state/panels'
import { ANIMALS, GOODS } from '../data/animals'
import { useNow } from '../state/useNow'
import { xpToNext } from '../data/level'
import { PlayerAvatar } from '../scene/PlayerAvatar'
import { currentUser, logout } from '../../shared/account/auth'
import { BAIT, FISH, ROD_IDS } from '../data/fish'
import { reelMarker, useFishing } from '../state/fishingStore'
import { BIKES } from '../data/bikes'
import { SEASONS, harvestPrice, inSeason, seasonAt, timeLeft } from '../data/seasons'
import { BikePanel, FishPanel, ProducePanel } from './TownPanels'
import { SHOP_PROMPT, actionKey, closeShop, fmt, useCount } from './shopUi'
import { interact } from '../state/interact'
import { GuildDeskPanel, QuestBoardPanel, QuestTracker } from './GuildPanels'
import { FarmStallPanel } from './FarmStallUi'
import { OreShopPanel, PickaxeShopPanel, WeaponShopPanel } from './DungeonShopPanels'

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
  const bike = useFarm(heldBike)
  if (bike) return `Riding your ${BIKES[bike].name.toLowerCase()} 🚲 — select it again to get off`
  if (canCast && aim === null && !pet) {
    if (rod) return `${actionKey}: cast your line 🎣${bait ? ` (${bait} ${BAIT.icon} bait)` : ' — no bait'}`
    if (hasAnyRod) return 'Equip a fishing rod in your hotbar to fish 🎣'
    return 'Buy a fishing rod at the fishmonger in town (south gate) 🎣'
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
    if (st.ready) return `${actionKey}: harvest ${info.name.toLowerCase()} (+${fmt(harvestPrice(plot.crop, now))} coins${inSeason(plot.crop, now) ? ' · in season' : ''})`
    if (st.fruit === null || info.kind === 'crop') return `${plantName(plot.crop)} is growing… ${Math.floor(st.grow * 100)}%`
    return st.fruit < 0.2 ? `${plantName(plot.crop)} is blossoming 🌸 ${Math.floor(st.fruit * 100)}%` : `${info.name}s are ripening… ${Math.floor(st.fruit * 100)}%`
  }
  return selected && selected !== 'soil'
    ? `${actionKey}: plant ${plantName(selected).toLowerCase()}`
    : 'Empty soil — select seeds on your hotbar to plant'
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
        <SeasonBadge />
      </div>
    </div>
  )
}

/** HUD riêng khi ở dungeon: scroll banner tầng góc trên-phải + thanh máu fantasy dưới-trái */
function DungeonHud() {
  const scene = useFarm((s) => s.scene)
  const floor = useFarm((s) => s.floor)
  const hp = useFarm((s) => s.playerHp)
  const maxHp = useFarm((s) => s.playerMaxHp)
  const monsters = useFarm((s) => s.monsters)
  const oreNodes = useFarm((s) => s.oreNodes)
  if (scene !== 'dungeon') return null
  const alive = monsters.filter((m) => m.state !== 'dying').length
  const hpPct = (hp / maxHp) * 100
  const hpColor = hpPct > 60 ? 'ok' : hpPct > 30 ? 'warn' : 'danger'
  return (
    <>
      {/* Floor banner — kiểu cuộn giấy da */}
      <div className="dungeon-banner">
        <div className="dungeon-banner-scroll">
          <div className="dungeon-banner-title">
            <span className="dungeon-sword">⚔</span>
            <span>FLOOR {floor}</span>
            <span className="dungeon-sword mirror">⚔</span>
          </div>
          <div className="dungeon-banner-sub">of 15</div>
        </div>
        {/* Progress dots */}
        <div className="dungeon-progress">
          {Array.from({ length: 15 }, (_, i) => {
            const n = i + 1
            const state = n < floor ? 'done' : n === floor ? 'active' : 'pending'
            const chest = n % 5 === 0
            return (
              <span key={n} className={`dot ${state} ${chest ? 'chest' : ''}`} title={`Floor ${n}${chest ? ' (chest)' : ''}`} />
            )
          })}
        </div>
        <div className="dungeon-stats">
          <span className="stat-pill red">👻 {alive}</span>
          <span className="stat-pill blue">⛏ {oreNodes.length}</span>
        </div>
      </div>

      {/* HP bar — fantasy với heart + ornate */}
      <div className="hp-wrap">
        <div className="hp-heart">
          <span className={`heart-icon ${hpColor}`}>❤</span>
        </div>
        <div className="hp-bar-wrap">
          <div className="hp-label">
            <span>Health</span>
            <span className="hp-numbers">{Math.ceil(hp)} / {maxHp}</span>
          </div>
          <div className={`hp-bar ${hpColor}`}>
            <div className="hp-fill" style={{ width: `${hpPct}%` }} />
            <div className="hp-shine" />
          </div>
        </div>
      </div>
    </>
  )
}

/** Mùa hiện tại và thời gian còn lại */
function SeasonBadge() {
  const now = useNow(60_000)
  const season = seasonAt(now)
  const info = SEASONS[season.id]
  return (
    <div className="season" title={`In season: ${info.crops.join(', ')}`}>
      {info.icon} {info.name} · {timeLeft(season.endsAt - now)}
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
  const sceneLoading = useFarm((s) => s.sceneLoading)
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
        else if (s.nearShop) interact(s.nearShop)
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
      </div>
      <DungeonHud />
      <QuestTracker />
      {showProfile && <ProfileModal onClose={() => setShowProfile(false)} />}

      {/* Loading overlay khi chuyển scene (vào/ra dungeon) */}
      {sceneLoading && (
        <div className="scene-loading">
          <div className="scene-loading-box">
            <div className="scene-loading-spinner" />
            <div className="scene-loading-title">
              {sceneLoading.to === 'dungeon' ? '🕳️ Entering dungeon…' : '☀️ Returning to farm…'}
            </div>
          </div>
        </div>
      )}

      {!shopOpen && (
        <div className="bottom-ui">
          {fishing ? (
            <FishingUi />
          ) : carryPlot !== null ? (
            <SoilPanel />
          ) : carrying ? (
            <BuildPanel carrying={carrying} />
          ) : nearShop ? (
            <button className="shop-prompt" onClick={() => interact(nearShop)}>
              {SHOP_PROMPT[nearShop]} {IS_MOBILE ? '' : '(E)'}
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

      {shopOpen === 'farmstall' && <FarmStallPanel />}
      {shopOpen === 'fish' && <FishPanel />}
      {shopOpen === 'bike' && <BikePanel />}
      {shopOpen === 'produce' && <ProducePanel />}
      {shopOpen === 'ore-shop' && <OreShopPanel />}
      {shopOpen === 'weapon-shop' && <WeaponShopPanel />}
      {shopOpen === 'pickaxe-shop' && <PickaxeShopPanel />}
      {shopOpen === 'guild-board' && <QuestBoardPanel />}
      {shopOpen === 'guild-desk' && <GuildDeskPanel />}
      {shopOpen === 'bag' && <InventoryPanel />}
      <Toast />
      {!IS_MOBILE && !locked && !shopOpen && <div className="click-to-play">Click the screen to control your character</div>}
    </>
  )
}
