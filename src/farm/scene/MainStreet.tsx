import * as THREE from 'three'
import { LAND } from '../../shared/engine/config'
import { canvasTexture } from '../../shared/engine/meshUtils'

/*
 * Con đường xi măng chạy từ cổng nông trại về phía nam.
 * Tương lai: hai bên sẽ có lô đất cho nông trại của người chơi khác.
 *
 * Layout (nhìn từ trên):
 *   [lô đất tây] | vỉa hè | ══ đường 8m ══ | vỉa hè | [lô đất đông]
 */

export const STREET_CENTER_X = 0           // thẳng với cổng farm
export const STREET_START_Z  = LAND.z1     // ngay sau cổng (z=20)
export const STREET_END_Z    = 300         // đủ xa để đi thăm các ô lô đất
export const STREET_WIDTH    = 8           // chiều rộng mặt đường (m)
export const SIDEWALK_W      = 1.8         // vỉa hè mỗi bên (m)

const LEN = STREET_END_Z - STREET_START_Z  // 130m
const CZ  = STREET_START_Z + LEN / 2       // tâm z của đoạn đường

// ─── Texture xi măng ──────────────────────────────────────────────────────────
// Mỗi tile = 4×4m trong game → repeat theo chiều dài để có khe nối bê tông đều nhau

const cementTex = canvasTexture(512, 512, (g) => {
  // nền bê tông xám ấm
  g.fillStyle = '#b6b4ac'
  g.fillRect(0, 0, 512, 512)

  // vân cốt liệu (aggregate) lốm đốm
  for (let i = 0; i < 1400; i++) {
    const x = Math.random() * 512
    const y = Math.random() * 512
    const r = 1 + Math.random() * 2.5
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fillStyle = Math.random() < 0.5
      ? `rgba(70,68,62,${0.04 + Math.random() * 0.07})`
      : `rgba(215,212,205,${0.04 + Math.random() * 0.06})`
    g.fill()
  }

  // khe nối bê tông mỗi 128px = 4m
  g.strokeStyle = 'rgba(55,52,48,0.28)'
  g.lineWidth = 2.5
  for (let y = 128; y < 512; y += 128) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke()
  }
  // khe dọc giữa đường (mỗi làn)
  g.strokeStyle = 'rgba(55,52,48,0.18)'
  g.lineWidth = 1.5
  g.beginPath(); g.moveTo(256, 0); g.lineTo(256, 512); g.stroke()
}, true)

cementTex.repeat.set(STREET_WIDTH / 4, LEN / 4)

// ─── Texture vỉa hè (hơi sáng hơn) ───────────────────────────────────────────

const sidewalkTex = canvasTexture(256, 256, (g) => {
  g.fillStyle = '#cac8c0'
  g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 600; i++) {
    const x = Math.random() * 256
    const y = Math.random() * 256
    g.beginPath()
    g.arc(x, y, 1 + Math.random() * 2, 0, Math.PI * 2)
    g.fillStyle = `rgba(80,78,72,${0.03 + Math.random() * 0.05})`
    g.fill()
  }
  // ô gạch vỉa hè 64px = 1.5m
  g.strokeStyle = 'rgba(60,58,52,0.22)'
  g.lineWidth = 2
  for (let v = 64; v < 256; v += 64) {
    g.beginPath(); g.moveTo(0, v); g.lineTo(256, v); g.stroke()
  }
  for (let h = 64; h < 256; h += 64) {
    g.beginPath(); g.moveTo(h, 0); g.lineTo(h, 256); g.stroke()
  }
}, true)

sidewalkTex.repeat.set(SIDEWALK_W / 1.5, LEN / 1.5)

// ─── Materials & geometries (module-level) ────────────────────────────────────

const matRoad     = new THREE.MeshStandardMaterial({ map: cementTex,    roughness: 0.92, metalness: 0 })
const matSidewalk = new THREE.MeshStandardMaterial({ map: sidewalkTex,  roughness: 0.90, metalness: 0 })
const matCurb     = new THREE.MeshStandardMaterial({ color: '#d0cec6',  roughness: 0.88, metalness: 0 })

const geoCurb     = new THREE.BoxGeometry(0.14, 0.14, LEN)
const geoSidewalk = new THREE.BoxGeometry(SIDEWALK_W, 0.10, LEN)

// ─── Component ────────────────────────────────────────────────────────────────

export function MainStreet() {
  const half = STREET_WIDTH / 2

  return (
    <group position={[STREET_CENTER_X, 0, CZ]}>
      {/* Mặt đường xi măng */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.06, 0]} material={matRoad}>
        <planeGeometry args={[STREET_WIDTH, LEN]} />
      </mesh>

      {/* Viền lề (curb) trái / phải */}
      <mesh position={[-(half + 0.07), 0.08, 0]} geometry={geoCurb} material={matCurb} />
      <mesh position={[ (half + 0.07), 0.08, 0]} geometry={geoCurb} material={matCurb} />

      {/* Vỉa hè trái / phải */}
      <mesh position={[-(half + SIDEWALK_W / 2 + 0.14), 0.05, 0]} geometry={geoSidewalk} material={matSidewalk} />
      <mesh position={[ (half + SIDEWALK_W / 2 + 0.14), 0.05, 0]} geometry={geoSidewalk} material={matSidewalk} />
    </group>
  )
}
