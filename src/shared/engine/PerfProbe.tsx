import { useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'

/** ?perf: in số draw call / tam giác / FPS ra console mỗi 2 giây để tìm chỗ gây lag */
export function PerfProbe() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  // console: __breakdown() liệt kê nhánh nào trong cảnh nặng nhất (tam giác, số mesh)
  ;(window as unknown as { __breakdown: () => string }).__breakdown = () => {
    const rows: [string, number, number][] = []
    const walk = (o: THREE.Object3D, name: string, depth: number) => {
      let tris = 0
      let meshes = 0
      o.traverseVisible((c) => {
        const m = c as THREE.Mesh
        if (!m.isMesh || !m.geometry) return
        const g = m.geometry
        const n = (g.index ? g.index.count : g.attributes.position.count) / 3
        tris += n * ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1)
        meshes++
      })
      rows.push([name, Math.round(tris), meshes])
      if (depth < 2) o.children.forEach((c, i) => walk(c, `${name}/${c.name || c.type}${i}`, depth + 1))
    }
    scene.children.forEach((c, i) => walk(c, `${c.name || c.type}${i}`, 1))
    return rows
      .filter((r) => r[1] > 20000 || r[2] > 30)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 30)
      .map((r) => `${r[0]}  tris=${r[1]} meshes=${r[2]}`)
      .join('\n')
  }
  ;(window as unknown as { __scene: THREE.Scene }).__scene = scene
  const acc = useRef({ t: 0, frames: 0 })
  useFrame((_, dt) => {
    const a = acc.current
    a.t += dt
    a.frames++
    if (a.t < 2 && a.frames < 3) return
    const r = gl.info.render
    console.log(`[perf] fps=${(a.frames / a.t).toFixed(1)} calls=${r.calls} tris=${r.triangles} geos=${gl.info.memory.geometries} tex=${gl.info.memory.textures}`)
    a.t = 0
    a.frames = 0
  })
  return null
}
