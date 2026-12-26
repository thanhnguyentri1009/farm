import { between, shuffle, type Rng } from '../../core/rng'
import type { Objective } from '../../data/dungeons/types'
import { dungeonOf } from '../../data/dungeons'
import { encounter } from './encounter'
import { roomSdf, sampleField, type Field } from './floorShape'
import type { FloorLayout, Gate, Link, Poi, Pt, Room } from './layout'

/*
 * Nối phòng bằng hành lang và đặt nội dung (quái, mục tiêu, vũng nhầy, nấm nổ) vào phòng.
 * Dùng chung cho tầng ngẫu nhiên và tầng bố cục cố định.
 */

/** Hành lang giữa hai phòng: thẳng hoặc gấp khúc nhẹ; cửa đặt ngay mép phòng */
export function makeLink(r: Rng, a: Room, b: Room): Link {
  const dx = b.x - a.x
  const dz = b.z - a.z
  const len = Math.hypot(dx, dz)
  const ux = dx / len
  const uz = dz / len
  const edge = (rm: Room, sx: number, sz: number) => {
    let d = 1
    while (d < 40 && roomSdf(rm, rm.x + sx * d, rm.z + sz * d) < 0) d += 0.25
    return d + 0.9
  }
  const ea = edge(a, ux, uz)
  const eb = edge(b, -ux, -uz)
  const rotY = Math.atan2(ux, uz)
  const ga: Gate = { x: a.x + ux * ea, z: a.z + uz * ea, rotY, room: a.i }
  const gb: Gate = { x: b.x - ux * eb, z: b.z - uz * eb, rotY, room: b.i }
  const gap = len - ea - eb
  const bend = gap > 7 && r() < 0.6 ? (r() < 0.5 ? -1 : 1) * Math.min(3, gap * 0.3) : 0
  const path: Pt[] = [{ x: a.x, z: a.z }, { x: ga.x + ux * 1.2, z: ga.z + uz * 1.2 }]
  if (bend) path.push({ x: (ga.x + gb.x) / 2 - uz * bend, z: (ga.z + gb.z) / 2 + ux * bend })
  path.push({ x: gb.x - ux * 1.2, z: gb.z - uz * 1.2 }, { x: b.x, z: b.z })
  return { a: a.i, b: b.i, path, gates: [ga, gb] }
}

/** Đặt quái, mục tiêu, bẫy vào phòng: trên chỗ đi được, cách nhau và cách cửa */
export function placeContent(r: Rng, l: FloorLayout, f: Field, goal: Objective, focus?: string | null) {
  const { target } = goal
  const count = goal.count ?? 0
  const look = dungeonOf(l.dungeon).look
  const roots = look === 'roots'
  const den = look === 'den'
  const taken: (Pt & { r: number })[] = []
  const spot = (rm: Room, clear: number, fromGate: number, gap = clear): Pt | null => {
    for (let k = 0; k < 60; k++) {
      const a = r() * 6.283
      const d = Math.sqrt(r()) * (rm.hw - 1)
      const x = rm.x + Math.cos(a) * d
      const z = rm.z + Math.sin(a) * d
      if (sampleField(f, x, z) > -clear) continue
      if (l.links.some((q) => q.gates.some((g) => g.room === rm.i && Math.hypot(g.x - x, g.z - z) < fromGate))) continue
      if (taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + gap)) continue
      return { x, z }
    }
    return null
  }
  const poi = (kind: Poi['kind'], rm: Room, at: Pt, i = 0) => {
    l.pois.push({ id: `${kind}:${rm.i}:${i}`, kind, room: rm.i, x: at.x, z: at.z })
    taken.push({ ...at, r: 1.4 })
  }
  const entry = l.rooms[0]
  const back = { x: entry.x - Math.sin(l.entry.facing) * 6, z: entry.z - Math.cos(l.entry.facing) * 6 }
  poi('exit', entry, back)
  const fin = l.rooms[l.final]
  const into = l.links.find((k) => k.b === l.final)!.gates[1]
  // rương và cổng ở đáy phòng cuối, đối diện cửa vào
  const ux = (fin.x - into.x) / Math.hypot(fin.x - into.x, fin.z - into.z)
  const uz = (fin.z - into.z) / Math.hypot(fin.x - into.x, fin.z - into.z)
  const deep = typeof fin.shape === 'string' ? fin.hd - 5 : 2
  poi('chest', fin, { x: fin.x + ux * deep, z: fin.z + uz * deep })
  poi('portal', fin, { x: fin.x + ux * deep - uz * 4.5, z: fin.z + uz * deep + ux * 4.5 })

  // mục tiêu trước (chìa, cần gạt, nấm đèn, kén), rồi tới quái
  if (target === 'cluster') {
    // cụm nấm chặn đường chính: chọn các hành lang chính, trừ hành lang vào phòng cuối
    const main = l.links.filter((k) => k.b < l.final)
    for (const k of shuffle(r, main).slice(0, count)) {
      k.lock = 'cluster'
      const m = k.path[Math.floor(k.path.length / 2)]
      const p = k.path.length % 2 ? m : { x: (k.gates[0].x + k.gates[1].x) / 2, z: (k.gates[0].z + k.gates[1].z) / 2 }
      l.pois.push({ id: `cluster:${k.a}:0`, kind: 'cluster', room: k.a, x: p.x, z: p.z })
    }
  } else if (target === 'rings') {
    // câu đố vòng gỗ: mâm xoay giữa phòng, ba trụ xoay quanh, đom đóm gợi ý
    const rm = l.rooms.find((q) => q.kind === 'objective') ?? l.rooms.find((q) => q.i !== 0 && q.i !== l.final)!
    poi('rings', rm, rm)
    for (let i = 0; i < 3; i++) poi('ring', rm, { x: rm.x + Math.sin(i * 2.094 + 0.4) * 4.6, z: rm.z + Math.cos(i * 2.094 + 0.4) * 4.6 }, i)
    poi('hint', rm, { x: rm.x + Math.sin(3.54) * 5.4, z: rm.z + Math.cos(3.54) * 5.4 })
  } else if (target === 'hex') {
    // vòng bùa: ba thầy bùa đứng quanh tâm, bảng vẽ thứ tự ở một bên
    const rm = l.rooms.find((q) => q.kind === 'objective') ?? l.rooms.find((q) => q.i !== 0 && q.i !== l.final)!
    const g = l.links.flatMap((k) => k.gates).find((q) => q.room === rm.i)!
    const a = Math.atan2(g.x - rm.x, g.z - rm.z)
    // ngay cạnh cửa vào nên thấy trước khi đánh
    poi('hex', rm, { x: rm.x + Math.sin(a + 0.55) * 6, z: rm.z + Math.cos(a + 0.55) * 6 })
    rm.waves = [[0, 1, 2].map((i) => ({ id: 'goblin-shaman', x: rm.x + Math.sin(a + Math.PI + (i - 1) * 1.25) * 5, z: rm.z + Math.cos(a + Math.PI + (i - 1) * 1.25) * 5 }))]
  } else if (target) {
    const kind = target as Poi['kind']
    // chỉ ở phòng tới được trước cửa khoá cuối; ưu tiên phòng mục tiêu rồi trải đều
    const open = l.rooms.filter((q) => q.i !== 0 && q.i !== l.final && q.kind !== 'rest' && q.kind !== 'mining' && (kind !== 'cage' || q.kind !== 'hazard'))
    const order = [...open.filter((q) => q.kind === 'objective'), ...shuffle(r, open.filter((q) => q.kind !== 'objective'))]
    for (let i = 0; i < count; i++) {
      const rm = order[i % order.length]
      const at = spot(rm, 1.6, 5)
      if (at) poi(kind, rm, at, i)
    }
  }
  for (const rm of l.rooms) {
    if (rm.kind === 'rest') poi('spring', rm, { x: rm.x, z: rm.z })
    if (rm.kind === 'mining') for (let i = between(r, 1, 2); i > 0; i--) {
      const at = spot(rm, 1.4, 4)
      if (at) poi('ore', rm, at, i)
    }
    const fight = rm.kind === 'combat' || rm.kind === 'elite' || (rm.kind === 'objective' && target !== 'rings' && target !== 'hex') || (rm.kind === 'final' && goal.type === 'clear')
    if (fight)
      rm.waves = encounter(r, l.dungeon, l.floor, rm.kind === 'elite', focus).map((w) =>
        w.flatMap((p) => {
          const at = spot(rm, 1, 7, 0.4) ?? spot(rm, 0.8, 5, 0.2)
          if (!at) return []
          return [{ ...at, id: p.id, elite: p.elite }]
        }),
      )
    // doanh trại: ba đợt lính ở phòng cuối
    if (rm.kind === 'final' && den && goal.type === 'survive')
      for (let i = 0; i < (goal.count ?? 3); i++) rm.waves.push(encounter(r, l.dungeon, l.floor, false)[0].flatMap((p) => {
        const at = spot(rm, 1, 7, 0.2)
        return at ? [{ ...at, id: p.id }] : []
      }))
    if (den) {
      for (let i = rm.kind === 'hazard' ? 7 : fight && l.floor > 1 && r() < 0.5 ? 2 : 0; i > 0; i--) {
        const at = spot(rm, 1.2, 4.5, 1.2)
        if (!at) continue
        l.spikes.push({ ...at, room: rm.i })
        taken.push({ ...at, r: 1 })
      }
      continue
    }
    if (roots) {
      // hầm rễ: mây bào tử và rễ quật thay cho vũng nhầy, nấm nổ
      if (rm.kind === 'hazard') l.lash.push(rm.i)
      for (let i = rm.kind === 'hazard' ? 2 : rm.kind === 'combat' && r() < 0.6 ? 1 : 0; i > 0; i--) {
        const at = spot(rm, 1.4, 5.5, 2.5)
        if (at) l.clouds.push({ ...at, r: 2 + r(), room: rm.i })
      }
      continue
    }
    // vũng nhầy: phòng nguy hiểm dày hơn, luôn chừa lối khô quanh cửa và giữa hai vũng
    const pools = rm.kind === 'hazard' ? 3 + Math.floor(r() * 2) : rm.kind === 'combat' && r() < 0.5 ? 1 : 0
    for (let i = 0; i < pools; i++) {
      const size = 1.8 + r() * 1.4
      const at = spot(rm, size * 0.6, 4 + size, size + 1.2)
      if (!at) continue
      l.pools.push({ ...at, r: size, room: rm.i, acid: l.floor === 4 })
      taken.push({ ...at, r: size })
    }
    // nấm nổ: không ở cửa, rương hay lối vào
    const shrooms = l.floor === 3 && fight ? 3 : rm.kind === 'hazard' ? 2 : fight && l.floor > 1 && r() < 0.4 ? 1 : 0
    for (let i = 0; i < shrooms; i++) {
      const at = spot(rm, 0.8, 4.5, 1.2)
      if (!at) continue
      l.shrooms.push({ ...at, room: rm.i })
      taken.push({ ...at, r: 1 })
    }
  }
  // hào chông: mỗi cần gạt nằm giữa một vòng bẫy
  if (den && target === 'lever')
    for (const p of l.pois.filter((q) => q.kind === 'lever'))
      for (let i = 0; i < 8; i++) {
        const at = { x: p.x + Math.sin(i * 0.785) * 3, z: p.z + Math.cos(i * 0.785) * 3 }
        if (sampleField(f, at.x, at.z) < -0.6 && !l.links.some((q) => q.gates.some((g) => Math.hypot(g.x - at.x, g.z - at.z) < 3.2))) l.spikes.push({ ...at, room: p.room })
      }
  if (target !== 'spore-nest') return
  // ổ bào tử: mây phủ quanh ổ; đuốc ở phòng liền trước nên phải cầm lửa đi qua hành lang
  const nests = l.pois.filter((p) => p.kind === 'spore-nest')
  for (const p of nests) l.clouds.push({ x: p.x, z: p.z, r: 2.6, room: p.room })
  for (const i of new Set(nests.map((p) => l.links.find((k) => k.b === p.room)!.a))) {
    const rm = l.rooms[i]
    let best: Pt | null = null
    for (let k = 0; k < 90 && !best; k++) {
      const a = r() * 6.283
      // đi ra từ tâm tới sát vách
      for (let d = 2; d < 14; d += 0.25) {
        const p = { x: rm.x + Math.sin(a) * d, z: rm.z + Math.cos(a) * d }
        const s = sampleField(f, p.x, p.z)
        if (s < -0.9) continue
        if (s < -0.5 && !l.links.some((q) => q.gates.some((g) => Math.hypot(g.x - p.x, g.z - p.z) < 3.5)) && !taken.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < 2.5)) best = p
        break
      }
    }
    if (best) poi('torch', rm, best)
  }
}
