/** Xe đạp bán ở tiệm xe đạp trong thị trấn. Chỉ là dữ liệu (không import store để tránh vòng lặp). */

export type BikeId = 'oldbike' | 'cruiser' | 'racer'

export type BikeInfo = {
  name: string
  icon: string // SVG data URI theo màu khung
  color: string // màu khung xe
  price: number
  level: number // cấp cần đạt để mua
  speed: number // tốc độ đạp (m/s); chạy bộ là 6.5
  basket: boolean // giỏ trước tay lái
  note: string
}

/** Icon xe đạp (data URI), khung theo màu xe. Không cần DOM — chỉ nối chuỗi. */
function bikeSvg(frame: string): string {
  const s =
    `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">` +
    `<g fill="none" stroke-linecap="round" stroke-linejoin="round">` +
    `<circle cx="11" cy="32" r="8" stroke="#2b2b2b" stroke-width="3"/>` +
    `<circle cx="37" cy="32" r="8" stroke="#2b2b2b" stroke-width="3"/>` +
    `<path d="M11 32 L20 18 L33 18 L37 32 M20 18 L24 32 L33 18 M24 32 L11 32" stroke="${frame}" stroke-width="3"/>` +
    `<path d="M17 14 H24 M33 18 L31 11 H36" stroke="#3a3a3a" stroke-width="2.5"/>` +
    `</g></svg>`
  return `data:image/svg+xml,${encodeURIComponent(s)}`
}

const bike = (b: Omit<BikeInfo, 'icon'>): BikeInfo => ({ ...b, icon: bikeSvg(b.color) })

export const BIKES: Record<BikeId, BikeInfo> = {
  oldbike: bike({ name: 'Old bicycle', color: '#3f6fb5', price: 300, level: 1, speed: 7.5, basket: false, note: 'A trusty second-hand ride · 7.5 m/s' }),
  cruiser: bike({ name: 'Town cruiser', color: '#d2564b', price: 1200, level: 3, speed: 9, basket: true, note: 'Comfy, with a front basket · 9 m/s' }),
  racer: bike({ name: 'Racing bike', color: '#f0c22e', price: 4000, level: 6, speed: 11.5, basket: false, note: 'Light and very fast · 11.5 m/s' }),
}
export const BIKE_IDS = Object.keys(BIKES) as BikeId[]
