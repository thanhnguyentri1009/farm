// Kích thước thế giới (đơn vị: mét)
export const WORLD_SIZE = 120 // cạnh của lưới địa hình
export const WORLD_SEGMENTS = 220 // độ chi tiết địa hình
export const PLAY_RADIUS = 48 // bán kính vùng chơi (có cỏ, đá); xa hơn là đồi núi phong cảnh
export const FAR_SIZE = 2400 // cạnh lưới địa hình phong cảnh xa (đồng cỏ tới chân trời)
export const FAR_SEGMENTS = 240
export const FLAT_RADIUS = 10 // vùng đất phẳng ở giữa để làm nông trại
export const WATER_LEVEL = -2 // không còn biển; giữ để code cũ (cây) vẫn chạy

// Lưới ô ruộng
export const PLOT_COLS = 8
export const PLOT_ROWS = 8
export const TILE_SIZE = 1.2
export const FENCE_PAD = 0.7 // khoảng cách từ ô ruộng tới hàng rào

export const SEED = 1337

// Mặt trời (dùng chung cho đèn, bóng đổ và phản chiếu nước)
// Hoàng hôn cố định: mặt trời thấp, trùng hướng mặt trời trong ảnh bầu trời (HDRI)
export const SUN_POSITION: [number, number, number] = [83, 16, 56]
export const SUN_COLOR = '#ffb36b'
export const SUN_INTENSITY = 2.6
export const SKY_HDRI = '/assets/hdri/qwantani_sunset_puresky_2k.hdr'
export const FOG_COLOR = '#c4b4b0' // sương chiều nhạt, hơi tím hồng ở chân trời

// Máy yếu / điện thoại thì giảm số ngọn cỏ
export const IS_MOBILE =
  typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) < 900
export const GRASS_COUNT = IS_MOBILE ? 30_000 : 80_000

// Hướng mặt trời (đã chuẩn hoá), dùng cho đèn đi theo nhân vật
const SUN_LEN = Math.hypot(...SUN_POSITION)
export const SUN_DIRECTION = SUN_POSITION.map((v) => v / SUN_LEN) as [number, number, number]

// Nhân vật (góc nhìn thứ ba)
export const PLAYER = {
  eyeHeight: 1.7,
  walkSpeed: 2.6, // m/s
  runSpeed: 6.5,
  start: { x: 0, z: 8, yaw: 0 }, // đứng ở mép nam ruộng, nhìn về phía bắc
}
export const WORLD_LIMIT = PLAY_RADIUS - 6 // giới hạn đi lại (ngoài nữa là đồi dốc)

// Tạm tắt cây cho đỡ lag; đổi thành true để bật lại
export const SHOW_TREES = false

// Quầy cửa hàng: phía tây hàng rào, quay mặt về phía ruộng (+x)
export const SHOP = { x: -8.6, z: 2.5, rotY: Math.PI / 2 }
// Chợ gia súc gia cầm: phía đông nhà kho, quay mặt về phía nam (+z, đón nắng)
export const MARKET = { x: 10, z: -7, rotY: 0 }
// Quầy bán cá: sát hàng rào phía tây, cạnh cổng ra bến câu, quay mặt vào vườn (+x)
export const FISH_SHOP = { x: -21, z: -2.6, rotY: Math.PI / 2 }
export const SHOP_REACH = 1.2 // đứng cách quầy (tính từ mép) bao nhiêu mét thì vào được cửa hàng

// Nhà kho (barn): phía bắc ruộng, mặt trước (cửa lùa) quay về phía ruộng (+z)
export const BARN = { x: 0, z: -12, rotY: 0, width: 6, length: 7 }

// Nhà ở nông trại: phía tây nam ruộng, mặt trước (hiên) quay về hướng mặt trời (+x). Kích thước gồm cả hiên.
export const HOUSE = { x: -13, z: 9, rotY: Math.PI / 2, width: 6.6, length: 6.6 }

// Hàng rào bao quanh khu đất (hình chữ nhật), cổng ở cạnh nam chỗ con đường đi ra
export const LAND = { x0: -24, x1: 22, z0: -21, z1: 20, gateWidth: 2.6 }

/**
 * Lưới ô đất phủ cả khu vườn trong hàng rào: đặt đất ở đâu cũng được.
 * Lưới thẳng hàng với khu ruộng 8×8 cũ (tâm vườn) để ô đã đặt từ trước vẫn giữ nguyên chỗ.
 */
export const GRID = (() => {
  const fx = (-PLOT_COLS * TILE_SIZE) / 2
  const fz = (-PLOT_ROWS * TILE_SIZE) / 2
  const m = 0.6 // chừa mép hàng rào
  const x0 = fx - Math.floor((fx - (LAND.x0 + m)) / TILE_SIZE) * TILE_SIZE
  const z0 = fz - Math.floor((fz - (LAND.z0 + m)) / TILE_SIZE) * TILE_SIZE
  const cols = Math.floor((LAND.x1 - m - x0) / TILE_SIZE)
  const rows = Math.floor((LAND.z1 - m - z0) / TILE_SIZE)
  return { x0, z0, cols, rows, count: cols * rows }
})()
