import * as THREE from 'three'

export type Axis = 'x' | 'y' | 'z'
const WOOD_TILE = 2 // metres covered by one repeat of a plank texture

/**
 * Box whose UVs are scaled to real size (one texture repeat = `tile` metres), so a texture keeps the same
 * density on every part, with the grain (texture v) running along `grain`. A random offset keeps
 * neighbouring boards from looking identical.
 */
export function board(w: number, h: number, d: number, grain: Axis = 'y', tile = WOOD_TILE, jitter = true) {
  const g = new THREE.BoxGeometry(w, h, d)
  const uv = g.attributes.uv as THREE.BufferAttribute
  const size = { x: w, y: h, z: d }
  // face order in BoxGeometry: +x, -x, +y, -y, +z, -z (4 vertices each)
  const faces: [Axis, Axis][] = [
    ['z', 'y'],
    ['z', 'y'],
    ['x', 'z'],
    ['x', 'z'],
    ['x', 'y'],
    ['x', 'y'],
  ]
  const ou = jitter ? Math.random() : 0
  const ov = jitter ? Math.random() : 0
  for (let i = 0; i < uv.count; i++) {
    const [ua, va] = faces[Math.floor(i / 4)]
    let u = uv.getX(i) * (size[ua] / tile)
    let v = uv.getY(i) * (size[va] / tile)
    if (grain === ua) [u, v] = [v, u]
    uv.setXY(i, u + ou, v + ov)
  }
  return g
}

/** Texture drawn on a canvas */
export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = false) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}
