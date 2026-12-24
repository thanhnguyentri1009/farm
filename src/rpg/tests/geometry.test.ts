import { expect, it } from 'vitest'
import { GeoKit } from '../../shared/engine/geoKit'
import { CITIES } from '../data/cities'
import { buildOuterWall } from '../world/outerWall'
import { buildTown } from '../world/townLayout'

/** Khối có màu và không màu trộn chung một vật liệu thì không gộp được và cả nhóm biến mất khỏi cảnh */
it('every material group of the town and the outer wall merges into a mesh', () => {
  const add = GeoKit.prototype.add
  const used = new Set<string>()
  GeoKit.prototype.add = function (this: GeoKit<string>, ...args: Parameters<GeoKit<string>['add']>) {
    used.add(args[0])
    return add.apply(this, args)
  } as typeof add
  try {
    expect(Object.keys(buildTown().geos).sort()).toEqual([...used].sort())
    for (const c of CITIES) {
      used.clear()
      expect(Object.keys(buildOuterWall(c.palette)).sort(), c.id).toEqual([...used].sort())
    }
  } finally {
    GeoKit.prototype.add = add
  }
})
