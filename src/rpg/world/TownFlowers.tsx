import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { EzTrees } from '../../shared/engine/EzTrees'
import { windTime } from '../../shared/engine/ezTree'
import { canvasTexture } from '../../shared/engine/meshUtils'
import { mulberry32 } from '../../shared/engine/random'
import { FLOWER_BED, FLOWER_BEDS } from './townLayout'

/*
 * Bồn hoa quảng trường: một bụi cây ez-tree giữa bồn (lá thật như cây) + khóm hoa quanh viền.
 * Khóm hoa = 2 tấm chéo nhau vẽ thân, lá và 3 bông cúc (canvas 256 px), giống cách vẽ cỏ hoa trong game.
 * Cả 4 bồn: 1 InstancedMesh hoa + 2 mesh bụi cây. Màu cánh hoa theo từng khóm (instanceColor, chỉ tô vào cánh trắng).
 */

const PER_BED = 34
const BLOOMS = ['#e2455a', '#f3c13a', '#ffffff', '#a65ad6', '#f07fb0', '#ff8a3d']
const CLUMP_W = 0.42
const CLUMP_H = 0.48

/** Thân + lá xanh, cánh hoa trắng (sẽ tô màu), nhuỵ vàng */
function drawClump(g: CanvasRenderingContext2D) {
  const S = 256
  g.clearRect(0, 0, S, S)
  const rand = mulberry32(77)
  const blooms: [number, number, number][] = [
    [80, 70, 30],
    [168, 52, 34],
    [126, 112, 26],
  ]
  // thân cong từ gốc lên bông
  g.lineCap = 'round'
  for (const [bx, by] of blooms) {
    g.strokeStyle = '#3f6b2a'
    g.lineWidth = 5
    g.beginPath()
    g.moveTo(128 + (bx - 128) * 0.25, S)
    g.quadraticCurveTo(bx + (rand() - 0.5) * 30, (by + S) / 2, bx, by + 10)
    g.stroke()
  }
  // lá: hình mũi mác hai màu
  for (let i = 0; i < 9; i++) {
    const x = 70 + rand() * 116
    const y = 150 + rand() * 90
    const a = (x < 128 ? -1 : 1) * (0.5 + rand() * 0.7)
    const len = 40 + rand() * 30
    g.save()
    g.translate(x, y)
    g.rotate(a)
    const grd = g.createLinearGradient(0, 0, 0, -len)
    grd.addColorStop(0, '#2f5a22')
    grd.addColorStop(1, '#5f9a3c')
    g.fillStyle = grd
    g.beginPath()
    g.moveTo(0, 0)
    g.quadraticCurveTo(len * 0.35, -len * 0.5, 0, -len)
    g.quadraticCurveTo(-len * 0.35, -len * 0.5, 0, 0)
    g.fill()
    g.strokeStyle = 'rgba(30, 60, 20, 0.6)'
    g.lineWidth = 1.2
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(0, -len * 0.9)
    g.stroke()
    g.restore()
  }
  // bông cúc: cánh trắng có bóng nhẹ (để tô màu theo khóm), nhuỵ vàng cam
  for (const [bx, by, r] of blooms) {
    const petals = 11
    for (let p = 0; p < petals; p++) {
      const a = (p / petals) * Math.PI * 2 + rand() * 0.2
      g.save()
      g.translate(bx, by)
      g.rotate(a)
      g.scale(1, 0.72) // nhìn hơi nghiêng
      const grd = g.createLinearGradient(0, 0, r, 0)
      grd.addColorStop(0, '#d9d9d9')
      grd.addColorStop(0.35, '#ffffff')
      grd.addColorStop(1, '#f2f2f2')
      g.fillStyle = grd
      g.beginPath()
      g.ellipse(r * 0.55, 0, r * 0.5, r * 0.17, 0, 0, Math.PI * 2)
      g.fill()
      g.restore()
    }
    const c = g.createRadialGradient(bx - 2, by - 3, 1, bx, by, r * 0.32)
    c.addColorStop(0, '#ffd34a')
    c.addColorStop(1, '#b86a12')
    g.fillStyle = c
    g.beginPath()
    g.ellipse(bx, by, r * 0.3, r * 0.24, 0, 0, Math.PI * 2)
    g.fill()
  }
}

/** Hai tấm chéo; pháp tuyến hướng lên để ánh sáng đều như bụi cây, gốc ở y = 0 */
function clumpGeometry() {
  const a = new THREE.PlaneGeometry(CLUMP_W, CLUMP_H).translate(0, CLUMP_H / 2, 0)
  const b = a.clone().rotateY(Math.PI / 2)
  const g = mergeGeometries([a, b])!
  const n = g.attributes.normal
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0)
  a.dispose()
  b.dispose()
  return g
}

function clumpMaterial(map: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85 })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windTime
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        // ngọn lay theo gió, gốc đứng yên
        #ifdef USE_INSTANCING
          float ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 1.3;
        #else
          float ph = 0.0;
        #endif
        float k = uv.y * uv.y;
        transformed.x += sin(uTime * 1.6 + ph) * 0.035 * k;
        transformed.z += cos(uTime * 1.3 + ph) * 0.03 * k;`,
      )
    // chỉ tô màu khóm vào phần trắng (cánh hoa); thân, lá, nhuỵ giữ màu gốc
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      /* glsl */ `#if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
        float petal = smoothstep(0.62, 0.86, min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vColor.rgb, petal);
      #endif`,
    )
  }
  return m
}

/** Khóm hoa rải theo vành bồn, chừa giữa cho bụi cây */
function clumpMatrices() {
  const rand = mulberry32(9090)
  const half = FLOWER_BED.w / 2 - 0.3
  const out: { m: THREE.Matrix4; color: THREE.Color }[] = []
  const q = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  for (const [cx, cz] of FLOWER_BEDS) {
    let tries = 0
    let n = 0
    while (n < PER_BED && tries++ < 400) {
      const x = (rand() * 2 - 1) * half
      const z = (rand() * 2 - 1) * half
      if (Math.hypot(x, z) < 0.65) continue // chỗ bụi cây
      q.setFromAxisAngle(up, rand() * Math.PI)
      const s = 0.8 + rand() * 0.5
      out.push({
        m: new THREE.Matrix4().compose(new THREE.Vector3(cx + x, FLOWER_BED.soilY, cz + z), q, new THREE.Vector3(s, s, s)),
        color: new THREE.Color(BLOOMS[Math.floor(rand() * BLOOMS.length)]),
      })
      n++
    }
  }
  return out
}

function Clumps() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const { geo, mat, list } = useMemo(() => {
    const map = canvasTexture(256, 256, drawClump)
    return { geo: clumpGeometry(), mat: clumpMaterial(map), list: clumpMatrices() }
  }, [])
  useLayoutEffect(() => {
    const mesh = ref.current!
    list.forEach(({ m, color }, i) => {
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, color)
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [list])
  useLayoutEffect(
    () => () => {
      geo.dispose()
      mat.map?.dispose()
      mat.dispose()
    },
    [geo, mat],
  )
  // khóm hoa nhỏ sát đất: không đổ bóng
  return <instancedMesh ref={ref} args={[geo, mat, list.length]} receiveShadow />
}

const BUSH_H: [number, number] = [0.75, 0.95]

export function TownFlowers() {
  return (
    <>
      <EzTrees preset="Bush 2" seed={5} spots={FLOWER_BEDS} y={FLOWER_BED.soilY} height={BUSH_H} />
      <Clumps />
    </>
  )
}
