import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { addColliders } from '../../shared/engine/colliders'
import { GeoKit, at } from '../../shared/engine/geoKit'
import { C, type GuildMat, box, boxAt, placedKit } from '../../shared/guild/kit'
import { useGuildMaterials } from '../../shared/guild/materials'
import { PLANK, TIMBER, barrel, beam, casement, lathe, plankDoor, sack } from './build/parts'

/** Cao độ ban công, đỉnh tháp vữa, trục cánh */
const DECK = 3.1
const TOP = 8.2
const HUB = { y: 8.7, z: 2.15 }
/** Bán kính tháp ở độ cao y */
const radius = (y: number) => 2.45 - y * 0.115

/** Thân cối xay: chân đá, tháp vữa bát giác có gân gỗ, ban công vòng, mũ ngói xoay về phía cánh. Mặt trước +z */
function buildMill(roof: string) {
  const kit = new GeoKit<GuildMat>()
  // chân tường cắm sâu xuống đất để sườn dốc không lộ khe
  lathe(kit, 'stone', C.stone, 0, 0, 0, [[2.75, -1.2], [2.6, 0], [radius(DECK) + 0.12, DECK]], 16)
  lathe(kit, 'plaster', '#e6dcc2', 0, 0, 0, [[radius(DECK), DECK], [radius(TOP), TOP]], 8, 3)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const y = (DECK + TOP) / 2
    // gân gỗ chạy dọc tám cạnh, nghiêng theo độ thon của tháp
    boxAt(kit, 'wood', TIMBER, 0.16, TOP - DECK, 0.12, at(Math.sin(a) * radius(y), y, Math.cos(a) * radius(y), 0, a, 0).multiply(at(0, 0, 0, -0.115, 0, 0)))
    // ban công: sàn ván, con sơn, lan can
    const m = a + Math.PI / 8
    const side = placedKit(kit, 0, 0, 0, m)
    const w = 2 * (radius(DECK) + 0.95) * Math.tan(Math.PI / 8)
    for (let p = 0; p < 4; p++) box(side, 'wood', p % 2 ? PLANK : '#a07c57', -w / 2 + (3 - p) * 0.05, w / 2 - (3 - p) * 0.05, DECK - 0.02, DECK + 0.05, radius(DECK) - 0.05 + p * 0.235, radius(DECK) + 0.17 + p * 0.235, 'x')
    boxAt(side, 'wood', TIMBER, 0.12, 1.15, 0.12, at(0, DECK - 0.42, radius(DECK) + 0.38, 0.85, 0, 0))
    box(side, 'wood', TIMBER, -w / 2, w / 2, DECK + 0.85, DECK + 0.93, radius(DECK) + 0.8, radius(DECK) + 0.88, 'x')
    box(side, 'wood', TIMBER, -w / 2, w / 2, DECK + 0.45, DECK + 0.5, radius(DECK) + 0.82, radius(DECK) + 0.86, 'x')
    for (const x of [-w / 2 + 0.05, 0]) box(side, 'wood', TIMBER, x - 0.04, x + 0.04, DECK, DECK + 0.9, radius(DECK) + 0.79, radius(DECK) + 0.87)
  }
  const front = placedKit(kit, 0, 0, 0, 0)
  plankDoor(front, 0, 2.34, 1.15, 2.0)
  const win = (a: number, y: number) => casement(placedKit(kit, 0, 0, 0, a), 0, y, radius(y) * Math.cos(Math.PI / 8) + (Math.round((a / Math.PI) * 8) % 2 ? 0 : 0.17), 0.65, 0.85, { shutter: '#5f7d86' })
  win(Math.PI / 8, 5.6)
  win(-Math.PI / 8, 5.6)
  win((Math.PI * 5) / 8, 5.0)
  win((-Math.PI * 5) / 8, 5.0)
  // mũ: gờ gỗ, chóp ngói hai tầng, đỉnh đồng, trục cánh
  lathe(kit, 'wood', TIMBER, 0, TOP, 0, [[radius(TOP) - 0.1, -0.05], [radius(TOP) + 0.22, 0], [radius(TOP) + 0.22, 0.22], [radius(TOP), 0.28]], 16)
  for (let i = 0; i < 6; i++) {
    const r0 = 1.95 - i * 0.3
    const y0 = TOP + 0.22 + i * 0.4 + i * i * 0.012
    lathe(kit, 'roof', roof, 0, y0, 0, [[r0, 0], [r0 + 0.02, 0.07], [r0 - 0.34, 0.5]], 16)
  }
  lathe(kit, 'brass', C.brass, 0, TOP + 2.75, 0, [[0.2, 0], [0.12, 0.12], [0.05, 0.3], [0.12, 0.42], [0.03, 0.55], [0, 0.95]], 10)
  kit.add('wood', new THREE.CylinderGeometry(0.15, 0.17, 2.0, 10).rotateX(Math.PI / 2), TIMBER, at(0, HUB.y, HUB.z - 0.95))
  // hàng hoá trước cửa
  sack(kit, 1.35, 0, 2.75, 1.15)
  sack(kit, 1.85, 0, 2.5, 1.0)
  barrel(kit, -1.45, 0, 2.7)
  return kit.build()
}

/** Bốn cánh dàn lưới gỗ, vải buồm căng lệch một bên; gốc ở trục quay, mặt phẳng xy */
function buildSails() {
  const kit = new GeoKit<GuildMat>()
  for (let i = 0; i < 4; i++) {
    const s = { add: (key: GuildMat, g: THREE.BufferGeometry, c: string | THREE.Color | null, m?: THREE.Matrix4) => kit.add(key, g, c as string, at(0, 0, 0, 0, 0, (i * Math.PI) / 2).multiply(at(0, 0, 0, 0, 0.14, 0)).multiply(m ?? at(0, 0, 0))) } as Parameters<typeof beam>[0]
    beam(s, 0, 0, 0, 4.9, -0.06, 0.15, 0.12)
    for (const x of [-0.18, 0.95]) beam(s, x, 0.9, x, 4.75, -0.03, 0.05, 0.05)
    for (let y = 0.9; y <= 4.8; y += 0.55) beam(s, -0.2, y, 0.97, y, -0.03, 0.05, 0.05)
    const cloth = new THREE.PlaneGeometry(0.86, 3.75, 3, 8)
    const p = cloth.getAttribute('position')
    // vải phồng nhẹ theo gió
    for (let v = 0; v < p.count; v++) p.setZ(v, Math.sin((p.getX(v) / 0.86 + 0.5) * Math.PI) * 0.08)
    cloth.computeVertexNormals()
    s.add('cloth', cloth, '#e2d6b8', at(0.52, 2.82, 0.03))
  }
  kit.add('brass', new THREE.CylinderGeometry(0.24, 0.24, 0.22, 12).rotateX(Math.PI / 2), C.iron, at(0, 0, 0.02))
  return kit.build()
}

const SAILS = { geos: null as ReturnType<typeof buildSails> | null }

/** Cối xay gió (mốc cánh đồng của thành; nhiệm vụ "gói đồ thất lạc" nằm cạnh đây) */
export function Windmill({ x, y = 0, z, roof }: { x: number; y?: number; z: number; roof: string }) {
  const mats = useGuildMaterials()
  const blades = useRef<THREE.Group>(null)
  // texture ngói tối nên nhân sáng màu mái như ở tường thành
  const geos = useMemo(() => buildMill('#' + new THREE.Color(roof).multiplyScalar(2.4).getHexString()), [roof])
  const sails = (SAILS.geos ??= buildSails())
  useEffect(() => () => Object.values(geos).forEach((g) => g.dispose()), [geos])
  useEffect(() => addColliders([{ kind: 'circle', x, z, r: 2.8 }]), [x, z])
  useFrame((_, dt) => {
    if (blades.current) blades.current.rotation.z += dt * 0.45
  })
  return (
    <group position={[x, y, z]}>
      {(Object.keys(geos) as GuildMat[]).map((k) => (
        <mesh key={k} geometry={geos[k]} material={mats[k]} castShadow={k !== 'glass' && k !== 'brass'} receiveShadow />
      ))}
      <group ref={blades} position={[0, HUB.y, HUB.z]}>
        {(Object.keys(sails) as GuildMat[]).map((k) => (
          <mesh key={k} geometry={sails[k]} material={mats[k]} castShadow={k !== 'brass'} />
        ))}
      </group>
    </group>
  )
}
