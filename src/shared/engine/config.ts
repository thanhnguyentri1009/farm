// Kích thước thế giới (đơn vị: mét)
export const WORLD_SIZE = 120 // cạnh của lưới địa hình
export const WORLD_SEGMENTS = 220 // độ chi tiết địa hình
export const PLAY_RADIUS = 48 // bán kính vùng chơi (có cỏ, đá); xa hơn là đồi núi phong cảnh
export const FAR_SIZE = 240 // chỉ cần bao phủ vành núi (đỉnh xa nhất ~110 m từ gốc)
export const FAR_SEGMENTS = 80  // ô 3 m: đủ mịn cho sườn núi
export const FLAT_RADIUS = 10 // vùng đất phẳng ở giữa để làm nông trại
export const WATER_LEVEL = -0.4 // mặt biển quanh đảo (thấp hơn mặt sông một chút)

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
// Sương thung lũng núi: hơi xanh lam ấm, đủ xa để thấy vách núi
export const FOG_COLOR = '#c0bab2'
export const FOG_NEAR = 80
export const FOG_FAR  = 300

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
export const WORLD_LIMIT = PLAY_RADIUS - 6 // vùng cỏ quanh nông trại; rừng thưa mọc từ đây ra tới bãi biển

// Cây trong thị trấn (tắt tạm, núi bao quanh thay rừng)
export const SHOW_TREES = false

// Hội Mạo Hiểm Giả: cuối đường chợ (x≈36), mặt tiền quay BẮC để người đi từ cửa hang xuống nhìn thẳng vào cửa.
// Gốc toạ độ cục bộ = tâm nhà chính trên mặt sàn tầng 1; kích thước chi tiết ở guildLayout.ts
export const ADVENTURERS_GUILD = { x: 36.5, z: 56, rotY: Math.PI }

// Gian hàng nông trại: ngay trước cổng (ngoài hàng rào), mặt quay về phía thị trấn (+z)
export const FARM_STALL = { x: 4, z: 23, rotY: 0 }
export const SHOP_REACH = 1.2 // đứng cách quầy (tính từ mép) bao nhiêu mét thì vào được cửa hàng

// Hang đá vào hầm ngục: phía đông đảo, trên bãi biển; mặt vòm quay về nông trại (-x)
export const CAVE_ENTRANCE = { x: 48, z: 12, rotY: -Math.PI / 2 }

/*
 * 3 cửa hàng fantasy, nằm trên đất liền (x=36, cách bờ biển ~15m) để không bị trôi nổi.
 * Cave ở x=48 trên vách đá bờ biển — đây là điểm cố định. Shops xếp dọc z về phía nam:
 *   ore (36,18) → weapon (36,28) → pickaxe (36,38)
 * Mặt tiền quay TÂY (rotY=-π/2) → player từ farm đi đông sẽ thấy biển hiệu trực tiếp.
 */
export const ORE_SHOP     = { x: 36, z: 18, rotY: -Math.PI / 2 }
export const WEAPON_SHOP  = { x: 36, z: 28, rotY: -Math.PI / 2 }
export const PICKAXE_SHOP = { x: 36, z: 38, rotY: -Math.PI / 2 }

/*
 * Hầm ngục: nằm xa vùng chơi chính (x=200) để không chồng với nông trại.
 * Phòng chữ nhật, tâm ở (DUNGEON.cx, 0, DUNGEON.cz). Player spawn ở giữa phòng.
 * Vòm thoát ở cạnh nam (+z) để bấm E thoát về trước hang đá.
 */
export const DUNGEON = {
  cx: 200,
  cz: 0,
  width: 40,   // chiều x
  length: 30,  // chiều z
  height: 5.0, // cao tường
}
/** Vị trí spawn nhân vật khi vào dungeon: gần exit phía nam, quay mặt vào sâu phòng */
export const DUNGEON_SPAWN = { x: 200, z: 10, facing: Math.PI }
/** Vị trí vòm exit trong dungeon (tường nam) */
export const DUNGEON_EXIT = { x: 200, z: DUNGEON.cz + DUNGEON.length / 2 - 0.5 }
/** Vị trí trở về farm khi thoát dungeon: đứng trước hang đá, quay mặt vào cave (+x) */
export const FARM_RETURN = { x: CAVE_ENTRANCE.x - 3, z: CAVE_ENTRANCE.z, facing: Math.PI / 2 }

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
