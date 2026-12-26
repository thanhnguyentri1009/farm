import { DUNGEONS } from './dungeons'
import { GEM_COLORS, gemId } from './dungeons/build'
import { RELICS } from './dungeons/relics'

/*
 * Bảng vật phẩm (đặc tả mục 9). Dữ liệu thuần: giá trị, chồng, bậc, chỉ số gốc. Logic đọc từ đây, không viết số thẳng vào code.
 */

export type Rarity = 'common' | 'good' | 'rare' | 'epic' | 'legendary'
export const RARITIES: Rarity[] = ['common', 'good', 'rare', 'epic', 'legendary']
export const RARITY: Record<Rarity, { name: string; mark: string; color: string; mult: number; affixes: number; drop: number; craft: number }> = {
  common: { name: 'Common', mark: '○', color: '#9a9a9a', mult: 1, affixes: 0, drop: 65, craft: 80 },
  good: { name: 'Good', mark: '◇', color: '#3f9b4f', mult: 1.15, affixes: 1, drop: 22, craft: 17 },
  rare: { name: 'Rare', mark: '◆', color: '#3b73c9', mult: 1.35, affixes: 2, drop: 9, craft: 3 },
  epic: { name: 'Epic', mark: '★', color: '#8a4fc9', mult: 1.6, affixes: 3, drop: 3.5, craft: 0 },
  legendary: { name: 'Legendary', mark: '✦', color: '#d08a1e', mult: 2, affixes: 4, drop: 0.5, craft: 0 },
}

export type Tier = 'wood' | 'copper' | 'iron' | 'silver' | 'starsteel'
export const TIERS: Tier[] = ['wood', 'copper', 'iron', 'silver', 'starsteel']
/** Bậc trang bị: cấp cần, ATK vũ khí, DEF cả bộ, giá trị vũ khí / áo, phí chế */
export const TIER: Record<Tier, { name: string; armorName: string; level: number; atk: number; def: number; value: number; fee: number; color: string }> = {
  wood: { name: 'Wooden', armorName: 'Cloth', level: 1, atk: 4, def: 2, value: 30, fee: 0, color: '#a0784a' },
  copper: { name: 'Copper', armorName: 'Copper', level: 3, atk: 9, def: 10, value: 180, fee: 30, color: '#c07a45' },
  iron: { name: 'Iron', armorName: 'Iron', level: 8, atk: 18, def: 25, value: 650, fee: 100, color: '#8d9399' },
  silver: { name: 'Silver', armorName: 'Silver', level: 15, atk: 38, def: 55, value: 1600, fee: 300, color: '#c9d2db' },
  starsteel: { name: 'Starsteel', armorName: 'Starsteel', level: 22, atk: 65, def: 85, value: 4500, fee: 900, color: '#6fb6ff' },
}

export type WeaponKind = 'sword' | 'bow' | 'staff' | 'dagger' | 'mace' | 'tome' | 'holy'
export type ArmorKind = 'body' | 'head' | 'feet'
export type EquipSlot = 'weapon' | ArmorKind | 'ring' | 'relic'
export const ARMOR_SHARE: Record<ArmorKind, number> = { body: 0.5, head: 0.25, feet: 0.25 }

export type ItemKind = 'material' | 'consumable' | 'tool' | 'equipment' | 'gem' | 'quest' | 'misc'
export type StatKey = 'atk' | 'matk' | 'def' | 'hp' | 'mp' | 'crit' | 'aspd'

export type ItemDef = {
  id: string
  name: string
  kind: ItemKind
  icon: string
  value: number
  stack: number // 1 = không chồng
  desc: string
  tier?: Tier
  slot?: EquipSlot
  weapon?: WeaponKind
  level?: number
  stats?: Partial<Record<StatKey, number>>
  /** đồ tạp: "Chọn tất cả đồ tạp" ở tạp hoá */
  junk?: boolean
  /** không bán ở cửa hàng NPC (vd. thép sao) */
  noShop?: boolean
  heal?: { hp?: number; mp?: number }
  pick?: number // cúp: bậc khoáng đào được (0 = đồng)
  gem?: Partial<Record<StatKey, number>>
  zone?: number // nguyên liệu quái: khu vực
  /** không bán, không ký gửi được (bảo vật) */
  bound?: boolean
  /** vẽ bằng SVG thay cho emoji (ItemIcon); `icon` vẫn dùng cho chữ thường (nhãn bay, canvas) */
  art?: PotionArt
}

export type PotionArt = { color: 'red' | 'blue'; size: 's' | 'm' | 'l' }

const defs: ItemDef[] = []
const add = (d: Omit<ItemDef, 'stack'> & { stack?: number }) => defs.push({ stack: 99, ...d })

// ─── Khoáng, thỏi ───
export type OreId = 'copper' | 'coal' | 'iron' | 'silver' | 'starsteel'
export const ORES: Record<OreId, { name: string; value: number; pick: number; color: string }> = {
  copper: { name: 'Copper', value: 6, pick: 0, color: '#c07a45' },
  coal: { name: 'Coal', value: 8, pick: 1, color: '#2d2d2d' },
  iron: { name: 'Iron', value: 18, pick: 1, color: '#8d9399' },
  silver: { name: 'Silver', value: 45, pick: 2, color: '#d5dde4' },
  starsteel: { name: 'Starsteel', value: 110, pick: 3, color: '#6fb6ff' },
}
for (const [id, o] of Object.entries(ORES) as [OreId, (typeof ORES)[OreId]][]) {
  add({ id: `ore-${id}`, name: `${o.name} ${id === 'coal' ? 'Lump' : 'Ore'}`, kind: 'material', icon: id === 'coal' ? '⚫' : '🪨', value: o.value, desc: `Raw ${o.name.toLowerCase()} from the mines.` })
  if (id !== 'coal') add({ id: `ingot-${id}`, name: `${o.name} Ingot`, kind: 'material', icon: '🧱', value: o.value * 3 + (id === 'copper' ? 0 : 8), desc: `A bar of smelted ${o.name.toLowerCase()}.` })
}
/** Luyện kim: 3 quặng → 1 thỏi; từ sắt trở lên thêm 1 than */
export const SMELT_ORE = 3
export const needsCoal = (ore: OreId) => ore === 'iron' || ore === 'silver' || ore === 'starsteel'

// ─── Thảo dược, nguyên liệu quái ───
add({ id: 'herb-moonleaf', name: 'Moonleaf', kind: 'material', icon: '🌿', value: 5, desc: 'A pale herb that glows faintly at dusk.' })
add({ id: 'herb-sunroot', name: 'Sunroot', kind: 'material', icon: '🥕', value: 9, desc: 'A warm, spicy root used in tonics.' })
add({ id: 'herb-frostcap', name: 'Frostcap', kind: 'material', icon: '🍄', value: 14, desc: 'A chilly mushroom that keeps the mind sharp.' })
export const MONSTER_MATS: { id: string; name: string; icon: string; value: number; zone: number; boss?: boolean }[] = [
  { id: 'mat-slime-gel', name: 'Slime Gel', icon: '🟢', value: 8, zone: 1 },
  { id: 'mat-rabbit-horn', name: 'Rabbit Horn', icon: '🦄', value: 12, zone: 1 },
  { id: 'mat-wolf-pelt', name: 'Wolf Pelt', icon: '🐺', value: 20, zone: 1 },
  { id: 'mat-slime-crown', name: 'Slime Crown', icon: '👑', value: 200, zone: 1, boss: true },
  { id: 'mat-goblin-ear', name: 'Goblin Ear', icon: '👂', value: 22, zone: 2 },
  { id: 'mat-spider-silk', name: 'Hornet Stinger', icon: '🐝', value: 30, zone: 2 },
  { id: 'mat-war-badge', name: 'Goblin War Badge', icon: '🎖️', value: 45, zone: 2 },
  { id: 'mat-chief-totem', name: 'Chief’s Broken Axe', icon: '🪓', value: 600, zone: 2, boss: true },
  { id: 'mat-bat-wing', name: 'Bat Wing', icon: '🦇', value: 40, zone: 3 },
  { id: 'mat-bone-shard', name: 'Bone Shard', icon: '🦴', value: 55, zone: 3 },
  { id: 'mat-stone-heart', name: 'Stone Heart', icon: '🪨', value: 70, zone: 3 },
  { id: 'mat-golem-core', name: 'Golem Core', icon: '💠', value: 1100, zone: 3, boss: true },
  { id: 'mat-frog-venom', name: 'Frog Venom', icon: '🐸', value: 65, zone: 4 },
  { id: 'mat-ectoplasm', name: 'Ectoplasm', icon: '👻', value: 80, zone: 4 },
  { id: 'mat-hollow-plate', name: 'Hollow Plate', icon: '🛡️', value: 95, zone: 4 },
  { id: 'mat-witch-eye', name: 'Witch Eye', icon: '🧿', value: 1800, zone: 4, boss: true },
  { id: 'mat-salamander-scale', name: 'Salamander Scale', icon: '🦎', value: 100, zone: 5 },
  { id: 'mat-demon-horn', name: 'Demon Horn', icon: '😈', value: 120, zone: 5 },
  { id: 'mat-magma-heart', name: 'Magma Heart', icon: '🔥', value: 140, zone: 5 },
  { id: 'mat-abyss-scale', name: 'Abyss Dragon Scale', icon: '🐉', value: 5000, zone: 5, boss: true },
]
for (const m of MONSTER_MATS) add({ id: m.id, name: m.name, kind: 'material', icon: m.icon, value: m.value, zone: m.zone, desc: m.boss ? 'A trophy taken from a dungeon lord.' : 'Dropped by monsters. Used in crafting.' })

// ─── Thuốc, đồ dùng ───
export const POTION_SIZES = [
  { size: 's', name: 'Small', hp: 50, mp: 30, value: 20 },
  { size: 'm', name: 'Medium', hp: 150, mp: 80, value: 70 },
  { size: 'l', name: 'Large', hp: 300, mp: 160, value: 200 },
] as const
for (const p of POTION_SIZES) {
  add({ id: `pot-hp-${p.size}`, name: `${p.name} Health Potion`, kind: 'consumable', icon: '🧪', art: { color: 'red', size: p.size }, value: p.value, heal: { hp: p.hp }, desc: `Restores ${p.hp} HP.` })
  add({ id: `pot-mp-${p.size}`, name: `${p.name} Mana Potion`, kind: 'consumable', icon: '🧪', art: { color: 'blue', size: p.size }, value: p.value, heal: { mp: p.mp }, desc: `Restores ${p.mp} MP.` })
}
add({ id: 'antidote', name: 'Antidote', kind: 'consumable', icon: '💚', value: 30, desc: 'Cures poison.' })
add({ id: 'scroll-return', name: 'Return Scroll', kind: 'consumable', icon: '📜', value: 60, desc: 'Returns you to the city inn. Not usable during a boss fight.' })
add({ id: 'torch', name: 'Torch', kind: 'consumable', icon: '🔦', value: 10, desc: 'Lights up dark mine tunnels.' })
add({ id: 'food-bread', name: 'Travel Bread', kind: 'consumable', icon: '🍞', value: 12, heal: { hp: 40 }, desc: 'Restores 40 HP.' })
add({ id: 'food-jerky', name: 'Smoked Jerky', kind: 'consumable', icon: '🥓', value: 25, heal: { hp: 90 }, desc: 'Restores 90 HP.' })
add({ id: 'scroll-fire', name: 'Fire Scroll', kind: 'consumable', icon: '🔥', value: 120, desc: 'Unleashes a burst of flame around you.' })
add({ id: 'bag-expand', name: 'Bag Expansion', kind: 'misc', icon: '🎒', value: 800, stack: 1, desc: 'Adds 10 slots to your bag (up to 60).' })

// ─── Cúp ───
export const PICKS = [
  { id: 'pick-wood', name: 'Wooden Pickaxe', pick: 0, value: 20 },
  { id: 'pick-copper', name: 'Copper Pickaxe', pick: 1, value: 80 },
  { id: 'pick-iron', name: 'Iron Pickaxe', pick: 2, value: 350 },
  { id: 'pick-silver', name: 'Silver Pickaxe', pick: 3, value: 1000 },
] as const
for (const p of PICKS) add({ id: p.id, name: p.name, kind: 'tool', icon: '⛏️', value: p.value, stack: 1, pick: p.pick, desc: `Mines ${['copper', 'coal, iron and copper', 'silver and below', 'any ore'][p.pick]}.` })

// ─── Ngọc ───
export const GEMS = [
  { id: 'gem-ruby', name: 'Ruby', icon: '🔴', gem: { atk: 4 } },
  { id: 'gem-sapphire', name: 'Sapphire', icon: '🔵', gem: { matk: 4 } },
  { id: 'gem-emerald', name: 'Emerald', icon: '🟢', gem: { hp: 30 } },
  { id: 'gem-topaz', name: 'Topaz', icon: '🟡', gem: { crit: 2 } },
  { id: 'gem-onyx', name: 'Onyx', icon: '⚫', gem: { def: 3 } },
] as const
for (const g of GEMS) add({ id: g.id, name: g.name, kind: 'gem', icon: g.icon, value: 250, gem: g.gem, desc: 'Can be socketed into gear at the Arcane Shop.' })

/** Ngọc hầm ngục có 3 cỡ (dungeons.md 7.5); Garnet tăng cả ATK và MATK nên class nào cũng dùng được */
const SIZED_GEMS: Record<(typeof GEM_COLORS)[number], { name: string; icon: string; stat: (n: 0 | 1 | 2) => Partial<Record<StatKey, number>> }> = {
  garnet: { name: 'Garnet', icon: '🔴', stat: (n) => ({ atk: [3, 8, 16][n], matk: [3, 8, 16][n] }) },
  jade: { name: 'Jade', icon: '🟢', stat: (n) => ({ hp: [20, 60, 120][n] }) },
  citrine: { name: 'Citrine', icon: '🟡', stat: (n) => ({ def: [3, 8, 16][n] }) },
  aquamarine: { name: 'Aquamarine', icon: '🔵', stat: (n) => ({ mp: [15, 40, 80][n] }) },
  amethyst: { name: 'Amethyst', icon: '🟣', stat: (n) => ({ crit: n + 1 }) },
}
for (const c of GEM_COLORS)
  (['s', 'm', 'l'] as const).forEach((size, n) => {
    const g = SIZED_GEMS[c]
    add({ id: gemId(c, size), name: `${['Small', 'Medium', 'Large'][n]} ${g.name}`, kind: 'gem', icon: g.icon, value: [120, 320, 750][n], gem: g.stat(n as 0 | 1 | 2), noShop: true, desc: 'A dungeon gem. Can be socketed into gear at the Arcane Shop.' })
  })
add({ id: 'lucky-stone', name: 'Lucky Stone', kind: 'misc', icon: '🍀', value: 400, noShop: true, desc: 'Adds 10 percentage points to one upgrade attempt. Used up either way.' })

// ─── Hầm ngục: nguyên liệu của 50 quái + chiến lợi phẩm trùm (món trùng khái niệm dùng lại id đã có), bảo vật ───
const known = new Set(defs.map((d) => d.id))
for (const d of DUNGEONS)
  for (const m of [...d.roster.map((x) => x.mat), ...(d.finalBoss.mat ? [d.finalBoss.mat] : [])]) {
    if (known.has(m.id)) continue
    known.add(m.id)
    add({ id: m.id, name: m.name, kind: 'material', icon: m.icon, value: m.value, desc: m === d.finalBoss.mat ? 'A trophy taken from a dungeon lord.' : `Dropped by monsters in the ${d.name}.` })
  }
for (const r of RELICS) add({ id: r.id, name: r.name, kind: 'equipment', icon: r.icon, value: 0, stack: 1, slot: 'relic', level: 1, stats: {}, noShop: true, bound: true, desc: r.desc })

// ─── Trang bị ───
/** Bảng loại vũ khí: tên, biểu tượng, chỉ số tấn công dùng (ATK / MATK), hệ số chỉ số theo bậc, mô tả */
export const WEAPON_KINDS: WeaponKind[] = ['sword', 'bow', 'staff', 'dagger', 'mace', 'tome', 'holy']
export const WEAPONS: Record<WeaponKind, { name: string; icon: string; stat: 'atk' | 'matk'; mult: number; desc: string }> = {
  sword: { name: 'Sword', icon: '🗡️', stat: 'atk', mult: 1, desc: 'Three-hit combo. Can block.' },
  bow: { name: 'Bow', icon: '🏹', stat: 'atk', mult: 1, desc: 'Shoots arrows from afar.' },
  staff: { name: 'Staff', icon: '🪄', stat: 'matk', mult: 1, desc: 'Casts magic orbs using MATK.' },
  dagger: { name: 'Twin Daggers', icon: '🔪', stat: 'atk', mult: 1, desc: 'A pair of daggers. Fast four-hit combo.' },
  mace: { name: 'Mace', icon: '🔨', stat: 'atk', mult: 0.9, desc: 'Comes with a tower shield. Slow, heavy blows.' },
  tome: { name: 'Spellbook', icon: '📕', stat: 'matk', mult: 1, desc: 'Fires soul orbs using MATK.' },
  holy: { name: 'Holy Staff', icon: '✨', stat: 'matk', mult: 1, desc: 'Casts rays of light using MATK.' },
}
/** Tên vũ khí theo bậc: sách bậc gỗ là "Apprentice Spellbook", bậc khác theo kim loại bìa */
const weaponName = (tier: Tier, w: WeaponKind) => (w === 'tome' ? (tier === 'wood' ? 'Apprentice Spellbook' : `${TIER[tier].name}-Bound Spellbook`) : `${TIER[tier].name} ${WEAPONS[w].name}`)
const ARMOR_NAME: Record<ArmorKind, string> = { body: 'Armor', head: 'Helm', feet: 'Boots' }
const ARMOR_ICON: Record<ArmorKind, string> = { body: '🥋', head: '⛑️', feet: '🥾' }
export const equipId = (tier: Tier, kind: WeaponKind | ArmorKind) => `eq-${tier}-${kind}`
for (const tier of TIERS) {
  const t = TIER[tier]
  for (const w of WEAPON_KINDS) {
    const wk = WEAPONS[w]
    const power = Math.round(t.atk * wk.mult)
    add({
      id: equipId(tier, w), name: weaponName(tier, w), kind: 'equipment', icon: wk.icon, value: t.value, stack: 1, tier, slot: 'weapon', weapon: w,
      level: t.level, stats: wk.stat === 'matk' ? { matk: power } : { atk: power }, noShop: tier === 'starsteel', desc: wk.desc,
    })
  }
  for (const a of ['body', 'head', 'feet'] as ArmorKind[]) {
    add({
      id: equipId(tier, a), name: `${t.armorName} ${ARMOR_NAME[a]}`, kind: 'equipment', icon: ARMOR_ICON[a], value: a === 'body' ? t.value : t.value / 2, stack: 1, tier, slot: a,
      level: t.level, stats: { def: Math.round(t.def * ARMOR_SHARE[a] * 10) / 10 }, noShop: tier === 'starsteel', desc: 'Protective gear.',
    })
  }
  if (tier !== 'wood') add({ id: `ring-${tier}`, name: `${t.name} Ring`, kind: 'equipment', icon: '💍', value: t.value * 0.6, stack: 1, tier, slot: 'ring', level: t.level, stats: {}, noShop: true, desc: 'Found only in dungeons. Carries a hidden blessing.' })
}

// ─── Vật phẩm nhiệm vụ (không bán được) ───
for (const [id, name, icon] of [
  ['quest-potion-parcel', 'Potion Parcel', '📦'],
  ['quest-lost-pack', 'Lost Merchant Pack', '🎒'],
  ['quest-scout-badge', 'Scout Badge', '🎖️'],
  ['quest-old-diary', 'Old Diary', '📔'],
  ['quest-holy-water', 'Holy Water', '💧'],
] as const)
  add({ id, name, kind: 'quest', icon, value: 0, stack: 10, desc: 'A quest item. It cannot be sold.' })

export const ITEMS: Record<string, ItemDef> = Object.fromEntries(defs.map((d) => [d.id, d]))
export const itemDef = (id: string): ItemDef => {
  const d = ITEMS[id]
  if (!d) throw new Error(`Unknown item ${id}`)
  return d
}
export const isStackable = (id: string) => itemDef(id).stack > 1
export const tierIndex = (t: Tier) => TIERS.indexOf(t)
export const ingotOf = (t: Tier) => (t === 'wood' ? null : `ingot-${t}`)
export const zoneMats = (zone: number) => MONSTER_MATS.filter((m) => m.zone === zone && !m.boss)
