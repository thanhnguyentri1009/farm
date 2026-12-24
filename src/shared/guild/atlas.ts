import * as THREE from 'three'

/*
 * Mọi hình vẽ phẳng của hội (biển tên, khiên, cờ, bảng nhiệm vụ, bản đồ) nằm chung một texture 1024×1024
 * để chỉ tốn một vật liệu. File này chỉ giữ toạ độ ô (pixel, gốc trên-trái); hình vẽ ở guildTextures.ts.
 */

export const ATLAS_SIZE = 1024
export type AtlasRect = readonly [x: number, y: number, w: number, h: number]

export const ATLAS = {
  title: [0, 0, 1024, 256],
  shield: [0, 256, 256, 256],
  banner: [256, 256, 256, 512],
  notices: [512, 256, 512, 256],
  worldMap: [512, 512, 512, 256],
  tactical: [0, 512, 256, 256],
  plaqueQuest: [0, 768, 256, 64],
  plaqueDesk: [0, 832, 256, 64],
} satisfies Record<string, AtlasRect>

/** Mặt phẳng w×h (đứng, quay +z) có UV trỏ vào ô `r` của atlas */
export function atlasPlane(w: number, h: number, r: AtlasRect) {
  const g = new THREE.PlaneGeometry(w, h)
  const uv = g.attributes.uv as THREE.BufferAttribute
  const [x, y, rw, rh] = r
  for (let i = 0; i < uv.count; i++) {
    const u = (x + uv.getX(i) * rw) / ATLAS_SIZE
    // texture lật trục y: hàng pixel trên cùng của canvas là v = 1
    const v = 1 - (y + (1 - uv.getY(i)) * rh) / ATLAS_SIZE
    uv.setXY(i, u, v)
  }
  return g
}
