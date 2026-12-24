import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { SEED, TILE_SIZE } from '../../shared/engine/config'
import { cropStatus } from '../data/crops'
import { heldPlantable, tileCenter, useFarm } from '../state/farmStore'
import { getHeight } from '../world/terrain'
import { mulberry32 } from '../../shared/engine/random'
import { SOIL_HEIGHT, SOIL_VARIANTS, clodGeometry, soilGeometry, soilShape } from '../world/soil'
import { usePbr } from '../../shared/engine/usePbr'
import { useNow } from '../state/useNow'
import { Crop } from './Crops'

const CLODS_PER_PLOT = 22
const MAX_CLODS = 4000
/** Độ cao mặt đất tại tâm ô (đất trong vườn gần như phẳng, nhưng không hẳn bằng 0) */
const tileY = (i: number) => {
  const [x, z] = tileCenter(i)
  return getHeight(x, z)
}
const plotVariant = (i: number) => i % SOIL_VARIANTS
const plotRot = (i: number) => ((i * 31) % 2 ? Math.PI : 0)

/** Khung vàng nét đứt đánh dấu ô đang nhắm */
const DASHES = (() => {
  const out: { x: number; z: number; rot: number }[] = []
  const half = TILE_SIZE * 0.48
  const n = 5
  for (let k = 0; k < n; k++) {
    const t = -half + ((k + 0.5) / n) * half * 2
    out.push({ x: t, z: -half, rot: 0 }, { x: t, z: half, rot: 0 }, { x: -half, z: t, rot: Math.PI / 2 }, { x: half, z: t, rot: Math.PI / 2 })
  }
  return out
})()

export function FarmPlots() {
  const plots = useFarm((s) => s.plots)
  const aim = useFarm((s) => s.aimTile)
  const carry = useFarm((s) => s.carryPlot)
  const selected = useFarm(heldPlantable)
  const now = useNow(1000)
  const clodRef = useRef<THREE.InstancedMesh>(null)

  const soil = usePbr('farm_soil', 1)
  const geos = useMemo(
    () => ({ soil: Array.from({ length: SOIL_VARIANTS }, (_, v) => soilGeometry(v)), clod: clodGeometry() }),
    [],
  )
  const materials = useMemo(
    () => ({
      soil: new THREE.MeshStandardMaterial({
        map: soil.diff,
        normalMap: soil.nor,
        normalScale: new THREE.Vector2(1.6, 1.6),
        aoMap: soil.arm,
        roughnessMap: soil.arm,
        vertexColors: true,
      }),
      clod: new THREE.MeshStandardMaterial({
        map: soil.diff,
        normalMap: soil.nor,
        color: '#b39580',
        roughness: 1,
        flatShading: true,
      }),
      ghost: new THREE.MeshBasicMaterial({ color: '#9dff7a', transparent: true, opacity: 0.35, depthWrite: false }),
    }),
    [soil],
  )

  // Danh sách ô đã có đất (đổi chuỗi khoá khi thêm/bớt đất, không đổi khi chỉ gieo hạt)
  // (ô đang nhấc lên thì không rải đất vụn ở chỗ cũ)
  const placedKey = plots.map((p, i) => (p && i !== carry ? i : -1)).filter((i) => i >= 0).join(',')

  // Cục đất vụn rải trên mặt và quanh chân mô đất
  useLayoutEffect(() => {
    const mesh = clodRef.current!
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    const p = new THREE.Vector3()
    const sc = new THREE.Vector3()
    let n = 0
    for (const id of placedKey ? placedKey.split(',').map(Number) : []) {
      if (n + CLODS_PER_PLOT > MAX_CLODS) break
      const [cx, cz] = tileCenter(id)
      const cy = tileY(id)
      const v = plotVariant(id)
      const flip = plotRot(id) ? -1 : 1
      const rnd = mulberry32(SEED + id * 97)
      for (let k = 0; k < CLODS_PER_PLOT; k++) {
        const x = (rnd() - 0.5) * TILE_SIZE * 1.02
        const z = (rnd() - 0.5) * TILE_SIZE * 1.02
        const s = soilShape(x, z, v)
        if (s.body < 0.02 && rnd() < 0.6) continue
        const size = 0.014 + rnd() ** 2 * 0.035
        q.setFromEuler(e.set(rnd() * 6, rnd() * 6, rnd() * 6))
        sc.set(size, size * (0.7 + rnd() * 0.4), size * (0.8 + rnd() * 0.4))
        m.compose(p.set(cx + x * flip, cy + Math.max(0, s.h) + size * 0.3, cz + z * flip), q, sc)
        mesh.setMatrixAt(n++, m)
      }
    }
    mesh.count = n
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [placedKey])

  const aimPos = aim !== null ? tileCenter(aim) : null
  const aimPlot = aim !== null ? plots[aim] : null
  const showGhost = aimPos && !aimPlot && selected === 'soil' && carry === null
  // Ô vuông chỉ dẫn: hiện khi đang cầm đồ, đang dời đất, hoặc đang nhắm vào một ô đất (để biết G sẽ dời ô nào)
  const showAim = aimPos && (selected !== null || carry !== null || !!aimPlot)
  // đang dời ô đất: khung xanh nếu đặt được, đỏ nếu chỗ đó đã có đất
  const aimColor = carry === null ? '#ffd23f' : aim !== null && (!aimPlot || aim === carry) ? '#5be36b' : '#ff4d4d'

  return (
    <group>
      {plots.map((plot, i) => {
        if (!plot) return null
        // ô đang dời đi: vẽ ở ô đang nhắm (nếu trống), để thấy trước chỗ đặt
        const at = i === carry && aim !== null && (!plots[aim] || aim === i) ? aim : i
        const [x, z] = tileCenter(at)
        const v = plotVariant(i)
        return (
          <group key={i} position={[x, tileY(at) + (i === carry ? 0.12 : 0), z]} rotation-y={plotRot(i)}>
            <mesh geometry={geos.soil[v]} material={materials.soil} receiveShadow />
            {plot.crop && <Crop crop={plot.crop} {...cropStatus(plot, now)} variant={v} seed={SEED + i} />}
          </group>
        )
      })}
      <instancedMesh ref={clodRef} args={[geos.clod, materials.clod, MAX_CLODS]} receiveShadow />

      {/* Bóng xem trước ô đất sắp đặt */}
      {showGhost && aim !== null && (
        <mesh geometry={geos.soil[plotVariant(aim)]} material={materials.ghost} position={[aimPos[0], tileY(aim) + 0.01, aimPos[1]]} rotation-y={plotRot(aim)} />
      )}
      {showAim && aim !== null && (
        <group position={[aimPos[0], tileY(aim) + (aimPlot && aim !== carry ? SOIL_HEIGHT + 0.05 : 0.05), aimPos[1]]}>
          {DASHES.map((d, k) => (
            <mesh key={k} position={[d.x, 0, d.z]} rotation={[-Math.PI / 2, 0, d.rot]}>
              <planeGeometry args={[TILE_SIZE * 0.11, 0.045]} />
              <meshBasicMaterial color={aimColor} toneMapped={false} />
            </mesh>
          ))}
        </group>
      )}

    </group>
  )
}
