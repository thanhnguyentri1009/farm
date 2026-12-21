import { LAND } from './config'
import { mulberry32, pathDistance } from './terrain'
import { RIVER, riverCenterX } from './river'
export { pathCenter as southRoadX } from './terrain'

/*
 * Bố cục đồng quê quanh nông trại: lưới ruộng chữ nhật xen nhau (lúa mì, rau theo luống, đất cày, bãi cỏ),
 * bờ ruộng có hàng cây, một con đường làng chạy ngang (ROAD_Z) và con đường đất từ cổng đi về phía nam.
 * Tất cả là dữ liệu thuần, tính một lần, dùng chung cho phần vẽ, cỏ và đá.
 */

export type FieldKind = 'wheat' | 'rows' | 'plowed' | 'pasture'
export type Field = { x0: number; x1: number; z0: number; z1: number; kind: FieldKind; dir: 0 | 1 }

export const ROAD_Z = 72 // đường làng chạy ngang theo trục x
export const ROAD_HALF = 2.2
export const EXTENT = 480 // ruộng trải tới bán kính này
const CELL_W = 56
const CELL_D = 44
const GAP = 2.5 // bờ ruộng mỗi bên (chỗ trồng hàng cây / làm đường)
const CENTER_GAP = 6 // dải giữa theo trục z cho con đường đất đi về phía nam

/** Vùng đất nhà mình (hàng rào + khoảng trống quanh nó): không có ruộng */
export const HOME = { x0: LAND.x0 - 8, x1: LAND.x1 + 8, z0: LAND.z0 - 8, z1: LAND.z1 + 8 }

const overlaps = (a: { x0: number; x1: number; z0: number; z1: number }, b: typeof a) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0

function buildFields() {
  const rand = mulberry32(4242)
  const cells: { x0: number; x1: number; z0: number; z1: number }[] = []
  const fields: Field[] = []
  const nx = Math.ceil(EXTENT / CELL_W)
  const nz = Math.ceil(EXTENT / CELL_D) + 2
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < nx; i++) {
      // cột ruộng hai bên dải giữa
      const a = CENTER_GAP + i * CELL_W
      const x0 = side > 0 ? a : -a - CELL_W
      const x1 = x0 + CELL_W
      for (let j = -nz; j < nz; j++) {
        const z0 = ROAD_Z + j * CELL_D
        // ô ruộng nào bị dòng sông cắt ngang thì tách thành hai, chừa lòng sông và bờ
        for (const cell of avoidRiver({ x0, x1, z0, z1: z0 + CELL_D })) {
          const cx = (cell.x0 + cell.x1) / 2
          const cz = (cell.z0 + cell.z1) / 2
          if (Math.hypot(cx, cz) > EXTENT) continue
          if (overlaps(cell, HOME)) continue
          cells.push(cell)
          const r = rand()
          const kind: FieldKind = r < 0.27 ? 'wheat' : r < 0.52 ? 'rows' : r < 0.7 ? 'plowed' : 'pasture'
          fields.push({ x0: cell.x0 + GAP, x1: cell.x1 - GAP, z0: cell.z0 + GAP, z1: cell.z1 - GAP, kind, dir: rand() < 0.5 ? 0 : 1 })
        }
      }
    }
  }
  return { cells, fields }
}

/** Tách ô ruộng khỏi dải sông (cộng bờ); bỏ phần còn lại quá hẹp */
function avoidRiver(cell: { x0: number; x1: number; z0: number; z1: number }) {
  let lo = Infinity
  let hi = -Infinity
  for (let z = cell.z0; z <= cell.z1; z += 2) {
    const c = riverCenterX(z)
    lo = Math.min(lo, c)
    hi = Math.max(hi, c)
  }
  const clear = RIVER.halfWidth + RIVER.bank + 3
  lo -= clear
  hi += clear
  if (cell.x1 <= lo || cell.x0 >= hi) return [cell]
  const out = []
  if (lo - cell.x0 > 14) out.push({ ...cell, x1: lo })
  if (cell.x1 - hi > 14) out.push({ ...cell, x0: hi })
  return out
}

export const { cells: CELLS, fields: FIELDS } = buildFields()

/** Ruộng (không tính bãi cỏ) có phủ điểm (x, z) không: để cỏ và đá không mọc lên ruộng */
export function inCropField(x: number, z: number, pad = 0) {
  for (const f of FIELDS) {
    if (f.kind === 'pasture') continue
    if (x > f.x0 - pad && x < f.x1 + pad && z > f.z0 - pad && z < f.z1 + pad) return true
  }
  return false
}

/** Điểm (x, z) nằm trên đường (đường làng hoặc đường đất phía nam) */
export function onRoad(x: number, z: number, pad = 0) {
  if (Math.abs(z - ROAD_Z) < ROAD_HALF + pad) return true
  return z > LAND.z1 && pathDistance(x, z) < 1.6 + pad
}
