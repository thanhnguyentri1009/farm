import { describe, expect, it } from 'vitest'
import { OUT, OUT_SPAWN, outskirtsOf, trailX } from '../data/outskirts'
import type { CityId } from '../systems/state'

const CITIES: CityId[] = ['deerbrook', 'timberhold', 'ironpeak', 'mistmarsh']

describe('outskirts forest', () => {
  for (const city of CITIES) {
    const l = outskirtsOf(city)
    it(`${city}: is a dense forest, but keeps the trail, gate and every point of interest clear`, () => {
      expect(l.trees.length).toBeGreaterThan(350)
      for (const t of l.trees) {
        // hàng cây viền mép nam chắn ngang cuối đường mòn (cố ý: đường cụt vào rừng)
        if (t.far && t.z < OUT.z0 + 6) continue
        expect(Math.abs(t.x - trailX(t.z)), `tree on trail at ${t.x},${t.z}`).toBeGreaterThan(5)
        expect(Math.hypot(t.x - OUT_SPAWN.x, t.z - OUT_SPAWN.z)).toBeGreaterThan(6)
      }
      const near = (x: number, z: number, r: number) => l.trees.some((t) => Math.hypot(t.x - x, t.z - z) < r) || l.logs.some((g) => Math.hypot(g.x - x, g.z - z) < r)
      for (const o of l.ores) expect(near(o.x, o.z, 2.2), `ore ${o.key}`).toBe(false)
      for (const h of l.herbs) expect(near(h.x, h.z, 1.8), `herb ${h.key}`).toBe(false)
      for (const s of l.spots) expect(near(s.x, s.z, 1.8), `spot ${s.id}`).toBe(false)
      for (const c of l.camps) expect(near(c.x, c.z, 5), `camp ${c.x},${c.z}`).toBe(false)
      for (const g of l.logs) expect(Math.abs(g.x - trailX(g.z))).toBeGreaterThan(5)
    })
  }
})
