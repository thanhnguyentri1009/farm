import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { GRID, PLOT_COLS, PLOT_ROWS, TILE_SIZE } from './config'
import { CROPS, SOIL_PRICE, START_COINS, cropProgress, type CropId } from './crops'
import { ANIMALS, GOODS, MAX_ANIMALS, sellBackPrice, type Animal, type AnimalKind, type GoodId } from './animals'

/** Hai cửa hàng: quầy hạt giống và chợ gia súc gia cầm */
export type ShopKind = 'shop' | 'market'

/** Đồ trong túi: đất trồng hoặc hạt giống của từng loại cây */
export type ItemId = 'soil' | CropId
/** Một ô đất đã đặt trên ruộng (null = chưa có đất) */
export type Plot = { crop: CropId | null; plantedAt: number }

type FarmStore = {
  coins: number
  inventory: Record<ItemId, number>
  plots: (Plot | null)[]
  selected: ItemId | null // món đang cầm trên thanh đồ
  aimTile: number | null // ô ruộng ngay trước mặt nhân vật
  nearShop: ShopKind | null
  shopOpen: ShopKind | null
  animals: Animal[]
  nextAnimalId: number
  goods: Record<GoodId, number>
  aimAnimal: number | null // con vật ngay trước mặt nhân vật
  carryPlot: number | null // ô đất đang nhấc lên để dời đi (chỗ cũ)
  toast: { text: string; id: number } | null

  buy: (item: ItemId, qty: number) => void
  select: (item: ItemId | null) => void
  setAim: (index: number | null) => void
  setNearShop: (near: ShopKind | null) => void
  setShopOpen: (open: ShopKind | null) => void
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
  /** Làm việc với ô trước mặt (đặt đất / gieo hạt / thu hoạch). Trả về true nếu có làm gì đó. */
  useTile: (index: number) => boolean
}

export const itemName = (item: ItemId) => (item === 'soil' ? 'Soil' : `${CROPS[item].name} seeds`)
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

let toastId = 0

export const useFarm = create<FarmStore>()(
  persist(
    (set, get) => ({
      coins: START_COINS,
      inventory: { soil: 0, wheat: 0, carrot: 0, cabbage: 0 },
      plots: Array.from({ length: GRID.count }, () => null),
      selected: null,
      aimTile: null,
      nearShop: null,
      shopOpen: null,
      animals: [],
      nextAnimalId: 1,
      goods: { egg: 0, wool: 0, milk: 0 },
      aimAnimal: null,
      carryPlot: null,
      toast: null,

      notify: (text) => set({ toast: { text, id: ++toastId } }),

      buy: (item, qty) => {
        const s = get()
        const cost = itemPrice(item) * qty
        if (s.coins < cost) return s.notify('Not enough coins')
        set({
          coins: s.coins - cost,
          inventory: { ...s.inventory, [item]: s.inventory[item] + qty },
          selected: s.selected ?? item,
        })
        s.notify(`Bought ${qty} × ${itemName(item).toLowerCase()}`)
      },

      select: (selected) => set({ selected }),
      setAim: (aimTile) => set({ aimTile }),
      setNearShop: (nearShop) => set({ nearShop }),
      setShopOpen: (shopOpen) => set({ shopOpen }),
      setAimAnimal: (aimAnimal) => set({ aimAnimal }),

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
        set({
          animals: s.animals.map((x) => (x === a ? { ...x, readyAt: Date.now() + info.produceSec * 1000 } : x)),
          goods: { ...s.goods, [info.good]: s.goods[info.good] + 1 },
        })
        s.notify(`Collected 1 ${good.name.toLowerCase()} ${good.icon}`)
        return true
      },

      sellGoods: (good) => {
        const s = get()
        const n = s.goods[good]
        if (!n) return
        const total = n * GOODS[good].sellPrice
        set({ coins: s.coins + total, goods: { ...s.goods, [good]: 0 } })
        s.notify(`Sold ${n} × ${GOODS[good].name.toLowerCase()} +${total} coins`)
      },

      useTile: (i) => {
        const s = get()
        const plot = s.plots[i]
        const plots = [...s.plots]

        // Chưa có đất: đặt đất nếu đang cầm đất
        if (!plot) {
          if (s.selected !== 'soil') {
            s.notify('Select Soil (key 1) to place soil here')
            return false
          }
          if (s.inventory.soil <= 0) {
            s.notify('Out of soil — buy more at the shop')
            return false
          }
          plots[i] = { crop: null, plantedAt: 0 }
          set({ plots, inventory: { ...s.inventory, soil: s.inventory.soil - 1 } })
          return true
        }

        // Đã có cây: chín thì thu hoạch
        if (plot.crop) {
          const info = CROPS[plot.crop]
          const p = cropProgress(plot)
          if (p < 1) {
            s.notify(`${info.name} is growing… ${Math.floor(p * 100)}%`)
            return false
          }
          plots[i] = { crop: null, plantedAt: 0 }
          set({ plots, coins: s.coins + info.sellPrice })
          s.notify(`Harvested ${info.name.toLowerCase()} +${info.sellPrice} coins`)
          return true
        }

        // Đất trống: gieo hạt đang cầm
        const seed = s.selected
        if (!seed || seed === 'soil') {
          s.notify('Select seeds (keys 2–4) to plant')
          return false
        }
        if (s.inventory[seed] <= 0) {
          s.notify(`Out of ${CROPS[seed].name.toLowerCase()} seeds — buy more at the shop`)
          return false
        }
        plots[i] = { crop: seed, plantedAt: Date.now() }
        set({ plots, inventory: { ...s.inventory, [seed]: s.inventory[seed] - 1 } })
        return true
      },
    }),
    {
      name: 'farm-save-v4',
      version: 1,
      // bản lưu cũ: ruộng 8×8 ở giữa → chuyển sang lưới phủ cả khu vườn
      migrate: (old, version) => {
        const s = old as { plots?: (Plot | null)[] }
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
        return s as FarmStore
      },
      partialize: (s) => ({
        coins: s.coins,
        inventory: s.inventory,
        plots: s.plots,
        selected: s.selected,
        animals: s.animals,
        nextAnimalId: s.nextAnimalId,
        goods: s.goods,
      }),
    },
  ),
)

// Dev: mở console gõ __farm.getState() để xem trạng thái (chỉ khi chạy local)
if (import.meta.env.DEV) (window as unknown as { __farm: typeof useFarm }).__farm = useFarm
