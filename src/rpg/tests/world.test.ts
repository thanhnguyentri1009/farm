import { describe, expect, it } from 'vitest'
import { CITY_SITES, ROAD_LINES, WORLD_WALK, biomeAt, biomeWeights, heightAt, roadDist, siteOf } from '../data/world'
import { CITIES } from '../data/cities'

describe('world map', () => {
  it('places every city inside the walkable world, far apart, on flat ground', () => {
    expect(CITY_SITES.map((c) => c.id).sort()).toEqual(CITIES.map((c) => c.id).sort())
    for (const c of CITY_SITES) {
      expect(Math.abs(c.x) + c.r).toBeLessThan(WORLD_WALK)
      expect(Math.abs(c.z) + c.r).toBeLessThan(WORLD_WALK)
      for (const [dx, dz] of [[0, 0], [c.r * 0.7, 0], [0, -c.r * 0.7], [-c.r * 0.5, c.r * 0.5]]) expect(heightAt(c.x + dx, c.z + dz)).toBeCloseTo(c.y, 1)
      for (const o of CITY_SITES) if (o !== c) expect(Math.hypot(o.x - c.x, o.z - c.z)).toBeGreaterThan(300)
      expect(biomeAt(c.x, c.z)).toBe(c.biome)
    }
    expect(CITY_SITES.filter((c) => c.start).length).toBe(3)
  })

  it('roads connect cities and stay walkable (gentle slope)', () => {
    expect(ROAD_LINES.length).toBeGreaterThanOrEqual(6)
    for (const line of ROAD_LINES) {
      for (let i = 0; i < line.length; i++) {
        const p = line[i]
        expect(roadDist(p.x, p.z)).toBeLessThan(0.5)
        if (i > 0) {
          const q = line[i - 1]
          const slope = Math.abs(heightAt(p.x, p.z) - heightAt(q.x, q.z)) / Math.hypot(p.x - q.x, p.z - q.z)
          expect(slope).toBeLessThan(0.45)
        }
      }
    }
    // mỗi thành có ít nhất 2 đường đi ra
    for (const c of CITY_SITES) expect(ROAD_LINES.filter((l) => [l[0], l[l.length - 1]].some((p) => Math.hypot(p.x - c.x, p.z - c.z) < 1)).length).toBeGreaterThanOrEqual(2)
  })

  it('biome weights sum to one and the high-tier cities sit in mountains', () => {
    const w = [0, 0, 0, 0, 0]
    for (let i = 0; i < 200; i++) {
      biomeWeights((i * 37) % 1400 - 700, (i * 91) % 1400 - 700, w)
      expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5)
    }
    const ip = siteOf('ironpeak')
    expect(heightAt(ip.x + 140, ip.z)).toBeGreaterThan(ip.y - 10)
  })

  it('terrain height is cheap enough to stream (a 2 m tile of 128 m)', () => {
    // chạy nóng (JIT) rồi mới đo; ngưỡng rộng vì test chạy song song với nhiều file khác
    let s = 0
    for (let i = 0; i < 4000; i++) s += heightAt(i * 0.7, -i * 0.3)
    const t0 = performance.now()
    for (let i = 0; i <= 64; i++) for (let j = 0; j <= 64; j++) s += heightAt(100 + i * 2, 50 + j * 2)
    expect(Number.isFinite(s)).toBe(true)
    expect(performance.now() - t0).toBeLessThan(150)
  })
})

describe('world streaming content', () => {
  it('cells are deterministic, keep roads and cities clear, and carry colliders', async () => {
    const { cellData, CELL } = await import('../world/overworld/cells')
    const a = cellData(-14, 11)
    expect(cellData(-14, 11)).toBe(a)
    let trees = 0
    for (let ix = -20; ix < 20; ix += 3)
      for (let iz = -20; iz < 20; iz += 3) {
        const c = cellData(ix, iz)
        for (const [, list] of c.parts)
          for (const p of list) {
            trees++
            expect(p.x).toBeGreaterThanOrEqual(ix * CELL)
            expect(p.x).toBeLessThan((ix + 1) * CELL + 4.4)
            expect(roadDist(p.x, p.z)).toBeGreaterThan(3)
            for (const s of CITY_SITES) expect(Math.hypot(p.x - s.x, p.z - s.z)).toBeGreaterThan(s.r)
            expect(p.y).toBeCloseTo(heightAt(p.x, p.z), 3)
          }
        expect(c.colliders.length).toBeGreaterThanOrEqual(c.parts.filter(([k]) => !k.startsWith('bush')).reduce((n, [, l]) => n + l.length, 0))
      }
    expect(trees).toBeGreaterThan(500)
  })

  it('a terrain tile builds in budgeted steps into a closed mesh', async () => {
    const { stepTile, tileJob, TILE } = await import('../world/overworld/terrain')
    const job = tileJob(-4, 3, 2)
    let steps = 0
    while (!stepTile(job, 2)) steps++
    expect(steps).toBeGreaterThan(1)
    const g = job.geo!
    const pos = g.getAttribute('position')
    expect(pos.count).toBe(65 * 65 + 64 * 4 * 2)
    // đỉnh trong ô nằm đúng trên địa hình
    expect(pos.getY(100)).toBeCloseTo(heightAt(pos.getX(100), pos.getZ(100)), 3)
    expect(pos.getX(64)).toBeCloseTo(-4 * TILE + TILE, 3)
    // pháp tuyến hướng lên
    const n = g.getAttribute('normal')
    for (let i = 0; i < 65 * 65; i += 97) expect(n.getY(i)).toBeGreaterThan(0.3)
  })
})

describe('world monsters', () => {
  it('camps follow the danger tiers and keep off roads and cities', async () => {
    const { WORLD_CAMPS, tierAt } = await import('../data/worldSpawns')
    const { MONSTERS } = await import('../data/monsters')
    expect(WORLD_CAMPS.length).toBeGreaterThan(150)
    for (const c of WORLD_CAMPS) {
      expect(roadDist(c.x, c.z)).toBeGreaterThanOrEqual(10)
      for (const s of CITY_SITES) expect(Math.hypot(c.x - s.x, c.z - s.z)).toBeGreaterThan(s.r + 40)
      for (const m of c.mobs) expect(MONSTERS[m.id].zone).toBe(c.tier)
    }
    // quanh 3 thành xuất phát đều là vùng dễ (công bằng cho thi đấu giữa các thành)
    for (const s of CITY_SITES.filter((c) => c.start)) expect(tierAt(s.x + s.r + 60, s.z)).toBe(1)
    for (const t of [1, 2, 3, 4, 5]) expect(WORLD_CAMPS.some((c) => c.tier === t)).toBe(true)
  })

  it('some wandering monsters are strong strays inside easy areas, and they move smoothly', async () => {
    const { ROAMERS, roamerAt, tierAt } = await import('../data/worldSpawns')
    const strays = ROAMERS.filter((r) => r.stray)
    expect(strays.length).toBeGreaterThan(2)
    for (const s of strays) expect(s.tier).toBe(tierAt(s.ax, s.az) + 2)
    const ro = ROAMERS[0]
    const a = roamerAt(ro, 100, { x: 0, z: 0 })
    const b = roamerAt(ro, 101, { x: 0, z: 0 })
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThanOrEqual(ro.speed + 1e-6)
  })

  it('spawns camps near the player and clears them when the player walks away', async () => {
    const { WORLD_CAMPS, ROAMERS } = await import('../data/worldSpawns')
    const { resetWorldMobs, stepWorldMobs } = await import('../world/overworld/worldMobs')
    const { battle, resetBattle } = await import('../entities/battle')
    const { player } = await import('../entities/playerState')
    resetBattle(1, false, 1)
    resetWorldMobs()
    const c = WORLD_CAMPS[0]
    player.x = c.x + 5
    player.z = c.z
    stepWorldMobs(0.6)
    const near = battle.mobs.filter((m) => !m.roam && Math.hypot(m.x - c.x, m.z - c.z) < 4)
    expect(near.length).toBe(c.mobs.length)
    // người chơi đi rất xa: trại gỡ hết (không còn quái nào cách > 130 m)
    player.x = -c.x
    player.z = -c.z
    stepWorldMobs(0.6)
    expect(battle.mobs.every((m) => Math.hypot(m.x - player.x, m.z - player.z) < 130)).toBe(true)
    expect(ROAMERS.length).toBeGreaterThan(30)
  })
})

describe('city fields and gates', () => {
  it('each city keeps its old ore, herb and quest keys, laid out off the main roads', async () => {
    const { CITY_FIELDS, gateSpawn } = await import('../data/cityFields')
    const { outskirtsOf } = await import('../data/outskirts')
    const { slopeAt } = await import('../data/world')
    for (const f of Object.values(CITY_FIELDS)) {
      const old = outskirtsOf(f.city)
      expect(f.ores.map((o) => o.key)).toEqual(old.ores.map((o) => o.key))
      expect(f.herbs.map((h) => h.key)).toEqual(old.herbs.map((h) => h.key))
      for (const p of [...f.ores, ...f.herbs, ...f.spots]) {
        expect(Math.abs(p.x)).toBeLessThan(730)
        expect(Math.abs(p.z)).toBeLessThan(730)
      }
      // hầu hết mỏ không nằm trên đường lớn
      expect(f.ores.filter((o) => roadDist(o.x, o.z) < 3).length).toBeLessThanOrEqual(1)
      const sp = gateSpawn(f.city)
      expect(Math.hypot(sp.x - f.gate.x, sp.z - f.gate.z)).toBeGreaterThan(3.4)
      expect(slopeAt(sp.x, sp.z)).toBeLessThan(0.6)
    }
  })

  it('walking into a city needs the guild rank but no fare', async () => {
    const { enterCity } = await import('../systems/services')
    const { newGame } = await import('../systems/state')
    const g = newGame('warrior', 'Test')
    const locked = enterCity(g, 'emberkeep')
    expect(locked.ok).toBe(false)
    const open = enterCity({ ...g, city: 'timberhold', gold: 0 }, 'deerbrook')
    expect(open.ok).toBe(true)
    if (open.ok) {
      expect(open.state.city).toBe('deerbrook')
      expect(open.state.gold).toBe(0)
    }
  })
})

describe('city walls', () => {
  it('every city is walled on flat ground, with 4 gates and no wandering path through it', async () => {
    const { gateFrames, WALL_D, CITY_FIELDS } = await import('../data/cityFields')
    const { ROAMERS } = await import('../data/worldSpawns')
    for (const c of CITY_SITES) {
      const gates = gateFrames(c.id)
      expect(gates.length).toBe(4)
      // nền phẳng tới tận góc tường
      for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) expect(Math.abs(heightAt(c.x + sx * WALL_D, c.z + sz * WALL_D) - c.y)).toBeLessThan(0.01)
      // cổng cánh đồng là một trong 4 cổng
      const f = CITY_FIELDS[c.id]
      expect(gates.some((g) => Math.hypot(g.ox - f.gate.x, g.oz - f.gate.z) < 1e-6)).toBe(true)
    }
    for (const ro of ROAMERS) for (const p of ro.path) for (const c of CITY_SITES) expect(Math.max(Math.abs(p.x - c.x), Math.abs(p.z - c.z))).toBeGreaterThan(c.r)
  })
})
