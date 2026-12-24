import { useMemo, type ReactNode } from 'react'
import * as THREE from 'three'
import { CROP_IDS } from '../data/crops'
import { itemName, itemPrice } from '../state/farmStore'
import { usePbr } from '../../shared/engine/usePbr'
import { board, canvasTexture } from '../../shared/engine/meshUtils'
import type { LocalCollider } from '../../shared/engine/colliders'

/*
 * Farm market stall: plank-built counter and back wall, sloped clay-tile roof on posts with braces,
 * striped scalloped awning, hanging carved sign, slatted crates of produce, sacks, hay bale,
 * pumpkins and a chalkboard price list. Front faces local +z.
 */

const rand = (a: number, b: number) => a + Math.random() * (b - a)

// ---------- Painted textures ----------

// Striped awning with a scalloped lower edge (cut out with alphaTest)
const awningTex = canvasTexture(512, 128, (g) => {
  const stripes = 8
  const sw = 512 / stripes
  for (let i = 0; i < stripes; i++) {
    g.fillStyle = i % 2 ? '#efe6d2' : '#b8322a'
    g.fillRect(i * sw, 0, sw, 96)
    g.beginPath()
    g.arc(i * sw + sw / 2, 96, sw / 2, 0, Math.PI)
    g.fill()
  }
  // fabric weave + soft fold shading
  for (let y = 0; y < 128; y += 2) {
    g.fillStyle = `rgba(0,0,0,${0.03 + 0.03 * Math.sin(y * 0.7)})`
    g.fillRect(0, y, 512, 1)
  }
  for (let i = 0; i < stripes; i++) {
    const grad = g.createLinearGradient(i * sw, 0, (i + 1) * sw, 0)
    grad.addColorStop(0, 'rgba(0,0,0,0.12)')
    grad.addColorStop(0.5, 'rgba(255,255,255,0.06)')
    grad.addColorStop(1, 'rgba(0,0,0,0.12)')
    g.globalCompositeOperation = 'source-atop'
    g.fillStyle = grad
    g.fillRect(i * sw, 0, sw, 128)
    g.globalCompositeOperation = 'source-over'
  }
})

// Carved wooden sign: grain lines, painted letters with a dark outline
const signTex = canvasTexture(1024, 256, (g) => {
  const base = g.createLinearGradient(0, 0, 0, 256)
  base.addColorStop(0, '#8a5a32')
  base.addColorStop(1, '#6a4223')
  g.fillStyle = base
  g.fillRect(0, 0, 1024, 256)
  for (let i = 0; i < 90; i++) {
    g.strokeStyle = `rgba(${Math.random() < 0.5 ? '40,20,8' : '190,140,90'},${rand(0.08, 0.2)})`
    g.lineWidth = rand(1, 3)
    const y = rand(0, 256)
    g.beginPath()
    g.moveTo(0, y)
    g.bezierCurveTo(300, y + rand(-8, 8), 700, y + rand(-8, 8), 1024, y + rand(-6, 6))
    g.stroke()
  }
  g.strokeStyle = 'rgba(40,20,8,0.6)'
  g.lineWidth = 14
  g.strokeRect(10, 10, 1004, 236)
  g.font = 'bold 132px Georgia, "Times New Roman", serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.lineWidth = 10
  g.strokeStyle = '#3b2010'
  g.strokeText('FARM SHOP', 512, 136)
  g.fillStyle = '#f3dfa6'
  g.fillText('FARM SHOP', 512, 136)
})

// Chalkboard with today's prices
const chalkTex = canvasTexture(512, 640, (g) => {
  g.fillStyle = '#26302b'
  g.fillRect(0, 0, 512, 640)
  // chalk dust smudges
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(255,255,255,${rand(0.01, 0.04)})`
    g.beginPath()
    g.ellipse(rand(0, 512), rand(0, 640), rand(30, 120), rand(10, 40), rand(0, 3), 0, Math.PI * 2)
    g.fill()
  }
  g.fillStyle = '#f1efe6'
  g.textAlign = 'center'
  g.font = 'bold 64px "Comic Sans MS", "Segoe Print", cursive'
  g.fillText('TODAY', 256, 90)
  g.font = '40px "Comic Sans MS", "Segoe Print", cursive'
  g.textAlign = 'left'
  const rows: [string, number][] = [['Soil', itemPrice('soil')], ...CROP_IDS.map((id) => [itemName(id), itemPrice(id)] as [string, number])]
  // nhiều mặt hàng thì chữ nhỏ lại cho vừa bảng
  const step = Math.min(95, 470 / rows.length)
  g.font = `${Math.round(Math.min(40, step * 0.62))}px "Comic Sans MS", "Segoe Print", cursive`
  rows.forEach(([name, price], i) => {
    const y = 175 + step * 0.4 + i * step
    g.fillStyle = '#f1efe6'
    g.fillText(name, 40, y)
    g.fillStyle = '#ffd86b'
    g.textAlign = 'right'
    g.fillText(`${price}c`, 470, y)
    g.textAlign = 'left'
  })
  g.strokeStyle = 'rgba(241,239,230,0.7)'
  g.lineWidth = 3
  g.beginPath()
  g.moveTo(60, 120)
  g.lineTo(452, 118)
  g.stroke()
})

// Burlap weave for sacks
const burlapTex = canvasTexture(128, 128, (g) => {
  g.fillStyle = '#b89b6a'
  g.fillRect(0, 0, 128, 128)
  for (let i = 0; i < 128; i += 4) {
    g.fillStyle = 'rgba(70,50,25,0.28)'
    g.fillRect(i, 0, 1.5, 128)
    g.fillRect(0, i, 128, 1.5)
  }
  for (let i = 0; i < 300; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,240,200' : '60,40,20'},0.12)`
    g.fillRect(rand(0, 128), rand(0, 128), 3, 1)
  }
})
burlapTex.wrapS = burlapTex.wrapT = THREE.RepeatWrapping
burlapTex.repeat.set(3, 3)

// Straw for the hay bale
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
strawTex.wrapS = strawTex.wrapT = THREE.RepeatWrapping

// ---------- Plain materials ----------

const M = {
  awning: new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.95, alphaTest: 0.5, side: THREE.DoubleSide }),
  sign: new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.75 }),
  chalk: new THREE.MeshStandardMaterial({ map: chalkTex, roughness: 0.95 }),
  burlap: new THREE.MeshStandardMaterial({ map: burlapTex, roughness: 1 }),
  straw: new THREE.MeshStandardMaterial({ map: strawTex, roughness: 1 }),
  rope: new THREE.MeshStandardMaterial({ color: '#a78a5c', roughness: 1 }),
  iron: new THREE.MeshStandardMaterial({ color: '#3a3836', metalness: 0.7, roughness: 0.45 }),
  carrot: new THREE.MeshStandardMaterial({ color: '#e8711a', roughness: 0.55 }),
  carrotTop: new THREE.MeshStandardMaterial({ color: '#4f9a35', roughness: 0.7, side: THREE.DoubleSide }),
  cabbageIn: new THREE.MeshStandardMaterial({ color: '#c9e59a', roughness: 0.6 }),
  cabbageOut: new THREE.MeshStandardMaterial({ color: '#7fb85a', roughness: 0.6, side: THREE.DoubleSide }),
  apple: new THREE.MeshPhysicalMaterial({ color: '#b8231c', roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.3 }),
  stem: new THREE.MeshStandardMaterial({ color: '#5a3d1e', roughness: 0.9 }),
  pumpkin: new THREE.MeshStandardMaterial({ color: '#e27a1f', roughness: 0.6 }),
  wheat: new THREE.MeshStandardMaterial({ color: '#d8b24a', roughness: 0.8 }),
  jarGlass: new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.3, depthWrite: false }),
  jam: new THREE.MeshStandardMaterial({ color: '#8e1b2a', roughness: 0.4 }),
  honey: new THREE.MeshStandardMaterial({ color: '#d8901c', roughness: 0.3 }),
  lid: new THREE.MeshStandardMaterial({ color: '#d9c7a1', roughness: 0.8 }),
}

// ---------- Produce geometry ----------

const carrotGeo = (() => {
  const pts = [
    new THREE.Vector2(0, -0.11),
    new THREE.Vector2(0.008, -0.09),
    new THREE.Vector2(0.022, -0.02),
    new THREE.Vector2(0.03, 0.06),
    new THREE.Vector2(0.028, 0.09),
    new THREE.Vector2(0, 0.1),
  ]
  return new THREE.LatheGeometry(pts, 10)
})()
const carrotLeafGeo = new THREE.ConeGeometry(0.01, 0.1, 4, 1, true)

// Pumpkin: lathe body with ribs pressed in
const pumpkinGeo = (() => {
  const pts: THREE.Vector2[] = []
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI
    pts.push(new THREE.Vector2(Math.sin(a) * 1, -Math.cos(a) * 0.72))
  }
  const g = new THREE.LatheGeometry(pts, 48)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const z = p.getZ(i)
    const a = Math.atan2(z, x)
    const k = 1 - 0.09 * (1 - Math.abs(Math.sin(a * 5))) ** 3 // ten shallow grooves
    p.setX(i, x * k)
    p.setZ(i, z * k)
  }
  g.computeVertexNormals()
  return g
})()

// Sack: squashed sphere that narrows into a tied neck
const sackGeo = (() => {
  const pts: THREE.Vector2[] = []
  for (let i = 0; i <= 20; i++) {
    const t = i / 20
    const y = -0.5 + t * 1.25
    const r = t < 0.75 ? Math.sin(Math.min(1, (t + 0.08) / 0.75) * Math.PI * 0.62) * 0.5 + 0.05 : 0.12 + (t - 0.75) * 0.6
    pts.push(new THREE.Vector2(Math.max(0.001, r), y))
  }
  const g = new THREE.LatheGeometry(pts, 24)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i)
    const bulge = 1 + 0.15 * Math.max(0, -y) // sags outward at the bottom
    p.setX(i, p.getX(i) * bulge + Math.sin(y * 9 + p.getZ(i) * 7) * 0.012)
    p.setZ(i, p.getZ(i) * bulge * 0.85)
  }
  g.computeVertexNormals()
  return g
})()

function Carrot({ position, rotation }: { position: [number, number, number]; rotation: [number, number, number] }) {
  return (
    <group position={position} rotation={rotation}>
      <mesh geometry={carrotGeo} material={M.carrot} castShadow />
      {[-0.4, 0, 0.4].map((a, i) => (
        <mesh key={i} geometry={carrotLeafGeo} material={M.carrotTop} position={[Math.sin(a) * 0.02, 0.14, 0]} rotation-z={a} />
      ))}
    </group>
  )
}

function Cabbage({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  return (
    <group position={position} scale={scale} rotation-y={rand(0, 6)}>
      <mesh material={M.cabbageIn} castShadow>
        <sphereGeometry args={[0.085, 14, 10]} />
      </mesh>
      {Array.from({ length: 5 }, (_, i) => (
        <mesh key={i} rotation={[0.5, (i / 5) * Math.PI * 2, 0]} material={M.cabbageOut} castShadow>
          <sphereGeometry args={[0.105, 14, 8, 0, 1.6, 0.5, 2]} />
        </mesh>
      ))}
    </group>
  )
}

function Apple({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} rotation={[rand(-0.4, 0.4), rand(0, 6), rand(-0.4, 0.4)]}>
      <mesh material={M.apple} scale={[1, 0.9, 1]} castShadow>
        <sphereGeometry args={[0.045, 14, 10]} />
      </mesh>
      <mesh material={M.stem} position-y={0.045} rotation-z={0.3}>
        <cylinderGeometry args={[0.003, 0.004, 0.025, 4]} />
      </mesh>
    </group>
  )
}

function Pumpkin({ position, size }: { position: [number, number, number]; size: number }) {
  return (
    <group position={position} rotation-y={rand(0, 6)}>
      <mesh geometry={pumpkinGeo} material={M.pumpkin} scale={size} position-y={size * 0.72} castShadow receiveShadow />
      <mesh material={M.stem} position-y={size * 1.48} rotation-z={0.25}>
        <cylinderGeometry args={[size * 0.06, size * 0.1, size * 0.3, 6]} />
      </mesh>
    </group>
  )
}

// ---------- Stall ----------

type CrateKit = { bottom: THREE.BufferGeometry; slat: THREE.BufferGeometry; slatS: THREE.BufferGeometry; outer: THREE.Material; inner: THREE.Material }

/** Slatted produce crate tilted toward the customer */
function Crate({ kit, position, children }: { kit: CrateKit; position: [number, number, number]; children: ReactNode }) {
  return (
    <group position={position} rotation-x={0.18}>
      <mesh geometry={kit.bottom} material={kit.inner} position-y={0.008} castShadow receiveShadow />
      {[0.03, 0.1].map((h) => (
        <group key={h}>
          <mesh geometry={kit.slat} material={kit.outer} position={[0, h, 0.2]} castShadow />
          <mesh geometry={kit.slat} material={kit.outer} position={[0, h, -0.2]} castShadow />
          <mesh geometry={kit.slatS} material={kit.outer} position={[0.29, h, 0]} castShadow />
          <mesh geometry={kit.slatS} material={kit.outer} position={[-0.29, h, 0]} castShadow />
        </group>
      ))}
      {children}
    </group>
  )
}

/** Collision shapes in the building's own frame (quầy, kiện rơm, bao tải, bí ngô, bảng phấn) */
export const SHOP_COLLIDERS: LocalCollider[] = [
    { box: [0, -0.05, 2.95, 1.75] },
    { box: [1.75, 0.35, 0.85, 0.55, 0.25] },
    { circle: [-1.7, 0.5, 0.28] },
    { circle: [-1.65, 0.05, 0.24] },
    { circle: [0.85, 0.95, 0.2] },
    { circle: [1.25, 1.05, 0.15] },
    { circle: [-0.9, 0.98, 0.17] },
    { circle: [-1.85, 1.15, 0.33] },
]

/** Market stall for buying seeds and soil. */
export function Shop() {
  const wood = usePbr('weathered_planks', 1)
  const roof = usePbr('clay_roof_tiles', 1)

  const mats = useMemo(() => {
    const woodMat = (color: string) =>
      new THREE.MeshStandardMaterial({ map: wood.diff, normalMap: wood.nor, roughnessMap: wood.arm, color })
    return {
      // several tints so neighbouring boards don't look identical
      planks: ['#f4dcc0', '#e9cfae', '#fbe6cc', '#dcc0a0'].map(woodMat),
      beam: woodMat('#d7b48c'),
      dark: woodMat('#a88664'),
      roof: new THREE.MeshStandardMaterial({ map: roof.diff, normalMap: roof.nor, roughnessMap: roof.arm, color: '#f0d0b8' }),
    }
  }, [wood, roof])

  // Geometry with random UV offsets / board widths: built once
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
      top: board(2.6, 0.06, 0.8, 'x'),
      shelf: board(2.3, 0.04, 0.3, 'x'),
      postFront: board(0.12, 2.25, 0.12, 'y'),
      postBack: board(0.12, 2.75, 0.12, 'y'),
      brace: board(0.06, 0.6, 0.06, 'y'),
      rail: board(2.7, 0.1, 0.08, 'x'),
      rafter: board(0.07, 0.1, 1.75, 'z'),
      roof: board(3.1, 0.05, 1.95, 'z', 2.4),
      deck: board(2.9, 0.08, 1.7, 'x'),
      crateSlat: board(0.6, 0.06, 0.018, 'x', 1.2),
      crateSlatS: board(0.018, 0.06, 0.42, 'z', 1.2),
      crateBottom: board(0.6, 0.015, 0.42, 'x', 1.2),
      signBoard: new THREE.BoxGeometry(1.5, 0.38, 0.05),
      chalkFrame: board(0.05, 1.05, 0.04, 'y', 1.2),
      chalkFrameH: board(0.66, 0.05, 0.04, 'x', 1.2),
      apples: Array.from({ length: 11 }, (_, i) => [
        -0.22 + (i % 4) * 0.13 + rand(-0.01, 0.01),
        0.08 + Math.floor(i / 8) * 0.06,
        -0.12 + Math.floor((i % 8) / 4) * 0.13 + (i >= 8 ? 0.06 : 0),
      ] as [number, number, number]),
      carrots: Array.from({ length: 14 }, (_, i) => ({
        p: [-0.24 + (i % 7) * 0.08, 0.06, -0.08 + Math.floor(i / 7) * 0.14] as [number, number, number],
        r: [Math.PI / 2 + rand(-0.2, 0.2), rand(-0.3, 0.3), rand(-0.3, 0.3)] as [number, number, number],
      })),
    }
  }, [])

  const ROOF_FRONT = 2.25
  const ROOF_BACK = 2.75
  const slope = Math.atan2(ROOF_BACK - ROOF_FRONT, 1.5)
  const kit: CrateKit = { bottom: parts.crateBottom, slat: parts.crateSlat, slatS: parts.crateSlatS, outer: mats.beam, inner: mats.dark }

  return (
    <group>
      {/* raised deck */}
      <mesh geometry={parts.deck} material={mats.dark} position={[0, 0.04, -0.05]} receiveShadow castShadow />

      {/* counter: front and side boards, thick top */}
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

      {/* back wall boards + two shelves */}
      {parts.back.map((b, i) => (
        <mesh key={i} geometry={b.geo} material={mats.planks[b.mat]} position={[b.x, 1.2, -0.68]} rotation-z={b.tilt} castShadow receiveShadow />
      ))}
      {[1.45, 1.9].map((h) => (
        <group key={h}>
          <mesh geometry={parts.shelf} material={mats.beam} position={[0, h, -0.52]} castShadow receiveShadow />
          {[-0.9, 0, 0.9].map((x) => (
            <mesh key={x} material={mats.dark} position={[x, h - 0.08, -0.62]} rotation-x={0.6} castShadow>
              <boxGeometry args={[0.04, 0.16, 0.04]} />
            </mesh>
          ))}
        </group>
      ))}

      {/* posts, diagonal braces, top rails */}
      {[-1.3, 1.3].map((x) => (
        <group key={x}>
          <mesh geometry={parts.postFront} material={mats.beam} position={[x, 1.125 + 0.08, 0.75]} castShadow receiveShadow />
          <mesh geometry={parts.postBack} material={mats.beam} position={[x, 1.375 + 0.08, -0.75]} castShadow receiveShadow />
          <mesh geometry={parts.brace} material={mats.dark} position={[x - Math.sign(x) * 0.18, 2.05, 0.75]} rotation-z={Math.sign(x) * 0.8} castShadow />
        </group>
      ))}
      <mesh geometry={parts.rail} material={mats.beam} position={[0, ROOF_FRONT + 0.03, 0.75]} castShadow />
      <mesh geometry={parts.rail} material={mats.beam} position={[0, ROOF_BACK + 0.03, -0.75]} castShadow />

      {/* sloped roof: rafters + clay tiles, overhanging at the front */}
      <group position={[0, (ROOF_FRONT + ROOF_BACK) / 2 + 0.12, 0]} rotation-x={slope}>
        {[-1.3, -0.65, 0, 0.65, 1.3].map((x) => (
          <mesh key={x} geometry={parts.rafter} material={mats.dark} position={[x, 0, 0.05]} castShadow />
        ))}
        <mesh geometry={parts.roof} material={mats.roof} position={[0, 0.075, 0.08]} castShadow receiveShadow />
      </group>

      {/* striped awning valance under the roof edge */}
      <mesh material={M.awning} position={[0, ROOF_FRONT - 0.1, 0.83]} rotation-x={0.08}>
        <planeGeometry args={[2.95, 0.42]} />
      </mesh>

      {/* carved sign standing on the front edge of the roof */}
      <group position={[0, ROOF_FRONT + 0.58, 0.84]} rotation-x={-0.06}>
        <mesh geometry={parts.signBoard} material={[mats.dark, mats.dark, mats.dark, mats.dark, M.sign, mats.dark]} castShadow />
        {[-0.55, 0.55].map((x) => (
          <mesh key={x} material={mats.dark} position={[x, -0.3, -0.04]} castShadow>
            <boxGeometry args={[0.05, 0.3, 0.05]} />
          </mesh>
        ))}
      </group>

      {/* produce crates on the counter */}
      <Crate kit={kit} position={[-0.82, 1.07, 0.38]}>
        {parts.carrots.map((c, i) => (
          <Carrot key={i} position={c.p} rotation={c.r} />
        ))}
      </Crate>
      <Crate kit={kit} position={[-0.15, 1.07, 0.38]}>
        {[
          [-0.15, 0.1, -0.07],
          [0.12, 0.1, -0.08],
          [0, 0.1, 0.1],
          [-0.2, 0.09, 0.11],
          [0.2, 0.09, 0.1],
        ].map((p, i) => (
          <Cabbage key={i} position={p as [number, number, number]} scale={0.9 + (i % 2) * 0.15} />
        ))}
      </Crate>
      <Crate kit={kit} position={[0.52, 1.07, 0.38]}>
        {parts.apples.map((p, i) => (
          <Apple key={i} position={p} />
        ))}
      </Crate>

      {/* seed sacks on the counter end */}
      {[0.98, 1.1].map((x, i) => (
        <mesh key={x} geometry={sackGeo} material={M.burlap} position={[x, 1.15, 0.3 - i * 0.18]} scale={0.18} rotation-y={i} castShadow />
      ))}

      {/* back shelves: jars of jam / honey, wheat bundle, small sacks */}
      {Array.from({ length: 6 }, (_, i) => (
        <group key={i} position={[-0.95 + i * 0.14, 1.53, -0.5]}>
          <mesh material={i % 2 ? M.honey : M.jam} position-y={-0.005}>
            <cylinderGeometry args={[0.042, 0.042, 0.1, 12]} />
          </mesh>
          <mesh material={M.jarGlass}>
            <cylinderGeometry args={[0.048, 0.048, 0.12, 14]} />
          </mesh>
          <mesh material={M.lid} position-y={0.065}>
            <cylinderGeometry args={[0.05, 0.05, 0.02, 14]} />
          </mesh>
        </group>
      ))}
      <group position={[0.5, 1.98, -0.5]}>
        {Array.from({ length: 16 }, (_, i) => (
          <mesh key={i} material={M.wheat} position={[(i % 8 - 3.5) * 0.012, 0.18, Math.floor(i / 8) * 0.02]} rotation-z={(i % 8 - 3.5) * 0.05}>
            <cylinderGeometry args={[0.005, 0.006, 0.36, 4]} />
          </mesh>
        ))}
        <mesh material={M.rope} position-y={0.12}>
          <torusGeometry args={[0.05, 0.008, 6, 14]} />
        </mesh>
      </group>
      {[-0.7, -0.35, 0.95].map((x, i) => (
        <mesh key={x} geometry={sackGeo} material={M.burlap} position={[x, 1.985, -0.5]} scale={0.13} rotation-y={i * 2} castShadow />
      ))}

      {/* ground props: hay bale, big sacks, pumpkins */}
      <group position={[1.75, 0, 0.35]} rotation-y={0.25}>
        <mesh material={M.straw} position-y={0.22} castShadow receiveShadow>
          <boxGeometry args={[0.8, 0.44, 0.48]} />
        </mesh>
        {[-0.2, 0.2].map((x) => (
          <mesh key={x} material={M.rope} position={[x, 0.22, 0]}>
            <boxGeometry args={[0.015, 0.45, 0.49]} />
          </mesh>
        ))}
        <Pumpkin position={[0.05, 0.44, 0.02]} size={0.17} />
      </group>
      <mesh geometry={sackGeo} material={M.burlap} position={[-1.7, 0.16, 0.5]} scale={0.32} rotation-y={0.7} castShadow receiveShadow />
      <mesh geometry={sackGeo} material={M.burlap} position={[-1.65, 0.135, 0.05]} scale={0.27} rotation={[0, 2, 0.15]} castShadow receiveShadow />
      <Pumpkin position={[0.85, 0, 0.95]} size={0.2} />
      <Pumpkin position={[1.25, 0, 1.05]} size={0.15} />
      <Pumpkin position={[-0.9, 0, 0.98]} size={0.17} />

      {/* A-frame chalkboard with prices */}
      <group position={[-1.85, 0, 1.15]} rotation-y={0.5}>
        <group position-y={0.55} rotation-x={-0.18}>
          <mesh material={M.chalk} position-z={0.01}>
            <planeGeometry args={[0.6, 0.75]} />
          </mesh>
          {[-0.33, 0.33].map((x) => (
            <mesh key={x} geometry={parts.chalkFrame} material={mats.beam} position-x={x} castShadow />
          ))}
          {[-0.4, 0.4].map((h) => (
            <mesh key={h} geometry={parts.chalkFrameH} material={mats.beam} position-y={h} castShadow />
          ))}
        </group>
        <group position={[0, 0.5, -0.2]} rotation-x={0.18}>
          {[-0.33, 0.33].map((x) => (
            <mesh key={x} geometry={parts.chalkFrame} material={mats.dark} position-x={x} castShadow />
          ))}
        </group>
      </group>
    </group>
  )
}
