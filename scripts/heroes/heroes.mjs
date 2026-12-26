import { coif, greatHelm, join, tube } from './gear.mjs'
import { alongArm, braid, brows, dye, eyes, gold, hex, lashes, mail, noise, set, steel, weave } from './paint.mjs'
import { ARMOR, ELF, FEM, FSKIN, MASC, MSKIN, MSKIN2, VIK, WARM, armorTex, belt, boots, elvHair, gloves, hairSys, hood, riding, robe, tone } from './outfits.mjs'

/* Công thức 7 class: dáng người, khuôn mặt, trang phục, màu vẽ */

const TRIS = { head: 5200, hands: 2200, skin: 600 }

export const HEROES = {
  // ─── Kiếm sĩ: áo lưới sắt, giáp vai, áo choàng đỏ ───
  warrior: {
    body: { sex: 'male', height: 1.8, muscle: 0.65, ideal: 0.9, morphs: MASC },
    skin: { tex: MSKIN, tris: TRIS, paint: tone([0.96, 0.92, 0.9]) },
    wear: {
      tunic: { from: `${VIK}_tunic`, tex: `${VIK}_tunic/TUNIC_Viking.png`, tile: [896, 896], tris: 3800, covers: true, solid: true, rough: 0.8, paint: mail('#6a1a22', 2.6) },
      pants: { from: `${VIK}_pants`, tex: `${VIK}_pants/PantsViking.png`, tile: [384, 384], tris: 1300, covers: true, rough: 0.85, paint: dye('#453a34', 0.3) },
      boots: { from: `${VIK}_boots`, tex: `${VIK}_boots/BootsViking.png`, tile: [384, 384], tris: 1600, covers: true, rough: 0.65, paint: dye('#4a3020', 0.36) },
      armor: { from: ARMOR, ...armorTex, tile: [768, 768], tris: 4200, solid: true, metal: 0.9, rough: 0.36, inflate: 0.008, paint: steel('#c3c8d0'), pick: (c, h) => c[1] > h.head('spine03').y },
      gloves: gloves('#3e2818'),
      hair: hairSys('short01', '#4a2f1d', 0.16),
      eyes: eyes('blue'), brows: brows('010', '#3a2618'), lashes: lashes(),
    },
    tuck: [['tunic', ['armor']]],
    make: (ctx) => ({ belt: belt(ctx, ['tunic'], 0.05) }),
    cape: { aoMin: 0.4, gap: 0.05, len: 0.3, wTop: 0.2, wBottom: 0.4, tile: [512, 512], tris: 1200, rough: 0.88, paint(c) { c.lum = 0.5; dye('#8f1f2b', 0.5)(c); weave(c, 0.12); braid(c, '#d9b25a', (c.v - 0.012) / 0.05, c.u * 0.8) } },
  },
  // ─── Cung thủ: áo vải, áo nịt da, mũ trùm hạ, ống tên ───
  ranger: {
    body: { sex: 'female', height: 1.7, muscle: 0.35, ideal: 1, morphs: FEM },
    skin: { tex: FSKIN, tris: TRIS, paint: WARM },
    wear: {
      tunic: { from: `${VIK}_tunic`, tex: `${VIK}_tunic/TUNIC_Viking.png`, tile: [896, 896], tris: 3800, covers: true, solid: true, rough: 0.85, paint: mail('#4d6238', 1, '#5f3d24') },
      pants: { from: 'pants02/clothes/mindfront_female_trousers_1', auto: true, tile: [512, 512], tris: 1700, covers: true, solid: true, rough: 0.8, paint: dye('#4a4230', 0.35, 0.9) },
      boots: riding('#5a3a22'),
      gloves: gloves('#4f3320'),
      cowl: hood('_off', '#3f5a30'),
      hair: hairSys('ponytail01', '#7d3c1e', 0.24),
      eyes: eyes('green'), brows: brows('002', '#6a3417'), lashes: lashes(),
    },
    make: (ctx) => {
      const s = ctx.joints.chest, z = ctx.back(0, s.y) - 0.055
      const at = (t) => [0.13 - t * 0.26, s.y - 0.24 + t * 0.44, z - t * 0.01]
      const body = tube([0, 0.02, 0.5, 0.9, 0.93, 1, 1].map((t) => at(t)).map((p, i) => (i === 6 ? [p[0], p[1] - 0.01, p[2]] : p)), [0.002, 0.036, 0.042, 0.048, 0.054, 0.054, 0.04], 'chest')
      const arrows = [[0, 0], [0.018, 0.012], [-0.018, 0.01], [0.006, -0.02], [-0.012, -0.016]].map(([a, b], i) => { const p = at(0.96), q = at(1.24 + (i % 3) * 0.03); return tube([p, at(1.1), at(1.12), q].map((r) => [r[0] + a, r[1] + a * 0.6, r[2] + b]), [0.0028, 0.0028, 0.0075, 0.0055], 'chest', 5) })
      return { belt: belt(ctx, ['tunic'], 0.05, { tilt: 0.008 }), quiver: { ...join(body, ...arrows), tile: [256, 256], tris: 0, rough: 0.6, paint(c) { if (c.v < 1 / 6) { set(c, hex('#54331d')); weave(c, 0.15) } else set(c, hex(c.v * 6 % 1 > 0.6 ? '#d9d2c0' : '#8a6a44')) } } }
    },
    cape: { aoMin: 0.4, len: 0.72, wTop: 0.17, wBottom: 0.3, folds: 4, tile: [384, 384], tris: 800, rough: 0.9, paint(c) { c.lum = 0.5; dye('#3a522c', 0.5)(c); weave(c, 0.14) } },
  },
  // ─── Pháp sư: áo choàng xanh thêu vàng, tóc bạc, tai nhọn ───
  mage: {
    body: { sex: 'female', height: 1.7, muscle: 0.15, ideal: 1, morphs: { ...FEM, ...ELF } },
    skin: { tex: FSKIN, tris: TRIS, paint: WARM },
    wear: {
      robe: robe('#2c3f86', '#e0b85c'),
      cowl: hood('_off', '#1d2a5e'),
      boots: boots('#3a2c28'),
      hair: elvHair('elvs_hazel_hair', 'elvs_hazel_hair_diffuse.png', 'elvs_hazel_hair_normal.png', '#c4cbe2', 0.5),
      eyes: eyes('lightblue'), brows: brows('002', '#8c8796'), lashes: lashes(),
    },
    make: (ctx) => ({ belt: belt(ctx, ['robe'], 0.07, { h: 0.055, color: '#4a3426', metal: '#e0b85c' }) }),
    skirt: ['robe'],
    hideBody: (p, w, { joints }) => p[1] < joints.hips.y && !/^hand/.test(w[0][0]),
  },
  // ─── Sát thủ: đồ vải quấn tối màu, che nửa mặt ───
  assassin: {
    body: { sex: 'male', height: 1.76, muscle: 0.4, ideal: 1, morphs: MASC },
    skin: { tex: MSKIN2, tris: TRIS, paint: tone([0.95, 0.9, 0.88]) },
    wear: {
      suit: { from: 'suits03/clothes/mindfront_f_ninja', tex: 'suits03/clothes/mindfront_f_ninja/F_Ninja.png', normal: 'suits03/clothes/mindfront_f_ninja/F_Ninja_NRM.png', tile: [1152, 1152], tris: 12000, covers: true, solid: true, rough: 0.8, paint: dye('#4a4350', 0.13, 0.9) },
      bracers: { from: ARMOR, ...armorTex, tile: [384, 384], tris: 1600, metal: 0.85, rough: 0.45, inflate: 0.006, paint: steel('#5a5a64'), pick: (c, h) => Math.abs(c[0]) > h.head('upperarm02.L').x && c[1] > h.head('upperleg01.L').y - 0.1 },
      eyes: eyes('brown'), brows: brows('010', '#1c1618'), lashes: lashes(),
    },
    tuck: [['suit', ['bracers']]],
    make: (ctx) => ({ belt: belt(ctx, ['suit'], 0.05, { color: '#4a1c2c', metal: '#9aa0a8', h: 0.06 }) }),
  },
  // ─── Hộ vệ: giáp tấm toàn thân, mũ trụ ───
  guardian: {
    body: { sex: 'male', height: 1.84, muscle: 0.85, ideal: 0.8, morphs: MASC },
    skin: { tex: MSKIN, tris: TRIS },
    wear: {
      tunic: { from: `${VIK}_tunic`, tex: `${VIK}_tunic/TUNIC_Viking.png`, tile: [768, 768], tris: 3200, covers: true, solid: true, rough: 0.8, paint: mail('#23394f', 2.4) },
      pants: { from: `${VIK}_pants`, tex: `${VIK}_pants/PantsViking.png`, tile: [320, 320], tris: 1200, covers: true, rough: 0.85, paint: dye('#2c323c', 0.3) },
      boots: { from: `${VIK}_boots`, tex: `${VIK}_boots/BootsViking.png`, tile: [256, 256], tris: 1200, covers: true, rough: 0.65, paint: dye('#3a2c22', 0.3) },
      armor: { from: ARMOR, ...armorTex, tile: [1024, 1024], tris: 8000, solid: true, metal: 0.92, rough: 0.34, inflate: 0.008, paint: steel('#a9b8c8') },
      gloves: gloves('#2e2620'),
    },
    make: (ctx) => {
      const helm = greatHelm(ctx.h)
      const neck = coif([ctx.parts.armor, ctx.parts.tunic], ctx.joints, helm.eyeY - 0.12)
      return {
        belt: belt(ctx, ['tunic'], 0.05, { color: '#3e2c1e', metal: '#d8c27a' }),
        neck: { ...neck, tile: [512, 128], tris: 0, twoSided: true, metal: 0.85, rough: 0.45, paint(c) { const a = Math.sin(c.u * 420) * Math.sin(c.v * 90 + (Math.floor(c.u * 134) % 2) * 1.6); const l = 0.3 + 0.3 * a; set(c, [l, l, l * 1.04]); c.h += a * 1.2 } },
        helm: { ...helm, tile: [640, 448], tris: 0, covers: true, solid: true, keepAll: true, metal: 0.92, rough: 0.34, paint(c) {
          c.lum = 0.5 + 0.25 * (noise(c.p[0] * 60 + 9, c.p[1] * 60) - 0.5)
          steel('#a9b8c8')(c)
          const front = c.p[2] > helm.cz, y = c.p[1] - helm.eyeY, x = Math.abs(c.p[0])
          const brass = front && (x < 0.0075 && y < 0.1 || Math.abs(y - 0.03) < 0.008) || Math.abs(c.p[1] - helm.bottom) < 0.01
          if (brass) { gold(c, '#cfa658'); c.h += 1.2 }
          if (front && Math.abs(y) < 0.0065 && x > 0.012 && x < 0.075) { set(c, [0.005, 0.005, 0.006]); c.metal = 0; c.rough = 1; c.h -= 2 }
          const gx = (x - 0.026) / 0.014, gy = (y + 0.05) / 0.016
          if (front && gx > -0.5 && gx < 2.5 && gy > -3.5 && gy < 0.5 && Math.hypot(gx - Math.round(gx), gy - Math.round(gy)) < 0.2) { set(c, [0.008, 0.008, 0.01]); c.metal = 0; c.rough = 1; c.h -= 1.5 }
        } },
      }
    },
    tuck: [['tunic', ['armor']], ['pants', ['armor', 'boots']], ['boots', ['armor']]],
    hideBody: (p, w) => /^(head|lid)$/.test(w[0][0]),
  },
  // ─── Triệu hồi sư: áo tím sẫm, mũ trùm kéo lên, râu ───
  summoner: {
    body: { sex: 'male', height: 1.78, muscle: 0.1, ideal: 0.8, morphs: { ...MASC, 'cheek/l-cheek-volume-decr': 0.7, 'cheek/r-cheek-volume-decr': 0.7 } },
    skin: { tex: MSKIN2, tris: TRIS, paint: tone([0.93, 0.9, 0.94]) },
    wear: {
      robe: robe('#432a5e', '#b79ae6'),
      hood: hood('', '#2c1a44', { tris: 2000, tile: [512, 512] }),
      boots: boots('#2a2028'),
      beard: { from: 'bodyparts05/clothes/rehmanpolanski_beard_viking', auto: true, tile: [320, 320], alpha: true, twoSided: true, noShadow: true, tris: 1800, rough: 0.7, paint: dye('#2c2230', 0.35) },
      eyes: eyes('ice'), brows: brows('010', '#241b28'), lashes: lashes(),
    },
    make: (ctx) => ({ belt: belt(ctx, ['robe'], 0.07, { h: 0.055, color: '#2e2030', metal: '#b9a6e6' }) }),
    skirt: ['robe'],
    hideBody: (p, w, { joints }) => p[1] < joints.hips.y && !/^hand/.test(w[0][0]),
  },
  // ─── Tư tế: áo trắng viền vàng, dải khăn lễ, trâm vàng ───
  healer: {
    body: { sex: 'female', height: 1.69, muscle: 0.1, ideal: 1, morphs: FEM },
    skin: { tex: FSKIN, tris: TRIS, paint: WARM },
    wear: {
      robe: robe('#ddd6c6', '#c8962f', { contrast: 0.45, aoMin: 0.5, extra(c, ctx) {
        // dải khăn lễ vàng chạy dọc trước ngực
        const x = Math.abs(c.p[0]), low = ctx.skirt.hem + 0.12
        if (c.n[2] > 0.25 && c.p[1] > low && x < 0.085 && Math.abs(alongArm(c, ctx.h)) > 0) braid(c, '#d3a63f', (x - 0.045) / 0.036, c.p[1])
      } }),
      boots: boots('#a98d5c'),
      hair: hairSys('braid01', '#dba468', 0.26),
      eyes: eyes('blue'), brows: brows('002', '#a8823e'), lashes: lashes(),
    },
    make: (ctx) => ({ belt: belt(ctx, ['robe'], 0.07, { h: 0.055, color: '#b98f3a', metal: '#e0b85c' }) }),
    skirt: ['robe'],
    hideBody: (p, w, { joints }) => p[1] < joints.hips.y && !/^hand/.test(w[0][0]),
  },
}
