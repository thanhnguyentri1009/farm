import { blob, coif, greatHelm, join, tube } from './gear.mjs'
import { SYS, brows, clamp, dye, eyes, grime, hex, mail, noise, set, steel, weave } from './paint.mjs'
import { ARMOR, MASC, MSKIN2, ROBE, VIK, armorTex, belt, hood, robe } from './outfits.mjs'

/* Quái dáng người: goblin, quỷ, phù thuỷ, hiệp sĩ rỗng, xác thợ mỏ. Bản `lite` như dân làng. */

const TRIS = { head: 2400, hands: 900, skin: 2600 }
const both = (o) => Object.fromEntries(Object.entries(o).flatMap(([k, v]) => { const [d, n] = k.split('/'); return [[`${d}/l-${n}`, v], [`${d}/r-${n}`, v]] }))
/** Mặt goblin: tai to nhọn chìa ngang, mũi dài khoằm, cằm nhô, má hóp, hốc mắt sâu */
const GOBLIN = {
  ...both({ 'ears/ear-scale-incr': 2.4, 'ears/ear-shape-pointed': 1.7, 'ears/ear-wing-incr': 1.4, 'ears/ear-scale-depth-incr': 1.2, 'cheek/cheek-volume-decr': 1, 'cheek/cheek-bones-incr': 1, 'eyes/eye-bag-incr': 0.8 }),
  'nose/nose-scale-depth-incr': 1.7, 'nose/nose-scale-vert-incr': 0.9, 'nose/nose-hump-incr': 1.4, 'nose/nose-point-down': 1.2, 'nose/nose-width3-incr': 0.8,
  'chin/chin-prominent-incr': 1.2, 'chin/chin-triangle': 0.7, 'mouth/mouth-scale-horiz-incr': 1.2, 'mouth/mouth-angles-down': 0.6, 'eyebrows/eyebrows-angle-down': 1.4, 'eyebrows/eyebrows-trans-down': 1, 'head/head-age-incr': 0.8,
}
const OLDSKIN = `${SYS}/skins/old_caucasian_male/old_lightskinned_male_diffuse.png`
/** Da sần: nhuộm theo độ sáng, loang đậm nhạt, đốm; `warm` = màu ửng ở mũi, tai, khớp */
const hide = (color, warm, ref = 0.8) => { const d = dye(color, ref, 1.35), w = hex(warm); return (c) => {
  d(c)
  const n = noise(c.p[0] * 22 + 3, c.p[1] * 22 + c.p[2] * 9), m = noise(c.p[0] * 90, c.p[1] * 90 + 7)
  const k = 0.72 + n * 0.5; c.r *= k; c.g *= k; c.b *= k
  if (m > 0.8) { c.r *= 0.72; c.g *= 0.72; c.b *= 0.72 }
  set(c, w, clamp((n - 0.55) * 1.2, 0, 0.35)); c.h += (m - 0.5) * 0.8; c.rough = 0.6
} }
const skin = (color, warm, ref) => ({ tex: OLDSKIN, tris: TRIS, paint: hide(color, warm, ref), tile: { head: [640, 960], hands: [288, 144], skin: [512, 512] } })
/** Mắt thú: tròng vàng / đỏ sáng, giữ con ngươi đen */
const beastEyes = (color) => ({ ...eyes('brownlight'), paint: (c) => { const l = c.lum; set(c, hex(color)); const k = clamp(l * 2.6, 0, 1.3); c.r *= k; c.g *= k; c.b *= k } })

const rag = (color) => { const d = dye(color, 0.5); return (c) => { c.lum = 0.4 + 0.2 * noise(c.p[0] * 16 + 3, c.p[1] * 16) + clamp(c.lum - 0.3, -0.3, 0.3) * 0.1; c.metal = 0; d(c); weave(c, 0.2); grime(c); const s = noise(c.p[0] * 7 + 1, c.p[1] * 7); if (s > 0.62) { c.r *= 0.6; c.g *= 0.57; c.b *= 0.5 } } }
const rusty = (color, k = 0.5) => (c) => { c.lum = clamp(c.lum, 0.2, 0.7); steel(color)(c); const n = noise(c.p[0] * 26, c.p[1] * 26 + c.p[2] * 20); const t = clamp((n - k) * 3.2); set(c, hex('#5e3018').map((v) => v * (0.7 + n * 0.6)), t * 0.85); c.metal *= 1 - t * 0.8; c.rough += t * 0.4; c.h -= t }
const tunic = (paint) => ({ from: `${VIK}_tunic`, tex: `${VIK}_tunic/TUNIC_Viking.png`, tile: [704, 704], tris: 2000, covers: true, solid: true, rough: 0.9, paint })
const pants = (color) => ({ from: `${VIK}_pants`, tex: `${VIK}_pants/PantsViking.png`, tile: [288, 288], tris: 800, covers: true, rough: 0.92, paint: rag(color) })
const boots = (color) => ({ from: `${VIK}_boots`, tex: `${VIK}_boots/BootsViking.png`, tile: [256, 256], tris: 800, covers: true, rough: 0.75, paint: dye(color, 0.36) })
const plate = (paint, pick, tris = 2000) => ({ from: ARMOR, ...armorTex, tile: [512, 512], tris, solid: true, metal: 0.9, rough: 0.5, inflate: 0.008, paint, pick })
const chestUp = (c, h) => c[1] > h.head('spine03').y

/** Nanh chìa lên ở khoé miệng; `k` = cỡ đầu so với người thường */
const tusks = (ctx, k = 1) => {
  const y = ctx.h.head('eye.L').y - 0.077 * k
  return { ...join(...[-1, 1].map((s) => { const x = s * 0.021 * k, z = ctx.front(x, y) - 0.004; return tube([[x, y - 0.006 * k, z], [x * 1.12, y + 0.007 * k, z + 0.009 * k], [x * 1.18, y + 0.024 * k, z + 0.008 * k]], [0.0052 * k, 0.0042 * k, 0.0006], 'head', 7) })), tile: [64, 64], tris: 0, rough: 0.4, paint(c) { set(c, hex('#d9cda2')) } }
}
const horn = (pts, r) => join(...[-1, 1].map((s) => tube(pts.map(([x, y, z]) => [x * s, y, z]), r, 'head', 10)))
const hornPaint = (c) => { const n = 0.65 + 0.5 * noise(c.v * 160, 2); set(c, hex('#8a7a5c').map((v) => v * n)); c.h += Math.sin(c.v * 260) * 0.8; c.rough = 0.55 }

// ─── vũ khí: dựng theo trục +y của lòng bàn tay rồi ctx.hold đưa vào tay ───
const shaft = (y0, y1, r) => tube([y0, y0 + 0.01, (y0 + y1) / 2, y1 - 0.01, y1].map((y) => [0, y, 0]), [r * 0.6, r, r * 0.92, r, r * 0.6], 'x', 8)
/** Lưỡi dẹt theo biên dạng [y, nửa rộng trước, nửa rộng sau] */
const blade = (prof) => tube(prof.map(([y, a, b]) => [0, y, (a - b) / 2]), prof.map(([, a, b]) => (a + b) / 2), 'x', 12)
const flat = (m, t) => ({ ...m, v: m.v.map(([x, y, z]) => [x * t, y, z]) })
const weapon = (ctx, side, wood, metal, wc = '#4a3220', mc = '#8d9198') => {
  const m = ctx.hold(side, join(wood, metal))
  return { ...m, tile: [256, 192], tris: 0, solid: true, rough: 0.6, paint(c) { if (c.v < 0.5) { set(c, hex(wc)); weave(c, 0.16) } else { c.lum = 0.5; rusty(mc, 0.62)(c) } } }
}

const goblin = (o) => ({
  lite: true, kind: 'creature', lod: 0.5,
  moves: { stance: 'sword', walk: 'run', hunch: 0.42, head: 1.28, hands: 1.2, ...o.moves },
  body: { sex: 'male', height: o.height ?? 1.24, child: o.child ?? 0.42, muscle: o.muscle ?? 0.75, weight: o.weight ?? 0, ideal: 0, morphs: { ...GOBLIN, ...o.morphs } },
  skin: skin(o.skin, '#7a4a2c', o.ref),
  wear: { ...o.wear, eyes: beastEyes(o.eye ?? '#e8c02c') },
  tuck: o.tuck,
  make: (ctx) => ({ tusks: tusks(ctx, o.k ?? 0.92), ...o.make?.(ctx) }),
  ...(o.more ?? {}),
})

const axe = (ctx) => weapon(ctx, 'R', shaft(-0.42, 0.72, 0.017), join(...[1, -1].map((s) => flat(tube([[0, 0.56, 0], [0, 0.56, s * 0.06], [0, 0.56, s * 0.15], [0, 0.56, s * 0.2]], [0.045, 0.06, 0.15, 0.17], 'x', 14), 0.09)), tube([[0, 0.48, 0], [0, 0.56, 0], [0, 0.66, 0], [0, 0.8, 0]], [0.03, 0.036, 0.03, 0.002], 'x', 8)))
const chief = (armed) => goblin({
  height: 1.62, moves: { walk: 'walk', cast: true, hunch: 0.28, head: 1.08, ...(armed ? {} : { stance: 'bare' }) }, child: 0.12, muscle: 1.15, weight: 0.45, k: 1.05, skin: '#4c5e30', eye: '#ff5a22',
  wear: { tunic: tunic(mail('#5a2a20', 1.3, '#4a2f1c')), pants: pants('#3a2c22'), boots: boots('#3a281a'), armor: plate(rusty('#8f8a7c', 0.58), (c, h) => c[1] > h.head('spine03').y || Math.abs(c[0]) > h.head('upperarm02.L').x, 3000) },
  tuck: [['tunic', ['armor']]],
  make: (ctx) => {
    const e = ctx.h.head('eye.L'), t = e.y + 0.085, z = e.z - 0.08
    return {
      belt: belt(ctx, ['tunic'], 0.05, { h: 0.07, metal: '#b8923e' }),
      helm: { ...blob([0, t - 0.03, z], [0.1, 0.085, 0.118], 'head', 18, 10), tile: [256, 192], tris: 0, metal: 0.9, rough: 0.45, solid: true, paint(c) { c.lum = 0.5; rusty('#8a7a4a', 0.6)(c) } },
      horns: { ...horn([[0.075, t, z], [0.15, t + 0.03, z], [0.19, t + 0.1, z + 0.01], [0.17, t + 0.19, z + 0.03]], [0.03, 0.026, 0.017, 0.002]), tile: [192, 128], tris: 0, paint: hornPaint },
      ...(armed ? { axe: axe(ctx) } : {}),
    }
  },
  more: { cape: { aoMin: 0.4, gap: 0.05, len: 0.42, wTop: 0.2, wBottom: 0.36, tile: [320, 320], tris: 500, rough: 0.95, paint(c) { c.lum = 0.5; dye('#6a4a30', 0.5)(c); const n = noise(c.u * 90, c.v * 24); const k = 0.55 + n * 0.8; c.r *= k; c.g *= k; c.b *= k; c.h += n * 2 } } },
})

/** Áo dài không có người bên trong / phù thuỷ */
const legs = (p, w, { joints }) => p[1] < joints.hips.y && !/^(hand|foot|toe)/.test(w[0][0])

export const MONSTERS = {
  'goblin-scout': goblin({
    skin: '#6f7c40', height: 1.2,
    wear: { tunic: tunic(rag('#6b5334')), pants: pants('#40362a'), cowl: hood('_off', '#5a3a26', { tris: 500, tile: [288, 288] }) },
    make: (ctx) => ({ belt: belt(ctx, ['tunic'], 0.03, { h: 0.04 }), knife: weapon(ctx, 'R', shaft(-0.06, 0.07, 0.013), flat(blade([[0.06, 0.02, 0.02], [0.09, 0.026, 0.02], [0.2, 0.03, 0.018], [0.27, 0.016, 0.018], [0.33, 0.001, 0.016]]), 0.2)) }),
  }),
  'goblin-slinger': goblin({
    skin: '#7a8748', height: 1.18, weight: 0.15,
    wear: { tunic: tunic(mail('#7a6a48', 1, '#6e4a2c')), pants: pants('#4c4430') },
    make: (ctx) => ({ belt: belt(ctx, ['tunic'], 0.03, { h: 0.04 }), sling: weapon(ctx, 'R', tube([[0, 0.05, 0], [0, -0.06, 0.01], [0.01, -0.2, 0.02], [0, -0.3, 0]], [0.007, 0.006, 0.006, 0.01], 'x', 6), blob([0, -0.33, 0], [0.035, 0.035, 0.035], 'x', 10, 7), '#6a4a2e', '#77736c') }),
  }),
  'goblin-warrior': goblin({
    skin: '#566a38', height: 1.28, muscle: 1,
    wear: { tunic: tunic(rag('#5a3a28')), pants: pants('#38302a'), boots: boots('#3e2c1e'), armor: plate(rusty('#8a8c8e'), chestUp) },
    tuck: [['tunic', ['armor']]],
    make: (ctx) => ({ belt: belt(ctx, ['tunic'], 0.03, { h: 0.045 }), sword: weapon(ctx, 'R', join(shaft(-0.08, 0.08, 0.015)), flat(blade([[0.07, 0.06, 0.06], [0.09, 0.03, 0.02], [0.3, 0.04, 0.02], [0.46, 0.055, 0.015], [0.54, 0.03, 0.02], [0.58, 0.001, 0.02]]), 0.13)) }),
  }),
  'goblin-shield': goblin({
    skin: '#4e6238', height: 1.3, muscle: 1, weight: 0.3,
    wear: { tunic: tunic(mail('#3f3a34', 1.6)), pants: pants('#38302a'), boots: boots('#33261c'), armor: plate(rusty('#7d8288', 0.55), (c, h) => c[1] > h.head('spine03').y || Math.abs(c[0]) > h.head('upperarm02.L').x, 2400) },
    tuck: [['tunic', ['armor']]],
    make: (ctx) => ({
      belt: belt(ctx, ['tunic'], 0.03, { h: 0.045 }), mace: weapon(ctx, 'R', shaft(-0.1, 0.34, 0.015), blob([0, 0.38, 0], [0.06, 0.07, 0.06], 'x', 10, 7, 0.7)),
      shield: { ...ctx.hold('L', join(blob([0.05, 0.02, -0.08], [0.018, 0.36, 0.27], 'x', 22, 10, 0.75), blob([0.07, 0.02, -0.08], [0.035, 0.08, 0.08], 'x', 12, 6))), tile: [448, 384], tris: 0, solid: true, metal: 0.85, rough: 0.5, paint(c) { c.lum = 0.45; rusty('#6f757c', 0.52)(c) } },
    }),
  }),
  'goblin-shaman': goblin({
    skin: '#75846a', height: 1.24, muscle: 0.2, eye: '#c86bff', moves: { stance: 'staff', walk: 'walk', cast: true, head: 1.2 }, morphs: both({ 'ears/ear-scale-incr': 0, 'ears/ear-wing-incr': 0, 'ears/ear-shape-pointed': 0.6, 'ears/ear-scale-depth-incr': 0 }),
    wear: { robe: robe('#4a3a5a', '#b9a26a', { tris: 2700, tile: [768, 768], extra: grime }), hood: hood('', '#38284a', { tris: 800, tile: [352, 352] }) },
    make: (ctx) => ({
      belt: belt(ctx, ['robe'], 0.05, { h: 0.04, metal: '#d9cda2' }),
      staff: weapon(ctx, 'R', tube([[0, -0.55, 0], [0.01, -0.2, 0], [0, 0.1, 0.01], [0.015, 0.4, 0], [0, 0.62, 0]], [0.012, 0.016, 0.014, 0.016, 0.02], 'x', 8), join(blob([0, 0.68, 0], [0.055, 0.065, 0.07], 'x', 12, 8), ...[-1, 1].map((s) => tube([[s * 0.04, 0.7, 0], [s * 0.1, 0.75, 0], [s * 0.1, 0.85, 0.01]], [0.014, 0.011, 0.001], 'x', 7))), '#4a3420', '#cfc4a2'),
    }),
    more: { skirt: ['robe'], hideBody: legs },
  }),
  'goblin-butcher': goblin({
    skin: '#626f3c', height: 1.6, moves: { walk: 'walk', attack: 'mine', attackTime: 1, hunch: 0.3, head: 1.15 }, child: 0.1, muscle: 0.7, weight: 1.25, k: 1.05, eye: '#ffa22c', morphs: { 'nose/nose-hump-incr': 2.6, 'nose/nose-scale-depth-incr': 2.4, 'nose/nose-point-down': 2 },
    wear: { tunic: tunic((c, ctx) => {
      rag('#7a6a54')(c)
      const y = c.p[1] - ctx.joints.hips.y, x = Math.abs(c.p[0])
      if (c.p[2] < ctx.joints.hips.z || x > 0.24 || y > 0.34) return
      c.lum = 0.5; dye('#8d8272', 0.5)(c); weave(c, 0.14)
      const b = noise(c.p[0] * 11 + 4, c.p[1] * 11); if (b > 0.5) set(c, hex('#4a1410'), clamp((b - 0.5) * 5, 0, 0.85))
    }), pants: pants('#3e342a'), boots: boots('#33241a') },
    make: (ctx) => ({ belt: belt(ctx, ['tunic'], 0.05, { h: 0.06 }), cleaver: weapon(ctx, 'R', shaft(-0.1, 0.12, 0.018), flat(blade([[0.11, 0.02, 0.02], [0.13, 0.11, 0.02], [0.3, 0.14, 0.02], [0.45, 0.15, 0.02], [0.46, 0.02, 0.02]]), 0.07)) }),
  }),
  'goblin-chief': chief(true),
  'goblin-chief-bare': chief(false),
  // ─── xác thợ mỏ: da khô bọc xương ───
  'bone-miner': {
    lite: true, kind: 'creature', lod: 0.5, moves: { stance: 'sword', walk: 'walk', hunch: 0.35, attack: 'mine', attackTime: 1 },
    body: { sex: 'male', height: 1.7, old: 1, muscle: 0, thin: 1.3, ideal: 0, morphs: { ...both({ 'cheek/cheek-volume-decr': 2, 'cheek/cheek-bones-incr': 1.4, 'eyes/eye-bag-in': 1.2 }), 'nose/nose-volume-decr': 1.6, 'nose/nose-scale-depth-decr': 1.4, 'head/head-fat-decr': 1.4, 'mouth/mouth-upperlip-volume-decr': 1.4, 'mouth/mouth-lowerlip-volume-decr': 1.4 } },
    skin: { ...skin('#a99c80', '#5a4630'), paint(c) { hide('#7d725c', '#3e2e20', 0.8)(c); const n = noise(c.p[0] * 30, c.p[1] * 14 + c.p[2] * 30) * 0.4 + noise(c.p[0] * 150, c.p[1] * 60 + c.p[2] * 120) * 0.6; const t = clamp((n - 0.52) * 4); set(c, [0.09, 0.055, 0.04], t * 0.7); c.h -= t * 2; c.rough = 0.8 } },
    wear: { pants: pants('#4a3c2c'), eyes: { ...beastEyes('#9fd8ff') } },
    make: (ctx) => ({ belt: belt(ctx, ['pants'], 0.03, { h: 0.04 }), pick: weapon(ctx, 'R', shaft(-0.3, 0.5, 0.016), flat(tube([[0, 0.38, -0.28], [0, 0.46, -0.15], [0, 0.48, 0], [0, 0.46, 0.15], [0, 0.38, 0.28]], [0.004, 0.02, 0.032, 0.02, 0.004], 'x', 8), 0.8)) }),
  },
  // ─── hiệp sĩ rỗng: bộ giáp đen không người ───
  'hollow-knight': {
    lite: true, kind: 'creature', lod: 0.5, moves: { stance: 'sword', walk: 'walk' },
    body: { sex: 'male', height: 1.86, muscle: 0.8, ideal: 0.8, morphs: MASC },
    skin: { tex: MSKIN2, tris: TRIS },
    wear: { tunic: tunic(mail('#1c2430', 1.1)), pants: pants('#1a1d24'), boots: boots('#17161a'), armor: plate(rusty('#4a5462', 0.66), undefined, 4400) },
    tuck: [['tunic', ['armor']], ['pants', ['armor', 'boots']], ['boots', ['armor']]],
    make: (ctx) => {
      const helm = greatHelm(ctx.h)
      return {
        belt: belt(ctx, ['tunic'], 0.05, { color: '#231c1a', metal: '#6a7280' }),
        neck: { ...coif([ctx.parts.armor, ctx.parts.tunic], ctx.joints, helm.eyeY - 0.12), tile: [256, 96], tris: 0, twoSided: true, metal: 0.8, rough: 0.5, paint(c) { const l = 0.1 + 0.08 * Math.sin(c.u * 420) * Math.sin(c.v * 90); set(c, [l, l, l * 1.1]) } },
        helm: { ...helm, tile: [448, 320], tris: 0, covers: true, solid: true, keepAll: true, metal: 0.9, rough: 0.45, paint(c) {
          c.lum = 0.5; rusty('#4a5462', 0.68)(c)
          if (c.p[2] > helm.cz && Math.abs(c.p[1] - helm.eyeY) < 0.008 && Math.abs(c.p[0]) > 0.012 && Math.abs(c.p[0]) < 0.075) { set(c, hex('#6fd8ff')); c.metal = 0; c.rough = 1 }
        } },
        hands: { ...join(...['L', 'R'].map((s) => ctx.hold(s, blob([0, 0, 0], [0.045, 0.055, 0.05], 'x', 10, 7, 0.8)))), tile: [128, 96], tris: 0, metal: 0.9, rough: 0.5, paint(c) { c.lum = 0.5; rusty('#4a5462', 0.6)(c) } },
        sword: weapon(ctx, 'R', shaft(-0.16, 0.1, 0.016), join(tube([[0, 0.1, -0.13], [0, 0.11, 0], [0, 0.1, 0.13]], [0.012, 0.018, 0.012], 'x', 8), flat(blade([[0.1, 0.05, 0.05], [0.5, 0.046, 0.046], [0.78, 0.036, 0.036], [0.92, 0.001, 0.001]]), 0.16)), '#1e1a1c', '#7a8694'),
      }
    },
    hideBody: () => true,
    cape: { aoMin: 0.4, gap: 0.05, len: 0.34, wTop: 0.19, wBottom: 0.36, tile: [320, 320], tris: 500, rough: 0.95, paint(c) { c.lum = 0.5; dye('#20222e', 0.5)(c); weave(c, 0.2) } },
  },
  // ─── quỷ sừng ───
  'horned-demon': {
    lite: true, kind: 'creature', lod: 0.5, moves: { stance: 'bare', walk: 'walk', hunch: 0.25, hands: 1.25 },
    body: { sex: 'male', height: 1.95, muscle: 1.3, weight: 0.2, ideal: 0.6, morphs: { ...both({ 'ears/ear-shape-pointed': 1.6, 'ears/ear-scale-vert-incr': 1, 'cheek/cheek-bones-incr': 1.4 }), 'chin/chin-prominent-incr': 1.2, 'chin/chin-width-incr': 0.8, 'eyebrows/eyebrows-angle-down': 1.8, 'eyebrows/eyebrows-trans-down': 1, 'nose/nose-flaring-incr': 1.2, 'nose/nose-scale-depth-decr': 0.6 } },
    skin: { ...skin('#6e1f1a', '#1e0a0a', 0.85), tris: { ...TRIS, skin: 4000 }, tile: { head: [512, 768], hands: [288, 144], skin: [704, 704] } },
    wear: { pants: pants('#241c1c'), boots: boots('#1e1716'), eyes: beastEyes('#ffc83a'), bracers: plate(rusty('#5a4a44', 0.6), (c, h) => Math.abs(c[0]) > h.head('upperarm02.L').x && c[1] > h.head('upperleg01.L').y - 0.1, 1100) },
    make: (ctx) => {
      const e = ctx.h.head('eye.L'), t = e.y + 0.06, z = e.z - 0.04
      return { belt: belt(ctx, ['pants'], 0.03, { h: 0.07, color: '#2a1c18', metal: '#a8812e' }), tusks: tusks(ctx, 1.1), horns: { ...horn([[0.05, t - 0.01, z], [0.11, t + 0.05, z - 0.02], [0.17, t + 0.13, z - 0.04], [0.16, t + 0.24, z - 0.01], [0.11, t + 0.31, z + 0.05]], [0.03, 0.029, 0.023, 0.014, 0.001]), tile: [192, 128], tris: 0, paint(c) { hornPaint(c); const k = 0.35 + c.v * 0.2; c.r *= k; c.g *= k * 0.9; c.b *= k * 0.85 } } }
    },
  },
  // ─── phù thuỷ đầm lầy ───
  'swamp-witch': {
    lite: true, kind: 'creature', lod: 0.5, moves: { stance: 'staff', walk: 'stroll', hunch: 0.4, cast: true },
    body: { sex: 'female', height: 1.66, old: 1, muscle: 0.1, ideal: 0.2, morphs: { 'nose/nose-hump-incr': 2, 'nose/nose-scale-depth-incr': 1.6, 'nose/nose-point-down': 1.4, 'chin/chin-prominent-incr': 1.6, ...both({ 'cheek/cheek-volume-decr': 1.4 }), 'eyebrows/eyebrows-angle-down': 1 } },
    skin: { ...skin('#6f8058', '#4a3a2c', 0.8), tex: `${SYS}/skins/old_caucasian_female/old_lightskinned_female_diffuse.png` },
    wear: { robe: robe('#26332a', '#7a9a4a', { tris: 2700, tile: [768, 768], extra: grime }), hood: hood('', '#1c2620', { tris: 900, tile: [384, 384] }), eyes: beastEyes('#b8ff5a'), brows: brows('010', '#3a4034') },
    make: (ctx) => ({ belt: belt(ctx, ['robe'], 0.07, { color: '#3a2c20', metal: '#7a9a4a' }), staff: weapon(ctx, 'R', tube([[0, -0.7, 0], [0.02, -0.3, 0], [0, 0.1, 0.02], [0.03, 0.5, 0], [0, 0.78, 0.02]], [0.014, 0.02, 0.016, 0.02, 0.026], 'x', 8), join(tube([[0, 0.76, 0.02], [0.07, 0.86, 0.02], [0.04, 0.98, 0.02], [-0.04, 0.96, 0.02]], [0.024, 0.018, 0.012, 0.002], 'x', 8), blob([0, 0.88, 0.02], [0.04, 0.04, 0.04], 'x', 10, 8)), '#3a2a1c', '#8fbf4a') }),
    skirt: ['robe'], hideBody: legs,
  },
  // ─── bóng ma đầm lầy: tấm áo trùm không có người ───
  phantom: {
    lite: true, kind: 'creature', lod: 0.5, moves: { stance: 'bare', walk: 'stroll', hunch: 0.2, float: 0.25, attack: 'attack_staff' },
    body: { sex: 'male', height: 1.75, muscle: 0, ideal: 0.2 },
    skin: { tex: MSKIN2, tris: TRIS },
    wear: { robe: { ...robe('#8fb3b0', '#dff5ee', { tris: 3000, tile: [832, 832], extra(c, ctx) { const t = clamp((ctx.joints.hips.y - 0.25 - c.p[1]) / 0.5); if (noise(c.p[0] * 14 + c.p[2] * 11, c.p[1] * 5) < t * 0.95) c.a = 0 } }), alpha: true, from: ROBE, twoSided: true }, hood: hood('', '#7a9c9a', { tris: 900, tile: [384, 384], twoSided: true }) },
    make: (ctx) => { const e = ctx.h.head('eye.L'); return { glow: { ...join(...[-1, 1].map((s) => blob([s * 0.032, e.y, e.z - 0.01], [0.012, 0.008, 0.006], 'head', 8, 6))), tile: [32, 32], tris: 0, noAo: true, paint(c) { set(c, hex('#d8fff6')) } }, dark: { ...blob([0, e.y, e.z - 0.09], [0.075, 0.1, 0.07], 'head', 14, 10), tile: [32, 32], tris: 0, paint(c) { set(c, [0.01, 0.015, 0.016]) } } } },
    skirt: ['robe'], hideBody: () => true,
  },
}
