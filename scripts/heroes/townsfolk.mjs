import { blob, join } from './gear.mjs'
import { SYS, braid, brows, clamp, dye, eyes, hex, lashes, mail, noise, set, steel, weave } from './paint.mjs'
import { ARMOR, FEM, FSKIN, MASC, MSKIN, MSKIN2, VIK, WARM, armorTex, belt, boots, elvHair, gloves, hairSys, hood, riding, robe, tone } from './outfits.mjs'

/*
 * Dân làng và chủ tiệm. `lite`: ảnh 1024, khoảng 7 nghìn tam giác mỗi người (bằng nhân vật chibi cũ),
 * vì cả chục người cùng hiện trong thị trấn.
 */

const TRIS = { head: 1900, hands: 640, skin: 200 }
const skin = (tex, paint) => ({ tex, tris: TRIS, paint, tile: { head: [640, 1152], hands: [320, 160], skin: [160, 160] } })
const face = (color, brow, tint) => ({ eyes: eyes(color), brows: brows(brow, tint), lashes: lashes() })
/** Nét mặt hiền: đầu chân mày nhướng lên, khoé miệng nhếch lên */
const KIND = { 'eyebrows/eyebrows-angle-up': 1, 'eyebrows/eyebrows-trans-up': 0.4, 'mouth/mouth-angles-up': 0.6 }
const OLD = { 'cheek/l-cheek-volume-decr': 0.5, 'cheek/r-cheek-volume-decr': 0.5 }

/** Vải trơn: bỏ hoa văn lưới sắt và huy hiệu của ảnh gốc, chỉ loang nhẹ và thêm sợi dệt */
const cloth = (color, extra) => { const d = dye(color, 0.5); return (c, ctx) => { c.lum = 0.42 + 0.12 * noise(c.p[0] * 14 + 3, c.p[1] * 14) + clamp(c.lum - 0.3, -0.3, 0.3) * 0.06; c.metal = 0; d(c); weave(c, 0.12); extra?.(c, ctx) } }
const tunic = (paint) => ({ from: `${VIK}_tunic`, tex: `${VIK}_tunic/TUNIC_Viking.png`, tile: [768, 768], tris: 1500, covers: true, solid: true, rough: 0.86, paint })
const pants = (color) => ({ from: `${VIK}_pants`, tex: `${VIK}_pants/PantsViking.png`, tile: [320, 320], tris: 560, covers: true, rough: 0.88, paint: dye(color, 0.3) })
const shoes = (color) => ({ from: `${VIK}_boots`, tex: `${VIK}_boots/BootsViking.png`, tile: [288, 288], tris: 620, covers: true, rough: 0.7, paint: dye(color, 0.36) })
const DRESS = 'dress03/clothes/punkduck_medieval_dress'
const dress = (paint) => ({ from: DRESS, auto: true, tile: [896, 896], tris: 2700, covers: true, solid: true, keepAll: true, rough: 0.86, paint })
const beard = (color) => ({ from: 'bodyparts05/clothes/rehmanpolanski_beard_viking', auto: true, tile: [256, 256], alpha: true, twoSided: true, noShadow: true, tris: 700, rough: 0.75, paint: dye(color, 0.35) })
const hair = (n, color, ref, more) => hairSys(n, color, ref, { tris: 1500, tile: [448, 448], ...more })
const bun = (color, ref) => elvHair('elvs_braid_bun', 'bunstex12.png', 'normalsbuns.png', color, ref, { tris: 1500, tile: [448, 448], rough: 0.7 })
const legs = (p, w, { joints }) => p[1] < joints.hips.y && !/^hand/.test(w[0][0])

/** Váy: thân váy một màu, phần lót / tay áo trắng của ảnh gốc giữ màu vải mộc, viền thêu ở cổ và gấu */
const gown = (color, under, trim) => dress((c, ctx) => {
  const red = c.r > c.g * 1.6
  const pale = !red && Math.min(c.r, c.g, c.b) > 0.35
  if (red) dye(color, 0.3, 0.8)(c)
  else if (pale) dye(under, 0.75, 0.8)(c)
  else set(c, hex(trim), 0.55)
  weave(c, 0.1)
  braid(c, trim, (c.p[1] - ctx.skirt.hemAt(c.p[0], c.p[2]) - 0.012) / 0.045, Math.atan2(c.p[0], c.p[2]) * 0.24)
})

/** Mũ sắt vành rộng của lính gác */
function kettleHat(h) {
  const eye = h.head('eye.L'), top = Math.max(...h.body().v.filter((p) => Math.abs(p[0]) < 0.1).map((p) => p[1]))
  const y = eye.y + 0.062, z = eye.z - 0.085
  return join(blob([0, y, z], [0.094, top - y + 0.02, 0.116], 'head', 18, 10), blob([0, y + 0.002, z], [0.15, 0.011, 0.172], 'head', 22, 6, 0.8))
}

export const TOWNSFOLK = {
  // ─── Lính gác: áo lưới sắt, giáp ngực, mũ vành ───
  guard: {
    lite: true,
    body: { sex: 'male', height: 1.8, muscle: 0.6, ideal: 0.8, morphs: MASC },
    skin: skin(MSKIN2, tone([0.95, 0.9, 0.88])),
    wear: {
      tunic: tunic(mail('#2f4f7a', 2.4)),
      pants: pants('#38343a'), boots: shoes('#3a2a1e'),
      armor: { from: ARMOR, ...armorTex, tile: [512, 512], tris: 1500, solid: true, metal: 0.9, rough: 0.42, inflate: 0.008, paint: steel('#aab0b8'), pick: (c, h) => c[1] > h.head('spine03').y },
      hair: hair('short01', '#2a201a', 0.16, { tris: 500, under: ['hat'] }),
      ...face('brown', '010', '#241a14'),
    },
    tuck: [['tunic', ['armor']]],
    make: (ctx) => ({ belt: belt(ctx, ['tunic'], 0.05), hat: { ...kettleHat(ctx.h), tile: [320, 256], tris: 0, metal: 0.9, rough: 0.4, solid: true, paint(c) { c.lum = 0.5; steel('#a4abb4')(c) } } }),
  },
  // ─── Nữ thợ giáp / cai ngục: áo da ô trám ───
  armorer: {
    lite: true,
    body: { sex: 'female', height: 1.74, muscle: 0.6, ideal: 0.85, morphs: { ...FEM, ...KIND } },
    skin: skin(`${SYS}/skins/middleage_caucasian_female/middleage_lightskinned_female_diffuse.png`, WARM),
    wear: {
      tunic: tunic(mail('#46606e', 1, '#6a4428')),
      pants: pants('#3f3a36'), boots: shoes('#4a3222'), gloves: gloves('#4a3222', { tris: 700, tile: [320, 192] }),
      hair: bun('#8a5a34', 0.62),
      ...face('green', '002', '#6e4526'),
    },
    make: (ctx) => ({ belt: belt(ctx, ['tunic'], 0.05) }),
  },
  // ─── Thợ rèn: lực lưỡng, râu rậm, tạp dề da ───
  smith: {
    lite: true,
    body: { sex: 'male', height: 1.79, muscle: 0.95, ideal: 0.6, morphs: { ...MASC, ...KIND } },
    skin: skin(`${SYS}/skins/middleage_caucasian_male/middleage_lightskinned_male_diffuse.png`, tone([0.95, 0.86, 0.8])),
    wear: {
      tunic: tunic(cloth('#8d7c62', (c, ctx) => {
        const y = c.p[1] - ctx.joints.hips.y, x = Math.abs(c.p[0])
        if (c.p[2] < ctx.joints.hips.z || y > 0.36 || x > (y > 0.12 ? 0.115 : 0.17)) return
        set(c, hex('#5a3820').map((v) => v * (0.8 + c.lum * 0.4))); weave(c, 0.1); c.rough = 0.6; c.h += 1
        const edge = Math.min(0.36 - y, (y > 0.12 ? 0.115 : 0.17) - x)
        if (edge < 0.012 && edge > 0.008) { c.r *= 1.7; c.g *= 1.6; c.b *= 1.4 }
      })),
      pants: pants('#4a4038'), boots: shoes('#3a281c'), gloves: gloves('#5a3c26', { tris: 700, tile: [320, 192] }),
      beard: beard('#3a2417'), hair: hair('short04', '#3a2417', 0.18),
      ...face('brown', '010', '#2c1c12'),
    },
    make: (ctx) => ({ belt: belt(ctx, ['tunic'], 0.05, { h: 0.045 }) }),
  },
  // ─── Lái buôn: áo thêu đỏ rượu, hơi đẫy đà ───
  merchant: {
    lite: true,
    body: { sex: 'male', height: 1.72, muscle: 0.3, weight: 0.45, ideal: 0.4, morphs: { 'cheek/l-cheek-volume-incr': 0.5, 'cheek/r-cheek-volume-incr': 0.5, ...KIND } },
    skin: skin(MSKIN, tone([0.98, 0.9, 0.86])),
    wear: {
      shirt: { from: 'shirts02/clothes/elvs_male_boho_top1', auto: true, tile: [768, 768], tris: 1500, covers: true, solid: true, rough: 0.82, paint(c) { if (Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) < 0.09) { c.lum = 0.5 + clamp(c.lum - 0.1, -0.08, 0.3); dye('#7a2e42', 0.5)(c); weave(c, 0.12) } } },
      pants: pants('#4a3f52'), boots: shoes('#4a3020'),
      moustache: { from: 'bodyparts05/clothes/rehmanpolanski_moustache_viking', auto: true, tile: [192, 128], alpha: true, twoSided: true, noShadow: true, tris: 260, rough: 0.75, paint: dye('#5a3822', 0.35) },
      hair: hair('short02', '#5a3822', 0.22),
      ...face('green', '010', '#472c1a'),
    },
    tuck: [['pants', ['shirt']]],
    make: (ctx) => ({ belt: belt(ctx, ['shirt'], 0.05, { color: '#4a2d1a' }) }),
  },
  // ─── Học giả: áo dài tím than, râu bạc ───
  scholar: {
    lite: true,
    body: { sex: 'male', height: 1.75, muscle: 0.1, ideal: 0.6, old: 0.75, morphs: { ...MASC, ...OLD, ...KIND } },
    skin: skin(`${SYS}/skins/old_caucasian_male/old_lightskinned_male_diffuse.png`),
    wear: {
      robe: robe('#4a2c58', '#d6b25e', { tris: 2700, tile: [896, 896] }), cowl: hood('_off', '#38204a', { tris: 600, tile: [320, 320] }), boots: boots('#2e2420', { tris: 420, tile: [224, 224] }),
      beard: beard('#d2cec6'), hair: hair('short04', '#cfcbc4', 0.18),
      ...face('lightblue', '010', '#b5b0a8'),
    },
    make: (ctx) => ({ belt: belt(ctx, ['robe'], 0.07, { color: '#3c2a20', metal: '#d6b25e' }) }),
    skirt: ['robe'], hideBody: legs,
  },
  // ─── Bà lão bán thuốc: áo dài xanh rêu, tóc bạc búi ───
  elder: {
    lite: true,
    body: { sex: 'female', height: 1.6, muscle: 0.1, ideal: 0.5, old: 0.8, morphs: { ...OLD, ...KIND } },
    skin: skin(`${SYS}/skins/old_caucasian_female/old_lightskinned_female_diffuse.png`),
    wear: {
      robe: robe('#50623e', '#c9b27a', { tris: 2700, tile: [896, 896] }), cowl: hood('_off', '#6e4a3a', { tris: 600, tile: [320, 320] }), boots: boots('#3e3026', { tris: 420, tile: [224, 224] }),
      hair: bun('#b4b0aa', 0.68),
      ...face('grey', '002', '#a5a098'),
    },
    make: (ctx) => ({ belt: belt(ctx, ['robe'], 0.07, { color: '#5a4028' }) }),
    skirt: ['robe'], hideBody: legs,
  },
  // ─── Bà chủ trạm thu mua: váy xanh cổ vịt ───
  matron: {
    lite: true,
    body: { sex: 'female', height: 1.66, muscle: 0.3, weight: 0.35, ideal: 0.6, morphs: { ...FEM, 'cheek/l-cheek-volume-incr': 0.4, 'cheek/r-cheek-volume-incr': 0.4, ...KIND } },
    skin: skin(`${SYS}/skins/middleage_caucasian_female/middleage_lightskinned_female_diffuse.png`, WARM),
    wear: { dress: gown('#2f6a68', '#e4dac4', '#c9a35a'), boots: boots('#4a3424', { tris: 420, tile: [224, 224] }), hair: bun('#4e2f20', 0.55), ...face('brown', '002', '#3e2416') },
    make: (ctx) => ({ belt: belt(ctx, ['dress'], 0.07, { h: 0.04 }) }),
    skirt: ['dress'], hideBody: legs,
  },
  // ─── Lữ khách / phu xe: mũ rộng vành, áo khoác vai ───
  traveler: {
    lite: true,
    body: { sex: 'male', height: 1.78, muscle: 0.45, ideal: 0.8, morphs: { ...MASC, ...KIND } },
    skin: skin(MSKIN2, tone([0.95, 0.88, 0.82])),
    wear: {
      tunic: tunic(cloth('#8a7350')), pants: pants('#4e4436'), boots: riding('#5a3a22', { tris: 560, tile: [256, 320] }),
      hat: { from: 'hats03/clothes/culturalibre_cl_don_quixote_hat', auto: true, tile: [320, 320], tris: 420, twoSided: true, solid: true, rough: 0.85, inflate: 0.014, paint(c) { c.lum = 0.5; dye('#5a4530', 0.5)(c); weave(c, 0.2) } },
      hair: hair('short02', '#4a3224', 0.22, { tris: 800, under: ['hat'] }),
      ...face('green', '010', '#3a281c'),
    },
    tuck: [['pants', ['boots']]],
    make: (ctx) => ({ belt: belt(ctx, ['tunic'], 0.05) }),
    cape: { aoMin: 0.4, len: 0.62, wTop: 0.17, wBottom: 0.3, folds: 3, tile: [320, 320], tris: 300, rough: 0.92, paint(c) { c.lum = 0.5; dye('#5e4e3a', 0.5)(c); weave(c, 0.16) } },
  },
  // ─── Cô gái làng: váy xanh dương, tóc vàng ───
  villager: {
    lite: true,
    body: { sex: 'female', height: 1.67, muscle: 0.2, ideal: 0.95, morphs: { ...FEM, ...KIND } },
    skin: skin(FSKIN, WARM),
    wear: { dress: gown('#3f6c94', '#ece4d2', '#d8b468'), boots: boots('#5a3e28', { tris: 420, tile: [224, 224] }), hair: hair('braid01', '#cf9a55', 0.26, { tris: 3600 }), ...face('blue', '002', '#96703a') },
    make: (ctx) => ({ belt: belt(ctx, ['dress'], 0.07, { h: 0.035 }) }),
    skirt: ['dress'], hideBody: legs,
  },
  // ─── Chàng trai làng: áo vải mộc, da ngăm ───
  villager2: {
    lite: true,
    body: { sex: 'male', height: 1.76, muscle: 0.5, ideal: 0.9, race: 'african', morphs: KIND },
    skin: skin(`${SYS}/skins/young_african_male/young_darkskinned_male_diffuse.png`),
    wear: { tunic: tunic(cloth('#a8623a')), pants: pants('#4a5240'), boots: shoes('#4a3222'), hair: hair('afro01', '#1e1613', 0.16, { auto: true }), ...face('brown', '010', '#15100d') },
    make: (ctx) => ({ belt: belt(ctx, ['tunic'], 0.05) }),
  },
}
