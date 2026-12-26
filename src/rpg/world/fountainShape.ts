import { FOUNTAIN } from '../data/town'

/** Số đo đài nước dùng chung cho phần đá (townLayout) và phần nước (FountainWater) */
export const POOL = { r: FOUNTAIN.r - 0.37, y: 0.62 }
/** Hai chậu tràn: bán kính miệng, mặt nước trong chậu, chỗ nước rơi xuống (y) và loe thêm (out) */
export const JETS = [
  { r: 1.4, y: 2.1, to: POOL.y, out: 0.34 },
  { r: 0.7, y: 3.17, to: 2.1, out: 0.2 },
] as const
