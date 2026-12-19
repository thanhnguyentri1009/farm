// Kích thước thế giới (đơn vị: mét)
export const WORLD_HALF = 1600 // nửa cạnh của địa hình (bao cả dãy núi)
export const WORLD_SEGMENTS = 400 // số ô lưới; lưới dày ở giữa, thưa dần ra núi
export const FOOTHILLS_START = 170 // từ đây đất bắt đầu nhô thành đồi
export const MOUNTAIN_START = 360 // từ đây là dãy núi bao quanh thung lũng

// Lưới ô ruộng
export const PLOT_COLS = 24
export const PLOT_ROWS = 24
export const TILE_SIZE = 1.2
export const FIELD_PAD = 1.2 // viền đất quanh khu ruộng

export const SEED = 1337

/**
 * Các khu vực trong thế giới. Nông trại ở gốc toạ độ;
 * thành phố (sau này làm khu mua sắm) ở phía bắc, nối bằng đường nhánh.
 */
export const ZONES = {
  farm: { x: 0, z: 0 },
  city: { x: 105, z: -270 },
}

// Mặt trời: hướng chiếu sáng (bóng đổ đi theo người chơi)
export const SUN_DIRECTION: [number, number, number] = [0.6, 0.55, 0.4]

// Nhân vật (góc nhìn thứ ba)
export const PLAYER = {
  eyeHeight: 1.7,
  walkSpeed: 2.6, // m/s
  runSpeed: 6.5,
  start: { x: 0, z: 19, yaw: 0 }, // đứng ở mép nam ruộng, nhìn về phía bắc
}

// Máy yếu / điện thoại thì giảm số ngọn cỏ
export const IS_MOBILE =
  typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) < 900
export const GRASS_COUNT = IS_MOBILE ? 35_000 : 120_000
export const GRASS_RADIUS = 60 // cỏ 3D chỉ mọc quanh nông trại, xa hơn chỉ còn texture

// Bật / tắt từng phần cảnh
export const SHOW_TREES = false // tạm tắt cây cho đỡ lag
export const SHOW_CITY = false // các toà nhà thành phố ở xa (đang tắt)
