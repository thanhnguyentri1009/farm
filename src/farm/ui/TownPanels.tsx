import { BAIT, FISH, FISH_IDS, ROD_IDS, RODS } from '../data/fish'
import { BIKE_IDS, BIKES } from '../data/bikes'
import { CROPS, plantName, type CropId } from '../data/crops'
import { countOf } from '../state/inventory'
import { IN_SEASON_BONUS, SEASONS, harvestPrice, seasonAt, seasonalSeedPrice, timeLeft } from '../data/seasons'
import { useFarm } from '../state/farmStore'
import { useNow } from '../state/useNow'
import { ItemIcon, ShopFrame } from './ShopFrame'
import { actionKey, fmt, useCount } from './shopUi'

/*
 * Bảng các cửa hàng trong thị trấn: tiệm xe đạp, sạp nông sản theo mùa, tiệm cá.
 */

/** Tiệm xe đạp: mua xe, cầm xe trên tay là đạp đi */
export function BikePanel() {
  const coins = useFarm((s) => s.coins)
  const level = useFarm((s) => s.level)
  const slots = useFarm((s) => s.slots)
  return (
    <ShopFrame title="🚲 Bicycle Shop" foot="Close: Esc / E · Put a bike in your hotbar and select it to ride · Select it again to get off">
      <h3 className="shop-section">
        Bicycles <small>— much faster than running, ride anywhere</small>
      </h3>
      <div className="shop-list">
        {BIKE_IDS.map((id) => {
          const info = BIKES[id]
          const owned = countOf(slots, id) > 0
          const locked = level < info.level
          return (
            <div className={`shop-item${locked && !owned ? ' locked' : ''}`} key={id}>
              <div className="shop-icon">
                <ItemIcon icon={info.icon} name={info.name} />
              </div>
              <div className="shop-info">
                <b>{info.name}</b>
                <small>{info.note}</small>
                <small>{owned ? '✅ In your inventory' : locked ? `🔒 Unlocks at level ${info.level}` : 'Not owned'}</small>
              </div>
              <div className="shop-buy">
                {owned ? (
                  <button disabled>✅ Owned</button>
                ) : locked ? (
                  <button disabled>🔒 Level {info.level}</button>
                ) : (
                  <button disabled={coins < info.price} onClick={() => useFarm.getState().buyBike(id)}>
                    Buy · {fmt(info.price)} coins
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </ShopFrame>
  )
}

function SeasonalSeedRow({ crop }: { crop: CropId }) {
  const coins = useFarm((s) => s.coins)
  const level = useFarm((s) => s.level)
  const owned = useCount(crop)
  const info = CROPS[crop]
  const price = seasonalSeedPrice(crop)
  const locked = level < info.level
  const many = info.kind === 'tree' ? 1 : 5
  return (
    <div className={`shop-item${locked ? ' locked' : ''}`}>
      <div className="shop-icon">{info.icon}</div>
      <div className="shop-info">
        <b>{info.kind === 'crop' ? `${info.name} seeds` : `${plantName(crop)} sapling`}</b>
        <small>
          <s>{fmt(info.seedPrice)}</s> {fmt(price)} coins · harvest sells for {fmt(harvestPrice(crop))} now
        </small>
        <small>{locked ? `🔒 Unlocks at level ${info.level}` : `Owned: ${owned}`}</small>
      </div>
      <div className="shop-buy">
        {locked ? (
          <button disabled>🔒 Level {info.level}</button>
        ) : (
          <>
            <button disabled={coins < price} onClick={() => useFarm.getState().buySeasonal(crop, 1)}>
              Buy 1 · {fmt(price)} coins
            </button>
            {many > 1 && (
              <button disabled={coins < price * many} onClick={() => useFarm.getState().buySeasonal(crop, many)}>
                Buy {many} · {fmt(price * many)} coins
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}

/** Sạp nông sản theo mùa: hạt giống đúng mùa giảm giá, xem trước mùa sau */
export function ProducePanel() {
  const now = useNow(30_000)
  const season = seasonAt(now)
  const cur = SEASONS[season.id]
  const next = SEASONS[season.next]
  const bonus = Math.round((IN_SEASON_BONUS - 1) * 100)
  return (
    <ShopFrame
      title="🧺 Seasonal Produce"
      foot={`Close: Esc / E · Seasons change every day at midnight · In-season harvests sell for +${bonus}%`}
    >
      <h3 className="shop-section">
        {cur.icon} {cur.name} produce <small>— {timeLeft(season.endsAt - now)} left this season · harvests +{bonus}%</small>
      </h3>
      <div className="shop-list">
        {cur.crops.map((id) => (
          <SeasonalSeedRow key={id} crop={id} />
        ))}
      </div>
      <h3 className="shop-section">
        Coming next: {next.icon} {next.name}
      </h3>
      <p className="season-next">
        {next.crops.map((id) => (
          <span key={id}>
            {CROPS[id].icon} {CROPS[id].name}
          </span>
        ))}
      </p>
    </ShopFrame>
  )
}

/** Tiệm cá trong thị trấn: mua cần câu, mồi; bán đủ loại cá */
export function FishPanel() {
  const coins = useFarm((s) => s.coins)
  const level = useFarm((s) => s.level)
  const slots = useFarm((s) => s.slots)
  const bait = countOf(slots, 'bait')
  const fish = Object.fromEntries(FISH_IDS.map((id) => [id, countOf(slots, id)])) as Record<(typeof FISH_IDS)[number], number>
  const total = FISH_IDS.reduce((n, id) => n + fish[id] * FISH[id].price, 0)
  return (
    <ShopFrame title="🎣 Fishmonger" foot={`Close: Esc / E · Fish at the river behind your house: face the water and ${actionKey.toLowerCase()} to cast`}>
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
                <ItemIcon icon={info.icon} name={info.name} />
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
    </ShopFrame>
  )
}
