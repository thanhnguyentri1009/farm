import { MINUTES_PER_DAY } from './state'

/** Một ngày game = 30 phút thật */
export const REAL_SECONDS_PER_DAY = 30 * 60
/** Đồng hồ game nhảy từng phút: 1 phút game = 1.25 giây thật */
export const TICK_MS = (REAL_SECONDS_PER_DAY * 1000) / MINUTES_PER_DAY

/** Lúc đồng hồ game nhảy phút gần nhất (performance.now): để trời chuyển mượt giữa hai lần nhảy */
export const clockTick = { at: 0 }

/** Mặt trời mọc / lặn (giờ): lệch khỏi 6h/18h một chút để lúc 6h trời đã hửng, 18h còn nắng xiên */
export const SUNRISE = 5.75
export const SUNSET = 18.25

/** Bảng mốc theo giờ, nội suy tuyến tính, nối vòng qua nửa đêm */
type Keys = readonly (readonly [hour: number, value: number])[]

function sample(keys: Keys, h: number) {
  const n = keys.length
  for (let i = 0; i < n - 1; i++) {
    const [h0, v0] = keys[i]
    const [h1, v1] = keys[i + 1]
    if (h >= h0 && h <= h1) return v0 + ((v1 - v0) * (h - h0)) / (h1 - h0 || 1)
  }
  return keys[n - 1][1]
}

// ánh sáng chính: nắng ban ngày, trăng ban đêm; tắt hẳn đúng lúc đổi mặt trời ↔ mặt trăng ở chân trời
const LIGHT: Keys = [[0, 0.42], [4.5, 0.38], [SUNRISE, 0], [7, 1.4], [9, 2.4], [12, 2.8], [16, 2.6], [17.5, 1.7], [SUNSET, 0], [19.5, 0.3], [21, 0.42], [24, 0.42]]
// HDRI bầu trời: phông nền và ánh sáng môi trường (đêm vẫn đủ thấy đường để chơi)
const BG: Keys = [[0, 0.05], [4.5, 0.05], [6, 0.25], [8, 0.45], [17, 0.45], [18.5, 0.22], [20, 0.05], [24, 0.05]]
const ENV: Keys = [[0, 0.16], [4.5, 0.16], [6, 0.35], [8, 0.6], [17, 0.6], [18.5, 0.36], [20, 0.16], [24, 0.16]]
const HEMI: Keys = [[0, 0.3], [4.5, 0.3], [6.5, 0.32], [8, 0.35], [17, 0.35], [19, 0.3], [24, 0.3]]
// 0 ngày → 1 đêm (màu trăng, sương xanh đêm, cửa sổ sáng đèn, sao)
const NIGHT: Keys = [[0, 1], [4.5, 1], [6.5, 0], [17.5, 0], [19.8, 1], [24, 1]]
// ánh cam bình minh / hoàng hôn
const WARM: Keys = [[0, 0], [4.8, 0], [6.2, 1], [8.5, 0.35], [10, 0], [15.5, 0], [17.3, 0.6], [18.2, 1], [19.5, 0], [24, 0]]

export type DayLight = { light: number; bg: number; env: number; hemi: number; night: number; warm: number }

/** Cường độ / sắc thái ánh sáng theo giờ (0–24) */
export function dayLight(hour: number, out: DayLight): DayLight {
  const h = ((hour % 24) + 24) % 24
  out.light = sample(LIGHT, h)
  out.bg = sample(BG, h)
  out.env = sample(ENV, h)
  out.hemi = sample(HEMI, h)
  out.night = sample(NIGHT, h)
  out.warm = sample(WARM, h)
  return out
}

/**
 * Hướng từ mặt đất tới nguồn sáng (đã chuẩn hoá) ghi vào `out`; true = mặt trời, false = mặt trăng.
 * Cả hai đi cung đông (−x) → tây (+x), nghiêng về phía +z; trăng thấp hơn mặt trời
 */
export function lightDirection(hour: number, out: [number, number, number]): boolean {
  const h = ((hour % 24) + 24) % 24
  const day = h >= SUNRISE && h < SUNSET
  const len = SUNSET - SUNRISE
  const p = day ? (h - SUNRISE) / len : (((h - SUNSET) + 24) % 24) / (24 - len)
  const peak = day ? 1.05 : 0.8 // ~60° trưa, ~46° trăng
  // giữ tối thiểu 4° trên chân trời: bóng không dài vô tận lúc đổi nguồn sáng
  const e = Math.max(0.07, Math.sin(Math.PI * p) * peak)
  const x = -Math.cos(Math.PI * p) * Math.cos(e)
  const z = 0.55 * Math.cos(e)
  const y = Math.sin(e)
  const l = Math.hypot(x, y, z)
  out[0] = x / l
  out[1] = y / l
  out[2] = z / l
  return day
}
