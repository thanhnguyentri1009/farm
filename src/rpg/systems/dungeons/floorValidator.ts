import { sampleField, type Field } from './floorShape'
import type { FloorLayout } from './layout'

/*
 * Kiểm tra một tầng chơi được từ đầu tới cuối: loang (BFS) trên lưới 1 m, coi cửa khoá là tường.
 * Mục tiêu phải tới được TRƯỚC khi cửa cuối mở; phá cụm nấm nào thì phải đứng tới được cụm đó trước.
 */

const STEP = 1
/** Trả về danh sách lỗi (rỗng = hợp lệ) */
export function validateFloor(l: FloorLayout, f: Field): string[] {
  const errors: string[] = []
  const nx = Math.ceil((f.nx * f.cell) / STEP)
  const nz = Math.ceil((f.nz * f.cell) / STEP)
  const free = new Uint8Array(nx * nz)
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) free[j * nx + i] = sampleField(f, f.x0 + i * STEP, f.z0 + j * STEP) < -0.45 ? 1 : 0
  const at = (x: number, z: number) => Math.round((z - f.z0) / STEP) * nx + Math.round((x - f.x0) / STEP)
  const closed = new Set(l.links.filter((k) => k.lock))
  const seen = new Uint8Array(nx * nz)

  const flood = () => {
    seen.fill(0)
    const blocked = new Uint8Array(nx * nz)
    for (const k of closed) {
      // cửa / cụm nấm chắn ngang hành lang
      const gs = k.lock === 'cluster' ? l.pois.filter((p) => p.kind === 'cluster' && p.room === k.a) : [k.gates[1]]
      for (const g of gs) for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) if (Math.hypot(dx, dz) < 3) blocked[at(g.x + dx, g.z + dz)] = 1
    }
    const q = [at(l.entry.x, l.entry.z)]
    seen[q[0]] = 1
    for (let h = 0; h < q.length; h++) {
      const c = q[h]
      for (const d of [1, -1, nx, -nx]) {
        const n = c + d
        if (n < 0 || n >= free.length || seen[n] || !free[n] || blocked[n]) continue
        seen[n] = 1
        q.push(n)
      }
    }
  }
  const near = (x: number, z: number, r: number) => {
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (Math.hypot(dx, dz) <= r && seen[at(x + dx, z + dz)]) return true
    return false
  }

  flood()
  // phá lần lượt các cụm nấm tới được
  for (let guard = 0; guard < 9; guard++) {
    const hit = [...closed].find((k) => k.lock === 'cluster' && l.pois.some((p) => p.kind === 'cluster' && p.room === k.a && near(p.x, p.z, 4)))
    if (!hit) break
    closed.delete(hit)
    flood()
  }
  if ([...closed].some((k) => k.lock === 'cluster')) errors.push('a mushroom cluster cannot be reached')
  const goal = l.goal
  const fin = l.rooms[l.final]
  const locked = [...closed].some((k) => k.lock === 'goal')
  if (locked && near(fin.x, fin.z, 1)) errors.push('the final room is reachable around its locked gate')
  if (goal.target) {
    const got = l.pois.filter((p) => p.kind === goal.target)
    if (got.length < (goal.count ?? 1)) errors.push(`only ${got.length} of ${goal.count} ${goal.target}`)
    for (const p of got) if (!near(p.x, p.z, 1)) if (p.kind !== 'cluster' || !near(p.x, p.z, 4)) errors.push(`${p.id} cannot be reached before the locked gate`)
  }
  // đuốc cũng phải lấy được trước cửa khoá, không thì không đốt nổi ổ
  if (goal.target === 'spore-nest' && !l.pois.some((p) => p.kind === 'torch' && near(p.x, p.z, 2))) errors.push('no torch within reach')
  if (goal.target === 'rings') for (const p of l.pois) if (p.kind === 'ring' && !near(p.x, p.z, 1)) errors.push(`${p.id} cannot be reached before the locked gate`)
  closed.clear()
  flood()
  for (const p of l.pois) if (!near(p.x, p.z, p.kind === 'cluster' ? 4 : 2)) errors.push(`${p.id} is unreachable`)
  // chìa lồng do lính trong phòng giữ
  for (const p of l.pois) if (p.kind === 'cage' && !l.rooms[p.room].waves.length) errors.push(`${p.id} has no guard with its key`)
  if (!l.pois.some((p) => p.kind === 'chest' && p.room === l.final)) errors.push('no chest pedestal')
  for (const rm of l.rooms) {
    if (!near(rm.x, rm.z, 3)) errors.push(`room ${rm.i} is unreachable`)
    const gates = l.links.flatMap((k) => k.gates).filter((g) => g.room === rm.i)
    if ((rm.kind === 'combat' || rm.kind === 'elite') && !rm.waves.some((w) => w.length)) errors.push(`room ${rm.i} has no monsters`)
    for (const w of rm.waves) {
      if (w.length > 6) errors.push(`room ${rm.i}: more than 6 at once`)
      for (const s of w) {
        if (!near(s.x, s.z, 1)) errors.push(`${s.id} in room ${rm.i} is walled in`)
        if (gates.some((g) => Math.hypot(g.x - s.x, g.z - s.z) < 5)) errors.push(`${s.id} is on a door`)
      }
    }
  }
  for (const s of [...l.shrooms, ...l.pools, ...l.posts, ...l.spikes]) {
    if (l.links.some((k) => k.gates.some((g) => Math.hypot(g.x - s.x, g.z - s.z) < 3))) errors.push('hazard on a door')
    if (l.pois.some((p) => (p.kind === 'chest' || p.kind === 'exit') && Math.hypot(p.x - s.x, p.z - s.z) < 2)) errors.push('hazard on the chest or entrance')
  }
  return errors
}
