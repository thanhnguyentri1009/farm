/** Cá, cần câu, mồi câu. Chỉ là dữ liệu (không import store để tránh vòng lặp). */

/** Vẽ SVG icon cần câu (data URI). Không cần DOM — chỉ nối chuỗi. */
function rodSvg(handle: string, body: string, reel: string, reelRim: string, line: string): string {
  const s = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">` +
    // bóng mờ phía sau cần
    `<line x1="9" y1="41" x2="41" y2="9" stroke="rgba(0,0,0,0.25)" stroke-width="4.5" stroke-linecap="round"/>` +
    // phần tay cầm (dày, màu tối)
    `<line x1="8" y1="40" x2="22" y2="26" stroke="${handle}" stroke-width="4" stroke-linecap="round"/>` +
    // thân cần (mỏng dần, màu sáng hơn)
    `<line x1="22" y1="26" x2="40" y2="8" stroke="${body}" stroke-width="2.5" stroke-linecap="round"/>` +
    // ròng rọc
    `<circle cx="15" cy="33" r="4" fill="${reel}" stroke="${reelRim}" stroke-width="1"/>` +
    `<circle cx="15" cy="33" r="1.5" fill="${reelRim}"/>` +
    // dây câu từ đầu cần
    `<line x1="40" y1="8" x2="44" y2="27" stroke="${line}" stroke-width="1.1"/>` +
    // lưỡi câu (cung tròn)
    `<path d="M44,27 Q48,36 44,40" fill="none" stroke="${line}" stroke-width="1.6" stroke-linecap="round"/>` +
    `</svg>`
  return `data:image/svg+xml,${encodeURIComponent(s)}`
}

export type FishId =
  | 'boot' | 'gudgeon' | 'minnow' | 'shrimp' | 'carp'
  | 'perch' | 'roach'
  | 'crab' | 'tench'
  | 'catfish'
  | 'trout' | 'snakehead'
  | 'bass'
  | 'pike' | 'salmon'
  | 'eel' | 'ghostfish'
  | 'sturgeon'
  | 'koi' | 'leviathan'

export type FishInfo = {
  name: string
  icon: string
  price: number    // giá bán ở quầy cá
  weight: number   // độ phổ biến (càng lớn càng hay cắn câu)
  level: number    // cấp cần có để câu được
  difficulty: number // 0..1: vùng xanh hẹp hơn, kim chạy nhanh hơn, cần nhiều lần kéo hơn
  xp: number
  rare?: boolean   // cá hiếm: cần câu tốt / có mồi thì hay cắn hơn
}

// Cá sắp xếp theo cấp để hiển thị đẹp trong cửa hàng
export const FISH: Record<FishId, FishInfo> = {
  // ── Cấp 1 ─────────────────────────────────────────────────────────────
  boot:      { name: 'Old boot',       icon: '👢', price: 1,    weight: 8,    level: 1,  difficulty: 0.00, xp: 1 },
  gudgeon:   { name: 'Gudgeon',        icon: '🐟', price: 10,   weight: 22,   level: 1,  difficulty: 0.08, xp: 2 },
  minnow:    { name: 'Minnow',         icon: '🐟', price: 8,    weight: 30,   level: 1,  difficulty: 0.05, xp: 2 },
  shrimp:    { name: 'River shrimp',   icon: '🦐', price: 12,   weight: 18,   level: 1,  difficulty: 0.15, xp: 2 },
  carp:      { name: 'Carp',           icon: '🐟', price: 20,   weight: 22,   level: 1,  difficulty: 0.25, xp: 3 },
  // ── Cấp 2 ─────────────────────────────────────────────────────────────
  perch:     { name: 'Perch',          icon: '🐠', price: 28,   weight: 16,   level: 2,  difficulty: 0.35, xp: 4 },
  roach:     { name: 'Roach',          icon: '🐠', price: 16,   weight: 20,   level: 2,  difficulty: 0.18, xp: 3 },
  // ── Cấp 3 ─────────────────────────────────────────────────────────────
  crab:      { name: 'Crayfish',       icon: '🦞', price: 35,   weight: 10,   level: 3,  difficulty: 0.40, xp: 4 },
  tench:     { name: 'Tench',          icon: '🐡', price: 36,   weight: 14,   level: 3,  difficulty: 0.33, xp: 4 },
  // ── Cấp 4 ─────────────────────────────────────────────────────────────
  catfish:   { name: 'Catfish',        icon: '🐡', price: 55,   weight: 9,    level: 4,  difficulty: 0.50, xp: 6 },
  // ── Cấp 5 ─────────────────────────────────────────────────────────────
  trout:     { name: 'Rainbow trout',  icon: '🐠', price: 75,   weight: 7,    level: 5,  difficulty: 0.60, xp: 8,  rare: true },
  snakehead: { name: 'Snakehead',      icon: '🐍', price: 72,   weight: 7,    level: 5,  difficulty: 0.55, xp: 7,  rare: true },
  // ── Cấp 6 ─────────────────────────────────────────────────────────────
  bass:      { name: 'Largemouth bass',icon: '🐟', price: 95,   weight: 6,    level: 6,  difficulty: 0.65, xp: 9,  rare: true },
  // ── Cấp 7 ─────────────────────────────────────────────────────────────
  pike:      { name: 'Pike',           icon: '🐟', price: 110,  weight: 4,    level: 7,  difficulty: 0.72, xp: 11, rare: true },
  salmon:    { name: 'King salmon',    icon: '🐠', price: 145,  weight: 4,    level: 7,  difficulty: 0.73, xp: 12, rare: true },
  // ── Cấp 8 ─────────────────────────────────────────────────────────────
  eel:       { name: 'River eel',      icon: '🐍', price: 140,  weight: 3,    level: 8,  difficulty: 0.80, xp: 13, rare: true },
  ghostfish: { name: 'Ghostfish',      icon: '🫧', price: 195,  weight: 2,    level: 8,  difficulty: 0.83, xp: 15, rare: true },
  // ── Cấp 9 ─────────────────────────────────────────────────────────────
  sturgeon:  { name: 'Giant sturgeon', icon: '🦈', price: 330,  weight: 1,    level: 9,  difficulty: 0.88, xp: 22, rare: true },
  // ── Cấp 10 (huyền thoại) ───────────────────────────────────────────────
  koi:       { name: 'Golden koi',     icon: '🎏', price: 400,  weight: 1,    level: 10, difficulty: 0.92, xp: 30, rare: true },
  leviathan: { name: 'River leviathan',icon: '🐲', price: 1200, weight: 0.4,  level: 10, difficulty: 0.97, xp: 50, rare: true },
}
export const FISH_IDS = Object.keys(FISH) as FishId[]

export type RodId = 'bamboo' | 'fiberglass' | 'golden'
export type RodInfo = {
  name: string
  icon: string
  price: number
  level: number
  tier: number // 1..3: vùng xanh rộng hơn, cá cắn nhanh hơn
  note: string
}
export const RODS: Record<RodId, RodInfo> = {
  //                                        handle     body       reel       rim        line
  bamboo:     { name: 'Bamboo rod',     icon: rodSvg('#7a4e22', '#c8955c', '#4a2a0a', '#a07040', '#e8d8a0'), price: 60,   level: 1, tier: 1, note: 'A simple rod to start fishing' },
  fiberglass: { name: 'Fiberglass rod', icon: rodSvg('#1e3870', '#4c8ae0', '#3a4a5a', '#5888b0', '#c0d4f0'), price: 450,  level: 4, tier: 2, note: 'Faster bites, easier reeling, more rare fish' },
  golden:     { name: 'Golden rod',     icon: rodSvg('#9c7010', '#f0d050', '#6a4800', '#d4a010', '#fff8d0'), price: 2500, level: 8, tier: 3, note: 'The best rod: quick bites and lots of rare fish' },
}
export const ROD_IDS = Object.keys(RODS) as RodId[]

/** Mồi câu (giun): mỗi lần quăng tốn 1 con; cá cắn nhanh hơn và hay gặp cá hiếm hơn */
export const BAIT = { name: 'Worm bait', icon: '🪱', price: 4 }

/** Thời gian chờ cá cắn (giây) */
export function biteDelay(tier: number, bait: boolean) {
  const base = [0, 7, 5, 3.5][tier] ?? 7
  return base * (bait ? 0.55 : 1) * (0.5 + Math.random())
}

/**
 * Số lần cần kéo thành công để bắt cá (theo độ khó + cần câu).
 * Cần tốt hơn → giảm 1 lần kéo cho cá khó (tối thiểu 1).
 */
export function hitsNeeded(difficulty: number, tier: number): number {
  const raw = difficulty < 0.3 ? 1 : difficulty < 0.65 ? 2 : difficulty < 0.85 ? 3 : 4
  return Math.max(1, raw - (tier - 1))
}

/** Chọn ngẫu nhiên loại cá cắn câu theo cấp, cần câu và mồi */
export function rollFish(level: number, tier: number, bait: boolean): FishId {
  const pool = FISH_IDS.filter((id) => FISH[id].level <= level)
  const w = pool.map((id) => {
    const f = FISH[id]
    let k = f.weight
    if (f.rare) k *= 1 + (tier - 1) * 1.2 + (bait ? 0.8 : 0)
    if (id === 'boot') k /= tier + (bait ? 1 : 0)
    return k
  })
  let r = Math.random() * w.reduce((a, b) => a + b, 0)
  for (let i = 0; i < pool.length; i++) {
    r -= w[i]
    if (r <= 0) return pool[i]
  }
  return pool[0]
}
