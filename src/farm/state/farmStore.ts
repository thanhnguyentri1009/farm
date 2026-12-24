import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { cloudStorage } from '../../shared/account/cloudSave'
import { GRID, PLOT_COLS, PLOT_ROWS, TILE_SIZE } from '../../shared/engine/config'
import { CROPS, CROP_IDS, SOIL_PRICE, START_COINS, cropStatus, isPerennial, plantName, type CropId } from '../data/crops'
import { XP, addXp } from '../data/level'
import { ANIMALS, GOODS, MAX_ANIMALS, sellBackPrice, type Animal, type AnimalKind, type GoodId } from '../data/animals'
import { BAIT, FISH, FISH_IDS, RODS, type FishId, type RodId } from '../data/fish'
import { BIKES, type BikeId } from '../data/bikes'
import { harvestPrice, inSeason, seasonalSeedPrice } from '../data/seasons'
import type { TownShopKind } from '../world/town'
import { MAX_FLOOR, MONSTER_STATS, chestLoot, createMonstersForFloor, type Monster } from './dungeonGame'
import { ORE_DROP, createOreNodes, type OreNode } from './dungeonMining'
import { ORES, type OreId } from '../data/ores'
import { addMotion, addNodePos, clearMotions, clearNodePositions, removeMotion, removeNodePos } from './monsterMotion'
import {
  BAG_MAX,
  BAG_ROW,
  BAG_START,
  HOTBAR,
  addItem,
  countOf,
  emptySlots,
  isBikeItem,
  isPlantable,
  itemInfo,
  moveSlot,
  quickMove,
  removeItem,
  sortBag,
  unlockPrice,
  type ItemKey,
  type Slots,
} from './inventory'

/** Các cửa hàng + điểm tương tác: gian hàng nông trại, hang đá vào hầm ngục, cửa hàng thị trấn */
export type ShopKind =
  | 'farmstall'
  | 'cave'
  | 'dungeon-exit'
  | 'dungeon-stairs'
  | 'dungeon-chest'
  | 'ore-shop'
  | 'weapon-shop'
  | 'pickaxe-shop'
  | 'guild-board'
  | 'guild-desk'
  | 'guild-door'
  | 'guild-ladder'
  | TownShopKind

/** Scene đang hoạt động: nông trại ngoài trời hay hầm ngục trong lòng đất */
export type SceneKind = 'farm' | 'dungeon'
/** Tín hiệu dời vị trí nhân vật (Player đọc rồi xoá); khớp với đổi scene */
export type Teleport = { x: number; z: number; facing?: number; /** cao độ chân (nhà nhiều tầng); bỏ trống = theo mặt đất */ y?: number }

/** Số ô tối đa trên gian hàng và số lượng tối đa mỗi ô */
export const MAX_STALL_SLOTS = 6
export const STALL_MAX_QTY = 10
/** Bảng đang mở: một cửa hàng hoặc túi đồ ('bag'); đang mở thì nhân vật đứng yên */
export type PanelKind = ShopKind | 'bag'

/** Đồ mua ở quầy hạt giống: đất trồng hoặc hạt giống của từng loại cây */
export type ItemId = 'soil' | CropId
/** Một mặt hàng đang bày bán ở gian hàng nông trại */
export type StallListing = { item: ItemKey; qty: number; price: number }
/** Một ô đất đã đặt trên ruộng (null = chưa có đất) */
export type Plot = { crop: CropId | null; plantedAt: number; harvestedAt?: number }

type FarmStore = {
  coins: number
  level: number
  xp: number // XP đã có trong cấp hiện tại
  plots: (Plot | null)[]
  slots: Slots // 6 ô trên tay + túi đồ (xem items.ts)
  bagSize: number // số ô túi đã mở khoá
  hand: number | null // ô trên tay đang chọn (0..5)
  aimTile: number | null // ô ruộng ngay trước mặt nhân vật
  nearShop: ShopKind | null
  shopOpen: PanelKind | null
  animals: Animal[]
  nextAnimalId: number
  aimAnimal: number | null // con vật ngay trước mặt nhân vật
  carryPlot: number | null // ô đất đang nhấc lên để dời đi (chỗ cũ)
  toast: { text: string; id: number } | null
  stallListings: StallListing[]
  scene: SceneKind
  /** Khi khác null, Player sẽ dời đến vị trí này ngay frame tới rồi xoá */
  pendingTeleport: Teleport | null
  /** Hiển thị loading overlay trong lúc chuyển scene (chờ model/texture load) */
  sceneLoading: { to: SceneKind } | null

  // ─── Hầm ngục ────────────────────────────────────────────────────────────
  /** Tầng hiện tại (1..MAX_FLOOR) khi ở dungeon */
  floor: number
  /** Danh sách quái của tầng hiện tại */
  monsters: Monster[]
  /** ID tiếp theo cấp cho quái mới spawn */
  nextMonsterId: number
  /** Máu player (dùng chung farm/dungeon; chết ở dungeon về farm + mất 10% coin) */
  playerHp: number
  playerMaxHp: number
  /** Các tầng đã nhận chest (tránh nhận trùng) */
  claimedChestFloors: number[]
  /** Cục đá/quặng còn lại ở tầng hiện tại */
  oreNodes: OreNode[]
  nextOreNodeId: number

  buy: (item: ItemId, qty: number) => void
  /** Mua hạt giống đúng mùa (giảm giá) ở sạp nông sản */
  buySeasonal: (crop: CropId, qty: number) => void
  buyBike: (bike: BikeId) => void
  /** Chọn ô trên tay (null = tay không) */
  select: (hand: number | null) => void
  setAim: (index: number | null) => void
  setNearShop: (near: ShopKind | null) => void
  setShopOpen: (open: PanelKind | null) => void
  setAimAnimal: (id: number | null) => void
  buyAnimal: (kind: AnimalKind, pen: string) => void
  sellAnimal: (kind: AnimalKind) => void
  /** Thu sản phẩm (trứng / len / sữa) của con vật nếu đã có */
  collect: (id: number) => boolean
  sellGoods: (good: GoodId) => void
  /** Dời ô đất (kèm cây trên đó): nhấc ô i lên */
  pickPlot: (i: number) => void
  /** Đặt ô đất đang nhấc xuống ô `to`; trả về false nếu chỗ đó không đặt được */
  dropPlot: (to: number | null) => boolean
  cancelPlot: () => void
  notify: (text: string) => void
  /** Đưa đồ từ túi vào gian hàng để bán */
  listItem: (item: ItemKey, qty: number, price: number) => void
  /** Rút đồ về túi từ gian hàng */
  unlistItem: (index: number) => void
  /** Mua 1 đơn vị từ gian hàng (trừ tiền, lấy đồ về túi) */
  stallBuy: (index: number) => void
  /** Cộng kinh nghiệm; báo khi lên cấp */
  gainXp: (amount: number) => void
  /** Làm việc với ô trước mặt (đặt đất / gieo hạt / thu hoạch). Trả về true nếu có làm gì đó. */
  useTile: (index: number) => boolean
  /** Nhổ bỏ cây trên ô (giữ lại đất) */
  clearPlant: (index: number) => void
  buyRod: (rod: RodId) => void
  buyBait: (qty: number) => void
  /** Bỏ 1 con cá vừa câu được vào giỏ (kèm XP) */
  addFish: (id: FishId) => void
  sellFish: (id: FishId) => void
  sellAllFish: () => void
  /** Bớt 1 mồi câu nếu có; trả về true nếu đã dùng mồi */
  useBait: () => boolean
  moveItem: (from: number, to: number) => void
  quickMoveItem: (from: number) => void
  sortItems: () => void
  unlockBagRow: () => void
  /** Đổi scene + dời nhân vật (Player sẽ tự áp dụng vị trí ngay frame tới) */
  goToScene: (scene: SceneKind, tp: Teleport) => void
  /** Xoá tín hiệu teleport (Player gọi sau khi đã dời xong) */
  clearTeleport: () => void
  /** Scene component gọi sau khi mount + stabilize để ẩn loading overlay */
  finishSceneLoad: () => void

  // ─── Actions hầm ngục ────────────────────────────────────────────────────
  /** Bắt đầu / reset tầng (tạo quái, dọn chest state cho tầng mới) */
  startFloor: (floor: number) => void
  /** Trúng đòn vào quái id — giảm HP. Trả về true nếu quái vừa chết (hp → 0). */
  hitMonster: (id: number, damage: number) => boolean
  /** Dọn quái đã chết (gọi sau khi animation dying xong) */
  removeMonster: (id: number) => void
  /** Player nhận sát thương (đóng cửa khi HP ≤ 0: về farm + mất 10% coin) */
  damagePlayer: (damage: number) => void
  /** Hồi máu player (dùng potion hoặc về farm) */
  healPlayer: (amount: number) => void
  /** Xuống tầng tiếp theo (gọi khi bấm E ở cầu thang) */
  descendFloor: () => void
  /** Mở chest tầng này, nhận loot */
  claimChest: (floor: number) => void
  /** Đập vào cục đá/quặng; trả về ore rơi ra (nếu HP = 0) để UI biết hiển thị toast */
  mineOre: (id: number, damage: number) => void
}

export const itemName = (item: ItemKey) => itemInfo(item).name
export const itemPrice = (item: ItemId) => (item === 'soil' ? SOIL_PRICE : CROPS[item].seedPrice)

/** Ô lưới chứa điểm (x, z), hoặc null nếu ngoài khu vườn */
export function gridIndex(x: number, z: number): number | null {
  const col = Math.floor((x - GRID.x0) / TILE_SIZE)
  const row = Math.floor((z - GRID.z0) / TILE_SIZE)
  if (col < 0 || row < 0 || col >= GRID.cols || row >= GRID.rows) return null
  return row * GRID.cols + col
}
/** Tâm ô lưới thứ i */
export const tileCenter = (i: number): [number, number] => [
  GRID.x0 + TILE_SIZE * ((i % GRID.cols) + 0.5),
  GRID.z0 + TILE_SIZE * (Math.floor(i / GRID.cols) + 0.5),
]

/** Món đang cầm trên tay (null = tay không / ô trống) */
export const heldItem = (s: Pick<FarmStore, 'slots' | 'hand'>): ItemKey | null => (s.hand !== null ? (s.slots[s.hand]?.item ?? null) : null)
/** Cần câu đang cầm trên tay, hoặc null */
export const heldRod = (s: Pick<FarmStore, 'slots' | 'hand'>): RodId | null => {
  const item = heldItem(s)
  return item && item in RODS ? (item as RodId) : null
}
/** Xe đạp đang cầm trên tay (= đang đạp xe), hoặc null */
export const heldBike = (s: Pick<FarmStore, 'slots' | 'hand'>): BikeId | null => {
  const item = heldItem(s)
  return isBikeItem(item) ? item : null
}
/** Món trên tay dùng được trên ruộng (đất / hạt giống), hoặc null */
export const heldPlantable = (s: Pick<FarmStore, 'slots' | 'hand'>): ItemId | null => {
  const item = heldItem(s)
  return isPlantable(item) ? item : null
}
/** Bản lưu cũ (trước túi đồ dạng ô): dồn số lượng đồ vào các ô, túi không đủ thì mở thêm hàng */
function slotsFromCounts(counts: [ItemKey, number][], selected: ItemKey | null) {
  let slots = emptySlots()
  let bagSize = BAG_START
  for (const [key, n] of counts) {
    if (n <= 0) continue
    let r = addItem(slots, key, n, bagSize)
    while (r.left > 0 && bagSize < BAG_MAX) {
      bagSize += BAG_ROW
      r = addItem(slots, key, n, bagSize)
    }
    slots = r.slots
  }
  const hand = selected ? slots.findIndex((x, i) => i < HOTBAR && x?.item === selected) : -1
  return { slots, bagSize, hand: hand >= 0 ? hand : null }
}

/** Cấp cao nhất cần để mở khoá giống cây */
const MAX_UNLOCK_LEVEL = Math.max(...CROP_IDS.map((id) => CROPS[id].level))

let toastId = 0

/** Trừ tiền và cho món đồ vào túi; tay đang trống thì cầm luôn. Trả về false nếu thiếu tiền / túi đầy. */
function purchase(item: ItemKey, qty: number, cost: number) {
  const s = useFarm.getState()
  if (s.coins < cost) {
    s.notify('Not enough coins')
    return false
  }
  const r = addItem(s.slots, item, qty, s.bagSize)
  if (r.left > 0) {
    s.notify('Your inventory is full — press B to make room')
    return false
  }
  const slot = r.slots.findIndex((x, i) => i < HOTBAR && x?.item === item)
  const hand = heldItem(s) === null && slot >= 0 ? slot : s.hand
  useFarm.setState({ coins: s.coins - cost, slots: r.slots, hand })
  return true
}

export const useFarm = create<FarmStore>()(
  persist(
    (set, get) => ({
      coins: START_COINS,
      level: 1,
      xp: 0,
      plots: Array.from({ length: GRID.count }, () => null),
      slots: emptySlots(),
      bagSize: BAG_START,
      hand: null,
      aimTile: null,
      nearShop: null,
      shopOpen: null,
      animals: [],
      nextAnimalId: 1,
      aimAnimal: null,
      carryPlot: null,
      toast: null,
      stallListings: [],
      scene: 'farm',
      pendingTeleport: null,
      sceneLoading: null,

      floor: 1,
      monsters: [],
      nextMonsterId: 1,
      playerHp: 100,
      playerMaxHp: 100,
      claimedChestFloors: [],
      oreNodes: [],
      nextOreNodeId: 1,

      notify: (text) => set({ toast: { text, id: ++toastId } }),

      gainXp: (amount) => {
        const s = get()
        const next = addXp(s.level, s.xp, amount)
        set(next)
        if (next.level > s.level) s.notify(`🎉 Level up! You are now level ${next.level}`)
      },

      buy: (item, qty) => {
        const s = get()
        if (item !== 'soil' && s.level < CROPS[item].level) return s.notify(`Reach level ${CROPS[item].level} to unlock ${CROPS[item].name.toLowerCase()}`)
        if (purchase(item, qty, itemPrice(item) * qty)) s.notify(`Bought ${qty} × ${itemName(item).toLowerCase()}`)
      },

      buySeasonal: (crop, qty) => {
        const s = get()
        if (!inSeason(crop)) return s.notify(`${CROPS[crop].name} is out of season`)
        if (s.level < CROPS[crop].level) return s.notify(`Reach level ${CROPS[crop].level} to unlock ${CROPS[crop].name.toLowerCase()}`)
        if (purchase(crop, qty, seasonalSeedPrice(crop) * qty)) s.notify(`Bought ${qty} × ${itemName(crop).toLowerCase()} (in season)`)
      },

      buyBike: (bike) => {
        const s = get()
        const info = BIKES[bike]
        if (countOf(s.slots, bike) > 0) return s.notify(`You already have the ${info.name.toLowerCase()}`)
        if (s.level < info.level) return s.notify(`Reach level ${info.level} to buy the ${info.name.toLowerCase()}`)
        if (purchase(bike, 1, info.price)) s.notify(`Bought the ${info.name.toLowerCase()} 🚲 — hold it in your hotbar to ride`)
      },

      select: (hand) => set({ hand }),
      setAim: (aimTile) => set({ aimTile }),
      setNearShop: (nearShop) => set({ nearShop }),
      setShopOpen: (shopOpen) => set({ shopOpen }),
      setAimAnimal: (aimAnimal) => set({ aimAnimal }),

      goToScene: (scene, tp) => {
        const s = get()
        if (scene === 'dungeon' && s.scene === 'farm') {
          // Vào dungeon mới: bắt đầu tầng 1 với HP full
          clearMotions()
          clearNodePositions()
          const { monsters, positions, nextId } = createMonstersForFloor(1, s.nextMonsterId)
          monsters.forEach((m, i) => addMotion(m.id, positions[i].x, positions[i].z))
          const { nodes, positions: nodePos, nextId: nextOreId } = createOreNodes(1, s.nextOreNodeId)
          nodes.forEach((n, i) => addNodePos(n.id, nodePos[i].x, nodePos[i].z))
          set({
            scene,
            pendingTeleport: tp,
            nearShop: null,
            sceneLoading: { to: scene },
            floor: 1,
            monsters,
            nextMonsterId: nextId,
            oreNodes: nodes,
            nextOreNodeId: nextOreId,
            playerHp: s.playerMaxHp,
          })
        } else if (scene === 'farm' && s.scene === 'dungeon') {
          // Thoát dungeon: dọn quái + ore
          clearMotions()
          clearNodePositions()
          set({ scene, pendingTeleport: tp, nearShop: null, sceneLoading: { to: scene }, monsters: [], oreNodes: [], floor: 1 })
        } else {
          set({ scene, pendingTeleport: tp, nearShop: null, sceneLoading: { to: scene } })
        }
      },
      clearTeleport: () => set({ pendingTeleport: null }),
      finishSceneLoad: () => set({ sceneLoading: null }),

      startFloor: (floor) => {
        const s = get()
        clearMotions()
        const { monsters, positions, nextId } = createMonstersForFloor(floor, s.nextMonsterId)
        monsters.forEach((m, i) => addMotion(m.id, positions[i].x, positions[i].z))
        set({ floor, monsters, nextMonsterId: nextId })
      },

      hitMonster: (id, damage) => {
        const s = get()
        const m = s.monsters.find((x) => x.id === id)
        if (!m || m.state === 'dying') return false
        const newHp = Math.max(0, m.hp - damage)
        const died = newHp === 0
        set({
          monsters: s.monsters.map((x) =>
            x.id === id ? { ...x, hp: newHp, state: died ? 'dying' : x.state, stateTime: died ? 0.8 : x.stateTime } : x,
          ),
        })
        if (died) s.gainXp(MONSTER_STATS[m.kind].xpReward)
        return died
      },

      removeMonster: (id) => {
        removeMotion(id)
        set({ monsters: get().monsters.filter((m) => m.id !== id) })
      },

      damagePlayer: (damage) => {
        const s = get()
        const newHp = Math.max(0, s.playerHp - damage)
        if (newHp === 0) {
          // Chết: về farm, HP đầy, mất 10% coin
          const penalty = Math.floor(s.coins * 0.1)
          clearMotions()
          set({
            playerHp: s.playerMaxHp,
            coins: s.coins - penalty,
            scene: 'farm',
            pendingTeleport: { x: 45, z: 12, facing: Math.PI / 2 },  // ngoài hang đá
            sceneLoading: { to: 'farm' },
            monsters: [],
            floor: 1,
          })
          s.notify(`💀 You died — lost ${penalty.toLocaleString()} coins. Try again!`)
        } else {
          set({ playerHp: newHp })
        }
      },

      healPlayer: (amount) => set({ playerHp: Math.min(get().playerMaxHp, get().playerHp + amount) }),

      descendFloor: () => {
        const s = get()
        if (s.monsters.length > 0) return  // còn quái chưa diệt
        const next = s.floor + 1
        if (next > MAX_FLOOR) {
          // Hoàn thành hầm ngục! Về farm với bonus
          const bonus = 5000
          clearMotions()
          set({
            coins: s.coins + bonus,
            scene: 'farm',
            pendingTeleport: { x: 45, z: 12, facing: Math.PI / 2 },
            sceneLoading: { to: 'farm' },
            monsters: [],
            floor: 1,
            playerHp: s.playerMaxHp,
          })
          s.gainXp(500)
          s.notify(`🏆 Dungeon cleared! +${bonus.toLocaleString()} coins +500 XP`)
          return
        }
        // Spawn tầng mới + teleport về spawn point
        clearMotions()
        clearNodePositions()
        const { monsters, positions, nextId } = createMonstersForFloor(next, s.nextMonsterId)
        monsters.forEach((m, i) => addMotion(m.id, positions[i].x, positions[i].z))
        const { nodes, positions: nodePos, nextId: nextOreId } = createOreNodes(next, s.nextOreNodeId)
        nodes.forEach((n, i) => addNodePos(n.id, nodePos[i].x, nodePos[i].z))
        set({
          floor: next,
          monsters,
          nextMonsterId: nextId,
          oreNodes: nodes,
          nextOreNodeId: nextOreId,
          pendingTeleport: { x: 200, z: 10, facing: Math.PI },
          sceneLoading: { to: 'dungeon' },
          playerHp: Math.min(s.playerMaxHp, s.playerHp + 20),  // hồi nhẹ khi xuống tầng
        })
        s.notify(`⬇️ Floor ${next}`)
      },

      claimChest: (floor) => {
        const s = get()
        if (s.claimedChestFloors.includes(floor)) return s.notify('Chest already claimed')
        const loot = chestLoot(floor)
        set({
          coins: s.coins + loot.coins,
          claimedChestFloors: [...s.claimedChestFloors, floor],
        })
        s.gainXp(loot.xp)
        s.notify(`💰 Chest opened: +${loot.coins.toLocaleString()} coins +${loot.xp} XP`)
      },

      mineOre: (id, damage) => {
        const s = get()
        const node = s.oreNodes.find((n) => n.id === id)
        if (!node) return
        const newHp = Math.max(0, node.hp - damage)
        if (newHp > 0) {
          // Trừ HP
          set({ oreNodes: s.oreNodes.map((n) => (n.id === id ? { ...n, hp: newHp } : n)) })
        } else {
          // Vỡ: drop ore + XP, xoá node
          const [minDrop, maxDrop] = ORE_DROP[node.kind]
          const qty = minDrop + Math.floor(Math.random() * (maxDrop - minDrop + 1))
          const { slots, left } = addItem(s.slots, node.kind as OreId, qty, s.bagSize)
          removeNodePos(id)
          set({
            slots,
            oreNodes: s.oreNodes.filter((n) => n.id !== id),
          })
          s.gainXp(ORES[node.kind].xp * qty)
          const gained = qty - left
          if (gained > 0) s.notify(`⛏️ +${gained} ${ORES[node.kind].name.toLowerCase()}`)
          if (left > 0) s.notify(`⚠️ Inventory full — lost ${left} ore`)
        }
      },

      pickPlot: (i) => {
        if (get().plots[i]) set({ carryPlot: i })
      },
      dropPlot: (to) => {
        const s = get()
        const from = s.carryPlot
        if (from === null) return false
        if (to === null || (to !== from && s.plots[to])) {
          s.notify("Can't put the soil here — pick an empty spot in your garden")
          return false
        }
        const plots = [...s.plots]
        if (to !== from) {
          plots[to] = plots[from]
          plots[from] = null
        }
        set({ plots, carryPlot: null })
        return true
      },
      cancelPlot: () => set({ carryPlot: null }),

      buyAnimal: (kind, pen) => {
        const s = get()
        const info = ANIMALS[kind]
        if (s.animals.length >= MAX_ANIMALS) return s.notify(`Your farm is full (${MAX_ANIMALS} animals)`)
        if (s.coins < info.price) return s.notify('Not enough coins')
        const animal: Animal = { id: s.nextAnimalId, kind, pen, readyAt: Date.now() + info.produceSec * 1000 }
        set({ coins: s.coins - info.price, animals: [...s.animals, animal], nextAnimalId: s.nextAnimalId + 1 })
        s.notify(`Bought a ${info.name.toLowerCase()} ${info.icon} — it's in your ${info.name.toLowerCase()} pen`)
      },

      sellAnimal: (kind) => {
        const s = get()
        const last = s.animals.findLast((a) => a.kind === kind)
        if (!last) return
        const price = sellBackPrice(kind)
        set({ coins: s.coins + price, animals: s.animals.filter((a) => a !== last) })
        s.notify(`Sold a ${ANIMALS[kind].name.toLowerCase()} +${price} coins`)
      },

      collect: (id) => {
        const s = get()
        const a = s.animals.find((x) => x.id === id)
        if (!a) return false
        const info = ANIMALS[a.kind]
        const good = GOODS[info.good]
        const left = Math.ceil((a.readyAt - Date.now()) / 1000)
        if (left > 0) {
          s.notify(`No ${good.name.toLowerCase()} yet — ready in ${left}s`)
          return false
        }
        const r = addItem(s.slots, info.good, 1, s.bagSize)
        if (r.left > 0) {
          s.notify('Your inventory is full — press B to make room')
          return false
        }
        set({
          animals: s.animals.map((x) => (x === a ? { ...x, readyAt: Date.now() + info.produceSec * 1000 } : x)),
          slots: r.slots,
        })
        s.notify(`Collected 1 ${good.name.toLowerCase()} ${good.icon}`)
        s.gainXp(XP.collect)
        return true
      },

      sellGoods: (good) => {
        const s = get()
        const n = countOf(s.slots, good)
        if (!n) return
        const total = n * GOODS[good].sellPrice
        set({ coins: s.coins + total, slots: removeItem(s.slots, good, n)! })
        s.notify(`Sold ${n} × ${GOODS[good].name.toLowerCase()} +${total} coins`)
      },

      useTile: (i) => {
        const s = get()
        const plot = s.plots[i]
        const plots = [...s.plots]

        // Chưa có đất: đặt đất nếu đang cầm đất
        if (!plot) {
          if (heldItem(s) !== 'soil') {
            s.notify('Hold Soil on your hotbar to place soil here')
            return false
          }
          const slots = removeItem(s.slots, 'soil', 1, s.hand)
          if (!slots) {
            s.notify('Out of soil — buy more at the shop')
            return false
          }
          plots[i] = { crop: null, plantedAt: 0 }
          set({ plots, slots })
          return true
        }

        // Đã có cây: chín thì thu hoạch (cây lâu năm giữ lại cây, chỉ hái quả)
        if (plot.crop) {
          const info = CROPS[plot.crop]
          const st = cropStatus(plot)
          if (!st.ready) {
            s.notify(
              st.fruit === null || info.kind === 'crop'
                ? `${plantName(plot.crop)} is growing… ${Math.floor(st.grow * 100)}%`
                : `${info.name}s are ripening… ${Math.floor(st.fruit * 100)}%`,
            )
            return false
          }
          plots[i] = isPerennial(plot.crop) ? { ...plot, harvestedAt: Date.now() } : { crop: null, plantedAt: 0 }
          const price = harvestPrice(plot.crop)
          set({ plots, coins: s.coins + price })
          s.notify(`Harvested ${info.name.toLowerCase()} +${price} coins${price > info.sellPrice ? ' (in season!)' : ''} · +${info.xp} XP`)
          s.gainXp(info.xp)
          return true
        }

        // Đất trống: gieo hạt đang cầm
        const seed = heldPlantable(s)
        if (!seed || seed === 'soil') {
          s.notify('Hold seeds on your hotbar to plant')
          return false
        }
        const slots = removeItem(s.slots, seed, 1, s.hand)
        if (!slots) {
          s.notify(`Out of ${CROPS[seed].name.toLowerCase()} seeds — buy more at the shop`)
          return false
        }
        plots[i] = { crop: seed, plantedAt: Date.now() }
        set({ plots, slots })
        s.gainXp(XP.plant)
        return true
      },

      buyRod: (rod) => {
        const s = get()
        const info = RODS[rod]
        if (countOf(s.slots, rod) > 0) return s.notify(`You already have a ${info.name.toLowerCase()} — equip it from your hotbar`)
        if (s.level < info.level) return s.notify(`Reach level ${info.level} to buy the ${info.name.toLowerCase()}`)
        if (s.coins < info.price) return s.notify('Not enough coins')
        const r = addItem(s.slots, rod, 1, s.bagSize)
        if (r.left > 0) return s.notify('Your inventory is full — press B to make room')
        // cầm ngay trên tay nếu tay đang không cầm gì
        const slot = r.slots.findIndex((x, i) => i < HOTBAR && x?.item === rod)
        const hand = heldItem(s) === null && slot >= 0 ? slot : s.hand
        set({ coins: s.coins - info.price, slots: r.slots, hand })
        s.notify(`Bought a ${info.name.toLowerCase()} ${info.icon} — equip it in your hotbar, then click the river to fish`)
      },

      buyBait: (qty) => {
        const s = get()
        const cost = BAIT.price * qty
        if (s.coins < cost) return s.notify('Not enough coins')
        const r = addItem(s.slots, 'bait', qty, s.bagSize)
        if (r.left > 0) return s.notify('Your inventory is full — press B to make room')
        set({ coins: s.coins - cost, slots: r.slots })
        s.notify(`Bought ${qty} × ${BAIT.name.toLowerCase()} ${BAIT.icon}`)
      },

      addFish: (id) => {
        const s = get()
        const info = FISH[id]
        const r = addItem(s.slots, id, 1, s.bagSize)
        if (r.left > 0) return s.notify(`Your inventory is full — the ${info.name.toLowerCase()} jumped back into the river`)
        set({ slots: r.slots })
        s.notify(`${id === 'boot' ? 'Fished out an' : 'Caught a'} ${info.name.toLowerCase()} ${info.icon} · +${info.xp} XP`)
        s.gainXp(info.xp)
      },

      sellFish: (id) => {
        const s = get()
        const n = countOf(s.slots, id)
        if (!n) return
        const total = n * FISH[id].price
        set({ coins: s.coins + total, slots: removeItem(s.slots, id, n)! })
        s.notify(`Sold ${n} × ${FISH[id].name.toLowerCase()} +${total} coins`)
      },

      sellAllFish: () => {
        const s = get()
        const total = FISH_IDS.reduce((sum, id) => sum + countOf(s.slots, id) * FISH[id].price, 0)
        const n = FISH_IDS.reduce((sum, id) => sum + countOf(s.slots, id), 0)
        if (!n) return
        const fish = new Set<ItemKey>(FISH_IDS)
        set({ coins: s.coins + total, slots: s.slots.map((x) => (x && fish.has(x.item) ? null : x)) })
        s.notify(`Sold ${n} fish +${total} coins`)
      },

      useBait: () => {
        const slots = removeItem(get().slots, 'bait', 1)
        if (!slots) return false
        set({ slots })
        return true
      },

      moveItem: (from, to) => set({ slots: moveSlot(get().slots, from, to) }),
      quickMoveItem: (from) => set({ slots: quickMove(get().slots, from, get().bagSize) }),
      sortItems: () => set({ slots: sortBag(get().slots, get().bagSize) }),
      unlockBagRow: () => {
        const s = get()
        if (s.bagSize >= BAG_MAX) return
        const price = unlockPrice(s.bagSize)
        if (s.coins < price) return s.notify('Not enough coins')
        set({ coins: s.coins - price, bagSize: s.bagSize + BAG_ROW })
        s.notify(`Unlocked ${BAG_ROW} more inventory slots 🎒`)
      },

      listItem: (item, qty, price) => {
        const s = get()
        if (s.stallListings.length >= MAX_STALL_SLOTS) return s.notify('Farm stand is full — remove a slot first')
        if (qty > STALL_MAX_QTY) return s.notify(`Can only list up to ${STALL_MAX_QTY} of each item`)
        const owned = countOf(s.slots, item)
        if (owned < qty) return s.notify(`Not enough ${itemName(item).toLowerCase()} to list`)
        const slots = removeItem(s.slots, item, qty)
        if (!slots) return
        set({ slots, stallListings: [...s.stallListings, { item, qty, price }] })
        s.notify(`Listed ${qty} × ${itemName(item).toLowerCase()} · ${price} coins each`)
      },

      unlistItem: (index) => {
        const s = get()
        const listing = s.stallListings[index]
        if (!listing) return
        const r = addItem(s.slots, listing.item, listing.qty, s.bagSize)
        if (r.left > 0) return s.notify('No space in inventory — make room first')
        const stallListings = s.stallListings.filter((_, i) => i !== index)
        set({ slots: r.slots, stallListings })
        s.notify(`Removed ${listing.qty} × ${itemName(listing.item).toLowerCase()} from stall`)
      },

      stallBuy: (index) => {
        const s = get()
        const listing = s.stallListings[index]
        if (!listing) return
        if (s.coins < listing.price) return s.notify('Not enough coins')
        const r = addItem(s.slots, listing.item, 1, s.bagSize)
        if (r.left > 0) return s.notify('No space in inventory — make room first')
        const newQty = listing.qty - 1
        const stallListings =
          newQty > 0
            ? s.stallListings.map((l, i) => (i === index ? { ...l, qty: newQty } : l))
            : s.stallListings.filter((_, i) => i !== index)
        set({ coins: s.coins - listing.price, slots: r.slots, stallListings })
        s.notify(`Bought 1 × ${itemName(listing.item).toLowerCase()} · −${listing.price} coins`)
      },

      clearPlant: (i) => {
        const s = get()
        const plot = s.plots[i]
        if (!plot?.crop) return
        const plots = [...s.plots]
        plots[i] = { crop: null, plantedAt: 0 }
        set({ plots })
        s.notify(`Removed the ${plantName(plot.crop).toLowerCase()}`)
      },
    }),
    {
      name: 'farm-save-v4',
      // bản lưu của tài khoản trên Supabase (cloudSave.ts)
      storage: createJSONStorage(() => cloudStorage),
      version: 6,
      // bản lưu cũ: ruộng 8×8 ở giữa → chuyển sang lưới phủ cả khu vườn
      migrate: (old, version) => {
        const s = old as {
          plots?: (Plot | null)[]
          inventory?: Record<ItemId, number>
          coins?: number
          level?: number
          xp?: number
          goods?: Record<GoodId, number>
          fish?: Record<FishId, number>
          bait?: number
          selected?: ItemId | null
          slots?: Slots
          bagSize?: number
          hand?: number | null
          rod?: RodId | null
        }
        // một lần cho bản lưu đang chơi: lên thẳng cấp mở khoá mọi cây
        if (version < 4) {
          s.level = Math.max(s.level ?? 1, MAX_UNLOCK_LEVEL)
          s.xp = 0
        }
        // quà một lần cho bản lưu đang chơi: +200.000 tiền
        if (version < 3) s.coins = (s.coins ?? START_COINS) + 200_000
        if (version < 1 && s.plots) {
          const plots: (Plot | null)[] = Array.from({ length: GRID.count }, () => null)
          s.plots.forEach((p, i) => {
            if (!p) return
            const x = (-PLOT_COLS * TILE_SIZE) / 2 + TILE_SIZE * ((i % PLOT_COLS) + 0.5)
            const z = (-PLOT_ROWS * TILE_SIZE) / 2 + TILE_SIZE * (Math.floor(i / PLOT_COLS) + 0.5)
            plots[gridIndex(x, z)!] = p
          })
          s.plots = plots
        }
        // túi đồ dạng ô: chuyển số lượng đồ cũ vào các ô
        if (version < 5) {
          const counts: [ItemKey, number][] = [
            ...Object.entries(s.inventory ?? {}),
            ['bait', s.bait ?? 0],
            ...Object.entries(s.goods ?? {}),
            ...Object.entries(s.fish ?? {}),
          ] as [ItemKey, number][]
          Object.assign(s, slotsFromCounts(counts, s.selected ?? null))
          delete s.inventory
          delete s.goods
          delete s.fish
          delete s.bait
          delete s.selected
        }
        // cần câu từ trường riêng → vào túi đồ
        if (version < 6 && s.rod) {
          const slots = s.slots ?? emptySlots()
          const bagSize = s.bagSize ?? BAG_START
          const r = addItem(slots, s.rod, 1, bagSize)
          if (r.left === 0) s.slots = r.slots
          delete s.rod
        }
        return s as unknown as FarmStore
      },
      // giống cây mới thêm sau này: bản lưu cũ chưa có thì coi như 0
      merge: (saved, current) => {
        const s = saved as Partial<FarmStore>
        // thêm ô mới (BAG_MAX tăng sau này) thì bản lưu cũ vẫn đủ độ dài
        const slots = Array.from({ length: current.slots.length }, (_, i) => s.slots?.[i] ?? null)
        return { ...current, ...s, slots }
      },
      partialize: (s) => ({
        coins: s.coins,
        level: s.level,
        xp: s.xp,
        plots: s.plots,
        slots: s.slots,
        bagSize: s.bagSize,
        hand: s.hand,
        animals: s.animals,
        nextAnimalId: s.nextAnimalId,
        stallListings: s.stallListings,
      }),
    },
  ),
)

// Dev: mở console gõ __farm.getState() để xem trạng thái (chỉ khi chạy local)
if (import.meta.env.DEV) (window as unknown as { __farm: typeof useFarm }).__farm = useFarm
