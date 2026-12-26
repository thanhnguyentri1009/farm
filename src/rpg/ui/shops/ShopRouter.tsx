import { cityOf } from '../../data/cities'
import { SERVICES, type ServiceId } from '../../data/town'
import { CAMP_STOCK, POTION_QUICK, shopStock } from '../../data/shops'
import { useRpg } from '../../systems/rpgStore'
import { ShopFrame, type Tab } from './ShopFrame'
import { BuyTab, SellTab } from './TradeTab'
import { CraftTab, SmeltTab, UpgradeTab } from './CraftTabs'
import { MaterialTable, OrdersTab, PotionBelt, RespecTab, SocketTab, SuggestedPack } from './ServiceTabs'
import { CoachMap, ConsignBrowse, ConsignMine, ConsignPost, GoldVaultTab, MealTab, RestTab, StorageTab } from './PlaceTabs'
import { GuildWindow } from './GuildWindow'

/** Các tab của từng dịch vụ (đặc tả mục 8) */
function tabsFor(id: ServiceId, stock: (s: ServiceId) => string[]): Tab[] {
  const buyT = (extra: Partial<Parameters<typeof BuyTab>[0]> = {}) => ({ id: 'buy', label: 'Buy', render: () => <BuyTab stock={stock(id)} {...extra} /> })
  const sellT = (extra: Partial<Parameters<typeof SellTab>[0]> = {}) => ({ id: 'sell', label: 'Sell', render: () => <SellTab {...extra} /> })
  switch (id) {
    case 'weapons':
      return [buyT(), sellT()]
    case 'smith':
      return [sellT(), { id: 'smelt', label: 'Smelt', render: () => <SmeltTab /> }, { id: 'craft', label: 'Craft', render: () => <CraftTab station="smith" /> }, { id: 'upgrade', label: 'Upgrade', render: () => <UpgradeTab /> }]
    case 'armor':
      return [buyT({ armorDoll: true }), sellT(), { id: 'craft', label: 'Craft', render: () => <CraftTab station="armor" /> }, { id: 'upgrade', label: 'Upgrade', render: () => <UpgradeTab armorOnly /> }]
    case 'potion':
      return [
        { id: 'buy', label: 'Buy', render: () => (<><PotionBelt /><BuyTab stock={stock(id)} quick={POTION_QUICK} /></>) },
        sellT(),
        { id: 'brew', label: 'Brew', render: () => <CraftTab station="potion" /> },
      ]
    case 'general':
      return [{ id: 'buy', label: 'Buy', render: () => (<><SuggestedPack /><BuyTab stock={stock(id)} /></>) }, sellT({ junkButton: true })]
    case 'magic':
      return [buyT(), { id: 'socket', label: 'Socket gems', render: () => <SocketTab /> }, { id: 'respec', label: 'Reset points', render: () => <RespecTab /> }]
    case 'buyer':
      return [
        { id: 'sell', label: 'Sell materials', render: () => <MaterialTable /> },
        { id: 'buy', label: 'Buy materials', render: () => <BuyTab stock={stock(id)} trader /> },
        { id: 'orders', label: 'Orders', render: () => <OrdersTab /> },
      ]
    case 'consign':
      return [{ id: 'browse', label: 'Browse', render: () => <ConsignBrowse /> }, { id: 'post', label: 'Post', render: () => <ConsignPost /> }, { id: 'mine', label: 'My listings', render: () => <ConsignMine /> }]
    case 'storage':
      return [{ id: 'items', label: 'Items', render: () => <StorageTab /> }, { id: 'gold', label: 'Gold', render: () => <GoldVaultTab /> }]
    case 'inn':
      return [{ id: 'rest', label: 'Rest', render: () => <RestTab /> }, { id: 'meal', label: 'Meals', render: () => <MealTab /> }]
    case 'coach':
      return [{ id: 'map', label: 'Routes', render: () => <CoachMap /> }]
  }
}

/** Cửa sổ của dịch vụ đang mở (nếu có) */
export function ShopRouter() {
  const shop = useRpg((s) => s.shop)
  const city = useRpg((s) => s.game.city)
  if (!shop) return null
  if (shop === 'guild') return <GuildWindow />
  if (shop === 'camp') return <ShopFrame key="camp" icon="🏕️" name="Camp merchant" color="#7a5a2a" keeper="Tobin, Peddler" line="Out here it costs a little more. Worth it, though." tabs={[{ id: 'buy', label: 'Buy', render: () => <BuyTab stock={CAMP_STOCK} trader="camp" quick={POTION_QUICK} /> }, { id: 'sell', label: 'Sell', render: () => <SellTab /> }]} />
  const svc = SERVICES[shop]
  const c = cityOf(city)
  return <ShopFrame key={shop} icon={svc.icon} name={`${svc.name} · ${c.name}`} color={svc.color} keeper={svc.keeper} line={svc.greeting[1]} tabs={tabsFor(shop, (s) => shopStock(s, c))} />
}
