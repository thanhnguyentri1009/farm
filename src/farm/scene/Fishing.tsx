import { useMemo, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { RIVER } from '../world/river'
import { useFishing } from '../state/fishingStore'

/*
 * Dây câu và phao: dây võng từ đầu cần xuống phao, phao đỏ trắng nhấp nhô trên mặt nước.
 * Lúc quăng, phao bay theo đường vòng cung; cá cắn thì phao chìm giật liên tục và mặt nước loang vòng sóng.
 */

const LINE_POINTS = 16
const CAST_TIME = 650

const M = {
  red: new THREE.MeshStandardMaterial({ color: '#e0352b', roughness: 0.4 }),
  white: new THREE.MeshStandardMaterial({ color: '#f5f2ea', roughness: 0.4 }),
  line: new THREE.LineBasicMaterial({ color: '#f4f1e6', transparent: true, opacity: 0.8 }),
  rings: [0, 1].map(() => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false })),
}

export function FishingLine({ rodTip }: { rodTip: RefObject<THREE.Group | null> }) {
  const bobber = useRef<THREE.Group>(null)
  const ring = useRef<THREE.Mesh>(null)
  const ring2 = useRef<THREE.Mesh>(null)
  const tip = useMemo(() => new THREE.Vector3(), [])
  const line = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LINE_POINTS * 3), 3))
    const l = new THREE.Line(g, M.line)
    l.frustumCulled = false
    return l
  }, [])

  useFrame(() => {
    const s = useFishing.getState()
    const b = bobber.current!
    const show = s.phase !== 'idle' && !!s.bobber && !!rodTip.current
    b.visible = line.visible = show
    ring.current!.visible = ring2.current!.visible = show && (s.phase === 'bite' || s.phase === 'reel')
    if (!show) return
    const now = performance.now()
    const t = now / 1000
    const bob = s.bobber!
    rodTip.current!.getWorldPosition(tip)

    // vị trí phao
    let x = bob.x
    let z = bob.z
    let y = RIVER.waterY + 0.03 + Math.sin(t * 2.3) * 0.015
    if (s.phase === 'casting') {
      // bay vòng cung từ đầu cần ra chỗ thả
      const u = Math.min(1, (now - s.since) / CAST_TIME)
      const k = THREE.MathUtils.smoothstep(u, 0.3, 1)
      x = THREE.MathUtils.lerp(tip.x, bob.x, k)
      z = THREE.MathUtils.lerp(tip.z, bob.z, k)
      y = THREE.MathUtils.lerp(tip.y, y, k) + Math.sin(k * Math.PI) * 1.2
    } else if (s.phase === 'bite') y -= 0.06 + Math.abs(Math.sin(t * 22)) * 0.06
    else if (s.phase === 'reel') {
      // cá vùng vẫy: phao chạy qua lại
      x += Math.sin(t * 5.3) * 0.25
      z += Math.cos(t * 4.1) * 0.25
      y -= 0.05
    }
    b.position.set(x, y, z)

    // vòng sóng loang ra quanh phao
    for (const [r, off] of [
      [ring.current!, 0],
      [ring2.current!, 0.5],
    ] as const) {
      const f = (t * 1.4 + off) % 1
      r.position.set(x, RIVER.waterY + 0.01, z)
      r.scale.setScalar(0.1 + f * 0.6)
      ;(r.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - f)
    }

    // dây câu võng xuống (căng hơn khi đang kéo cá)
    const sag = s.phase === 'reel' || s.phase === 'bite' ? 0.08 : s.phase === 'casting' ? 0.05 : 0.45
    const pos = line.geometry.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < LINE_POINTS; i++) {
      const u = i / (LINE_POINTS - 1)
      pos.setXYZ(i, tip.x + (x - tip.x) * u, tip.y + (y - tip.y) * u - Math.sin(u * Math.PI) * sag, tip.z + (z - tip.z) * u)
    }
    pos.needsUpdate = true
  })

  return (
    <>
      <primitive object={line} />
      <group ref={bobber} visible={false}>
        <mesh material={M.red} position-y={0.02}>
          <sphereGeometry args={[0.045, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
        <mesh material={M.white} position-y={0.02} rotation-x={Math.PI}>
          <sphereGeometry args={[0.045, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
        <mesh material={M.red} position-y={0.08}>
          <cylinderGeometry args={[0.008, 0.008, 0.08, 6]} />
        </mesh>
      </group>
      {[ring, ring2].map((r, i) => (
        <mesh key={i} ref={r} material={M.rings[i]} rotation-x={-Math.PI / 2} visible={false} renderOrder={5}>
          <ringGeometry args={[0.85, 1, 32]} />
        </mesh>
      ))}
    </>
  )
}
