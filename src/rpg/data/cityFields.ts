import type { CityId } from '../systems/state'
import { OUT, outskirtsOf, type HerbNode, type OreNode, type Spot } from './outskirts'
import { CITIES } from './cities'
import { ROAD_LINES, WORLD_WALK, heightAt, siteOf } from './world'

/*
 * "Cánh đồng" của mỗi thành trên thế giới lớn: nội dung ngoại ô cũ (mỏ quặng, thảo dược, điểm nhiệm vụ, cối xay gió)
 * đặt ra ngoài cổng thành theo một hướng tránh các đường lớn. Giữ nguyên khoá (`deerbrook:ore:3`…) nên lượt khai
 * thác / nhiệm vụ trong save cũ vẫn đúng. Thuần dữ liệu.
 */

type V = { x: number; z: number }

/** Tường thành bao quanh hình vuông theo trục: gốc mỗi mặt tường cách tâm thành WALL_D m (mặt đá ở ~WALL_D − 1) */
export const WALL_D = 63.7
/** Khe cổng: tâm cổng cách gốc mặt tường 1.6 m vào trong (giống WALL_Z của mặt tường) */
const DOOR_IN = 1.6

/** Một cổng thành trên thế giới lớn: gốc mặt tường (toạ độ thế giới), hướng ra, điểm giữa khe cổng */
export type GateFrame = { city: CityId; side: number; ox: number; oz: number; out: V; rot: number; door: V }

const DIRS: V[] = [
  { x: 0, z: -1 },
  { x: 1, z: 0 },
  { x: 0, z: 1 },
  { x: -1, z: 0 },
]

/** 4 cổng của một thành (bắc / đông / nam / tây) */
export function gateFrames(id: CityId): GateFrame[] {
  const s = siteOf(id)
  return DIRS.map((out, side) => ({
    city: id,
    side,
    ox: s.x + out.x * WALL_D,
    oz: s.z + out.z * WALL_D,
    out,
    // mặt tường cũ quay về -z cục bộ: quay để -z trùng hướng ra
    rot: Math.atan2(-out.x, -out.z),
    door: { x: s.x + out.x * (WALL_D - DOOR_IN), z: s.z + out.z * (WALL_D - DOOR_IN) },
  }))
}

export type CityField = {
  city: CityId
  /** hướng ra ngoài (đơn vị) và gốc mặt tường phía cánh đồng */
  out: V
  gate: V
  facing: number
  ores: OreNode[]
  herbs: (HerbNode & { y: number })[]
  spots: Spot[]
  landmark: V
}

/** Hướng các đường lớn rời khỏi thành (góc, radian) */
function roadAngles(id: CityId) {
  const s = siteOf(id)
  const out: number[] = []
  for (const line of ROAD_LINES) {
    const [a, b] = Math.hypot(line[0].x - s.x, line[0].z - s.z) < 1 ? [line[0], line[3]] : Math.hypot(line[line.length - 1].x - s.x, line[line.length - 1].z - s.z) < 1 ? [line[line.length - 1], line[line.length - 4]] : [null, null]
    if (a && b) out.push(Math.atan2(b.z - a.z, b.x - a.x))
  }
  return out
}

const angDiff = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

function build(id: CityId): CityField {
  const roads = roadAngles(id)
  // trong 4 cổng, chọn cổng xa mọi đường lớn nhất mà cánh đồng (~110 m) vẫn nằm trong vùng đi được
  let pick = gateFrames(id)[0]
  let score = -1
  for (const g of gateFrames(id)) {
    const far = { x: g.ox + g.out.x * 115, z: g.oz + g.out.z * 115 }
    if (Math.abs(far.x) > WORLD_WALK - 10 || Math.abs(far.z) > WORLD_WALK - 10) continue
    const a = Math.atan2(g.out.z, g.out.x)
    const sc = Math.min(...roads.map((r) => angDiff(a, r)))
    if (sc > score) {
      score = sc
      pick = g
    }
  }
  const out = pick.out

  // trục ngang: vuông góc với hướng ra (toạ độ ngoại ô cũ: x ngang, z âm = ra xa cổng)
  const right = { x: -out.z, z: out.x }
  const gate = { x: pick.ox, z: pick.oz }
  // ngoại ô cũ rộng 116 m, sâu 120 m: thu lại 85% cho gọn quanh thành
  const k = 0.85
  const map = (p: V): V => ({ x: gate.x + right.x * p.x * k - out.x * p.z * k, z: gate.z + right.z * p.x * k - out.z * p.z * k })
  const l = outskirtsOf(id)
  return {
    city: id,
    out,
    gate,
    facing: Math.atan2(out.x, out.z),
    ores: l.ores.map((o) => ({ ...o, ...map(o) })),
    herbs: l.herbs.map((h) => {
      const p = map(h)
      return { ...h, ...p, y: heightAt(p.x, p.z) }
    }),
    spots: l.spots.map((p) => ({ ...p, ...map(p) })),
    landmark: map(l.landmark),
  }
}

export const CITY_FIELDS: Record<CityId, CityField> = Object.fromEntries(CITIES.map((c) => [c.id, build(c.id)])) as Record<CityId, CityField>

/** Điểm cần chừa trống (cây không mọc đè): mỏ, thảo dược, điểm nhiệm vụ, cối xay gió */
export const FIELD_CLEAR: { x: number; z: number; r: number }[] = Object.values(CITY_FIELDS).flatMap((f) => [
  ...f.ores.map((o) => ({ x: o.x, z: o.z, r: 2.6 })),
  ...f.herbs.map((h) => ({ x: h.x, z: h.z, r: 1.8 })),
  ...f.spots.map((p) => ({ x: p.x, z: p.z, r: 2.4 })),
  { x: f.landmark.x, z: f.landmark.z, r: 8 },
])

/** Ngoại ô cũ rộng bao nhiêu (để test / bản đồ) */
export const FIELD_SPAN = { w: (OUT.x1 - OUT.x0) * 0.85, d: (OUT.z1 - OUT.z0) * 0.85 }
export const fieldOf = (id: CityId) => CITY_FIELDS[id]

/** Chỗ đứng khi bước ra khỏi thành (ngay ngoài cổng, quay mặt ra cánh đồng) */
export function gateSpawn(id: CityId) {
  const f = CITY_FIELDS[id]
  return { x: f.gate.x + f.out.x * 4, z: f.gate.z + f.out.z * 4, facing: f.facing }
}
