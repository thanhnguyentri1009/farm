import type { CityId } from '../../systems/state'
import type { DungeonId } from './types'

/*
 * Rừng hầm ngục cạnh thành (dungeons.md 3), đặt thẳng trên thế giới liền mạch: trại nghỉ, cửa hầm A, cửa hầm B,
 * đường mòn có cọc sơn. Thuần toạ độ, không import world.ts / store để nền, rừng, quái cùng đọc được.
 */

export type V = { x: number; z: number }
/** facing = hướng cửa quay ra (người chơi bước ra nhìn về phía đó) */
export type Mouth = V & { dungeon: DungeonId; facing: number; kind: 'cave' | 'tree' | 'camp' | 'silk' }
export type DungeonForest = {
  city: CityId
  name: string
  camp: V
  mouths: [Mouth, Mouth]
  /** đường mòn: chung → A, chung → trại → B */
  trails: { to: 'A' | 'B'; pts: V[] }[]
  /** vùng rừng dày */
  wood: V & { r: number }
}

const face = (from: V, to: V) => Math.atan2(to.x - from.x, to.z - from.z)
const FORK = { x: -499, z: 536 }
const A = { x: -533, z: 560 }
const CAMP = { x: -489, z: 575 }
const B = { x: -474, z: 652 }
const T_FORK = { x: -586, z: -441 }
const T_A = { x: -612, z: -478 }
const T_CAMP = { x: -624, z: -426 }
const T_B = { x: -682, z: -418 }

export const FORESTS: Partial<Record<CityId, DungeonForest>> = {
  deerbrook: {
    city: 'deerbrook',
    name: 'Deerwood',
    camp: CAMP,
    mouths: [
      { ...A, dungeon: 'slime_cave', kind: 'cave', facing: face(A, { x: -512, z: 545 }) },
      { ...B, dungeon: 'rotwood_hollow', kind: 'tree', facing: face(B, { x: -482, z: 625 }) },
    ],
    trails: [
      { to: 'A', pts: [{ x: -500, z: 486 }, { x: -503, z: 512 }, FORK, { x: -512, z: 546 }, { x: -527, z: 556 }] },
      { to: 'B', pts: [FORK, { x: -494, z: 556 }, { x: -487, z: 566 }, { x: -480, z: 588 }, { x: -489, z: 612 }, { x: -481, z: 630 }, { x: -475, z: 645 }] },
    ],
    wood: { x: -500, z: 588, r: 84 },
  },
  // cửa tây của Timberhold, chân dãy núi viền
  timberhold: {
    city: 'timberhold',
    name: 'Old Wood',
    camp: T_CAMP,
    mouths: [
      { ...T_A, dungeon: 'goblin_den', kind: 'camp', facing: face(T_A, { x: -598, z: -458 }) },
      { ...T_B, dungeon: 'silk_maze', kind: 'silk', facing: face(T_B, { x: -660, z: -424 }) },
    ],
    trails: [
      { to: 'A', pts: [{ x: -537, z: -440 }, { x: -562, z: -443 }, T_FORK, { x: -598, z: -458 }, { x: -608, z: -472 }] },
      { to: 'B', pts: [T_FORK, { x: -602, z: -434 }, { x: -616, z: -431 }, { x: -638, z: -418 }, { x: -658, z: -426 }, { x: -674, z: -420 }] },
    ],
    wood: { x: -622, z: -442, r: 84 },
  },
}
const LIST = Object.values(FORESTS)

const seg = (px: number, pz: number, a: V, b: V) => {
  const dx = b.x - a.x
  const dz = b.z - a.z
  const t = Math.min(1, Math.max(0, ((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz)))
  return Math.hypot(px - a.x - dx * t, pz - a.z - dz * t)
}
/** Khoảng cách tới đường mòn vào hầm (99 = xa mọi khu rừng) */
export function trailDist(x: number, z: number) {
  let d = 99
  for (const f of LIST) {
    if (Math.abs(x - f.wood.x) > 120 || Math.abs(z - f.wood.z) > 120) continue
    for (const t of f.trails) for (let i = 1; i < t.pts.length; i++) d = Math.min(d, seg(x, z, t.pts[i - 1], t.pts[i]))
  }
  return d
}
/** Độ "rừng già" 0…1: cây dày hơn quanh hầm ngục */
export function woodAt(x: number, z: number) {
  let k = 0
  for (const f of LIST) {
    const d = Math.hypot(x - f.wood.x, z - f.wood.z)
    if (d < f.wood.r) k = Math.max(k, Math.min(1, (f.wood.r - d) / 26))
  }
  return k
}
/** Chỗ không mọc cây: trại, trước cửa hầm */
export const FOREST_CLEAR = LIST.flatMap((f) => [{ ...f.camp, r: 11 }, ...f.mouths.map((m) => ({ x: m.x + Math.sin(m.facing) * 2, z: m.z + Math.cos(m.facing) * 2, r: 11 }))])
/** Vùng không có quái: 15 m quanh trại và cửa hầm */
export const SAFE_R = 15
export const inSafeZone = (x: number, z: number, pad = 0) => LIST.some((f) => [f.camp, ...f.mouths].some((p) => Math.hypot(p.x - x, p.z - z) < SAFE_R + pad))
export const mouthOf = (id: DungeonId) => LIST.flatMap((f) => f.mouths).find((m) => m.dungeon === id) ?? null
/** Chỗ đứng khi ra khỏi hầm: trước cửa, quay lưng lại */
export function caveMouth(id: DungeonId) {
  const m = mouthOf(id)
  return m && { x: m.x + Math.sin(m.facing) * 6, z: m.z + Math.cos(m.facing) * 6, facing: m.facing }
}
export const campSpawn = (city: CityId) => {
  const f = FORESTS[city]
  return f ? { x: f.camp.x + 3.5, z: f.camp.z - 4, facing: 0 } : null
}
