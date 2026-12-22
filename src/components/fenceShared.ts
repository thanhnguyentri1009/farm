import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Shared geometry and material for the white picket fence style.
// Used by Fence.tsx (player's farm) and StreetFarms.tsx (street lots).

function picketGeometry() {
  const w = 0.065 // PICKET_W / 2
  const s = new THREE.Shape()
  s.moveTo(-w, 0)
  s.lineTo(-w, 0.81)
  s.quadraticCurveTo(-w, 0.92, 0, 0.95)
  s.quadraticCurveTo(w, 0.92, w, 0.81)
  s.lineTo(w, 0)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.035,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 3,
    curveSegments: 8,
  })
  g.translate(0, 0, -0.0175)
  g.deleteAttribute('uv')
  return g
}

function postGeometry() {
  const body = new THREE.BoxGeometry(0.17, 1.15, 0.17, 1, 1, 1)
  body.translate(0, 1.15 / 2, 0)
  const cap = new THREE.ConeGeometry(0.15, 0.17, 4, 1)
  cap.rotateY(Math.PI / 4)
  cap.translate(0, 1.15 + 0.085, 0)
  const band = new THREE.BoxGeometry(0.2, 0.05, 0.2)
  band.translate(0, 1.12, 0)
  const parts = [body, cap, band].map((g) => {
    g.deleteAttribute('uv')
    return g.index ? g.toNonIndexed() : g
  })
  const out = mergeGeometries(parts)!
  out.computeVertexNormals()
  return out
}

export const PICKET_GEO  = picketGeometry()
export const POST_GEO    = postGeometry()
export const RAIL_GEO    = (() => {
  const g = new THREE.BoxGeometry(1, 0.075, 0.05)
  g.deleteAttribute('uv')
  return g
})()
export const PAINT_MAT   = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 })
