/* Cọ vẽ texture: nhuộm vải, thép, vàng, chỉ thêu, thớ vải. `c` = điểm ảnh (màu, vị trí 3D, nhám, kim loại, độ cao). */

export const SYS = 'makehuman_system_assets'
export const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255)
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
export const set = (c, rgb, k = 1) => { c.r += (rgb[0] - c.r) * k; c.g += (rgb[1] - c.g) * k; c.b += (rgb[2] - c.b) * k }

/** Nhuộm: giữ sáng tối của ảnh gốc (chia cho độ sáng trung bình `ref`), thay màu */
export const dye = (color, ref, contrast = 1) => { const q = hex(color); return (c) => { const l = Math.pow(clamp(c.lum / ref, 0, 2.4), contrast); c.r = q[0] * l; c.g = q[1] * l; c.b = q[2] * l } }

const h2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }
/** Nhiễu mượt 2D */
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v)
  return (h2(i, j) * (1 - a) + h2(i + 1, j) * a) * (1 - b) + (h2(i, j + 1) * (1 - a) + h2(i + 1, j + 1) * a) * b
}
/** Thớ vải / vân da: loang màu nhẹ + hạt nổi */
export function weave(c, k) {
  const x = (c.p[0] + c.p[2]) * 1, y = c.p[1]
  const big = noise(x * 22, y * 22) - 0.5, fine = noise(x * 420, y * 420) - 0.5
  const l = 1 + (big * 0.9 + fine * 0.5) * k * 2
  c.r *= l; c.g *= l; c.b *= l; c.h += fine * k * 3
}
export function grime(c) { const n = smooth(0.55, 0.8, noise(c.p[0] * 34 + 5, c.p[1] * 34)); c.r *= 1 - n * 0.2; c.g *= 1 - n * 0.24; c.b *= 1 - n * 0.26; c.rough += n * 0.12 }

/** Thép rèn: giữ vết xước của ảnh gốc, mảng da (nâu) trong ảnh giữ nguyên là da */
export const steel = (color) => { const q = hex(color); return (c) => {
  if (c.r > c.b * 1.35 && c.lum > 0.03) { c.metal = 0; c.rough = 0.6; c.r *= 0.8; c.g *= 0.8; c.b *= 0.8; return }
  const l = clamp(0.42 + c.lum * 0.85, 0.42, 1.15)
  set(c, q.map((x) => x * l))
  c.rough = clamp(0.5 - c.lum * 0.28 + (noise(c.p[0] * 90, c.p[1] * 90) - 0.5) * 0.16, 0.2, 0.7)
  c.h += c.lum * 0.8
} }
export const gold = (c, color) => { const l = 0.9 + 0.2 * noise(c.p[0] * 200, c.p[1] * 200); set(c, hex(color).map((x) => x * l)); c.metal = 0.92; c.rough = 0.32 }

/** Chỉ thêu kim loại: hoa văn bện nổi, `s` = vị trí ngang dải (0..1), `u` = dọc dải (m) */
export function braid(c, color, s, u, k = 1) {
  if (s <= 0 || s >= 1) return
  const edge = smooth(0, 0.12, s) * smooth(1, 0.88, s)
  const rail = s < 0.2 || s > 0.8 ? 1 : 0
  const a = Math.sin(u * 190) * 0.24
  const m = clamp(Math.max(1 - Math.abs(s - 0.5 - a) * 7, 1 - Math.abs(s - 0.5 + a) * 7, rail)) * edge * k
  if (m <= 0) return
  set(c, hex(color).map((x) => x * (0.65 + 0.5 * m)), m)
  c.metal = Math.max(c.metal, 0.85 * m); c.rough += (0.38 - c.rough) * m; c.h += m * 0.7
}

/** Khoảng cách dọc cánh tay tính từ cổ tay (m, dương = phía bàn tay), ở tư thế chữ A; −1 nếu là thân áo */
export function alongArm(c, h) {
  const s = c.p[0] > 0 ? 'L' : 'R'
  const w = h.head(`wrist.${s}`), e = h.head(`lowerarm01.${s}`)
  const d = w.clone().sub(e).normalize()
  const x = c.p[0] - w.x, y = c.p[1] - w.y, z = c.p[2] - w.z
  const s0 = x * d.x + y * d.y + z * d.z
  return Math.hypot(x - d.x * s0, y - d.y * s0, z - d.z * s0) < 0.11 ? s0 : -1
}

export const eyes = (color) => ({ from: `${SYS}/eyes/low-poly`, tex: `${SYS}/eyes/materials/${color}_eye.png`, tile: [128, 128], rough: 0.12, noShadow: true, keepAll: true })
export const brows = (n, color) => ({ from: `${SYS}/eyebrows/eyebrow${n}`, tex: `${SYS}/eyebrows/eyebrow${n}/eyebrow${n}.png`, tile: [320, 96], alpha: true, rough: 0.8, noAo: true, noShadow: true, twoSided: true, paint: (c) => { set(c, hex(color)); c.a = Math.min(1, c.a * 2.6) } })
export const lashes = (n = '01') => ({ from: `${SYS}/eyelashes/eyelashes${n}`, tex: `${SYS}/eyelashes/eyelashes${n}/eyelashes${n}.png`, tile: [320, 112], alpha: true, rough: 0.8, noAo: true, noShadow: true, twoSided: true, paint: (c) => { c.a = Math.min(1, c.a * 1.05); c.r += 0.06; c.g += 0.04; c.b += 0.03 } })

/** Áo Viking: vùng lưới sắt thành kim loại, phần vải nhuộm màu */
export const mail = (cloth, bright, leather) => (c) => {
  const v = 1 - c.v, u = c.u
  const box = v > 0.15 && v < 0.458 && ((u > 0.085 && u < 0.352) || (u > 0.532 && u < 0.838))
  const core = v > 0.21 && ((u > 0.115 && u < 0.32) || (u > 0.565 && u < 0.805))
  if (leather) {
    // áo giáp da khâu ô trám, đinh tán ở các giao điểm
    if (box) {
      c.lum = 0.5; dye(leather, 0.5)(c); weave(c, 0.13); grime(c); c.rough = 0.52
      const a = (c.u * 44 + v * 44) % 1, b = (c.u * 44 - v * 44 + 60) % 1
      const seam = Math.min(Math.abs(a - 0.5), Math.abs(b - 0.5))
      if (seam < 0.05) { c.r *= 0.6; c.g *= 0.6; c.b *= 0.6; c.h -= 1.4 }
      if (Math.hypot(a - 0.5, b - 0.5) < 0.11) { gold(c, '#8f8a80'); c.h += 1 }
    } else dye(cloth, 0.15, 0.6)(c)
    return
  }
  if (box && (c.g > c.r * 0.98 || core)) {
    const l = clamp(0.1 + c.lum * bright, 0.1, 0.85)
    set(c, [l, l * 1.01, l * 1.04]); c.metal = 0.85; c.rough = 0.45; c.h += c.lum * 3
  } else dye(cloth, 0.17, 0.8)(c)
}
