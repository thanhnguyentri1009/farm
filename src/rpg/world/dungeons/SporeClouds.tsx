import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { battle } from '../../entities/battle'
import { cloudOn, roots } from '../../entities/dungeons/rootHazards'
import type { FloorLayout } from '../../systems/dungeons/layout'
import { live } from './caveRooms'

/* Mây bào tử: có sẵn ở hầm rễ, và do nấm chạy nổ ra ở bất cứ hầm nào. Không có mây thì mesh ẩn, không tốn lượt vẽ. */

/** Khối mây: bầu dẹt, mép mờ dần theo góc nhìn */
const PUFF = new THREE.IcosahedronGeometry(1, 3)
const PUFFS = 4
/** mây tạm trong bể của rootHazards */
const TEMP = 8
const m = new THREE.Matrix4()
const q = new THREE.Quaternion()
const e = new THREE.Euler()
const p = new THREE.Vector3()
const s = new THREE.Vector3()

const cloudMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `varying vec3 vN; varying vec3 vV;
      void main(){ vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.); vN = normalMatrix * mat3(instanceMatrix) * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `varying vec3 vN; varying vec3 vV;
      void main(){
        float d = abs(dot(normalize(vN), normalize(vV)));
        // đứng trong mây thì phần sát camera tan bớt để còn thấy đường
        float near = smoothstep(.6, 3.5, length(vV));
        gl_FragColor = vec4(.86, .76, .26, d * d * .34 * near);
      }`,
  })

export function SporeClouds({ l, floorAt }: { l: FloorLayout; floorAt: (x: number, z: number) => number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const material = useMemo(() => cloudMaterial(), [])
  useEffect(() => () => material.dispose(), [material])
  useFrame(({ clock }) => {
    const mesh = ref.current
    if (!mesh) return
    const t = clock.elapsedTime
    let n = 0
    for (const c of roots.clouds) {
      if (!cloudOn(c) || (c.room >= 0 && !live.visible.includes(c.room))) continue
      const fade = c.until === Infinity ? 1 : Math.min(1, (c.until - battle.time) / 0.8)
      const size = c.r * 0.68 * fade
      for (let i = 0; i < PUFFS; i++) {
        const a = i * 1.571 + t * 0.12 + c.x
        const d = c.r * 0.42
        p.set(c.x + Math.sin(a) * d, floorAt(c.x, c.z) + 0.75 + Math.sin(t * 0.8 + i * 2) * 0.15, c.z + Math.cos(a) * d)
        mesh.setMatrixAt(n++, m.compose(p, q.setFromEuler(e.set(0, a, 0)), s.set(size, c.r * 0.46 * fade, size)))
      }
    }
    mesh.count = n
    mesh.visible = n > 0
    mesh.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[PUFF, material, (l.clouds.length + TEMP) * PUFFS]} frustumCulled={false} renderOrder={2} />
}
