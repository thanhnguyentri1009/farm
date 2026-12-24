import { useMemo } from 'react'
import * as THREE from 'three'
import { usePbr } from '../../shared/engine/usePbr'
import { board, canvasTexture } from '../../shared/engine/meshUtils'
import type { LocalCollider } from '../../shared/engine/colliders'

/*
 * Chợ gia súc gia cầm: quầy gỗ quét vôi xanh, mái ván sơn xanh lá, diềm sọc xanh – kem, biển "LIVESTOCK".
 * Trên quầy: rổ trứng, chai sữa, cuộn len, bánh pho mát. Dưới đất: thùng sữa, chuồng gà nhỏ, máng ăn có rơm.
 * Mặt trước hướng +z.
 */

const rand = (a: number, b: number) => a + Math.random() * (b - a)

const awningTex = canvasTexture(512, 128, (g) => {
  const stripes = 8
  const sw = 512 / stripes
  for (let i = 0; i < stripes; i++) {
    g.fillStyle = i % 2 ? '#f1ead6' : '#3f7d4a'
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
  base.addColorStop(0, '#3f6e3c')
  base.addColorStop(1, '#2d5230')
  g.fillStyle = base
  g.fillRect(0, 0, 1024, 256)
  for (let i = 0; i < 70; i++) {
    g.strokeStyle = `rgba(${Math.random() < 0.5 ? '10,30,10' : '150,190,130'},${rand(0.06, 0.16)})`
    g.lineWidth = rand(1, 3)
    const y = rand(0, 256)
    g.beginPath()
    g.moveTo(0, y)
    g.bezierCurveTo(300, y + rand(-8, 8), 700, y + rand(-8, 8), 1024, y + rand(-6, 6))
    g.stroke()
  }
  g.strokeStyle = '#e9d9a6'
  g.lineWidth = 10
  g.strokeRect(14, 14, 996, 228)
  g.font = 'bold 116px Georgia, "Times New Roman", serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.lineWidth = 10
  g.strokeStyle = '#1d331d'
  g.strokeText('LIVESTOCK', 512, 134)
  g.fillStyle = '#f6e7b4'
  g.fillText('LIVESTOCK', 512, 134)
})

const strawTex = canvasTexture(256, 256, (g) => {
  g.fillStyle = '#d2b35c'
  g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 900; i++) {
    const x = rand(0, 256)
    const y = rand(0, 256)
    const a = rand(-0.5, 0.5)
    g.strokeStyle = Math.random() < 0.5 ? 'rgba(250,225,140,0.5)' : 'rgba(120,90,30,0.35)'
    g.lineWidth = rand(0.8, 2)
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + Math.cos(a) * 24, y + Math.sin(a) * 24)
    g.stroke()
  }
})

const M = {
  awning: new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.95, alphaTest: 0.5, side: THREE.DoubleSide }),
  sign: new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.7 }),
  straw: new THREE.MeshStandardMaterial({ map: strawTex, roughness: 1 }),
  egg: new THREE.MeshStandardMaterial({ color: '#f3e3c8', roughness: 0.55 }),
  eggBrown: new THREE.MeshStandardMaterial({ color: '#d39a64', roughness: 0.55 }),
  wicker: new THREE.MeshStandardMaterial({ color: '#b08348', roughness: 0.9 }),
  milk: new THREE.MeshStandardMaterial({ color: '#fbfaf5', roughness: 0.25 }),
  cap: new THREE.MeshStandardMaterial({ color: '#2f6fb3', roughness: 0.5 }),
  tin: new THREE.MeshStandardMaterial({ color: '#b9bec4', metalness: 0.75, roughness: 0.35 }),
  cheese: new THREE.MeshStandardMaterial({ color: '#f2c94c', roughness: 0.6 }),
  cheeseRind: new THREE.MeshStandardMaterial({ color: '#c9772b', roughness: 0.6 }),
  wools: ['#f4efe6', '#c9c2b8', '#e9b8a8'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1 })),
  coop: new THREE.MeshStandardMaterial({ color: '#b5452f', roughness: 0.85 }),
  trim: new THREE.MeshStandardMaterial({ color: '#f3ead8', roughness: 0.8 }),
  dark: new THREE.MeshStandardMaterial({ color: '#2a2018', roughness: 1 }),
}

// thùng sữa kiểu cũ (tiện tròn)
const churnGeo = new THREE.LatheGeometry(
  [
    [0, 0],
    [0.19, 0],
    [0.2, 0.03],
    [0.2, 0.42],
    [0.17, 0.5],
    [0.1, 0.56],
    [0.1, 0.64],
    [0.12, 0.66],
    [0.12, 0.69],
    [0, 0.7],
  ].map(([x, y]) => new THREE.Vector2(x, y)),
  20,
)
const bottleGeo = new THREE.LatheGeometry(
  [
    [0, 0],
    [0.045, 0],
    [0.048, 0.01],
    [0.048, 0.12],
    [0.03, 0.16],
    [0.026, 0.2],
    [0, 0.2],
  ].map(([x, y]) => new THREE.Vector2(x, y)),
  14,
)

/** Khối va chạm theo hệ toạ độ của chợ */
export const MARKET_COLLIDERS: LocalCollider[] = [
  { box: [0, -0.05, 2.95, 1.75] },
  { circle: [-1.7, 0.45, 0.24] },
  { circle: [-1.75, -0.12, 0.22] },
  { box: [1.85, 0.1, 0.8, 0.8] },
  { box: [-0.4, 1.25, 1.0, 0.36] },
]

/** Quầy chợ gia súc gia cầm */
export function Market() {
  const wood = usePbr('weathered_planks', 1)

  const mats = useMemo(() => {
    const woodMat = (color: string) =>
      new THREE.MeshStandardMaterial({ map: wood.diff, normalMap: wood.nor, roughnessMap: wood.arm, color })
    return {
      planks: ['#d7e6cf', '#c8dcbd', '#e3eedb', '#bfd2b2'].map(woodMat), // ván quét vôi xanh nhạt
      beam: woodMat('#d7b48c'),
      dark: woodMat('#a88664'),
      roof: woodMat('#6f9e62'),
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
      shelf: board(2.3, 0.04, 0.3, 'x'),
      postFront: board(0.12, 2.25, 0.12, 'y'),
      postBack: board(0.12, 2.75, 0.12, 'y'),
      rail: board(2.7, 0.1, 0.08, 'x'),
      rafter: board(0.07, 0.1, 1.75, 'z'),
      deck: board(2.9, 0.08, 1.7, 'x'),
      trough: board(1.0, 0.05, 0.34, 'x', 1.2),
      troughSide: board(1.0, 0.22, 0.04, 'x', 1.2),
      troughEnd: board(0.04, 0.22, 0.34, 'y', 1.2),
      signBoard: new THREE.BoxGeometry(1.5, 0.38, 0.05),
      eggs: Array.from({ length: 9 }, (_, i) => ({
        p: [rand(-0.11, 0.11), 0.07 + (i > 5 ? 0.04 : 0), rand(-0.07, 0.07)] as [number, number, number],
        r: [rand(-0.6, 0.6), rand(0, 6), rand(-0.6, 0.6)] as [number, number, number],
        brown: i % 3 === 0,
      })),
    }
  }, [])

  const ROOF_FRONT = 2.25
  const ROOF_BACK = 2.75
  const slope = Math.atan2(ROOF_BACK - ROOF_FRONT, 1.5)

  return (
    <group>
      <mesh geometry={parts.deck} material={mats.dark} position={[0, 0.04, -0.05]} receiveShadow castShadow />

      {/* quầy: ván trước, ván hông, mặt quầy */}
      {parts.front.map((b, i) => (
        <mesh key={i} geometry={b.geo} material={mats.planks[b.mat]} position={[b.x, 0.54, 0.58]} rotation-z={b.tilt} castShadow receiveShadow />
      ))}
      {[-1, 1].map((s) =>
        parts.side.map((b, i) => (
          <mesh
            key={`${s}${i}`}
            geometry={b.geo}
            material={mats.planks[(b.mat + 1) % 4]}
            position={[s * 1.2, 0.54, 0.35 + b.x]}
            rotation-y={Math.PI / 2}
            castShadow
            receiveShadow
          />
        )),
      )}
      <mesh geometry={parts.top} material={mats.beam} position={[0, 1.03, 0.36]} castShadow receiveShadow />

      {/* vách sau + kệ */}
      {parts.back.map((b, i) => (
        <mesh key={i} geometry={b.geo} material={mats.planks[b.mat]} position={[b.x, 1.2, -0.68]} rotation-z={b.tilt} castShadow receiveShadow />
      ))}
      {[1.45, 1.9].map((h) => (
        <mesh key={h} geometry={parts.shelf} material={mats.beam} position={[0, h, -0.52]} castShadow receiveShadow />
      ))}

      {/* cột, xà */}
      {[-1.3, 1.3].map((x) => (
        <group key={x}>
          <mesh geometry={parts.postFront} material={mats.beam} position={[x, 1.205, 0.75]} castShadow receiveShadow />
          <mesh geometry={parts.postBack} material={mats.beam} position={[x, 1.455, -0.75]} castShadow receiveShadow />
        </group>
      ))}
      <mesh geometry={parts.rail} material={mats.beam} position={[0, ROOF_FRONT + 0.03, 0.75]} castShadow />
      <mesh geometry={parts.rail} material={mats.beam} position={[0, ROOF_BACK + 0.03, -0.75]} castShadow />

      {/* mái ván sơn xanh */}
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

      {/* biển LIVESTOCK */}
      <group position={[0, ROOF_FRONT + 0.58, 0.84]} rotation-x={-0.06}>
        <mesh geometry={parts.signBoard} material={[mats.dark, mats.dark, mats.dark, mats.dark, M.sign, mats.dark]} castShadow />
        {[-0.55, 0.55].map((x) => (
          <mesh key={x} material={mats.dark} position={[x, -0.3, -0.04]} castShadow>
            <boxGeometry args={[0.05, 0.3, 0.05]} />
          </mesh>
        ))}
      </group>

      {/* rổ trứng */}
      <group position={[-0.75, 1.06, 0.4]}>
        <mesh material={M.wicker} position-y={0.05} castShadow>
          <cylinderGeometry args={[0.17, 0.13, 0.1, 18, 1, true]} />
        </mesh>
        <mesh material={M.wicker} position-y={0.005}>
          <cylinderGeometry args={[0.13, 0.13, 0.01, 18]} />
        </mesh>
        <mesh material={M.wicker} position-y={0.1} rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.17, 0.012, 6, 24]} />
        </mesh>
        <mesh material={M.wicker} position-y={0.1}>
          <torusGeometry args={[0.16, 0.01, 6, 24, Math.PI]} />
        </mesh>
        {parts.eggs.map((e, i) => (
          <mesh key={i} material={e.brown ? M.eggBrown : M.egg} position={e.p} rotation={e.r} scale={[0.032, 0.042, 0.032]} castShadow>
            <sphereGeometry args={[1, 12, 10]} />
          </mesh>
        ))}
      </group>

      {/* chai sữa */}
      {[0, 1, 2, 3].map((i) => (
        <group key={i} position={[-0.25 + (i % 2) * 0.11, 1.06, 0.3 + Math.floor(i / 2) * 0.12]}>
          <mesh geometry={bottleGeo} material={M.milk} castShadow />
          <mesh material={M.cap} position-y={0.205}>
            <cylinderGeometry args={[0.028, 0.028, 0.018, 12]} />
          </mesh>
        </group>
      ))}

      {/* cuộn len */}
      {[0, 1, 2].map((i) => (
        <group key={i} position={[0.35 + i * 0.2, 1.14, 0.38 + (i % 2) * 0.06]} rotation-y={i}>
          <mesh material={M.wools[i]} castShadow>
            <sphereGeometry args={[0.08, 14, 10]} />
          </mesh>
          <mesh material={M.wools[i]} rotation-x={Math.PI / 2 + 0.3}>
            <torusGeometry args={[0.075, 0.012, 6, 18]} />
          </mesh>
        </group>
      ))}

      {/* kệ sau: bánh pho mát, chai sữa */}
      {[-0.7, -0.35].map((x) => (
        <group key={x} position={[x, 1.5, -0.5]}>
          <mesh material={[M.cheeseRind, M.cheese, M.cheese]} position-y={0.05} castShadow>
            <cylinderGeometry args={[0.13, 0.13, 0.1, 18]} />
          </mesh>
        </group>
      ))}
      {[0.2, 0.33, 0.46, 0.59].map((x) => (
        <mesh key={x} geometry={bottleGeo} material={M.milk} position={[x, 1.47, -0.5]} castShadow />
      ))}
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} material={M.wools[i % 3]} position={[-0.8 + i * 0.32, 1.99, -0.5]} castShadow>
          <sphereGeometry args={[0.075, 12, 9]} />
        </mesh>
      ))}

      {/* thùng sữa */}
      {[
        [-1.7, 0.45, 0.3],
        [-1.75, -0.12, -0.4],
      ].map(([x, z, r]) => (
        <group key={x + z} position={[x, 0, z]} rotation-y={r}>
          <mesh geometry={churnGeo} material={M.tin} castShadow receiveShadow />
          {[-1, 1].map((s) => (
            <mesh key={s} material={M.tin} position={[s * 0.2, 0.48, 0]} rotation-x={Math.PI / 2}>
              <torusGeometry args={[0.045, 0.01, 6, 12]} />
            </mesh>
          ))}
        </group>
      ))}

      {/* chuồng gà nhỏ (mái chữ A) với cầu thang */}
      <group position={[1.85, 0, 0.1]} rotation-y={-0.35}>
        <mesh material={M.coop} position-y={0.35} castShadow receiveShadow>
          <boxGeometry args={[0.7, 0.5, 0.65]} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} material={mats.roof} position={[s * 0.2, 0.75, 0]} rotation-z={s * -0.75} castShadow>
            <boxGeometry args={[0.52, 0.04, 0.78]} />
          </mesh>
        ))}
        {[-1, 1].map((s) => (
          <mesh key={s} material={M.coop} position={[0, 0.6, s * 0.32]}>
            <coneGeometry args={[0.36, 0.3, 3]} />
          </mesh>
        ))}
        <mesh material={M.dark} position={[0, 0.32, 0.33]}>
          <circleGeometry args={[0.1, 16]} />
        </mesh>
        <mesh material={M.trim} position={[0, 0.32, 0.328]}>
          <ringGeometry args={[0.1, 0.125, 18]} />
        </mesh>
        {[-0.3, 0.3].flatMap((x) =>
          [-0.27, 0.27].map((z) => (
            <mesh key={`${x}${z}`} material={mats.dark} position={[x, 0.05, z]} castShadow>
              <boxGeometry args={[0.05, 0.1, 0.05]} />
            </mesh>
          )),
        )}
        <mesh material={mats.beam} position={[0, 0.13, 0.55]} rotation-x={0.75} castShadow>
          <boxGeometry args={[0.2, 0.02, 0.42]} />
        </mesh>
        <mesh material={M.straw} position={[0, 0.115, 0.33]} rotation-x={-Math.PI / 2}>
          <circleGeometry args={[0.18, 12]} />
        </mesh>
      </group>

      {/* máng ăn có rơm phía trước */}
      <group position={[-0.4, 0, 1.25]} rotation-y={0.08}>
        <mesh geometry={parts.trough} material={mats.dark} position-y={0.07} castShadow receiveShadow />
        {[-1, 1].map((s) => (
          <mesh key={s} geometry={parts.troughSide} material={mats.beam} position={[0, 0.15, s * 0.17]} rotation-x={s * 0.15} castShadow />
        ))}
        {[-1, 1].map((s) => (
          <mesh key={s} geometry={parts.troughEnd} material={mats.beam} position={[s * 0.5, 0.15, 0]} castShadow />
        ))}
        <mesh material={M.straw} position-y={0.2} scale={[0.46, 0.06, 0.14]} castShadow>
          <sphereGeometry args={[1, 14, 8]} />
        </mesh>
        {[-0.35, 0.35].map((x) => (
          <mesh key={x} material={mats.dark} position={[x, 0.03, 0]} castShadow>
            <boxGeometry args={[0.06, 0.06, 0.42]} />
          </mesh>
        ))}
      </group>
    </group>
  )
}
