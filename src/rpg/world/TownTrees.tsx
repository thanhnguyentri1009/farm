import { EzTrees } from '../../shared/engine/EzTrees'
import { COURT_TREES, GROUND_Y, WALL_TREES } from '../data/town'

/*
 * Cây trong thành: cây thật ez-tree như ở nông trại (cành có vỏ, lá PBR lay theo gió).
 * Hai mẫu cây → 4 mesh (8 draw call kể cả bóng) cho cả 19 cây. Mức chi tiết 0.5: ≈ 160k tam giác (đầy đủ ≈ 300k).
 */

const COURT_H: [number, number] = [4.6, 5.4] // thấp hơn để không che sạp và mái hiên
const WALL_H: [number, number] = [6, 7.5] // cao hơn tường thành (4.2 m)

export function TownTrees() {
  return (
    <>
      <EzTrees preset="Ash Medium" seed={88} spots={COURT_TREES} y={GROUND_Y} height={COURT_H} />
      <EzTrees preset="Oak Medium" seed={11} spots={WALL_TREES} y={GROUND_Y} height={WALL_H} />
    </>
  )
}
