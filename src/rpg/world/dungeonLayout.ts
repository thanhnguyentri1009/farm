import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Collider } from '../../shared/engine/colliders'
import { CORRIDOR, type Floor, type Room } from '../systems/dungeonGen'

/*
 * Dựng hình học một tầng hầm ngục: sàn (phòng + hành lang), tường có khe cửa, khối va chạm, vị trí cửa khoá.
 * Gộp theo vật liệu: sàn 1 mesh, tường 1 mesh.
 */

export const WALL_H = 4
const T = 0.6

type Box = { x0: number; x1: number; z0: number; z1: number }
export type Gate = { room: number; x: number; z: number; horizontal: boolean }
export type DungeonBuild = { floor: THREE.BufferGeometry; walls: THREE.BufferGeometry; colliders: Collider[]; gates: Gate[]; torches: { x: number; z: number; rot: number }[] }

const side = (a: Room, b: Room) => (b.gx > a.gx ? 'e' : b.gx < a.gx ? 'w' : b.gz > a.gz ? 's' : 'n')

export function buildDungeon(f: Floor): DungeonBuild {
  const floors: Box[] = []
  const walls: Box[] = []
  const gates: Gate[] = []
  const torches: DungeonBuild['torches'] = []
  const doors = new Map<string, number[]>() // "room:side" → toạ độ tâm khe cửa dọc theo cạnh
  for (const [a, b] of f.links) {
    const A = f.rooms[a]
    const B = f.rooms[b]
    const sa = side(A, B)
    const sb = side(B, A)
    const horizontal = A.gz === B.gz
    const along = horizontal ? (A.z + B.z) / 2 : (A.x + B.x) / 2
    ;(doors.get(`${a}:${sa}`) ?? doors.set(`${a}:${sa}`, []).get(`${a}:${sa}`)!).push(along)
    ;(doors.get(`${b}:${sb}`) ?? doors.set(`${b}:${sb}`, []).get(`${b}:${sb}`)!).push(along)
    // hành lang giữa hai mép phòng + tường hai bên
    const h = CORRIDOR / 2
    if (horizontal) {
      const [L, R] = A.x < B.x ? [A, B] : [B, A]
      const x0 = L.x + L.w / 2
      const x1 = R.x - R.w / 2
      floors.push({ x0, x1, z0: along - h, z1: along + h })
      walls.push({ x0, x1, z0: along - h - T, z1: along - h }, { x0, x1, z0: along + h, z1: along + h + T })
    } else {
      const [N, S] = A.z > B.z ? [A, B] : [B, A]
      const z1 = N.z - N.d / 2
      const z0 = S.z + S.d / 2
      floors.push({ x0: along - h, x1: along + h, z0, z1 })
      walls.push({ x0: along - h - T, x1: along - h, z0, z1 }, { x0: along + h, x1: along + h + T, z0, z1 })
    }
    for (const [R, s] of [[A, sa], [B, sb]] as const) {
      if (R.type !== 'combat' && R.type !== 'boss') continue
      const gx = s === 'e' ? R.x + R.w / 2 : s === 'w' ? R.x - R.w / 2 : along
      const gz = s === 'n' ? R.z + R.d / 2 : s === 's' ? R.z - R.d / 2 : along
      gates.push({ room: R.i, x: gx, z: gz, horizontal })
    }
  }
  for (const R of f.rooms) {
    const x0 = R.x - R.w / 2
    const x1 = R.x + R.w / 2
    const z0 = R.z - R.d / 2
    const z1 = R.z + R.d / 2
    floors.push({ x0, x1, z0, z1 })
    // mỗi cạnh: chia đoạn quanh các khe cửa
    const edge = (s: 'n' | 's' | 'e' | 'w') => {
      const gaps = (doors.get(`${R.i}:${s}`) ?? []).sort((p, q) => p - q)
      const along = s === 'n' || s === 's'
      const lo = along ? x0 - T : z0
      const hi = along ? x1 + T : z1
      let cur = lo
      const h = CORRIDOR / 2
      const seg = (p: number, q: number) => {
        if (q - p < 0.05) return
        if (s === 'n') walls.push({ x0: p, x1: q, z0: z1, z1: z1 + T })
        else if (s === 's') walls.push({ x0: p, x1: q, z0: z0 - T, z1: z0 })
        else if (s === 'e') walls.push({ x0: x1, x1: x1 + T, z0: p, z1: q })
        else walls.push({ x0: x0 - T, x1: x0, z0: p, z1: q })
      }
      for (const g of gaps) {
        seg(cur, g - h)
        cur = g + h
      }
      seg(cur, hi)
    }
    edge('n')
    edge('s')
    edge('e')
    edge('w')
    torches.push({ x: x0 + 0.35, z: R.z, rot: Math.PI / 2 }, { x: x1 - 0.35, z: R.z, rot: -Math.PI / 2 })
  }
  const geo = (list: Box[], y0: number, y1: number) =>
    mergeGeometries(list.map((b) => new THREE.BoxGeometry(b.x1 - b.x0, y1 - y0, b.z1 - b.z0).translate((b.x0 + b.x1) / 2, (y0 + y1) / 2, (b.z0 + b.z1) / 2)))!
  const colliders: Collider[] = walls.map((b) => ({ kind: 'box', x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, rotY: 0, hw: (b.x1 - b.x0) / 2, hd: (b.z1 - b.z0) / 2, y0: -1, y1: WALL_H }))
  return { floor: geo(floors, -0.2, 0), walls: geo(walls, 0, WALL_H), colliders, gates, torches }
}

/** Khối chặn cửa của phòng đang khoá */
export const gateCollider = (g: Gate): Collider => ({ kind: 'box', x: g.x, z: g.z, rotY: 0, hw: g.horizontal ? 0.3 : CORRIDOR / 2, hd: g.horizontal ? CORRIDOR / 2 : 0.3, y0: -1, y1: WALL_H })
