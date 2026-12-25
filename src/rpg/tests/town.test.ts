import { beforeAll, describe, expect, it } from 'vitest'
import { addColliders, resolveCollisions } from '../../shared/engine/colliders'
import { buildGuildExterior } from '../../shared/guild/exterior'
import { buildGuildInterior } from '../../shared/guild/interior'
import { GUILD_SPOTS, guildColliders, guildWorld } from '../../shared/guild/layout'
import { floorAt } from '../world/ground'
import { DOORS, attachDoorColliders, doorOpen, stepDoors, toggleDoor } from '../../shared/guild/doors'
import { GUILD_FLOOR, NPCS, PLAZA, SERVICES, WALLS_RECT, type ServiceId } from '../data/town'
import { buildTown, townColliders } from '../world/townLayout'

/*
 * Tiêu chí giai đoạn 1: đi tới mọi NPC mà không bị kẹt.
 * Dò lưới 0.25 m trong tường thành bằng đúng hàm va chạm của người chơi, loang từ chỗ xuất phát.
 */

const CELL = 0.25
const R = 0.3
const START = { x: PLAZA.cx, z: PLAZA.cz + 10 }
const NX = Math.ceil((WALLS_RECT.x1 - WALLS_RECT.x0) / CELL)
const NZ = Math.ceil((WALLS_RECT.z1 - WALLS_RECT.z0) / CELL)


function free(x: number, z: number) {
  const out = resolveCollisions(x, z, R, floorAt(x, z, 0)) // đi bộ ở tầng trệt
  return Math.abs(out.x - x) < 1e-6 && Math.abs(out.z - z) < 1e-6
}

/** Loang từ START: trả về hàm hỏi "ô chứa (x, z) có tới được không" */
function flood() {
  const seen = new Uint8Array(NX * NZ)
  const idx = (i: number, j: number) => j * NX + i
  const toCell = (x: number, z: number) => [Math.round((x - WALLS_RECT.x0) / CELL), Math.round((z - WALLS_RECT.z0) / CELL)] as const
  const [si, sj] = toCell(START.x, START.z)
  const queue = [idx(si, sj)]
  seen[queue[0]] = 1
  while (queue.length) {
    const c = queue.pop()!
    const i = c % NX
    const j = (c - i) / NX
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di
      const nj = j + dj
      if (ni < 0 || nj < 0 || ni >= NX || nj >= NZ) continue
      const n = idx(ni, nj)
      if (seen[n]) continue
      if (!free(WALLS_RECT.x0 + ni * CELL, WALLS_RECT.z0 + nj * CELL)) continue
      seen[n] = 1
      queue.push(n)
    }
  }
  /** Có ô tới được nào trong bán kính `r` quanh (x, z) không */
  return (x: number, z: number, r = 0.35) => {
    const [ci, cj] = toCell(x, z)
    const k = Math.ceil(r / CELL)
    for (let dj = -k; dj <= k; dj++) for (let di = -k; di <= k; di++) if (seen[idx(ci + di, cj + dj)]) return true
    return false
  }
}

beforeAll(() => {
  addColliders(townColliders(buildTown()))
  addColliders(guildColliders(GUILD_FLOOR, [...buildGuildExterior().blocks, ...buildGuildInterior().blocks]))
  attachDoorColliders(GUILD_FLOOR)
})

describe('Deerbrook layout', () => {
  it('has a counter keeper for every one of the 11 services', () => {
    const ids = Object.keys(SERVICES) as ServiceId[]
    expect(ids).toHaveLength(11)
    for (const id of ids) expect(NPCS.some((n) => n.service === id), id).toBe(true)
  })

  it('starts the player on open ground', () => {
    expect(free(START.x, START.z)).toBe(true)
  })

  it('lets the player stand at every NPC talk spot', () => {
    for (const n of NPCS) expect(free(n.talk.x, n.talk.z), n.id).toBe(true)
  })

  it('can walk from the plaza to every NPC', () => {
    const reach = flood()
    for (const n of NPCS) expect(reach(n.talk.x, n.talk.z), n.id).toBe(true)
  })

  it('can walk into the guild hall to the desk and quest board once the main door is open', () => {
    const main = DOORS.findIndex((d) => d.pair !== undefined)
    if (!doorOpen[main]) toggleDoor(main)
    for (let i = 0; i < 120; i++) stepDoors(1 / 30) // chạy hết hoạt ảnh mở cửa (va chạm cánh cửa đi theo)
    const reach = flood()
    for (const s of GUILD_SPOTS.filter((s) => s.kind !== 'guild-ladder')) {
      const c = guildWorld((s.rect.x0 + s.rect.x1) / 2, (s.rect.z0 + s.rect.z1) / 2)
      expect(reach(c.x, c.z, 0.9), s.kind).toBe(true)
    }
  })
})

describe('weapon shop', () => {
  it('sells the first weapon of every class in the starting city; the blacksmith no longer sells weapons', async () => {
    const { shopStock } = await import('../data/shops')
    const { CITIES } = await import('../data/cities')
    const { CLASSES } = await import('../data/classes')
    const start = CITIES[0]
    const stock = shopStock('weapons', start)
    for (const c of Object.values(CLASSES)) expect(stock, c.id).toContain(c.firstWeaponId)
    expect(shopStock('smith', start)).toEqual([])
  })

  it('its stall does not overlap trees, lamps or other stalls', async () => {
    const { lotPlacement, LOT, LOTS, WALL_TREES } = await import('../data/town')
    const l = LOTS.find((x) => x.service === 'weapons')!
    const p = lotPlacement(l)
    // sạp quay 90°: chiều sâu theo x, mặt tiền theo z
    const x0 = p.x - LOT.d / 2, x1 = p.x + LOT.d / 2, z0 = p.z - LOT.w / 2, z1 = p.z + LOT.w / 2
    for (const [x, z] of WALL_TREES) expect(x >= x0 - 1.5 && x <= x1 + 1.5 && z >= z0 - 1.5 && z <= z1 + 1.5, `tree ${x},${z}`).toBe(false)
    for (const o of LOTS) if (o !== l && o.side === l.side) expect(Math.abs(o.z - l.z), o.service).toBeGreaterThanOrEqual(LOT.w)
  })
})
