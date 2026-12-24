import { useMemo } from 'react'
import * as THREE from 'three'
import { usePbr } from '../../shared/engine/usePbr'
import { board, canvasTexture } from '../../shared/engine/meshUtils'
import type { LocalCollider } from '../../shared/engine/colliders'

/*
 * Quầy bán cá: ván sơn trắng – xanh biển, mái ván xanh dương, diềm sọc xanh – trắng, biển "FISH SHOP".
 * Trên quầy: thùng đá ướp cá, giỏ tôm; vách sau treo lưới đánh cá và cần câu; bên hông có thùng gỗ, phao cứu sinh.
 * Mặt trước hướng +z.
 */

const rand = (a: number, b: number) => a + Math.random() * (b - a)

const awningTex = canvasTexture(512, 128, (g) => {
  const stripes = 8
  const sw = 512 / stripes
  for (let i = 0; i < stripes; i++) {
    g.fillStyle = i % 2 ? '#f4f1e8' : '#2f6fb0'
    g.fillRect(i * sw, 0, sw, 96)
    g.beginPath()
    g.arc(i * sw + sw / 2, 96, sw / 2, 0, Math.PI)
    g.fill()
  }
  for (let y = 0; y < 128; y += 2) {
    g.fillStyle = `rgba(0,0,0,${0.03 + 0.03 * Math.sin(y * 0.7)})`
    g.fillRect(0, y, 512, 1)
  }
})

const signTex = canvasTexture(1024, 256, (g) => {
  const base = g.createLinearGradient(0, 0, 0, 256)
  base.addColorStop(0, '#24507e')
  base.addColorStop(1, '#183a5e')
  g.fillStyle = base
  g.fillRect(0, 0, 1024, 256)
  // sóng nước
  g.strokeStyle = 'rgba(160,210,255,0.25)'
  g.lineWidth = 5
  for (let row = 0; row < 3; row++) {
    g.beginPath()
    for (let x = 0; x <= 1024; x += 8) g.lineTo(x, 200 + row * 18 + Math.sin(x * 0.03 + row) * 6)
    g.stroke()
  }
  g.strokeStyle = '#f4ecd2'
  g.lineWidth = 10
  g.strokeRect(14, 14, 996, 228)
  g.font = 'bold 116px Georgia, "Times New Roman", serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.lineWidth = 10
  g.strokeStyle = '#0e2238'
  g.strokeText('FISH SHOP', 512, 122)
  g.fillStyle = '#fbf3d6'
  g.fillText('FISH SHOP', 512, 122)
})

// lưới đánh cá: ô mắt cáo trên nền trong suốt
const netTex = canvasTexture(256, 256, (g) => {
  g.clearRect(0, 0, 256, 256)
  g.strokeStyle = '#d9c9a0'
  g.lineWidth = 3
  for (let i = -256; i < 512; i += 24) {
    g.beginPath()
    g.moveTo(i, 0)
    g.lineTo(i + 256, 256)
    g.moveTo(i + 256, 0)
    g.lineTo(i, 256)
    g.stroke()
  }
})

const ringTex = canvasTexture(256, 32, (g) => {
  for (let i = 0; i < 4; i++) {
    g.fillStyle = i % 2 ? '#f6f2ea' : '#e0412f'
    g.fillRect(i * 64, 0, 64, 32)
  }
})

const M = {
  awning: new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.95, alphaTest: 0.5, side: THREE.DoubleSide }),
  sign: new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.7 }),
  net: new THREE.MeshStandardMaterial({ map: netTex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 1 }),
  ice: new THREE.MeshStandardMaterial({ color: '#e8f4fa', roughness: 0.15, metalness: 0.05 }),
  ring: new THREE.MeshStandardMaterial({ map: ringTex, roughness: 0.6 }),
  fish: ['#9fb4c2', '#c98f5a', '#7f9a6a', '#d9b25a'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.3, metalness: 0.2 })),
  shrimp: new THREE.MeshStandardMaterial({ color: '#f08a5d', roughness: 0.5 }),
  wicker: new THREE.MeshStandardMaterial({ color: '#b08348', roughness: 0.9 }),
  rod: new THREE.MeshStandardMaterial({ color: '#3d5a8a', roughness: 0.4 }),
  bamboo: new THREE.MeshStandardMaterial({ color: '#c8b46a', roughness: 0.6 }),
  hoop: new THREE.MeshStandardMaterial({ color: '#4a4f55', metalness: 0.6, roughness: 0.4 }),
}

// con cá: thân bầu dục + đuôi tam giác, nằm dọc theo trục x
const FISH_GEO = (() => {
  const body = new THREE.SphereGeometry(1, 12, 8)
  body.scale(0.13, 0.045, 0.035)
  const tail = new THREE.ConeGeometry(0.05, 0.08, 4)
  tail.rotateZ(Math.PI / 2)
  tail.scale(1, 1, 0.3)
  tail.translate(-0.15, 0, 0)
  const geos = [body, tail].map((g) => g.toNonIndexed())
  const pos = geos.flatMap((g) => Array.from(g.attributes.position.array as Float32Array))
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  out.computeVertexNormals()
  return out
})()

/** Khối va chạm theo hệ toạ độ của quầy */
export const FISH_SHOP_COLLIDERS: LocalCollider[] = [
  { box: [0, -0.05, 2.95, 1.75] },
  { circle: [-1.72, 0.35, 0.3] },
  { box: [1.8, 0.15, 0.7, 0.7] },
]

export function FishShop() {
  const wood = usePbr('weathered_planks', 1)

  const mats = useMemo(() => {
    const woodMat = (color: string) => new THREE.MeshStandardMaterial({ map: wood.diff, normalMap: wood.nor, roughnessMap: wood.arm, color })
    return {
      planks: ['#eef3f6', '#dfe8ee', '#f6f8fa', '#cfdde8'].map(woodMat), // ván sơn trắng ánh xanh
      blue: woodMat('#5f8fc0'),
      beam: woodMat('#d7b48c'),
      dark: woodMat('#8f7258'),
      roof: woodMat('#3f6fa6'),
    }
  }, [wood])

  const parts = useMemo(() => {
    const boards = (count: number, width: number, height: number, depth: number, gap: number) =>
      Array.from({ length: count }, (_, i) => ({
        x: (i - (count - 1) / 2) * (width + gap),
        geo: board(width, height + rand(-0.015, 0.015), depth, 'y'),
        mat: i % 4,
        tilt: rand(-0.008, 0.008),
      }))
    return {
      front: boards(11, 0.2, 0.92, 0.035, 0.012),
      back: boards(12, 0.2, 2.25, 0.035, 0.01),
      side: boards(3, 0.2, 0.92, 0.035, 0.012),
      roof: boards(13, 0.22, 1.95, 0.04, 0.012),
      top: board(2.6, 0.06, 0.8, 'x'),
      stripe: board(2.45, 0.12, 0.02, 'x'),
      postFront: board(0.12, 2.25, 0.12, 'y'),
      postBack: board(0.12, 2.75, 0.12, 'y'),
      rail: board(2.7, 0.1, 0.08, 'x'),
      rafter: board(0.07, 0.1, 1.75, 'z'),
      deck: board(2.9, 0.08, 1.7, 'x'),
      crate: board(0.9, 0.16, 0.45, 'x', 1.2),
      signBoard: new THREE.BoxGeometry(1.5, 0.38, 0.05),
      fish: Array.from({ length: 7 }, (_, i) => ({
        p: [-0.3 + (i % 4) * 0.19 + rand(-0.03, 0.03), 0.17 + Math.floor(i / 4) * 0.03, -0.1 + Math.floor(i / 4) * 0.17 + rand(-0.03, 0.03)] as [number, number, number],
        r: [rand(-0.2, 0.2), rand(-0.5, 0.5) + (i % 2) * Math.PI, rand(-0.2, 0.2)] as [number, number, number],
        m: i % 4,
      })),
    }
  }, [])

  const ROOF_FRONT = 2.25
  const ROOF_BACK = 2.75
  const slope = Math.atan2(ROOF_BACK - ROOF_FRONT, 1.5)

  return (
    <group>
      <mesh geometry={parts.deck} material={mats.dark} position={[0, 0.04, -0.05]} receiveShadow castShadow />

      {/* quầy */}
      {parts.front.map((b, i) => (
        <mesh key={i} geometry={b.geo} material={mats.planks[b.mat]} position={[b.x, 0.54, 0.58]} rotation-z={b.tilt} castShadow receiveShadow />
      ))}
      <mesh geometry={parts.stripe} material={mats.blue} position={[0, 0.82, 0.61]} castShadow />
      <mesh geometry={parts.stripe} material={mats.blue} position={[0, 0.3, 0.61]} castShadow />
      {[-1, 1].map((s) =>
        parts.side.map((b, i) => (
          <mesh key={`${s}${i}`} geometry={b.geo} material={mats.planks[(b.mat + 1) % 4]} position={[s * 1.2, 0.54, 0.35 + b.x]} rotation-y={Math.PI / 2} castShadow receiveShadow />
        )),
      )}
      <mesh geometry={parts.top} material={mats.beam} position={[0, 1.03, 0.36]} castShadow receiveShadow />

      {/* vách sau */}
      {parts.back.map((b, i) => (
        <mesh key={i} geometry={b.geo} material={mats.planks[b.mat]} position={[b.x, 1.2, -0.68]} rotation-z={b.tilt} castShadow receiveShadow />
      ))}

      {/* cột, xà */}
      {[-1.3, 1.3].map((x) => (
        <group key={x}>
          <mesh geometry={parts.postFront} material={mats.blue} position={[x, 1.205, 0.75]} castShadow receiveShadow />
          <mesh geometry={parts.postBack} material={mats.blue} position={[x, 1.455, -0.75]} castShadow receiveShadow />
        </group>
      ))}
      <mesh geometry={parts.rail} material={mats.beam} position={[0, ROOF_FRONT + 0.03, 0.75]} castShadow />
      <mesh geometry={parts.rail} material={mats.beam} position={[0, ROOF_BACK + 0.03, -0.75]} castShadow />

      {/* mái ván xanh dương */}
      <group position={[0, (ROOF_FRONT + ROOF_BACK) / 2 + 0.12, 0]} rotation-x={slope}>
        {[-1.3, -0.65, 0, 0.65, 1.3].map((x) => (
          <mesh key={x} geometry={parts.rafter} material={mats.dark} position={[x, 0, 0.05]} castShadow />
        ))}
        {parts.roof.map((b, i) => (
          <mesh key={i} geometry={b.geo} material={mats.roof} position={[b.x, 0.075, 0.08]} rotation={[Math.PI / 2, 0, b.tilt]} castShadow receiveShadow />
        ))}
      </group>

      <mesh material={M.awning} position={[0, ROOF_FRONT - 0.1, 0.83]} rotation-x={0.08}>
        <planeGeometry args={[2.95, 0.42]} />
      </mesh>

      {/* biển FISH SHOP */}
      <group position={[0, ROOF_FRONT + 0.58, 0.84]} rotation-x={-0.06}>
        <mesh geometry={parts.signBoard} material={[mats.dark, mats.dark, mats.dark, mats.dark, M.sign, mats.dark]} castShadow />
        {[-0.55, 0.55].map((x) => (
          <mesh key={x} material={mats.dark} position={[x, -0.3, -0.04]} castShadow>
            <boxGeometry args={[0.05, 0.3, 0.05]} />
          </mesh>
        ))}
      </group>

      {/* thùng đá ướp cá trên quầy */}
      <group position={[-0.35, 1.06, 0.38]}>
        <mesh geometry={parts.crate} material={mats.blue} position-y={0.08} castShadow receiveShadow />
        <mesh material={M.ice} position-y={0.155} scale={[0.42, 0.03, 0.2]}>
          <sphereGeometry args={[1, 16, 8]} />
        </mesh>
        {parts.fish.map((f, i) => (
          <mesh key={i} geometry={FISH_GEO} material={M.fish[f.m]} position={f.p} rotation={f.r} castShadow />
        ))}
      </group>

      {/* giỏ tôm */}
      <group position={[0.65, 1.06, 0.4]}>
        <mesh material={M.wicker} position-y={0.06} castShadow>
          <cylinderGeometry args={[0.17, 0.13, 0.12, 18, 1, true]} />
        </mesh>
        <mesh material={M.wicker} position-y={0.005}>
          <cylinderGeometry args={[0.13, 0.13, 0.01, 18]} />
        </mesh>
        {Array.from({ length: 8 }, (_, i) => (
          <mesh key={i} material={M.shrimp} position={[Math.cos(i * 0.8) * 0.08, 0.11, Math.sin(i * 0.8) * 0.08]} rotation={[0, i, Math.PI / 2]}>
            <torusGeometry args={[0.03, 0.013, 6, 10, Math.PI * 1.3]} />
          </mesh>
        ))}
      </group>

      {/* lưới treo vách sau, cần câu dựng nghiêng */}
      <mesh material={M.net} position={[-0.45, 1.65, -0.64]} rotation-z={0.04}>
        <planeGeometry args={[1.3, 0.9]} />
      </mesh>
      {[0.45, 0.65, 0.85].map((x, i) => (
        <mesh key={x} material={i === 1 ? M.bamboo : M.rod} position={[x, 1.3, -0.58]} rotation-z={-0.12 + i * 0.05}>
          <cylinderGeometry args={[0.008, 0.018, 2.0, 6]} />
        </mesh>
      ))}

      {/* phao cứu sinh treo trên cột phải */}
      <mesh material={M.ring} position={[1.38, 1.55, 0.78]} rotation-y={Math.PI / 2}>
        <torusGeometry args={[0.2, 0.06, 10, 24]} />
      </mesh>

      {/* thùng gỗ tròn bên trái */}
      <group position={[-1.72, 0, 0.35]}>
        <mesh material={mats.dark} position-y={0.36} castShadow receiveShadow>
          <cylinderGeometry args={[0.27, 0.27, 0.72, 16]} />
        </mesh>
        {[0.12, 0.6].map((y) => (
          <mesh key={y} material={M.hoop} position-y={y} rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.275, 0.012, 6, 24]} />
          </mesh>
        ))}
        <mesh material={M.ice} position-y={0.72} scale={[0.25, 0.04, 0.25]}>
          <sphereGeometry args={[1, 12, 8]} />
        </mesh>
      </group>

      {/* thùng cá bên phải */}
      <group position={[1.8, 0, 0.15]} rotation-y={-0.2}>
        <mesh material={mats.blue} position-y={0.22} castShadow receiveShadow>
          <boxGeometry args={[0.62, 0.44, 0.62]} />
        </mesh>
        <mesh material={M.ice} position-y={0.45} scale={[0.28, 0.03, 0.28]}>
          <sphereGeometry args={[1, 12, 8]} />
        </mesh>
        {[0, 1, 2].map((i) => (
          <mesh key={i} geometry={FISH_GEO} material={M.fish[(i + 1) % 4]} position={[-0.12 + i * 0.12, 0.48, (i - 1) * 0.1]} rotation-y={i * 1.1} castShadow />
        ))}
      </group>
    </group>
  )
}
