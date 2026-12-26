import { blob, join, tube } from './gear.mjs'
import { clamp, hex, noise, set } from './paint.mjs'

/* Công thức các con thú. Trục xoay trong `pose` là trục của khung xương gốc; u chạy 0..1 trong một clip. */

const S = Math.sin, PI2 = Math.PI * 2
const bump = (u, a, b) => (u <= a || u >= b ? 0 : S(((u - a) / (b - a)) * Math.PI))
const ramp = (u, a, b) => { const t = clamp((u - a) / (b - a)); return t * t * (3 - 2 * t) }
const tint = (color, k = 1) => { const q = hex(color); return (c) => { const l = clamp(c.lum * 2 * k, 0, 1.6); c.r = q[0] * l; c.g = q[1] * l; c.b = q[2] * l } }
const mul = (r, g, b) => (c) => { c.r *= r; c.g *= g; c.b *= b }
/** Nhiễu theo vị trí 3D cho da / lông không có ảnh gốc */
const n3 = (p, f, o = 0) => (noise(p[0] * f + o, p[1] * f + p[2] * f * 0.7) + noise(p[2] * f + o + 9, p[1] * f - p[0] * f * 0.6)) / 2
const bony = (p) => ({ ...p, tile: [128, 128], tris: 0, rough: 0.45, paint(c) { const n = 0.75 + 0.35 * noise(c.v * 90, c.u * 6); set(c, hex('#b9a884').map((x) => x * n)) } })

// ─── dơi hang ───
const bat = (color) => ({
  dir: 'x_oga_animated_vampire_bat', file: 'bat_v5.blend', rig: { mesh: ['Bat_LP_Anim'], armature: 'Armature_Bat' }, up: 'z+', by: 'x', size: 2.1, normal: true,
  skins: { Bat_LP_Anim: { 0: { tex: 'bat_tex.jpg', normal: 'bat_tex_n.jpg', tile: [1024, 1024], tris: 2600, err: 0.12, loose: true, rough: 0.8, twoSided: true, paint: color }, 1: { tex: 'bat_parts.jpg', tile: [128, 128], tris: 300, rough: 0.35 } } },
  clips: {
    idle: { action: 'Bat_Flying', from: 0, to: 8, time: 0.42, loop: true },
    walk: { action: 'Bat_Flying', from: 0, to: 8, time: 0.32, loop: true, stride: 1.4 },
    attack: { action: 'Bat_Attack', from: 0, to: 8, time: 0.5, strike: 0.55 },
    death: { action: 'Bat_Die', from: 0, to: 8, time: 0.6 },
  },
})

// ─── quái rừng đá: dùng chung cho golem, người đá, cai ngục dung nham, thụ tinh ───
const giant = ({ paint, tree, size = 1.6, tris = 5200, extra = {} }) => ({
  dir: 'x_og2_forest-monster', file: 'forest-monster-final.blend', rig: { mesh: tree ? ['Monster', 'Tree'] : ['Monster'] }, up: 'z-', size, normal: true,
  skins: { Monster: { '*': { tex: 'texture/forest-monster-skin.png', normal: 'texture/forest-monster-norm.png', tile: tree ? [1024, 768] : [1024, 1024], tris, rough: 0.92, paint } }, ...(tree ? { Tree: { '*': { tex: 'texture/tree.png', tile: [1024, 256], tris: 0, alpha: true, twoSided: true, noShadow: true, rough: 0.9, paint: tree } } } : {}) },
  clips: {
    idle: { action: 'Idle', from: 0, to: 190, time: 5, loop: true },
    walk: { action: 'Walk', from: 0, to: 40, time: 1.5, loop: true, stride: size * 0.62 },
    attack: { action: 'Attack', from: 0, to: 30, time: 1, strike: 0.42 },
    death: { action: 'Dying', from: 0, to: 35, time: 1.2 },
    ...extra,
  },
})
const rock = (a, b) => (c) => { const l = clamp(Math.pow(c.lum, 0.62) * 1.55, 0, 1.5), n = n3(c.p, 9), m = n3(c.p, 60, 4); const q = hex(a), w = hex(b), t = clamp((n - 0.42) * 4); for (const [k, i] of [['r', 0], ['g', 1], ['b', 2]]) c[k] = (q[i] * (1 - t) + w[i] * t) * l * (0.8 + m * 0.4); c.rough = 0.95 }
/** Khe nứt phát sáng: chỗ lõm (ảnh gốc tối) giữa các mảng đá */
const cracks = (c) => { const v = Math.abs(n3(c.p, 7, 2) - 0.5) * 2 + Math.abs(n3(c.p, 17, 5) - 0.5) * 0.7, t = clamp((0.13 - v) * 11); if (t > 0) { set(c, hex(t > 0.6 ? '#ffb040' : '#ff5a14'), t); c.glow = t; c.rough = 0.7 } }

// ─── sói: không có hoạt ảnh gốc, tự viết dáng đi bốn chân ───
const legs = (u, a, o = {}) => {
  const ph = (d) => S((u + d) * PI2), lift = (d) => Math.max(0, S((u + d + 0.25) * PI2))
  const [fl, fr, bl, br] = o.gallop ? [0, 0.12, 0.5, 0.6] : [0, 0.5, 0.5, 0]
  const out = {}
  for (const [s, f, b] of [['Left', fl, bl], ['Right', fr, br]]) {
    out[`b_${s}UpperArm`] = [-ph(f) * a * 0.8, 0, 0]; out[`b_${s}ForeArm`] = [lift(f) * -a * 1.1, 0, 0]; out[`b_${s}Hand01`] = [lift(f) * a * 1.3, 0, 0]
    out[`b_${s}Leg01`] = [-ph(b) * a * 0.75, 0, 0]; out[`b_${s}Leg02`] = [lift(b) * a * 0.9, 0, 0]; out[`b_${s}Foot01`] = [-lift(b) * a * 0.7, 0, 0]
  }
  return out
}
const wag = (u, k = 1) => ({ b_Tail01: [-0.75, S(u * PI2) * 0.12 * k, 0], b_Tail02: [-0.2, S(u * PI2 - 0.6) * 0.16 * k, 0], b_Tail03: [-0.1, S(u * PI2 - 1.2) * 0.18 * k, 0] })
/** Lông sói xám: lưng sẫm lẫn sợi đen, bụng và mõm nhạt, chân ngả vàng; bỏ mảng màu tươi của ảnh gốc */
const greyCoat = (c) => {
  if (c.lum < 0.05 || (/Eye/.test(c.bone) && c.lum > 0.2)) return
  const [x, y, z] = c.p
  const hair = noise(x * 150 + z * 20, y * 60 + z * 45) * 0.6 + noise(x * 60, z * 26 + y * 40) * 0.4
  const back = clamp((c.n[1] + 0.25) * 1.3) * clamp((y - 0.38) * 5), pale = clamp(c.lum * 1.5 - 0.65)
  set(c, hex('#6f675b')); set(c, hex('#2c2a29'), back * clamp(0.35 + hair)); set(c, hex('#9a7f5c'), clamp((0.36 - y) * 3) * 0.6); set(c, hex('#c9c2b4'), pale)
  const k = 0.55 + hair * 0.85; c.r *= k; c.g *= k; c.b *= k; c.rough = 0.95
}
const wolf = {
  dir: 'x_oga_3dwolf_blend', file: 'dog2.blend', rig: { mesh: ['dog2'] }, up: 'y', by: 'y', size: 0.98, normal: true,
  skins: { dog2: { '*': { tex: 'dog2Color.png', normal: 'dog2Normal.png', tile: [1024, 1024], tris: 4400, rough: 0.9, paint: greyCoat } } },
  clips: {
    idle: { time: 2.6, loop: true, pose: (u) => ({ ...wag(u), b_Spine02: [S(u * PI2) * 0.02, 0, 0], b_Neck: [0.12 + S(u * PI2) * 0.03, S(u * PI2) * 0.12, 0], b_Head: [-0.05, S(u * PI2 + 0.5) * 0.12, 0] }) },
    walk: { time: 0.5, loop: true, stride: 1.25, pose: (u) => ({ ...legs(u, 0.72, { gallop: true }), ...wag(u, 0.6), b_Spine01: [S(u * PI2) * 0.1, 0, 0], b_Spine03: [-S(u * PI2) * 0.1, 0, 0], b_Neck: [0.3 + S(u * PI2 + 1) * 0.06, 0, 0], b_Head: [-0.22, 0, 0], move: [0, Math.abs(S(u * Math.PI)) * 0.06, 0] }) },
    attack: { time: 0.8, strike: 0.5, pose: (u) => { const w = ramp(u, 0, 0.35) - ramp(u, 0.42, 0.55), b = bump(u, 0.4, 0.95); return { b_LeftUpperArm: [w * 0.45 - b * 0.7, 0, 0], b_RightUpperArm: [w * 0.45 - b * 0.55, 0, 0], b_LeftForeArm: [-w * 0.5, 0, 0], b_RightForeArm: [-w * 0.5, 0, 0], b_LeftLeg01: [w * -0.2 + b * 0.45, 0, 0], b_RightLeg01: [w * -0.2 + b * 0.45, 0, 0], b_Neck: [w * 0.35 - b * 0.15, 0, 0], b_Head: [-w * 0.3 - b * 0.15, 0, 0], b_Jaw: [w * 0.4 + b * 0.55, 0, 0], ...wag(u, 0), turn: [w * 0.12 - b * 0.16, 0, 0], move: [0, b * 0.12 - w * 0.05, b * 0.3 - w * 0.1] } } },
    death: { time: 0.8, pose: (u) => { const d = ramp(u, 0, 0.8); return { b_LeftUpperArm: [-d * 0.4, 0, 0], b_RightUpperArm: [d * 0.2, 0, 0], b_LeftLeg01: [d * 0.4, 0, 0], b_RightLeg01: [-d * 0.1, 0, 0], b_Neck: [d * 0.35, 0, 0], b_Head: [0, 0, 0], ...wag(u, 0), turn: [0, 0, d * 1.5], move: [d * 0.35, d * 0.14, 0] } } },
  },
}

// ─── thỏ sừng ───
const rabbit = {
  dir: 'x_og2_rabbit-0', file: 'rabbit.blend', rig: { mesh: ['Rabbit', 'Fur'] }, up: 'z-', size: 1, normal: true,
  skins: { Rabbit: { '*': { tex: 'rabbot-skinn', normal: 'rabbit-NORM', tile: [1024, 768], tris: 0, rough: 0.9 } }, Fur: { '*': { tex: 'Fur-skin', tile: [512, 256], tris: 0, alpha: true, twoSided: true, noShadow: true, rough: 0.95 } } },
  make: ({ at }) => { const h = at('Head'); return { horn: bony({ ...tube([[0, h.y + 0.1, h.z + 0.1], [0, h.y + 0.2, h.z + 0.17], [0, h.y + 0.33, h.z + 0.21], [0, h.y + 0.42, h.z + 0.2]], [0.03, 0.024, 0.013, 0.001], 'Head', 9) }) } },
  clips: {
    idle: { action: 'Sitting.000', from: 0, to: 550, time: 8, loop: true },
    walk: { action: 'Running', from: 0, to: 16, time: 0.5, loop: true, stride: 1.5 },
    attack: { action: 'Jump', from: 0, to: 24, time: 0.7, strike: 0.6 },
    death: { action: 'Dying.000', from: 0, to: 20, time: 0.7 },
  },
}

// ─── sóc nanh ───
const squirrel = {
  dir: 'x_oga_undeadsquirrell', file: 'squirrel-anim.blend', rig: { mesh: ['Squirrel', 'Head', 'Ears', 'Fingers', 'Teeth'] }, up: 'z-', size: 1.1, normal: true,
  skins: {
    Squirrel: { '*': { tex: 'squirrel-body.png', normal: 'squirrel-body-norm.png', tile: [768, 768], tris: 2400, rough: 0.9 } },
    Head: { '*': { tex: 'squirrel-head.png', normal: 'squirrel-head-norm.png', tile: [512, 512], tris: 1300, rough: 0.85 } },
    ...Object.fromEntries(['Ears', 'Fingers', 'Teeth'].map((n) => [n, { '*': { tex: 'squirrel-body.png', tile: [192, 192], tris: 0, twoSided: true, rough: 0.8 } }])),
  },
  clips: {
    idle: { action: 'Idle.001', from: 0, to: 35, time: 1.5, loop: true },
    walk: { action: 'Jump.Fly', from: 0, to: 12, time: 0.45, loop: true, stride: 1.4, pose: (u) => ({ move: [0, Math.abs(S(u * Math.PI)) * 0.16, 0], turn: [-S(u * PI2) * 0.16, 0, 0] }) },
    attack: { action: 'Attack.000', from: 0, to: 22, time: 0.7, strike: 0.5 },
    death: { action: 'Die.000', from: 0, to: 11, time: 0.5 },
  },
}

// ─── lợn rừng ───
const boar = {
  dir: 'x_oga_boar_0', file: 'boar_0.blend', rig: { mesh: ['boar_mesh.000'], mirror: true }, up: 'z+', size: 1.05, subdiv: 1,
  skins: { 'boar_mesh.000': { '*': { tex: 'boar', tile: [1024, 1024], tris: 0, rough: 0.92, paint(c) { mul(1.55, 1.4, 1.3)(c); const n = n3([c.p[0] * 2, c.p[1] * 0.6, c.p[2] * 0.5], 90); const k = 0.75 + n * 0.5; c.r *= k; c.g *= k; c.b *= k } } } },
  make: ({ at }) => { const n = at('nose'); return { tusks: bony(join(...[-1, 1].map((s) => tube([[s * 0.075, n.y - 0.12, n.z + 0.08], [s * 0.15, n.y - 0.1, n.z + 0.16], [s * 0.17, n.y + 0.02, n.z + 0.22], [s * 0.14, n.y + 0.12, n.z + 0.22]], [0.028, 0.026, 0.016, 0.001], 'nose', 8)))) } },
  clips: {
    idle: { time: 2.4, loop: true, action: 'default', from: 0, to: 0, pose: (u) => ({ 'body.002': [S(u * PI2) * 0.04, 0, S(u * PI2) * 0.05], head: [S(u * PI2 + 1) * 0.06, 0, 0] }) },
    walk: { action: 'walk', from: 0, to: 40, time: 0.8, loop: true, stride: 1.1 },
    attack: { action: 'attack', from: 0, to: 19, time: 0.8, strike: 0.55 },
    death: { time: 0.8, action: 'default', from: 0, to: 0, pose: (u) => { const d = ramp(u, 0, 0.8); return { turn: [0, 0, d * 1.45], move: [d * 0.3, d * 0.3, 0] } } },
  },
}

// ─── ong bắp cày rừng ───
const fly = (n, o = () => ({})) => (u) => ({ LWing_2: [0, 1.25, S(u * n * PI2) * 0.75], RWing_2: [0, -1.25, -S(u * n * PI2) * 0.75], ...o(u) })
const hornet = {
  dir: 'x_og2_hornet/wasps', file: 'Hornet6(Animating).blend', rig: { mesh: ['Hornet'] }, up: 'y', by: 'z', size: 1.25, planar: [/Wing/, /Arm|Ant/, /./],
  skins: { Hornet: { '*': { tile: [1024, 1024], tris: 6000, rough: 0.35, twoSided: true, paint(c, ctx) {
    const b = c.bone, n = n3(c.p, 30)
    let q = hex('#1a120c')
    if (/Abdomen|Stinger/.test(b)) { const z = (c.p[2] - ctx.at('Abdomen_1').z) * 13; q = S(z * 3.2 + n * 0.8) > 0.05 ? hex('#c98514') : hex('#170f0a') } else if (/Head|Jaw/.test(b)) q = hex('#a8661a')
    else if (/Thorax/.test(b)) q = n > 0.55 ? hex('#5a3a16') : hex('#1c130c')
    else if (/Arm/.test(b)) q = hex('#7a4a14')
    if (/Wing/.test(b)) { const v = Math.abs(S(c.p[0] * 34 + S(c.p[2] * 19) * 2.4)); q = v < 0.14 ? hex('#3a2612') : hex('#b08a50'); c.rough = 0.25 }
    const k = 0.8 + n * 0.45; set(c, q.map((x) => x * k))
  } } } },
  clips: {
    idle: { time: 0.2, loop: true, pose: fly(1) },
    walk: { time: 0.2, loop: true, stride: 0.8, pose: fly(1, () => ({ Abdomen_2: [0.25, 0, 0], turn: [0.22, 0, 0] })) },
    attack: { time: 0.7, strike: 0.55, pose: fly(3, (u) => { const b = bump(u, 0.15, 0.95); return { Abdomen_2: [-b * 0.9, 0, 0], Abdomen_1: [-b * 0.8, 0, 0], turn: [-b * 0.7, 0, 0], move: [0, b * 0.1, b * 0.2] } }) },
    death: { time: 0.6, pose: (u) => ({ LWing_2: [0, 0.3, 0.3], RWing_2: [0, -0.3, -0.3], Abdomen_2: [-u * 0.7, 0, 0], turn: [0, 0, u * 2.8], move: [0, u * 0.4, 0] }) },
  },
}

// ─── ếch độc ───
const frog = {
  dir: 'x_og2_frog/frog', file: 'frog.blend', rig: { mesh: ['frog_model'] }, up: 'z-', size: 0.8, subdiv: 2, drop: /eye/,
  make: ({ at }) => ({ eyes: { ...join(...['l', 'r'].map((s) => { const p = at(`eye.${s}`), k = Math.sign(p.x); return blob([p.x * 0.92 + k * 0.005, p.y - 0.07, p.z + 0.02], [0.05, 0.054, 0.054], `eye.${s}`, 14, 10) })), tile: [128, 128], tris: 0, rough: 0.12, paint(c) { const b = c.n; const out = Math.abs(b[0]) * 0.75 + b[2] * 0.6; set(c, hex(out > 0.93 ? '#0a0806' : out > 0.72 ? '#d99a22' : '#4a2860')) } } }),
  skins: { frog_model: { '*': { tile: [1024, 1024], tris: 5200, rough: 0.28, paint(c) {
    const n = n3(c.p, 8), m = n3(c.p, 34, 3), f = n3(c.p, 120, 5)
    set(c, hex('#3a1e52')); set(c, hex('#6a2f86'), clamp((n - 0.4) * 3)); if (m > 0.6) set(c, hex('#b8d43a'), clamp((m - 0.6) * 12)); if (c.n[1] < -0.2) set(c, hex('#8a7aa0'), 0.8)
    const k = 0.75 + f * 0.5; c.r *= k; c.g *= k; c.b *= k; c.h += f * 2
  } } } },
  clips: {
    idle: { action: 'idle', from: 1, to: 24, time: 1.4, loop: true },
    walk: { action: 'walk', from: 1, to: 24, time: 0.7, loop: true, stride: 0.9, pose: (u) => ({ move: [0, Math.abs(S(u * Math.PI)) * 0.14, 0] }) },
    attack: { action: 'jump', from: 1, to: 12, time: 0.6, strike: 0.5 },
    death: { action: 'idle_pose', from: 1, to: 1, time: 0.6, pose: (u) => ({ turn: [0, 0, u * 2.9], move: [0, u * 0.6, 0] }) },
  },
}

// ─── kỳ nhông lửa ───
const lizard = {
  dir: 'x_og2_frilled', file: 'frilled_dino.blend', rig: { mesh: ['dino_LP'], mirror: true }, up: 'z-', size: 0.95, subdiv: 2, stretch: [1.05, 0.58, 1.45],
  skins: { dino_LP: { '*': { tex: 'frill_dino_diffuse.png', tile: [1024, 1024], tris: 5000, rough: 0.55, paint(c) {
    const eye = c.lum < 0.06
    const n = n3(c.p, 7), s = n3(c.p, 70, 3), back = clamp(c.n[1] * 1.4 + 0.2)
    if (eye) return
    set(c, hex('#4a1a10')); set(c, hex('#15100f'), clamp(back * 1.3) * clamp((n - 0.2) * 3)); if (c.n[1] < -0.35) set(c, hex('#8a4a26'), 0.8)
    const k = 0.7 + s * 0.6; c.r *= k; c.g *= k; c.b *= k; c.h += s * 2
    const v = Math.abs(n3(c.p, 8, 6) - 0.5) + Math.max(0, n3(c.p, 4, 11) - 0.45) * 0.4, t = clamp((0.018 - v) * 70) * back; if (t > 0) { set(c, hex('#ff7a1c'), t); c.glow = t }
  } } } },
  clips: {
    idle: { action: 'idle-loop', from: 1, to: 16, time: 1.6, loop: true },
    walk: { action: 'run-loop', from: 1, to: 12, time: 0.55, loop: true, stride: 1.3 },
    attack: { action: 'idle-loop', from: 1, to: 1, time: 0.7, strike: 0.5, pose: (u) => { const w = ramp(u, 0, 0.35) - ramp(u, 0.4, 0.55), b = bump(u, 0.4, 0.95); return { jaw: [(w * 0.4 + b * 0.8), 0, 0], turn: [-w * 0.14 + b * 0.08, 0, 0], move: [0, w * 0.04, b * 0.25 - w * 0.12] } } },
    death: { action: 'idle-loop', from: 1, to: 1, time: 0.7, pose: (u) => { const d = ramp(u, 0, 0.8); return { turn: [0, 0, d * 1.5], move: [d * 0.2, d * 0.25, 0] } } },
  },
}

// ─── rồng vực thẳm ───
const dragon = {
  dir: 'x_og2_cethiel', file: 'dragon-2_79b.blend', rig: { mesh: ['dragon'] }, up: 'z-', size: 1.5,
  skins: { dragon: { '*': { tex: 'dragon_black.png', tile: [1024, 1024], tris: 0, rough: 0.55 } } },
  clips: {
    idle: { action: 'Idle', from: 1, to: 102, time: 4, loop: true },
    walk: { action: 'Walk', from: 1, to: 41, time: 1.3, loop: true, stride: 0.95 },
    attack: { action: 'Attack', from: 1, to: 41, time: 1.2, strike: 0.5 },
    death: { action: 'Die', from: 1, to: 60, time: 1.4 },
  },
}

export const BEASTS = {
  'cave-bat': bat(mul(1.1, 1, 1)),
  'moss-bat': bat(tint('#a3b46a', 2.2)),
  golem: giant({ paint: rock('#77746c', '#8f8a7e'), tris: 6500 }),
  stoneman: giant({ paint: rock('#8c8276', '#6a6660'), tris: 3600 }),
  'lava-warden': giant({ paint: (c) => { rock('#2c2422', '#3c302c')(c); cracks(c) }, tris: 5000 }),
  'rotten-treant': giant({ paint: mul(0.95, 0.9, 0.75), tree: mul(0.9, 0.85, 0.5), size: 2.1, tris: 6000 }),
  'field-wolf': wolf,
  'horn-rabbit': rabbit,
  'fang-squirrel': squirrel,
  'bark-boar': boar,
  'forest-spider': hornet,
  'poison-frog': frog,
  'fire-salamander': lizard,
  'abyss-dragon': dragon,
}
