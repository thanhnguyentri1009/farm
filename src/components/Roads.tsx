import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { usePbr } from '../game/usePbr'
import { getHeight } from '../game/terrain'
import { ROADS, ROAD_SAMPLES, type RoadSample } from '../world/roads'

/**
 * Dải băng chạy dọc tuyến đường.
 * offset: lệch tâm sang ngang (m), width: bề rộng, lift: nâng lên khỏi mặt đường,
 * keep: chỉ giữ những đoạn thoả điều kiện (để làm vạch đứt).
 */
function ribbon(
  samples: RoadSample[],
  offset: number,
  width: number,
  lift: number,
  uvScale: number,
  keep: (s: number) => boolean = () => true,
) {
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  let prev = -1
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i]
    if (!keep(p.s)) {
      prev = -1
      continue
    }
    // pháp tuyến ngang của đường (trên mặt phẳng XZ)
    const nx = -p.tz
    const nz = p.tx
    const base = pos.length / 3
    for (const side of [-1, 1]) {
      const o = offset + (side * width) / 2
      pos.push(p.x + nx * o, p.y + lift, p.z + nz * o)
      uv.push(side < 0 ? 0 : 1, p.s * uvScale)
    }
    if (prev >= 0) idx.push(prev, prev + 1, base, prev + 1, base + 1, base)
    prev = base
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

function useRoadGeometries() {
  return useMemo(() => {
    const asphalt: THREE.BufferGeometry[] = []
    const gravel: THREE.BufferGeometry[] = []
    const white: THREE.BufferGeometry[] = []
    ROADS.forEach((road, ri) => {
      const s = ROAD_SAMPLES.get(road.id)!
      // Đường nhánh nằm thấp hơn đường chính 1mm để chỗ giao nhau không bị nhấp nháy
      const lift = 0.02 - ri * 0.003
      const g = ribbon(s, 0, road.width, lift, 1 / road.width)
      ;(road.kind === 'asphalt' ? asphalt : gravel).push(g)
      if (road.markings) {
        const edge = road.width / 2 - 0.35
        const start = 12 // không kẻ vạch ở đoạn đầu (chỗ giao nhau)
        const len = s[s.length - 1].s
        const inRange = (v: number) => road.id === 'main' || (v > start && v < len - 2)
        white.push(ribbon(s, -edge, 0.14, lift + 0.006, 0, inRange))
        white.push(ribbon(s, edge, 0.14, lift + 0.006, 0, inRange))
        // vạch giữa đứt quãng: 3m kẻ, 6m trống
        white.push(ribbon(s, 0, 0.13, lift + 0.006, 0, (v) => inRange(v) && v % 9 < 3))
      }
    })
    return {
      asphalt: mergeGeometries(asphalt),
      gravel: mergeGeometries(gravel),
      white: mergeGeometries(white),
    }
  }, [])
}

/** Cột điện dọc đường chính, có dây điện võng xuống giữa hai cột */
function PowerLines() {
  const poleRef = useRef<THREE.InstancedMesh>(null)
  const armRef = useRef<THREE.InstancedMesh>(null)

  const { poles, wires } = useMemo(() => {
    const road = ROADS[0]
    const s = ROAD_SAMPLES.get(road.id)!
    const SPACING = 38
    const H = 8.5
    const poles: { x: number; y: number; z: number; angle: number }[] = []
    for (let i = 0; i < s.length; i += SPACING) {
      const p = s[i]
      const o = road.width / 2 + 2.2 // phía nam đường, đối diện nông trại
      const x = p.x - p.tz * o
      const z = p.z + p.tx * o
      // bỏ cột chắn ngay chỗ đường nhánh rẽ vào
      if (Math.abs(x - 70) < 8) continue
      poles.push({ x, y: getHeight(x, z), z, angle: Math.atan2(p.tx, p.tz) })
    }
    // Dây điện: 3 sợi trên xà ngang, võng xuống giữa nhịp
    const wirePts: number[] = []
    for (let i = 0; i < poles.length - 1; i++) {
      const a = poles[i]
      const b = poles[i + 1]
      if (Math.hypot(a.x - b.x, a.z - b.z) > 60) continue
      for (const off of [-0.9, 0, 0.9]) {
        const ax = a.x + Math.cos(a.angle) * off
        const az = a.z - Math.sin(a.angle) * off
        const bx = b.x + Math.cos(b.angle) * off
        const bz = b.z - Math.sin(b.angle) * off
        const N = 10
        for (let k = 0; k < N; k++) {
          for (const t of [k / N, (k + 1) / N]) {
            const sag = Math.sin(Math.PI * t) * 0.9
            wirePts.push(ax + (bx - ax) * t, a.y + H - 0.1 + (b.y - a.y) * t - sag, az + (bz - az) * t)
          }
        }
      }
    }
    const wires = new THREE.BufferGeometry()
    wires.setAttribute('position', new THREE.Float32BufferAttribute(wirePts, 3))
    return { poles, wires }
  }, [])

  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    poles.forEach((p, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.angle)
      m.compose(new THREE.Vector3(p.x, p.y + 4.25, p.z), q, new THREE.Vector3(1, 1, 1))
      poleRef.current!.setMatrixAt(i, m)
      m.compose(new THREE.Vector3(p.x, p.y + 8.3, p.z), q, new THREE.Vector3(1, 1, 1))
      armRef.current!.setMatrixAt(i, m)
    })
    for (const r of [poleRef, armRef]) {
      r.current!.instanceMatrix.needsUpdate = true
      r.current!.computeBoundingSphere()
    }
  }, [poles])

  return (
    <group>
      <instancedMesh ref={poleRef} args={[undefined, undefined, poles.length]} castShadow receiveShadow>
        <cylinderGeometry args={[0.11, 0.15, 8.5, 8]} />
        <meshStandardMaterial color="#5b4a3a" roughness={0.95} />
      </instancedMesh>
      <instancedMesh ref={armRef} args={[undefined, undefined, poles.length]} castShadow>
        <boxGeometry args={[2.2, 0.12, 0.12]} />
        <meshStandardMaterial color="#4e4033" roughness={0.95} />
      </instancedMesh>
      <lineSegments geometry={wires}>
        <lineBasicMaterial color="#1c1c1c" transparent opacity={0.8} />
      </lineSegments>
    </group>
  )
}

export function Roads() {
  const geos = useRoadGeometries()
  const asphalt = usePbr('asphalt_02', 1)
  const gravel = usePbr('gravel_road', 1)

  return (
    <group>
      <mesh geometry={geos.asphalt} receiveShadow>
        <meshStandardMaterial
          map={asphalt.diff}
          normalMap={asphalt.nor}
          roughnessMap={asphalt.arm}
          color="#8d8d8d"
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>
      <mesh geometry={geos.gravel} receiveShadow>
        <meshStandardMaterial
          map={gravel.diff}
          normalMap={gravel.nor}
          roughnessMap={gravel.arm}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>
      <mesh geometry={geos.white} receiveShadow>
        <meshStandardMaterial color="#e8e6df" roughness={0.6} polygonOffset polygonOffsetFactor={-4} />
      </mesh>
      <PowerLines />
    </group>
  )
}
