import { HOUSE, LAND } from './config'

/*
 * Dòng sông chảy theo hướng bắc – nam phía sau nhà (phía tây, ngoài hàng rào).
 * Chỉ là dữ liệu và hàm thuần: địa hình khoét lòng sông, mặt nước, va chạm và câu cá đều dùng chung.
 */

export const RIVER = {
  halfWidth: 3.4, // nửa bề rộng mặt nước (m)
  bank: 2.6, // bờ dốc thoải từ mép nước lên mặt đất
  depth: 1.3, // sâu thêm ở giữa dòng
  waterY: -0.32, // cao độ mặt nước
}

/** Tâm dòng sông theo z: uốn lượn nhẹ */
export function riverCenterX(z: number) {
  return -35 + Math.sin(z * 0.045) * 2.2 + Math.sin(z * 0.012 + 2.1) * 3.2
}

/** Khoảng cách ngang tới tâm dòng sông (dòng uốn nhẹ nên coi như theo trục x) */
export function riverDistance(x: number, z: number) {
  return Math.abs(x - riverCenterX(z))
}

/** Điểm (x, z) nằm dưới mặt nước (thêm `pad` để nới / thu mép) */
export function inWater(x: number, z: number, pad = 0) {
  return riverDistance(x, z) < RIVER.halfWidth + pad
}

/**
 * Cao độ mặt đất sau khi khoét lòng sông. `coarse`: lưới thưa ở xa thì khoét rộng hơn để vẫn thấy lòng sông.
 */
export function carveRiver(x: number, z: number, h: number, coarse = false) {
  const hw = RIVER.halfWidth + (coarse ? 4 : 0)
  const bank = RIVER.bank + (coarse ? 6 : 0)
  const d = riverDistance(x, z)
  if (d > hw + bank + 6) return h
  // bờ sông luôn cao hơn mặt nước một chút để nước không tràn ra ngoài
  const floor = RIVER.waterY + 0.25
  const t0 = Math.min(1, Math.max(0, (hw + bank + 6 - d) / 6))
  h = h + (Math.max(h, floor) - h) * t0
  const k = smooth(hw + bank, hw - 0.8, d)
  const bed = RIVER.waterY - 0.2 - RIVER.depth * (1 - smooth(0, hw, d))
  return h + (Math.min(h, bed) - h) * k
}

function smooth(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Cổng phụ ở hàng rào phía tây, ra bến câu */
export const WEST_GATE = { z: 3.5, width: 2.2 }

/** Cổng nhỏ ngay sau lưng nhà, cho lối đi lát đá ra bờ sông */
export const BACK_GATE = { z: HOUSE.z, width: 1.6 }
/** Cổng duy nhất ở hàng rào phía tây: lối sỏi sau nhà ra cầu câu */
export const WEST_GATES = [BACK_GATE]

/**
 * Lối đi lát đá sau nhà: từ tường sau nhà (phía tây) qua cổng sau, uốn nhẹ ra tới mép bờ sông.
 * Hai đoạn (trong và ngoài hàng rào) đều uốn hình sin, đi thẳng qua cổng.
 */
export const BACK_PATH = (() => {
  const start = HOUSE.x - HOUSE.length / 2 - 0.4 // sát tường sau nhà
  const end = riverCenterX(HOUSE.z) + RIVER.halfWidth + 0.5 // mép bờ sông
  return { start, end, z: HOUSE.z }
})()

/** Tâm lối đi sau nhà tại x */
export function backPathZ(x: number) {
  const { start, end, z } = BACK_PATH
  if (x > LAND.x0) return z + Math.sin((Math.PI * (x - start)) / (LAND.x0 - start)) * 0.7
  return z - Math.sin((Math.PI * (x - LAND.x0)) / (end - LAND.x0)) * 0.6
}

/** Khoảng cách tới lối đi sau nhà */
export function backPathDistance(x: number, z: number) {
  if (x > BACK_PATH.start + 0.3 || x < BACK_PATH.end - 0.3) return Infinity
  return Math.abs(z - backPathZ(x))
}

/** Cầu câu (bến gỗ) đâm ra sông, nằm ngay trước cổng lối sỏi */
export const PIER = (() => {
  const z = BACK_GATE.z
  const c = riverCenterX(z)
  // đầu bến gác lên bờ, tới chỗ mặt đất cao ngang mặt ván (bờ dốc thoải nên phải kéo vào khá sâu)
  const shore = c + RIVER.halfWidth + 2.3
  const tip = c + RIVER.halfWidth - 3.4 // đầu bến ngoài sông
  return { z, x0: tip, x1: shore, halfW: 0.85, deckY: RIVER.waterY + 0.38 }
})()

/** Đang đứng trên cầu câu */
export function onPier(x: number, z: number, pad = 0) {
  return x > PIER.x0 - pad && x < PIER.x1 + pad && Math.abs(z - PIER.z) < PIER.halfW + pad
}

/** Lối mòn từ cổng tây ra bến câu: khoảng cách tới đoạn thẳng đó */
export function westPathDistance(x: number, z: number) {
  if (x > LAND.x0 + 0.5 || x < PIER.x1 - 0.5) return Infinity
  return Math.abs(z - PIER.z)
}
