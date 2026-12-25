import * as THREE from 'three'
import { Builder, blob, byHeight, chain, clamp01, ellipsoid, rod, smooth, tube, type Ring, type Surface, type V3, type WeightFn, type Weights } from './geo'
import { JOINT, side, type BoneName, type Side } from './skeleton'
import type { Look } from './looks'

/*
 * Thân người + trang phục. Quần áo chính là bề mặt thân (tô màu theo vòng) nên không có da lòi qua áo;
 * giáp, áo choàng, váy, mũ là lớp phủ ngay bên ngoài. Tỉ lệ ~1 : 5.5 (đầu so với chiều cao), dáng thon kiểu anime-fantasy.
 */

export const HEAD_C: V3 = [0, 1.615, 0.012]
export const HEAD_R: V3 = [0.118, 0.138, 0.13]

/** Điểm trên mặt đầu theo hướng đơn vị (cằm thon, gáy tròn, sống mũi nhỏ). `grow` nở đều ra ngoài (tóc, mũ, lớp mặt) */
export function headPoint(dx: number, dy: number, dz: number, grow = 0): V3 {
  let x = dx * (HEAD_R[0] + grow)
  const y = dy * (HEAD_R[1] + grow)
  let z = dz * (HEAD_R[2] + grow)
  if (dy < 0) {
    const k = dy * dy
    x *= 1 - 0.32 * k
    if (dz > 0) z *= 1 - 0.1 * k
  }
  if (dz < 0) z *= 1.07
  // sống mũi: một gờ nhỏ giữa mặt (mặt anime gần như phẳng)
  z += Math.exp(-(dx * dx * 420 + (dy + 0.16) ** 2 * 140)) * Math.max(0, dz) * 0.016
  return [HEAD_C[0] + x, HEAD_C[1] + y, HEAD_C[2] + z]
}

type PRing = Ring & { s: Surface }

/** Ống tô màu theo vòng (đầu bịt dùng màu vòng đầu / cuối) */
function rings(b: Builder, list: PRing[], seg: number, w: WeightFn | BoneName, opts: Parameters<typeof tube>[2] = {}) {
  const { geo, cols } = tube(list, seg, opts)
  const n = list.length * cols
  b.add(
    geo,
    (i) => {
      if (i < n) return list[Math.floor(i / cols)].s
      return opts.capStart && i === n ? list[0].s : list[list.length - 1].s
    },
    w,
  )
}

/** Điểm trên đường gấp khúc theo tham số u (0 = điểm đầu, 1 = điểm thứ hai…) */
function along(js: V3[], u: number): V3 {
  const i = Math.min(js.length - 2, Math.max(0, Math.floor(u)))
  const t = u - i
  const a = js[i]
  const c = js[i + 1]
  return [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t]
}

// ─── thân ───

/** [y, rx, rz, lệch z] từ đáy chậu lên chân cổ */
const TORSO: Record<'m' | 'f', [number, number, number, number][]> = {
  m: [[0.865, 0.05, 0.05, 0], [0.9, 0.135, 0.092, 0], [0.96, 0.152, 0.1, -0.005], [1.03, 0.142, 0.094, 0], [1.1, 0.128, 0.088, 0.005], [1.18, 0.138, 0.094, 0.01], [1.26, 0.155, 0.104, 0.015], [1.33, 0.165, 0.104, 0.012], [1.385, 0.162, 0.096, 0], [1.425, 0.12, 0.08, -0.005], [1.455, 0.06, 0.05, -0.01]],
  f: [[0.865, 0.05, 0.05, 0], [0.9, 0.14, 0.095, 0], [0.96, 0.158, 0.104, -0.008], [1.03, 0.135, 0.09, 0], [1.1, 0.112, 0.08, 0.005], [1.17, 0.118, 0.084, 0.01], [1.24, 0.13, 0.1, 0.025], [1.3, 0.138, 0.1, 0.02], [1.36, 0.142, 0.088, 0], [1.41, 0.11, 0.075, -0.005], [1.45, 0.055, 0.048, -0.01]],
}

/** Bán kính thân ở độ cao y (nội suy bảng TORSO) */
function torsoAt(look: Look, y: number) {
  const t = TORSO[look.build]
  for (let i = 0; i < t.length - 1; i++) {
    const a = t[i]
    const c = t[i + 1]
    if (y <= c[0]) {
      const k = clamp01((y - a[0]) / (c[0] - a[0]))
      return { rx: a[1] + (c[1] - a[1]) * k, rz: a[2] + (c[2] - a[2]) * k, oz: a[3] + (c[3] - a[3]) * k }
    }
  }
  const l = t[t.length - 1]
  return { rx: l[1], rz: l[2], oz: l[3] }
}

const spineW = byHeight([[0, 'hips'], [1.06, 'spine'], [1.22, 'chest']], 0.05)
/** Trọng số thân: hông / sống / ngực theo độ cao; đáy pha sang đùi, vai pha sang xương vai */
const torsoW: WeightFn = (x, y, z) => {
  const base = spineW(x, y, z)
  const s: Side = x >= 0 ? 'L' : 'R'
  if (y < 0.95) {
    const k = smooth(clamp01((0.95 - y) / 0.08)) * 0.5 * clamp01(Math.abs(x) / 0.12)
    return [...base.map(([bn, v]) => [bn, v * (1 - k)] as const), [`thigh${s}`, k]]
  }
  if (y > 1.3 && Math.abs(x) > 0.12) {
    const k = clamp01((Math.abs(x) - 0.12) / 0.06) * 0.45
    return [...base.map(([bn, v]) => [bn, v * (1 - k)] as const), [`shoulder${s}`, k]]
  }
  return base
}

/** Váy / áo choàng dài: trên bám hông, càng xuống càng theo đùi cùng phía */
const skirtW = (top: number, bot: number): WeightFn => (x, y) => {
  const k = smooth(clamp01((top - y) / Math.min(0.45, top - bot))) * 0.95
  // tách hai bên rõ: vạt trái theo đùi trái, vạt phải theo đùi phải, chỉ giữa trước / sau mới chia đôi
  const sL = smooth(clamp01(0.5 + x / 0.12))
  return [['hips', 1 - k], ['thighL', k * sL], ['thighR', k * (1 - sL)]]
}

const capeW = byHeight([[0, 'cape3'], [0.94, 'cape2'], [1.24, 'cape'], [1.43, 'chest']], 0.09)

type Kit = {
  shirt: Surface
  sleeve: 'long' | 'short' | 'none' | 'wide'
  sleeveS: Surface
  cuff: Surface
  glove: Surface | null
  pants: Surface
  boots: Surface
  bootTop: number
  plate: boolean
  pauldrons: boolean
  greaves: boolean
  bracers: Surface | null
  belt: Surface | null
  skirt: { top: number; bot: number; flare: number; s: Surface; hem: Surface; slit?: boolean } | null
  vest: Surface | null
  apron: { s: Surface; top: number; bot: number } | null
  cowl: Surface | null
  mantle: { s: Surface; trim: Surface } | null
  quiver: boolean
  frontTrim: Surface | null
  /** dây đan chéo qua khe áo nịt */
  laces?: boolean
  /** túi da đeo hông phải */
  pouch?: boolean
}

/** Trang phục → các lớp cần dựng */
function kitOf(look: Look): Kit {
  const p = look.pal
  const cloth = (c: string, rough = 0.85): Surface => ({ color: c, rough })
  const leather: Surface = { color: p.leather, rough: 0.6 }
  const metal: Surface = { color: p.metal, rough: 0.32, metal: 0.9 }
  const base: Kit = {
    shirt: cloth(p.main),
    sleeve: 'long',
    sleeveS: cloth(p.main),
    cuff: cloth(p.trim, 0.7),
    glove: null,
    pants: cloth(p.pants),
    boots: { color: p.boots, rough: 0.55 },
    bootTop: 0.3,
    plate: false,
    pauldrons: false,
    greaves: false,
    bracers: null,
    belt: leather,
    skirt: null,
    vest: null,
    apron: null,
    cowl: null,
    mantle: null,
    quiver: false,
    frontTrim: null,
  }
  switch (look.outfit) {
    case 'knight':
      return { ...base, glove: leather, bootTop: 0.19, plate: true, pauldrons: true, greaves: true, bracers: metal, skirt: { top: 1.0, bot: 0.64, flare: 0.05, s: cloth(p.main), hem: cloth(p.trim, 0.6) } }
    case 'guard':
      return { ...base, glove: leather, bootTop: 0.19, plate: true, pauldrons: true, greaves: true, skirt: { top: 1.0, bot: 0.7, flare: 0.04, s: cloth(p.main), hem: cloth(p.trim, 0.6) } }
    case 'ranger':
      return { ...base, cuff: leather, glove: leather, bootTop: 0.47, bracers: leather, vest: leather, laces: true, pouch: true, skirt: { top: 1.0, bot: 0.76, flare: 0.06, s: cloth(p.second), hem: cloth(p.trim, 0.6), slit: true }, cowl: cloth(p.second), quiver: true }
    case 'rogue':
      // áo da bó, tà áo ngắn xẻ, găng + giáp tay da, khăn quàng cổ màu nhấn
      return { ...base, cuff: leather, glove: leather, bootTop: 0.42, bracers: leather, vest: leather, skirt: { top: 1.0, bot: 0.66, flare: 0.05, s: cloth(p.main), hem: cloth(p.second, 0.7), slit: true }, belt: cloth(p.second, 0.7), pouch: true }
    case 'mage':
      return { ...base, sleeve: 'wide', bootTop: 0.2, belt: cloth(p.trim, 0.5), skirt: { top: 1.02, bot: 0.07, flare: 0.13, s: cloth(p.main), hem: cloth(p.trim, 0.45) }, mantle: { s: cloth(p.second), trim: cloth(p.trim, 0.45) }, frontTrim: cloth(p.trim, 0.45) }
    case 'scholar':
      return { ...base, sleeve: 'wide', bootTop: 0.2, belt: cloth(p.trim, 0.5), skirt: { top: 1.02, bot: 0.08, flare: 0.1, s: cloth(p.main), hem: cloth(p.trim, 0.5) }, mantle: { s: cloth(p.second), trim: cloth(p.trim, 0.5) } }
    case 'smith':
      return { ...base, sleeve: 'short', glove: leather, apron: { s: { color: p.second, rough: 0.55 }, top: 1.36, bot: 0.5 } }
    case 'merchant':
      return { ...base, vest: cloth(p.second), skirt: look.build === 'f' ? { top: 1.0, bot: 0.4, flare: 0.1, s: cloth(p.second), hem: cloth(p.trim, 0.6) } : null, apron: { s: cloth(p.main, 0.9), top: 1.06, bot: 0.5 } }
    case 'traveler':
      return { ...base, bootTop: 0.42, skirt: { top: 1.0, bot: 0.55, flare: 0.07, s: cloth(p.second), hem: cloth(p.trim, 0.7), slit: true }, cowl: cloth(p.second) }
    case 'villager':
      return look.build === 'f'
        ? { ...base, sleeve: 'short', vest: cloth(p.second), skirt: { top: 1.0, bot: 0.42, flare: 0.1, s: cloth(p.second), hem: cloth(p.trim, 0.7) } }
        : { ...base, vest: cloth(p.second) }
  }
}

/** Dựng thân + trang phục (chưa gồm tóc, mặt) */
export function buildBody(b: Builder, look: Look) {
  const kit = kitOf(look)
  const skin: Surface = { color: look.skin, rough: 0.62 }

  // ── thân ──
  const T = TORSO[look.build]
  const torso: PRing[] = []
  for (const [y, rx, rz, oz] of T) {
    const s = y < 1.0 ? kit.pants : kit.shirt
    torso.push({ p: [0, y, oz], rx, rz, sq: 2.15, s })
  }
  rings(b, torso, 20, torsoW, { capStart: true })

  // ── cổ, đầu, tai ──
  rings(b, [
    { p: [0, 1.4, -0.012], rx: 0.05, rz: 0.048, s: skin },
    { p: [0, 1.47, -0.006], rx: 0.045, rz: 0.044, s: skin },
    { p: [0, 1.545, 0.0], rx: 0.044, rz: 0.044, s: skin },
  ], 12, byHeight([[0, 'chest'], [1.44, 'neck'], [1.51, 'head']], 0.03))
  b.add(blob((dx, dy, dz) => headPoint(dx, dy, dz), 26, 18).geo, skin, 'head')
  for (const s of ['L', 'R'] as const) {
    const sx = s === 'L' ? 1 : -1
    b.add(ellipsoid([sx * 0.114, 1.6, -0.008], [0.016, 0.03, 0.022], 8, 6), skin, 'head')
    if (look.elf) b.add(rod([sx * 0.12, 1.615, -0.012], [sx * 0.175, 1.675, -0.05], 0.017, 0.002, 6, 2), skin, 'head')
  }

  // ── tay ──
  for (const s of ['L', 'R'] as const) buildArm(b, look, kit, skin, s)
  // ── chân ──
  for (const s of ['L', 'R'] as const) buildLeg(b, look, kit, s)

  buildLayers(b, look, kit)
}

function buildArm(b: Builder, look: Look, kit: Kit, skin: Surface, s: Side) {
  const sx = s === 'L' ? 1 : -1
  const js: V3[] = [[sx * (look.build === 'f' ? 0.11 : 0.12), 1.365, -0.01], side(JOINT.upperArm, s), side(JOINT.foreArm, s), side(JOINT.hand, s)]
  const f = look.build === 'f' ? 0.88 : 1
  // u: 0 trong vai, 1 khớp vai, 2 khuỷu, 3 cổ tay
  const prof: [number, number][] = [[0, 0.05], [0.6, 0.056], [1, 0.055], [1.3, 0.05], [1.7, 0.043], [2, 0.036], [2.25, 0.039], [2.6, 0.034], [3, 0.026]]
  const sleeveEnd = kit.sleeve === 'long' ? 2.88 : kit.sleeve === 'short' ? 1.55 : kit.sleeve === 'wide' ? 1.9 : 0.9
  const list: PRing[] = []
  for (const [u, r] of prof) {
    const covered = u <= sleeveEnd
    list.push({ p: along(js, u), rx: r * f + (covered ? 0.004 : 0), rz: r * f + (covered ? 0.004 : 0), s: covered ? kit.sleeveS : kit.glove && u > 2.75 ? kit.glove : skin })
  }
  // cổ tay áo: hai vòng sát nhau, vòng ngoài to hơn
  if (kit.sleeve === 'long' || kit.sleeve === 'short') {
    const r = prof.find(([u]) => u >= sleeveEnd)![1] * f
    const at = list.findIndex((_x, i) => prof[i][0] > sleeveEnd)
    list.splice(at, 0, { p: along(js, sleeveEnd - 0.02), rx: r + 0.012, rz: r + 0.012, s: kit.cuff }, { p: along(js, sleeveEnd), rx: r + 0.012, rz: r + 0.012, s: kit.cuff }, { p: along(js, sleeveEnd + 0.005), rx: r, rz: r, s: kit.glove && sleeveEnd > 2.7 ? kit.glove : skin })
  }
  const armW = chain([side(JOINT.shoulder, s), ...js.slice(1), [sx * 0.222, 0.8, 0.02]], [`shoulder${s}`, `upperArm${s}`, `foreArm${s}`, `hand${s}`], 0.05, 'chest')
  rings(b, list, 12, armW)
  // cơ vai
  b.add(ellipsoid([sx * 0.18, 1.37, -0.01], [0.05 * f, 0.056, 0.052 * f], 10, 8), kit.sleeve === 'none' ? skin : kit.sleeveS, (): Weights => [[`upperArm${s}`, 0.65], [`shoulder${s}`, 0.35]])
  // tay áo rộng (pháp sư): loe từ khuỷu, mép gập vào trong
  if (kit.sleeve === 'wide') {
    const dark: Surface = { color: '#1a1424', rough: 0.9 }
    const w: PRing[] = [
      { p: along(js, 1.75), rx: 0.05, rz: 0.05, s: kit.sleeveS },
      { p: along(js, 2.3), rx: 0.072, rz: 0.07, s: kit.sleeveS },
      { p: along(js, 2.78), rx: 0.098, rz: 0.092, s: kit.sleeveS },
      { p: along(js, 2.82), rx: 0.1, rz: 0.095, s: kit.cuff },
      { p: along(js, 2.86), rx: 0.096, rz: 0.09, s: kit.cuff },
      { p: along(js, 2.82), rx: 0.08, rz: 0.075, s: dark },
    ]
    rings(b, w, 12, armW, { capEnd: true })
  }
  if (kit.bracers) {
    const br: PRing[] = [2.2, 2.25, 2.8, 2.85].map((u, i) => ({ p: along(js, u), rx: (i === 0 || i === 3 ? 0.04 : 0.045) * f, rz: (i === 0 || i === 3 ? 0.04 : 0.045) * f, s: kit.bracers! }))
    rings(b, br, 10, armW)
  }
  // nắm tay + ngón cái
  const J = side(JOINT.hand, s)
  const hand = kit.glove ?? skin
  b.add(ellipsoid([J[0], J[1] - 0.052, J[2] + 0.012], [0.027 * f + 0.003, 0.048, 0.04 * f], 10, 8), hand, `hand${s}`)
  b.add(ellipsoid([J[0] - sx * 0.014, J[1] - 0.035, J[2] + 0.036], [0.013, 0.026, 0.015], 6, 6), hand, `hand${s}`)
}

function buildLeg(b: Builder, look: Look, kit: Kit, s: Side) {
  const sx = s === 'L' ? 1 : -1
  const js: V3[] = [[sx * 0.075, 1.04, 0], side(JOINT.thigh, s), side(JOINT.shin, s), side(JOINT.foot, s)]
  const f = look.build === 'f' ? 0.95 : 1
  const prof: [number, number][] = [[0, 0.08], [1, 0.088], [1.3, 0.082], [1.7, 0.066], [2, 0.052], [2.2, 0.057], [2.45, 0.056], [2.75, 0.042], [3, 0.036]]
  const list: PRing[] = []
  let cuffed = false
  for (const [u, r] of prof) {
    const p = along(js, u)
    const boot = p[1] < kit.bootTop
    if (boot && !cuffed) {
      // cổ giày: một vòng loe ra
      cuffed = true
      const rTop = r * f + 0.014
      const pc = along(js, u - 0.08)
      list.push({ p: [pc[0], kit.bootTop + 0.012, pc[2]], rx: rTop, rz: rTop, s: kit.boots }, { p: [pc[0], kit.bootTop - 0.004, pc[2]], rx: rTop, rz: rTop, s: kit.boots })
    }
    list.push({ p, rx: r * f + (boot ? 0.007 : 0), rz: r * f + (boot ? 0.007 : 0), s: boot ? kit.boots : kit.pants })
  }
  const legW = chain(js, ['hips', `thigh${s}`, `shin${s}`], 0.06)
  // áo dài chấm gót: chân trong áo không bao giờ thấy, bỏ đi để khi bước chân không đâm xuyên vạt áo
  const robe = kit.skirt && kit.skirt.bot < 0.3 ? kit.skirt.bot + 0.12 : Infinity
  const shown = list.filter((r) => r.p[1] < robe)
  rings(b, shown.length >= 2 ? shown : list, 12, legW, { capEnd: true, capStart: shown.length < list.length })
  // bàn chân (giày): ống dọc trục z
  const x = sx * 0.1
  const foot: PRing[] = [
    { p: [x, 0.05, -0.07], rx: 0.03, rz: 0.03, s: kit.boots },
    { p: [x, 0.055, -0.045], rx: 0.044, rz: 0.05, s: kit.boots },
    { p: [x, 0.05, 0.0], rx: 0.047, rz: 0.048, s: kit.boots },
    { p: [x, 0.04, 0.06], rx: 0.047, rz: 0.038, s: kit.boots },
    { p: [x, 0.033, 0.11], rx: 0.042, rz: 0.03, s: kit.boots },
    { p: [x, 0.028, 0.145], rx: 0.028, rz: 0.02, s: kit.boots },
  ]
  const sole: Surface = { color: '#2a1e16', rough: 0.9 }
  rings(b, foot, 12, chain([side(JOINT.foot, s), side(JOINT.toe, s), [x, 0.02, 0.17]], [`foot${s}`, `toe${s}`], 0.03), { ref: [0, 1, 0], capStart: true, capEnd: true })
  rings(b, [
    { p: [x, 0.012, -0.068], rx: 0.03, rz: 0.012, s: sole },
    { p: [x, 0.012, 0.0], rx: 0.048, rz: 0.012, s: sole },
    { p: [x, 0.012, 0.14], rx: 0.03, rz: 0.012, s: sole },
  ], 10, chain([side(JOINT.foot, s), side(JOINT.toe, s), [x, 0.02, 0.17]], [`foot${s}`, `toe${s}`], 0.03), { ref: [0, 1, 0], capStart: true, capEnd: true })
  if (kit.greaves) {
    const metal: Surface = { color: look.pal.metal, rough: 0.3, metal: 0.9 }
    const g: PRing[] = [0.47, 0.45, 0.3, 0.2].map((y, i) => {
      const p = along(js, 2 + (JOINT.shin[1] - y) / (JOINT.shin[1] - JOINT.foot[1]))
      const r = (i === 0 ? 0.058 : i === 3 ? 0.048 : 0.064) * f
      return { p, rx: r, rz: r + 0.004, oz: 0.004, s: metal }
    })
    rings(b, g, 12, legW)
    const k = side(JOINT.shin, s)
    // miếng gối: vỏ cong mỏng ôm trước gối
    b.add(blob((dx, dy, dz) => [k[0] + dx * 0.05, k[1] + 0.012 + dy * 0.045, k[2] + 0.012 + dz * 0.05], 12, 8, (_dx, _dy, dz) => dz > 0.35).geo, metal, (): Weights => [[`thigh${s}`, 0.5], [`shin${s}`, 0.5]])
  }
}

function buildLayers(b: Builder, look: Look, kit: Kit) {
  const p = look.pal
  const metal: Surface = { color: p.metal, rough: 0.3, metal: 0.9 }
  const trim: Surface = { color: p.trim, rough: 0.4, metal: 0.6 }
  const over = (y: number, grow: number, s: Surface, sq = 2.15): PRing => {
    const t = torsoAt(look, y)
    return { p: [0, y, t.oz], rx: t.rx + grow, rz: t.rz + grow, sq, s }
  }
  // lớp phủ thân phải có vòng ở đúng độ cao các vòng của thân, không thì chỗ thân phồng sẽ lòi qua giữa hai vòng
  const levels = (y0: number, y1: number) => [y0, ...TORSO[look.build].map((r) => r[0]).filter((y) => y > y0 + 0.01 && y < y1 - 0.01), y1]

  // giáp ngực
  if (kit.plate) {
    const ys = [1.04, ...levels(1.05, 1.43)]
    const list = ys.map((y, i) => over(y, i === 0 ? 0.01 : 0.017, i <= 1 ? trim : metal, 2.3))
    rings(b, list, 20, torsoW)
  }
  // áo gile / áo da
  if (kit.vest) {
    const vs = kit.vest
    const ys = levels(1.0, 1.41)
    const list = ys.map((y) => over(y, 0.01, vs))
    // cung tròn chừa khe phía trước (+z) để lộ áo trong; vạt hơi mở rộng xuống dưới
    rings(b, list, 20, torsoW, { arc: Math.PI * 2 * 0.86, phase: -Math.PI / 2 })
  }
  // váy / tà áo / áo choàng dài
  if (kit.skirt) {
    const k = kit.skirt
    const top = torsoAt(look, k.top)
    const list: PRing[] = []
    const n = 6
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const y = k.top + (k.bot - k.top) * t
      const fl = k.flare * Math.sqrt(t)
      // dưới hông phải rộng hơn đùi (khớp háng x 0.092, bán kính đùi ~0.09) để chân không lòi qua mép váy
      const cover = y > 0.99 ? 0.16 : 0.198
      // nếp li sâu dần về phía gấu
      list.push({ p: [0, y, top.oz - 0.005 * t], rx: Math.max(top.rx + 0.012, cover) + fl, rz: Math.max(top.rz + 0.016, y > 0.99 ? 0 : 0.112) + fl * 0.85, s: k.s, wave: 0.07 * t * t, waves: 13 })
    }
    const last = list[list.length - 1]
    list.push({ ...last, p: [last.p[0], k.bot - 0.025, last.p[2]], rx: last.rx + 0.006, rz: last.rz + 0.006, s: k.hem })
    const { geo, cols } = tube(list, 52)
    const ft = kit.frontTrim
    b.add(
      geo,
      (i, x, _y, z) => {
        const r = list[Math.min(list.length - 1, Math.floor(i / cols))]
        if (ft && z > 0 && Math.abs(x) < 0.022) return ft
        return r.s
      },
      skirtW(k.top, k.bot),
    )
  }
  // dây đan chéo khe áo nịt
  if (kit.laces) {
    const lace: Surface = { color: '#2e1e14', rough: 0.7 }
    for (let i = 0; i < 4; i++) {
      const y = 1.06 + i * 0.07
      const t = torsoAt(look, y + 0.035)
      const z = t.oz + t.rz + 0.016
      b.add(rod([-0.032, y, z], [0.032, y + 0.06, z], 0.0035, 0.0035, 4, 1), lace, torsoW)
      b.add(rod([0.032, y, z], [-0.032, y + 0.06, z], 0.0035, 0.0035, 4, 1), lace, torsoW)
    }
  }
  // túi da bên hông phải
  if (kit.pouch) {
    const lea: Surface = { color: p.leather, rough: 0.55 }
    b.add(ellipsoid([-0.15, 0.95, 0.05], [0.032, 0.045, 0.035], 10, 8), lea, 'hips')
    b.add(ellipsoid([-0.152, 0.982, 0.06], [0.034, 0.016, 0.034], 10, 6), { color: p.leather, rough: 0.45 }, 'hips')
    b.add(ellipsoid([-0.152, 0.975, 0.094], [0.008, 0.008, 0.004], 6, 4), { color: p.trim, rough: 0.3, metal: 0.8 }, 'hips')
  }
  // thắt lưng + khoá
  if (kit.belt) {
    rings(b, [over(0.985, 0.0, kit.belt), over(0.99, 0.013, kit.belt), over(1.04, 0.013, kit.belt), over(1.045, 0.0, kit.belt)], 20, torsoW)
    const t = torsoAt(look, 1.012)
    b.add(ellipsoid([0, 1.012, t.oz + t.rz + 0.016], [0.026, 0.022, 0.008], 8, 6), trim, 'hips')
  }
  // tạp dề
  if (kit.apron) {
    const a = kit.apron
    const list: PRing[] = []
    const n = 6
    for (let i = 0; i <= n; i++) {
      const y = a.top + (a.bot - a.top) * (i / n)
      const t = torsoAt(look, Math.max(0.95, y))
      let z = t.oz + t.rz + (y < 0.95 ? 0.03 + (0.95 - y) * 0.12 : 0.012)
      const sk = kit.skirt
      if (sk && y < sk.top) {
        const st = clamp01((sk.top - y) / (sk.top - sk.bot))
        z = Math.max(z, Math.max(torsoAt(look, sk.top).rz + 0.016, y > 0.99 ? 0 : 0.112) + sk.flare * Math.sqrt(st) * 0.85 + 0.014)
      }
      list.push({ p: [0, y, z], rx: look.build === 'f' ? 0.12 : 0.13, rz: 0.007, s: a.s })
    }
    rings(b, list, 12, (x, y, z) => (y > 1.0 ? torsoW(x, y, z) : skirtW(1.0, a.bot)(x, y, z)))
  }
  // giáp vai
  if (kit.pauldrons)
    for (const s of ['L', 'R'] as const) {
      const sx = s === 'L' ? 1 : -1
      const pd = blob((dx, dy, dz) => [sx * 0.2 + dx * 0.085, 1.405 + dy * 0.07, -0.01 + dz * 0.092], 14, 10, (_dx, dy) => dy > -0.25).geo
      b.add(pd, metal, (): Weights => [[`upperArm${s}`, 0.6], [`shoulder${s}`, 0.4]])
      const rim = blob((dx, dy, dz) => [sx * 0.2 + dx * 0.088, 1.405 + dy * 0.072, -0.01 + dz * 0.095], 14, 10, (_dx, dy) => dy > -0.3 && dy < -0.12).geo
      b.add(rim, trim, (): Weights => [[`upperArm${s}`, 0.6], [`shoulder${s}`, 0.4]])
    }
  // áo choàng vai pháp sư
  if (kit.mantle) {
    const m = kit.mantle
    rings(b, [
      { p: [0, 1.29, -0.005], rx: 0.215, rz: 0.15, sq: 2.4, s: m.trim },
      { p: [0, 1.3, -0.005], rx: 0.22, rz: 0.152, sq: 2.4, s: m.s },
      { p: [0, 1.37, -0.01], rx: 0.2, rz: 0.13, sq: 2.4, s: m.s },
      { p: [0, 1.43, -0.012], rx: 0.13, rz: 0.1, s: m.s },
      { p: [0, 1.5, -0.02], rx: 0.085, rz: 0.08, s: m.trim },
      { p: [0, 1.51, -0.02], rx: 0.075, rz: 0.07, s: m.trim },
    ], 20, (x, y, z): Weights => (y > 1.46 ? [['chest', 0.6], ['neck', 0.4]] : torsoW(x, y, z)))
    b.add(ellipsoid([0, 1.39, 0.115], [0.022, 0.022, 0.012], 8, 6), { color: '#7a3ad8', rough: 0.15, metal: 0.3 }, 'chest')
  }
  // cổ áo trùm (mũ trùm hạ xuống)
  if (kit.cowl) {
    const c = kit.cowl
    rings(b, [
      { p: [0, 1.32, -0.01], rx: 0.19, rz: 0.135, s: c },
      { p: [0, 1.4, -0.015], rx: 0.16, rz: 0.12, s: c },
      { p: [0, 1.46, -0.02], rx: 0.1, rz: 0.09, s: c },
      { p: [0, 1.49, -0.025], rx: 0.08, rz: 0.078, s: c },
    ], 18, (x, y, z): Weights => (y > 1.45 ? [['chest', 0.6], ['neck', 0.4]] : torsoW(x, y, z)), { capStart: false })
    // mũ trùm hạ: một túi vải gấp sau gáy
    b.add(ellipsoid([0, 1.45, -0.125], [0.12, 0.085, 0.065], 14, 10), c, 'chest')
    b.add(ellipsoid([0, 1.42, -0.17], [0.07, 0.06, 0.03], 10, 8), c, 'chest')
  }
  // áo choàng lưng
  const capeColor = look.cape
  if (capeColor) {
    capeSheet(b, capeColor, p.trim, look.capeLen ?? 0.55)
    // ghim áo choàng ở hai vai
    for (const sx of [1, -1]) b.add(ellipsoid([sx * 0.12, 1.4, 0.07], [0.02, 0.02, 0.01], 8, 6), trim, 'chest')
  }
  // ống tên sau lưng
  if (kit.quiver) {
    const lea: Surface = { color: p.leather, rough: 0.55 }
    b.add(rod([0.09, 1.02, -0.15], [-0.07, 1.42, -0.17], 0.042, 0.046, 10, 3), lea, spineW)
    for (let i = 0; i < 4; i++) {
      const ox = -0.08 + i * 0.012
      b.add(ellipsoid([ox + (i % 2) * 0.01, 1.47 + (i % 2) * 0.012, -0.175 + i * 0.006], [0.012, 0.035, 0.004], 6, 4), { color: i % 2 ? '#e8e0d0' : p.trim, rough: 0.8 }, 'chest')
    }
    // dây đeo chéo ngực
    rings(b, [
      { p: [-0.15, 1.4, 0.0], rx: 0.02, rz: 0.008, s: lea },
      { p: [0.0, 1.22, 0.115], rx: 0.02, rz: 0.008, s: lea },
      { p: [0.15, 1.05, 0.0], rx: 0.02, rz: 0.008, s: lea },
    ], 6, torsoW)
  }
  buildHeadwear(b, look)
}

/** Vòng quanh đầu ở độ cao y (mũ, khăn, vương miện) */
function headRing(y: number, grow: number): Ring {
  const dy = (y - HEAD_C[1]) / HEAD_R[1]
  const c = Math.sqrt(Math.max(0, 1 - dy * dy))
  return { p: [0, y, HEAD_C[2] - 0.004], rx: HEAD_R[0] * c + grow, rz: HEAD_R[2] * c * 1.035 + grow }
}

/**
 * Áo choàng: tấm vải hai mặt (mặt ngoài màu áo, lót tối hơn) có 3 nếp gấp dọc sâu dần xuống dưới,
 * phần trên ôm qua vai. Gắn 3 xương cape / cape2 / cape3 (capeSim.ts lắc theo chuyển động).
 */
function capeSheet(b: Builder, color: string, trim: string, bottom: number) {
  const R = 14
  const C = 22
  const TH = 0.012
  const outer: Surface = { color, rough: 0.78 }
  const lining = new THREE.Color(color).multiplyScalar(0.55)
  const inner: Surface = { color: `#${lining.getHexString()}`, rough: 0.85 }
  const hem: Surface = { color: trim, rough: 0.45, metal: 0.5 }
  const pt = (r: number, c: number, back: boolean): V3 => {
    const t = r / R
    const u = (c / C) * 2 - 1
    const y = 1.45 - t * (1.45 - bottom)
    // áo choàng ngắn (cung thủ): ôm vai rộng hơn, không loe nhiều
    const short = bottom > 0.85
    const hw = (short ? 0.19 : 0.15) + (short ? 0.05 : 0.13) * Math.sqrt(t)
    // ôm vai ở trên, thẳng dần xuống dưới; nếp gấp sâu dần
    const z0 = -0.105 - (short ? 0.03 : 0.095) * t + u * u * (short ? 0.11 : 0.075) * (1 - t) ** 2
    const fold = Math.sin(u * Math.PI * 3) * (0.004 + 0.028 * t)
    return [u * hw, y, z0 + fold - (back ? TH : 0)]
  }
  const pos: number[] = []
  const surf: Surface[] = []
  const idx: number[] = []
  const grid = (back: boolean) => {
    const base = pos.length / 3
    for (let r = 0; r <= R; r++)
      for (let c = 0; c <= C; c++) {
        pos.push(...pt(r, c, back))
        surf.push(r >= R - 1 ? hem : back ? outer : inner)
      }
    for (let r = 0; r < R; r++)
      for (let c = 0; c < C; c++) {
        const a = base + r * (C + 1) + c
        const d = a + C + 1
        // mặt trong (sát lưng) nhìn về +z, mặt ngoài nhìn về −z
        if (back) idx.push(a, a + 1, d, a + 1, d + 1, d)
        else idx.push(a, d, a + 1, a + 1, d, d + 1)
      }
    return base
  }
  const fi = grid(false)
  const bi = grid(true)
  // mép hai bên + gấu: nối hai mặt
  const edge = (ka: number, kb: number, flip: boolean) => (flip ? idx.push(fi + ka, bi + ka, fi + kb, fi + kb, bi + ka, bi + kb) : idx.push(fi + ka, fi + kb, bi + ka, fi + kb, bi + kb, bi + ka))
  for (let r = 0; r < R; r++) {
    edge(r * (C + 1), (r + 1) * (C + 1), false)
    edge(r * (C + 1) + C, (r + 1) * (C + 1) + C, true)
  }
  for (let c = 0; c < C; c++) edge(R * (C + 1) + c, R * (C + 1) + c + 1, false)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  b.add(g, (i) => surf[i] ?? outer, capeW)
}

function buildHeadwear(b: Builder, look: Look) {
  const p = look.pal
  const metal: Surface = { color: p.metal, rough: 0.28, metal: 0.92 }
  const trim: Surface = { color: p.trim, rough: 0.35, metal: 0.7 }
  switch (look.head) {
    case 'helmet': {
      b.add(blob((dx, dy, dz) => headPoint(dx, dy, dz, 0.026), 22, 14, (_dx, dy, dz) => dy > -0.05 || (dz < -0.2 && dy > -0.55)).geo, metal, 'head')
      rings(b, [{ ...headRing(1.625, 0.03), s: trim }, { ...headRing(1.6, 0.034), s: trim }, { ...headRing(1.59, 0.028), s: trim }], 22, 'head')
      b.add(rod([0, 1.68, 0.152], [0, 1.58, 0.16], 0.009, 0.007, 6, 1), metal, 'head')
      // chỏm lông
      b.add(rod([0, 1.78, -0.01], [0, 1.83, -0.12], 0.018, 0.04, 8, 3), { color: p.main, rough: 0.9 }, 'head')
      break
    }
    case 'brim': {
      const hat: Surface = { color: p.second, rough: 0.85 }
      b.add(ellipsoid([0, 1.715, 0.0], [0.25, 0.012, 0.26], 22, 6), hat, 'head')
      rings(b, [
        { p: [0, 1.7, 0], rx: 0.13, rz: 0.14, s: { color: p.leather, rough: 0.6 } },
        { p: [0, 1.74, 0], rx: 0.128, rz: 0.138, s: { color: p.leather, rough: 0.6 } },
        { p: [0, 1.745, 0], rx: 0.126, rz: 0.136, s: hat },
        { p: [0, 1.82, -0.01], rx: 0.1, rz: 0.11, s: hat },
        { p: [0, 1.845, -0.015], rx: 0.06, rz: 0.07, s: hat },
      ], 18, 'head', { capEnd: true })
      break
    }
    case 'bandana': {
      const cl: Surface = { color: '#8a2a22', rough: 0.85 }
      rings(b, [{ ...headRing(1.655, 0.006), s: cl }, { ...headRing(1.665, 0.01), s: cl }, { ...headRing(1.71, 0.01), s: cl }, { ...headRing(1.72, 0.006), s: cl }], 22, 'head')
      b.add(ellipsoid([0, 1.68, -0.15], [0.03, 0.025, 0.02], 8, 6), cl, 'head')
      b.add(rod([0.01, 1.67, -0.155], [0.04, 1.56, -0.17], 0.018, 0.008, 6, 2), cl, 'head')
      break
    }
    case 'hood': {
      // mũ trùm kéo lên: ôm đầu, chừa khoảng mặt, chóp hơi nhọn ra sau; khăn che mũi miệng màu nhấn
      const cl: Surface = { color: p.main, rough: 0.85 }
      // vải rộng hơn đầu (phồng), khoét ô mặt nhỏ; mép trước kéo xuống ôm hai má
      b.add(blob((dx, dy, dz) => headPoint(dx * 1.05, dy * 1.02 + 0.02, dz * 1.06 - 0.02, 0.05), 22, 14, (dx, dy, dz) => !(dz > 0.55 && dy < 0.45 && dy > -0.7 && Math.abs(dx) < 0.62)).geo, cl, 'head')
      // chóp mũ rủ xuống sau gáy
      b.add(rod(headPoint(0, 0.45, -0.88, 0.04), headPoint(0, -0.25, -1.25, 0.02), 0.055, 0.008, 8, 3), cl, 'head')
      // vải mũ trùm phủ xuống vai
      rings(b, [
        { p: [0, 1.36, -0.015], rx: 0.2, rz: 0.15, s: cl },
        { p: [0, 1.43, -0.02], rx: 0.16, rz: 0.13, s: cl },
        { p: [0, 1.49, -0.03], rx: 0.13, rz: 0.12, s: cl },
      ], 18, (x, y, z): Weights => (y > 1.45 ? [['chest', 0.5], ['neck', 0.5]] : torsoW(x, y, z)), { capStart: false })
      const scarf: Surface = { color: p.second, rough: 0.8 }
      b.add(blob((dx, dy, dz) => [dx * 0.112, 1.535 + dy * 0.05, 0.02 + dz * 0.13], 18, 8, (_dx, dy, dz) => dz > -0.2 || dy < 0).geo, scarf, 'head')
      rings(b, [
        { p: [0, 1.47, 0], rx: 0.1, rz: 0.09, s: scarf },
        { p: [0, 1.5, 0.005], rx: 0.11, rz: 0.1, s: scarf },
      ], 16, (): Weights => [['neck', 0.6], ['head', 0.4]])
      break
    }
    case 'greathelm': {
      // mũ trụ kín: vỏ thép trùm cả mặt, khe mắt tối, sống mũi + viền vàng, chỏm lông xanh
      b.add(blob((dx, dy, dz) => headPoint(dx, dy, dz, 0.04), 22, 14).geo, metal, 'head')
      b.add(ellipsoid([0, 1.64, 0.168], [0.085, 0.011, 0.014], 10, 4), { color: '#111418', rough: 0.9 }, 'head')
      b.add(rod([0, 1.74, 0.17], [0, 1.52, 0.17], 0.012, 0.012, 6, 1), trim, 'head')
      rings(b, [{ ...headRing(1.57, 0.046), s: trim }, { ...headRing(1.55, 0.05), s: trim }], 22, 'head')
      for (let i = 0; i < 5; i++) b.add(ellipsoid([-0.06 + i * 0.03, 1.57, 0.165], [0.006, 0.006, 0.004], 4, 4), { color: '#111418', rough: 0.9 }, 'head')
      // chỏm lông bám trên đỉnh mũ, xoè ra sau
      b.add(rod(headPoint(0, 0.92, 0.25, 0.03), headPoint(0, 0.75, -0.75, 0.1), 0.02, 0.05, 8, 3), { color: p.main, rough: 0.9 }, 'head')
      break
    }
    case 'wizard': {
      // mũ phù thủy: vành rộng, chóp cao cong gập ra sau, dải màu viền
      const hat: Surface = { color: p.second, rough: 0.85 }
      b.add(ellipsoid([0, 1.72, 0.0], [0.27, 0.012, 0.27], 24, 6), hat, 'head')
      const cone: PRing[] = []
      for (let i = 0; i <= 8; i++) {
        const t = i / 8
        cone.push({ p: [0, 1.72 + t * 0.36, -t * t * 0.16], rx: 0.135 * (1 - t) + 0.004, rz: 0.14 * (1 - t) + 0.004, s: i === 1 ? { color: p.trim, rough: 0.5 } : hat })
      }
      rings(b, cone, 16, 'head', { capEnd: true })
      b.add(ellipsoid([0.1, 1.76, 0.07], [0.018, 0.018, 0.01], 6, 4), { color: p.metal, rough: 0.2, metal: 0.8 }, 'head')
      break
    }
    case 'diadem': {
      // vòng vàng mảnh + viên đá mặt trời trên trán
      rings(b, [{ ...headRing(1.67, 0.004), s: trim }, { ...headRing(1.675, 0.008), s: trim }, { ...headRing(1.683, 0.004), s: trim }], 24, 'head')
      b.add(ellipsoid([0, 1.69, 0.149], [0.02, 0.022, 0.008], 8, 6), { color: '#ffd76a', rough: 0.1, metal: 0.4 }, 'head')
      for (const sx of [-1, 1]) b.add(ellipsoid([sx * 0.03, 1.682, 0.146], [0.01, 0.012, 0.006], 6, 4), trim, 'head')
      break
    }
    case 'circlet': {
      rings(b, [{ ...headRing(1.665, 0.004), s: trim }, { ...headRing(1.67, 0.008), s: trim }, { ...headRing(1.68, 0.008), s: trim }, { ...headRing(1.685, 0.004), s: trim }], 24, 'head')
      b.add(ellipsoid([0, 1.676, 0.147], [0.014, 0.018, 0.008], 8, 6), { color: '#b57cff', rough: 0.1, metal: 0.2 }, 'head')
      break
    }
  }
  if (look.beard) {
    const hair: Surface = { color: look.hair.color, rough: 0.8 }
    // râu quai nón ôm cằm: nửa dưới của một khối bầu dục đặt sát cằm
    b.add(blob((dx, dy, dz) => [dx * 0.088, 1.525 + dy * 0.065, 0.035 + dz * 0.085], 16, 10, (_dx, dy, dz) => dy < 0.15 && dz > -0.05).geo, hair, 'head')
  }
}
