import type { City } from './cities'
import { GEMS, PICKS, WEAPON_KINDS, equipId, zoneMats, itemDef, type ArmorKind, type WeaponKind } from './items'
import type { ServiceId } from './town'

/*
 * Hàng bán của từng cửa hàng theo thành phố (bậc trang bị của chợ). Giá = giá trị vật phẩm (quy tắc giá mục 9).
 */

const weapons = (c: City, kinds: WeaponKind[]) => c.tiers.flatMap((t) => kinds.map((k) => equipId(t, k))).filter((id) => !itemDef(id).noShop)
const armors = (c: City) => c.tiers.flatMap((t) => (['body', 'head', 'feet'] as ArmorKind[]).map((k) => equipId(t, k))).filter((id) => !itemDef(id).noShop)

export function shopStock(service: ServiceId, c: City): string[] {
  const i = c.index
  switch (service) {
    case 'weapons':
      // tiệm vũ khí bán đủ vũ khí của mọi class
      return weapons(c, WEAPON_KINDS)
    case 'smith':
      return []
    case 'armor':
      return armors(c)
    case 'potion': {
      const sizes = i <= 1 ? ['s'] : i <= 3 ? ['s', 'm'] : ['m', 'l']
      return [...sizes.flatMap((s) => [`pot-hp-${s}`, `pot-mp-${s}`]), 'antidote']
    }
    case 'general':
      return [...PICKS.filter((p) => p.pick >= 1 && p.pick <= Math.min(3, i)).map((p) => p.id), 'torch', 'scroll-return', 'food-bread', 'food-jerky', 'bag-expand']
    case 'magic':
      return [...GEMS.map((g) => g.id), 'scroll-fire']
    case 'buyer':
      return [...c.ores.map((o) => `ore-${o}`), 'herb-moonleaf', 'herb-sunroot', ...(i >= 3 ? ['herb-frostcap'] : []), ...zoneMats(i).map((m) => m.id)]
    default:
      return []
  }
}

/** Hàng của người bán ở trại rừng (đắt hơn 10%) */
export const CAMP_STOCK = ['pot-hp-s', 'pot-mp-s', 'antidote', 'scroll-return', 'food-bread', 'food-jerky', 'pick-wood']

/** Nút mua nhanh ở tiệm thuốc */
export const POTION_QUICK = [1, 5, 10]
