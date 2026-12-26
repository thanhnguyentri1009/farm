import type { EquipSlot, Rarity, StatKey } from '../data/items'
import { START_GOLD, baseStats } from '../data/progression'
import { CLASSES, DEFAULT_CLASS, type ClassId } from '../data/classes'
import type { Difficulty, DungeonId } from '../data/dungeons/types'

/*
 * Toàn bộ trạng thái lưu của game RPG: một object thuần (JSON được), không phụ thuộc React / Three.js.
 * Mọi thao tác là hàm thuần (state cũ → kết quả mới) trong các file systems/*, nên giao dịch luôn trọn vẹn và test được.
 */

export const SAVE_VERSION = 3
/** Số ô tiện ích; phím chọn là 1..HAND_SLOTS (kỹ năng dùng Z X C V) */
export const HAND_SLOTS = 5
export const HAND_FIRST_KEY = 1
/** `held` khi đang rút vũ khí (ô vũ khí riêng, phím T); chọn ô tiện ích trống thì hai tay trống */
export const WEAPON_HAND = -1
export const BAG_START = 40
export const BAG_MAX = 60
export const STORAGE_START = 80
export const STORAGE_UPGRADES = [500, 1500, 4000] // mỗi lần +20 ô
export const MINUTES_PER_DAY = 1440
export const DAY_START = 6 * 60 // hàng hoá, nhiệm vụ làm mới lúc 6 giờ sáng

export type Affix = { stat: StatKey; value: number }
/** Một ô đồ: vật phẩm + số lượng; trang bị có thêm độ hiếm, cấp cường hoá, dòng phụ, ngọc */
export type Item = {
  id: string
  qty: number
  uid?: number
  rarity?: Rarity
  plus?: number
  affixes?: Affix[]
  gem?: string | null
  locked?: boolean
}
export type Slot = Item | null

export type CityId = 'deerbrook' | 'timberhold' | 'ironpeak' | 'mistmarsh' | 'emberkeep'
export type Alloc = { str: number; vit: number; agi: number; int: number }

export type Listing = { item: Item; price: number; listedAt: number; status: 'selling' | 'sold' | 'expired' }
export type MarketOffer = { item: Item; price: number; sold?: boolean }
export type Order = { id: string; item: string; qty: number; reward: number; done: boolean }

/** `seen`: NPC đã nói chuyện / điểm đã khám phá cho nhiệm vụ này */
export type QuestProgress = { id: string; status: 'active' | 'ready'; count: number; acceptedAt: number; seen?: string[] }
export type QuestState = {
  active: QuestProgress[]
  claimed: string[]
  /** nhiệm vụ lặp lại của ngày (sinh theo seed) */
  daily: { day: number; ids: string[] }
}

/** Tiến độ một hầm. `claimed` = rương đã nhận: mỗi nhân vật một lần duy nhất, độ khó không mở lại */
export type DungeonProgress = {
  completed: number[]
  claimed: number[]
  /** thời gian nhanh nhất mỗi tầng (giây) */
  best: Record<number, number>
  /** ngày trùm cuối có mặt trở lại */
  bossDay: number
  clears: number
  deaths: number
  /** tổng giây đã ở trong hầm */
  seconds: number
  farm?: { difficulty: Difficulty; skipPuzzles: boolean; focus: string | null }
}
export type DungeonSave = {
  progress: Partial<Record<DungeonId, DungeonProgress>>
  /** sổ quái: đã gặp, số lần hạ, đã đánh trúng điểm yếu */
  codex: Record<string, { seen: boolean; kills: number; weak?: boolean }>
  /** hòm quà guild: thưởng rương không vừa túi lẫn kho; không giới hạn, không hết hạn */
  giftBox: Item[]
  pity: number
}

export type GameState = {
  version: number
  gold: number
  bag: Slot[]
  equip: Record<EquipSlot, Item | null>
  hotkeys: { q: string | null; r: string | null }
  /** 5 ô tiện ích (phím 1–5): id món trong túi, số lượng đọc từ túi; `held` = ô đang cầm, WEAPON_HAND = vũ khí */
  hand: (string | null)[]
  held: number
  storage: Slot[]
  storageGold: number
  /** class chọn lúc tạo nhân vật (không đổi được) và tên người chơi */
  classId: ClassId
  name: string
  /** ảnh đại diện người chơi đặt (URL / data URL); null = avatar mặc định của class */
  avatar: string | null
  level: number
  xp: number
  points: number
  alloc: Alloc
  respecFree: boolean
  hp: number
  mp: number
  /** đồng hồ game: tổng số phút từ đầu (1 phút game = 1 giây thật → một ngày 24 phút) */
  clock: number
  city: CityId
  /** đồ đã bán gần nhất (tối đa 10), mua lại đúng giá đến khi rời thành phố */
  buyback: { item: Item; price: number }[]
  listings: Listing[]
  market: { day: number; offers: MarketOffer[] }
  orders: { day: number; list: Order[] }
  /** món ăn đang có hiệu lực; `until` theo đồng hồ game */
  meal: { id: string; until: number } | null
  quests: QuestState
  guild: { rank: number; points: number; trials: string[] }
  /** số lần hạ từng loại quái, tầng hầm ngục đã dọn, điểm dịch chuyển đã chạm, trùm đã hạ (ngày) */
  kills: Record<string, number>
  dungeons: Record<string, { cleared: number; waypoints: number[]; bossDay: number }>
  /** hầm ngục mới (10 hầm × 10 tầng); `dungeons` ở trên là hầm cũ của các thành chưa làm lại */
  dungeon: DungeonSave
  /** danh hiệu đang đeo (id), null = không */
  title: string | null
  /** đã tới trại rừng của thành nào (mở đi nhanh) */
  camps: CityId[]
  /** mỏ / thảo dược đã khai thác: id → đồng hồ lúc hồi lại */
  nodes: Record<string, number>
  talked: string[]
  tips: string[]
  nextUid: number
}

export const dayOf = (clock: number) => Math.floor((clock - DAY_START) / MINUTES_PER_DAY) + 1
export const timeOfDay = (clock: number) => ((clock % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY

export const newDungeonSave = (): DungeonSave => ({ progress: {}, codex: {}, giftBox: [], pity: 0 })

export function newGame(classId: ClassId = DEFAULT_CLASS, name = 'Adventurer'): GameState {
  const bonus = CLASSES[classId].baseBonus
  // máu / mana đầy theo cả thưởng gốc của class (áo vải không cộng HP)
  const hp = baseStats(1).hp + (bonus.hp ?? 0)
  const bag: Slot[] = Array.from({ length: BAG_START }, () => null)
  bag[0] = { id: 'pot-hp-s', qty: 3 }
  bag[1] = { id: 'pick-wood', qty: 1, uid: 4 }
  return {
    version: SAVE_VERSION,
    gold: START_GOLD,
    bag,
    equip: {
      weapon: null, // tự mua vũ khí của class ở tiệm rèn
      body: { id: 'eq-wood-body', qty: 1, uid: 2, rarity: 'common', plus: 0, affixes: [] },
      head: null,
      feet: null,
      ring: null,
      relic: null,
    },
    hotkeys: { q: 'pot-hp-s', r: null },
    hand: ['pot-hp-s', 'pick-wood', null, null, null],
    held: WEAPON_HAND,
    storage: Array.from({ length: STORAGE_START }, () => null),
    storageGold: 0,
    classId,
    name,
    avatar: null,
    level: 1,
    xp: 0,
    points: 0,
    alloc: { str: 0, vit: 0, agi: 0, int: 0 },
    respecFree: true,
    hp,
    mp: baseStats(1).mp + (bonus.mp ?? 0),
    clock: DAY_START + 2 * 60, // ngày 1, 8 giờ sáng
    city: 'deerbrook',
    buyback: [],
    listings: [],
    market: { day: 0, offers: [] },
    orders: { day: 0, list: [] },
    meal: null,
    quests: { active: [], claimed: [], daily: { day: 0, ids: [] } },
    guild: { rank: 0, points: 0, trials: [] },
    kills: {},
    dungeons: {},
    dungeon: newDungeonSave(),
    title: null,
    camps: [],
    nodes: {},
    talked: [],
    tips: [],
    nextUid: 10,
  }
}

/** Kết quả một thao tác: thành công kèm trạng thái mới (và thông báo), hoặc thất bại kèm lý do hiện cho người chơi */
export type Result<T = undefined> = { ok: true; state: GameState; msg?: string; data?: T } | { ok: false; reason: string }
export const fail = (reason: string): { ok: false; reason: string } => ({ ok: false, reason })
export const clone = (s: GameState): GameState => structuredClone(s)
