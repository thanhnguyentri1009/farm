/** Cá, cần câu, mồi câu. Chỉ là dữ liệu (không import store để tránh vòng lặp). */

export type FishId = 'boot' | 'minnow' | 'shrimp' | 'carp' | 'perch' | 'crab' | 'catfish' | 'trout' | 'pike' | 'eel' | 'koi'

export type FishInfo = {
  name: string
  icon: string
  price: number // giá bán ở quầy cá
  weight: number // độ phổ biến (càng lớn càng hay cắn câu)
  level: number // cấp cần có để câu được
  difficulty: number // 0..1: vùng xanh hẹp hơn, kim chạy nhanh hơn
  xp: number
  rare?: boolean // cá hiếm: cần câu tốt / có mồi thì hay cắn hơn
}

export const FISH: Record<FishId, FishInfo> = {
  boot: { name: 'Old boot', icon: '👢', price: 1, weight: 8, level: 1, difficulty: 0, xp: 1 },
  minnow: { name: 'Minnow', icon: '🐟', price: 8, weight: 30, level: 1, difficulty: 0.05, xp: 2 },
  shrimp: { name: 'River shrimp', icon: '🦐', price: 12, weight: 18, level: 1, difficulty: 0.15, xp: 2 },
  carp: { name: 'Carp', icon: '🐟', price: 20, weight: 22, level: 1, difficulty: 0.25, xp: 3 },
  perch: { name: 'Perch', icon: '🐠', price: 28, weight: 16, level: 2, difficulty: 0.35, xp: 4 },
  crab: { name: 'Crayfish', icon: '🦞', price: 35, weight: 10, level: 3, difficulty: 0.4, xp: 4 },
  catfish: { name: 'Catfish', icon: '🐡', price: 55, weight: 9, level: 4, difficulty: 0.5, xp: 6 },
  trout: { name: 'Rainbow trout', icon: '🐠', price: 75, weight: 7, level: 5, difficulty: 0.6, xp: 8, rare: true },
  pike: { name: 'Pike', icon: '🐟', price: 110, weight: 4, level: 7, difficulty: 0.72, xp: 11, rare: true },
  eel: { name: 'River eel', icon: '🐍', price: 140, weight: 3, level: 8, difficulty: 0.8, xp: 13, rare: true },
  koi: { name: 'Golden koi', icon: '🎏', price: 400, weight: 1, level: 10, difficulty: 0.92, xp: 30, rare: true },
}
export const FISH_IDS = Object.keys(FISH) as FishId[]

export type RodId = 'bamboo' | 'fiberglass' | 'golden'
export type RodInfo = {
  name: string
  icon: string
  price: number
  level: number
  tier: number // 1..3: cần tốt hơn thì vùng xanh rộng hơn, cá cắn nhanh hơn
  note: string
}
export const RODS: Record<RodId, RodInfo> = {
  bamboo: { name: 'Bamboo rod', icon: '🎋', price: 60, level: 1, tier: 1, note: 'A simple rod to start fishing' },
  fiberglass: { name: 'Fiberglass rod', icon: '🎣', price: 450, level: 4, tier: 2, note: 'Faster bites, easier reeling, more rare fish' },
  golden: { name: 'Golden rod', icon: '✨', price: 2500, level: 8, tier: 3, note: 'The best rod: quick bites and lots of rare fish' },
}
export const ROD_IDS = Object.keys(RODS) as RodId[]

/** Mồi câu (giun): mỗi lần quăng tốn 1 con nếu có; cá cắn nhanh hơn và hay gặp cá hiếm hơn */
export const BAIT = { name: 'Worm bait', icon: '🪱', price: 4 }

/** Thời gian chờ cá cắn (giây) */
export function biteDelay(tier: number, bait: boolean) {
  const base = [0, 7, 5, 3.5][tier] ?? 7
  const t = base * (bait ? 0.55 : 1)
  return t * (0.5 + Math.random())
}

/** Chọn ngẫu nhiên loại cá cắn câu theo cấp, cần câu và mồi */
export function rollFish(level: number, tier: number, bait: boolean): FishId {
  const pool = FISH_IDS.filter((id) => FISH[id].level <= level)
  const w = pool.map((id) => {
    const f = FISH[id]
    let k = f.weight
    if (f.rare) k *= 1 + (tier - 1) * 1.2 + (bait ? 0.8 : 0)
    if (id === 'boot') k /= tier + (bait ? 1 : 0) // cần tốt / có mồi thì ít vớt phải giày cũ
    return k
  })
  let r = Math.random() * w.reduce((a, b) => a + b, 0)
  for (let i = 0; i < pool.length; i++) {
    r -= w[i]
    if (r <= 0) return pool[i]
  }
  return pool[0]
}
