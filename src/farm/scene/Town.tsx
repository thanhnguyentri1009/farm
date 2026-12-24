import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { canvasTexture } from '../../shared/engine/meshUtils'
import { usePbr } from '../../shared/engine/usePbr'
import { addColliders } from '../../shared/engine/colliders'
import { LOTS, TOWN_COLLIDERS } from '../world/town'
import { ARCH_SIGN, SIGN_COLS, SIGN_ROWS, SIGN_TEXTS, buildTown, type TownMat } from '../world/townParts'
import { TownTrees } from './TownTrees'

/*
 * Thị trấn phía nam cổng: phố chính hai dãy nhà phố, tiệm xe đạp, sạp nông sản theo mùa, tiệm cá.
 * Toàn bộ nhà cửa, đường, đèn, cây được dựng sẵn thành ~9 mesh (townParts.ts); sạp cá dùng lại FishShop.
 */

// Vữa trát tường: nhiễu xám nhạt, nhân với màu đỉnh
const noiseTex = canvasTexture(
  256,
  256,
  (g) => {
    g.fillStyle = '#e6e6e6'
    g.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 2600; i++) {
      const v = 170 + Math.floor(Math.random() * 85)
      g.fillStyle = `rgba(${v},${v},${v},0.35)`
      g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 3)
    }
  },
  true,
)

// Diềm mái hiên lượn sóng (cắt bằng alphaTest); trắng để màu đỉnh tô màu từng dải
const scallopTex = canvasTexture(64, 32, (g) => {
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, 64, 14)
  g.beginPath()
  g.arc(32, 12, 32, 0, Math.PI)
  g.fill()
})

// Biển hiệu: mọi biển nằm chung một texture, mỗi biển một ô 512×128
const signTex = canvasTexture(512 * SIGN_COLS, 128 * SIGN_ROWS, (g) => {
  const colors = [...LOTS.map((l) => l.wall), '#5a3a1a']
  SIGN_TEXTS.forEach((text, i) => {
    const x = (i % SIGN_COLS) * 512
    const y = Math.floor(i / SIGN_COLS) * 128
    const bg = new THREE.Color(colors[i]).multiplyScalar(0.55).getStyle()
    g.fillStyle = bg
    g.fillRect(x, y, 512, 128)
    g.strokeStyle = '#f3e6c4'
    g.lineWidth = 5
    g.strokeRect(x + 8, y + 8, 496, 112)
    const size = text === ARCH_SIGN ? 78 : 62
    g.font = `bold ${size}px Georgia, "Times New Roman", serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const w = g.measureText(text).width
    g.save()
    g.translate(x + 256, y + 66)
    g.scale(Math.min(1, 460 / w), 1)
    g.fillStyle = '#fbf1d6'
    g.fillText(text, 0, 0)
    g.restore()
  })
})

const CAST: Record<TownMat, boolean> = {
  plaster: true,
  paint: true,
  glass: false,
  roof: true,
  wood: true,
  awning: true,
  sign: false,
}

export function Town() {
  const wood = usePbr('weathered_planks', 1)
  const roof = usePbr('clay_roof_tiles', 1)
  const geos = useMemo(() => buildTown(), [])

  const mats = useMemo<Record<TownMat, THREE.Material>>(
    () => ({
      plaster: new THREE.MeshStandardMaterial({ vertexColors: true, map: noiseTex, roughness: 0.9 }),
      paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65 }),
      glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.6 }),
      roof: new THREE.MeshStandardMaterial({ vertexColors: true, map: roof.diff, normalMap: roof.nor, roughnessMap: roof.arm }),
      wood: new THREE.MeshStandardMaterial({ vertexColors: true, map: wood.diff, normalMap: wood.nor, roughnessMap: wood.arm }),
      awning: new THREE.MeshStandardMaterial({ vertexColors: true, map: scallopTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85 }),
      sign: new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.6 }),
    }),
    [wood, roof],
  )

  useEffect(() => addColliders(TOWN_COLLIDERS), [])

  return (
    <group>
      {(Object.keys(geos) as TownMat[]).map((key) => (
        <mesh key={key} geometry={geos[key]} material={mats[key]} castShadow={CAST[key]} receiveShadow />
      ))}
      <TownTrees />
    </group>
  )
}
