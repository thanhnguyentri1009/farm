import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { FIELD_PAD, PLOT_COLS, PLOT_ROWS, TILE_SIZE } from '../game/config'
import { useFarm } from '../game/store'
import { usePbr } from '../game/usePbr'

const WIDTH = PLOT_COLS * TILE_SIZE
const DEPTH = PLOT_ROWS * TILE_SIZE

// Màu đất kiểu bản đầu tiên: nền nâu, luống cuốc nâu đậm, đỉnh luống sáng hơn
const SOIL = new THREE.Color('#8a5a33')
const TILLED_LOW = new THREE.Color('#5a3519')
const TILLED_HIGH = new THREE.Color('#7d5230')

/** Toạ độ tâm ô (col, row) trong thế giới */
const tileCenter = (col: number, row: number): [number, number] => [
  -WIDTH / 2 + TILE_SIZE * (col + 0.5),
  -DEPTH / 2 + TILE_SIZE * (row + 0.5),
]

/** Luống đất đã cuốc: mô đất có 3 rãnh, mép thoải; đỉnh luống sáng, rãnh tối */
function tilledGeometry() {
  const s = TILE_SIZE * 0.94
  const geo = new THREE.PlaneGeometry(s, s, 36, 12)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.attributes.position
  const col = new Float32Array(pos.count * 3)
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / s + 0.5 // 0..1
    const z = pos.getZ(i) / s + 0.5
    const edge = Math.min(x, 1 - x, z, 1 - z)
    const mound = Math.min(1, edge / 0.1)
    const ridge = Math.pow(Math.abs(Math.sin(x * Math.PI * 3)), 0.6)
    pos.setY(i, mound * (0.06 + ridge * 0.08))
    c.copy(TILLED_LOW).lerp(TILLED_HIGH, ridge * mound)
    col.set([c.r, c.g, c.b], i * 3)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  geo.computeVertexNormals()
  return geo
}

export function FarmPlots() {
  const tiles = useFarm((s) => s.tiles)
  const aim = useFarm((s) => s.aimTile)
  const tilledRef = useRef<THREE.InstancedMesh>(null)

  // Texture đất thật chỉ dùng cho độ sần (normal) và độ nhám; màu giữ kiểu bản đầu
  const soil = usePbr('farm_soil', 1)
  const tilledGeo = useMemo(() => tilledGeometry(), [])
  const materials = useMemo(
    () => ({
      tilled: new THREE.MeshStandardMaterial({
        vertexColors: true,
        normalMap: soil.nor,
        normalScale: new THREE.Vector2(0.6, 0.6),
        roughness: 0.95,
      }),
      ground: new THREE.MeshStandardMaterial({
        color: SOIL,
        normalMap: soil.nor,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughness: 1,
      }),
    }),
    [soil],
  )

  // Nền ruộng: UV theo ô để texture lặp đều trên cả cánh đồng lớn
  const groundGeo = useMemo(() => {
    const w = WIDTH + FIELD_PAD * 2
    const d = DEPTH + FIELD_PAD * 2
    const g = new THREE.PlaneGeometry(w, d)
    g.rotateX(-Math.PI / 2)
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / TILE_SIZE, (uv.getY(i) * d) / TILE_SIZE)
    return g
  }, [])

  const tilledList = useMemo(() => tiles.flatMap((t, i) => (t === 'tilled' ? [i] : [])), [tiles])

  useLayoutEffect(() => {
    const mesh = tilledRef.current!
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const one = new THREE.Vector3(1, 1, 1)
    const up = new THREE.Vector3(0, 1, 0)
    tilledList.forEach((i, k) => {
      const [x, z] = tileCenter(i % PLOT_COLS, Math.floor(i / PLOT_COLS))
      q.setFromAxisAngle(up, (i * 7) % 2 ? Math.PI : 0) // xoay xen kẽ cho đỡ giống nhau
      m.compose(new THREE.Vector3(x, 0.012, z), q, one)
      mesh.setMatrixAt(k, m)
    })
    mesh.count = tilledList.length
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [tilledList])

  const aimPos = aim !== null ? tileCenter(aim % PLOT_COLS, Math.floor(aim / PLOT_COLS)) : null

  return (
    <group>
      <mesh geometry={groundGeo} material={materials.ground} position-y={0.006} receiveShadow />

      <instancedMesh
        ref={tilledRef}
        args={[tilledGeo, materials.tilled, PLOT_COLS * PLOT_ROWS]}
        castShadow
        receiveShadow
      />

      {/* Khung sáng đánh dấu ô đang nhắm */}
      {aimPos && (
        <mesh position={[aimPos[0], 0.19, aimPos[1]]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[TILE_SIZE * 0.42, TILE_SIZE * 0.48, 4, 1, Math.PI / 4]} />
          <meshBasicMaterial color="#fff6c0" transparent opacity={0.75} depthWrite={false} />
        </mesh>
      )}
    </group>
  )
}
