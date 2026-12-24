import * as THREE from 'three'
import { GRID, TILE_SIZE } from '../../shared/engine/config'
import { useFarm, type Plot } from '../state/farmStore'

/**
 * Mặt nạ ô ruộng cho shader cỏ: texel (col, row) = 1 nếu ô đó đã đặt đất.
 * Cỏ mọc trên ô đất sẽ bị ẩn mà không phải dựng lại cả bãi cỏ.
 */
const data = new Uint8Array(GRID.count)
export const plotMask = new THREE.DataTexture(data, GRID.cols, GRID.rows, THREE.RedFormat)
plotMask.magFilter = plotMask.minFilter = THREE.NearestFilter

/** Lưới ô đất: (x nhỏ nhất, z nhỏ nhất, rộng, sâu) */
export const FIELD_RECT = new THREE.Vector4(GRID.x0, GRID.z0, GRID.cols * TILE_SIZE, GRID.rows * TILE_SIZE)

function sync(plots: (Plot | null)[]) {
  for (let i = 0; i < data.length; i++) data[i] = plots[i] ? 255 : 0
  plotMask.needsUpdate = true
}
sync(useFarm.getState().plots)
useFarm.subscribe((s, prev) => {
  if (s.plots !== prev.plots) sync(s.plots)
})
