import { band, blob, join } from './gear.mjs'
import { SYS, alongArm, braid, dye, gold, hex, set, weave } from './paint.mjs'

/* Món đồ dùng chung cho class và dân làng. Đường dẫn tính từ thư mục các gói đã tải (README.md). */

export const ROBE = 'suits02/clothes/donitz_monk_robe'
export const robeTex = { tex: `${ROBE}/robe_brown__diffuse.png`, normal: `${ROBE}/robe__normal_gl.png` }
export const VIK = 'suits02/clothes/rehmanpolanski_viking'
export const ARMOR = 'suits02/clothes/matcreator_mc-scifi-armor_jupiter7'
export const armorTex = { tex: `${ARMOR}/SciFi-Armor_Jupiter7_MAT_color.jpg` }
export const BOOT = 'shoes03/clothes/punkduck_medieval_boots'
export const boots = (color, more = {}) => ({ from: BOOT, tex: `${BOOT}/medievalboots.png`, normal: `${BOOT}/medievalboots_norm.png`, tile: [320, 320], tris: 1500, covers: true, rough: 0.6, paint: dye(color, 0.3), ...more })
export const RIDE = 'shoes03/clothes/punkduck_riding_boots'
export const riding = (color, more = {}) => ({ from: RIDE, tex: `${RIDE}/riding_boots.png`, normal: `${RIDE}/riding_boots_norm.png`, tile: [320, 384], tris: 1500, covers: true, rough: 0.5, paint: dye(color, 0.14, 0.7), ...more })
export const GLOVE = 'gloves01/clothes/toigo_gloves_medium'
export const gloves = (color, more = {}) => ({ from: GLOVE, tile: [384, 256], tris: 2600, covers: true, keepAll: true, rough: 0.55, paint: (c) => { c.lum = 0.5; dye(color, 0.5)(c); weave(c, 0.05) }, ...more })
export const hairDye = (color, ref) => { const d = dye(color, ref, 0.8); return (c) => { c.lum = Math.max(c.lum, ref * 0.42); d(c) } }
export const hairSys = (n, color, ref, more = {}) => ({ from: `${SYS}/hair/${n}`, tex: `${SYS}/hair/${n}/${n}_diffuse.png`, tile: [640, 640], alpha: true, rough: 0.68, twoSided: true, tris: 4500, noShadow: true, aoMin: 0.55, paint: hairDye(color, ref), ...more })
export const elvHair = (n, tex, nrm, color, ref, more = {}) => ({ from: `hair02/hair/${n}`, tex: `hair02/hair/${n}/${tex}`, normal: `hair02/hair/${n}/${nrm}`, tile: [640, 640], alpha: true, rough: 0.48, twoSided: true, tris: 6500, noShadow: true, aoMin: 0.55, paint: hairDye(color, ref), ...more })

export const FEM = { 'eyes/l-eye-scale-incr': 0.35, 'eyes/r-eye-scale-incr': 0.35, 'chin/chin-width-decr': 0.35, 'head/head-oval': 0.4, 'mouth/mouth-angles-up': 0.35, 'nose/nose-scale-horiz-decr': 0.35, 'nose/nose-scale-vert-decr': 0.25, 'mouth/mouth-upperlip-volume-incr': 0.35, 'mouth/mouth-lowerlip-volume-incr': 0.35, 'cheek/l-cheek-bones-incr': 0.25, 'cheek/r-cheek-bones-incr': 0.25 }
export const ELF = { 'ears/l-ear-shape-pointed': 1, 'ears/r-ear-shape-pointed': 1, 'ears/l-ear-scale-vert-incr': 0.4, 'ears/r-ear-scale-vert-incr': 0.4 }
export const MASC = { 'chin/chin-width-incr': 0.35, 'chin/chin-prominent-incr': 0.3, 'head/head-rectangular': 0.35, 'cheek/l-cheek-bones-incr': 0.3, 'cheek/r-cheek-bones-incr': 0.3 }
export const FSKIN = `${SYS}/skins/young_caucasian_female2/young_lightskinned_female_diffuse2.png`
export const MSKIN = `${SYS}/skins/young_caucasian_male/young_lightskinned_male_diffuse.png`
export const MSKIN2 = `${SYS}/skins/young_caucasian_male2/young_lightskinned_male_diffuse2.png`
export const tone = (k) => (c) => { c.r *= k[0]; c.g *= k[1]; c.b *= k[2] }
export const WARM = tone([1, 0.94, 0.9])

/** Áo choàng dài: nhuộm + viền thêu ở gấu và cổ tay */
export const robe = (color, trim, more = {}) => ({
  from: ROBE, ...robeTex, tile: more.tile ?? [1024, 1024], tris: more.tris ?? 6500, covers: true, solid: true, keepAll: true, rough: 0.82,
  paint(c, ctx) {
    dye(color, 0.2, more.contrast ?? 1)(c)
    const y = c.p[1] - ctx.skirt.hemAt(c.p[0], c.p[2])
    braid(c, trim, (y - 0.012) / 0.055, Math.atan2(c.p[0], c.p[2]) * 0.24)
    braid(c, trim, (alongArm(c, ctx.h) + 0.06) / 0.04, Math.atan2(c.p[1], c.p[2]) * 0.2)
    more.extra?.(c, ctx)
  },
})
export const hood = (kind, color, more = {}) => ({ from: `suits02/clothes/donitz_monk_robe_hood${kind}`, ...robeTex, tile: [448, 448], tris: 1700, keepAll: true, rough: 0.82, paint: dye(color, 0.2), ...more })

/** Thắt lưng da + khoá kim loại ở cao độ y (m trên hông) */
export function belt(ctx, on, dy, { h = 0.05, color = '#4a2d1a', metal = '#c9a24e', tilt = 0 } = {}) {
  const c = [0, ctx.joints.hips.z + 0.01], y = ctx.joints.hips.y + dy
  const b = band(on.map((n) => ctx.parts[n]), c, (a) => y + Math.sin(a) * tilt, h, 0.006, [['hips', 0.6], ['spine', 0.4]])
  const z = c[1] + b.R[0]
  const k = blob([0, y, z + 0.008], [0.03, h * 0.62, 0.012], 'hips', 14, 6, 0.55)
  const m = join(b, k)
  return { ...m, tile: [384, 128], tris: 0, rough: 0.55, paint(p) {
    if (p.v > 0.5) return gold(p, metal)
    set(p, hex(color)); weave(p, 0.1)
    const e = (p.v * 2 - 0.02) / 0.96
    if (e > 0.3 && e < 0.34 || e > 0.66 && e < 0.7) p.h -= 0.8
  } }
}
