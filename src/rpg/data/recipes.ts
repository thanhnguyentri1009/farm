import { PICKS, TIER, TIERS, equipId, itemDef, zoneMats, type ArmorKind, type Tier, type WeaponKind } from './items'

/*
 * Công thức chế tạo (đặc tả mục 9): vũ khí / áo 5 thỏi, mũ / giày 3 thỏi, mỗi món thêm 1 nguyên liệu quái cùng khu;
 * cúp 3 thỏi; pha chế thuốc tối đa 3 nguyên liệu, luôn thành công.
 */

export type Recipe = { id: string; output: string; qty: number; inputs: { id: string; qty: number }[]; fee: number; station: 'smith' | 'armor' | 'potion' }

/** Nguyên liệu quái dùng cho từng bậc */
export const TIER_MAT: Record<Exclude<Tier, 'wood'>, string> = {
  copper: zoneMats(1)[0].id,
  iron: zoneMats(2)[0].id,
  silver: zoneMats(3)[1].id,
  starsteel: zoneMats(5)[1].id,
}

export const RECIPES: Recipe[] = []
for (const tier of TIERS) {
  if (tier === 'wood') continue
  const t = TIER[tier]
  const ingot = `ingot-${tier}`
  for (const w of ['sword', 'bow', 'staff'] as WeaponKind[])
    RECIPES.push({ id: `craft-${tier}-${w}`, output: equipId(tier, w), qty: 1, inputs: [{ id: ingot, qty: 5 }, { id: TIER_MAT[tier], qty: 1 }], fee: t.fee, station: 'smith' })
  for (const a of ['body', 'head', 'feet'] as ArmorKind[])
    RECIPES.push({ id: `craft-${tier}-${a}`, output: equipId(tier, a), qty: 1, inputs: [{ id: ingot, qty: a === 'body' ? 5 : 3 }, { id: TIER_MAT[tier], qty: 1 }], fee: a === 'body' ? t.fee : t.fee / 2, station: 'armor' })
}
for (const p of PICKS) {
  if (p.pick === 0) continue
  const tier = TIERS[p.pick]
  RECIPES.push({ id: `craft-${p.id}`, output: p.id, qty: 1, inputs: [{ id: `ingot-${tier}`, qty: 3 }], fee: 10 * p.pick, station: 'smith' })
}
RECIPES.push(
  { id: 'brew-hp-s', output: 'pot-hp-s', qty: 2, inputs: [{ id: 'herb-moonleaf', qty: 2 }], fee: 4, station: 'potion' },
  { id: 'brew-mp-s', output: 'pot-mp-s', qty: 2, inputs: [{ id: 'herb-moonleaf', qty: 1 }, { id: 'herb-sunroot', qty: 1 }], fee: 4, station: 'potion' },
  { id: 'brew-antidote', output: 'antidote', qty: 2, inputs: [{ id: 'herb-moonleaf', qty: 1 }, { id: 'mat-slime-gel', qty: 1 }], fee: 4, station: 'potion' },
  { id: 'brew-hp-m', output: 'pot-hp-m', qty: 2, inputs: [{ id: 'herb-sunroot', qty: 2 }, { id: 'herb-moonleaf', qty: 2 }], fee: 12, station: 'potion' },
  { id: 'brew-mp-m', output: 'pot-mp-m', qty: 2, inputs: [{ id: 'herb-sunroot', qty: 1 }, { id: 'herb-frostcap', qty: 2 }], fee: 12, station: 'potion' },
  { id: 'brew-hp-l', output: 'pot-hp-l', qty: 2, inputs: [{ id: 'herb-frostcap', qty: 2 }, { id: 'herb-sunroot', qty: 2 }, { id: 'mat-ectoplasm', qty: 1 }], fee: 40, station: 'potion' },
)
export const recipeOf = (id: string) => RECIPES.find((r) => r.id === id)
export const recipeName = (r: Recipe) => itemDef(r.output).name

/** Tỉ lệ cường hoá thành công từ +1 tới +10 (%) */
export const UPGRADE_CHANCE = [100, 100, 100, 90, 80, 70, 60, 50, 40, 30]
export const UPGRADE_FEE_RATE = 0.1
export const RESPEC_PER_LEVEL = 50
