import { useLayoutEffect, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * Gộp các mesh tĩnh bên trong thành vài mesh lớn (mỗi vật liệu một mesh) để giảm số lệnh vẽ (draw call).
 * Chỉ dùng cho vật thể đứng yên: sau khi gộp, mesh gốc bị ẩn đi.
 * Mesh nhiều vật liệu (mảng material) được giữ nguyên.
 */
export function StaticMerge({ children }: { children: ReactNode }) {
  const ref = useRef<THREE.Group>(null)

  useLayoutEffect(() => {
    const root = ref.current!
    root.updateWorldMatrix(true, true)
    const toLocal = new THREE.Matrix4().copy(root.matrixWorld).invert()
    const groups = new Map<string, { material: THREE.Material; geos: THREE.BufferGeometry[]; cast: boolean; receive: boolean }>()
    const merged: THREE.Mesh[] = []
    const hidden: THREE.Mesh[] = []

    root.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh || Array.isArray(mesh.material) || (mesh as THREE.InstancedMesh).isInstancedMesh) return
      if (!mesh.visible) return
      let g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()
      for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name)
      g.clearGroups()
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(toLocal, mesh.matrixWorld))
      const key = `${mesh.material.uuid}|${Object.keys(g.attributes).sort().join(',')}`
      let entry = groups.get(key)
      if (!entry) groups.set(key, (entry = { material: mesh.material, geos: [], cast: false, receive: false }))
      entry.geos.push(g)
      entry.cast ||= mesh.castShadow
      entry.receive ||= mesh.receiveShadow
      hidden.push(mesh)
      g = null!
    })

    for (const { material, geos, cast, receive } of groups.values()) {
      const geo = mergeGeometries(geos)
      geos.forEach((g) => g.dispose())
      if (!geo) continue
      const mesh = new THREE.Mesh(geo, material)
      mesh.castShadow = cast
      mesh.receiveShadow = receive
      merged.push(mesh)
    }
    // chỉ ẩn những mesh đã gộp thành công
    hidden.forEach((m) => (m.visible = false))
    merged.forEach((m) => root.add(m))

    return () => {
      merged.forEach((m) => {
        root.remove(m)
        m.geometry.dispose()
      })
      hidden.forEach((m) => (m.visible = true))
    }
  }, [])

  return <group ref={ref}>{children}</group>
}
