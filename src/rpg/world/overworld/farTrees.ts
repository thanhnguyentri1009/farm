import * as THREE from 'three'
import type { TreeTemplate } from '../../../shared/engine/ezTree'

/*
 * Rừng ở xa: chụp mỗi loại cây thật thành một ô ảnh (một lần lúc vào thế giới) rồi dựng bằng hai tấm chéo.
 * Một draw call và 4 tam giác mỗi cây cho cả rừng ngoài tầm vẽ cây thật, đồi xa không còn trọc.
 */

const PX = 256

/** Ảnh ngang: mỗi mẫu một ô vuông, gốc cây ở giữa mép dưới. */
export const treeAtlas = (tiles: number) => new THREE.WebGLRenderTarget(PX * tiles, PX, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })

/** Ảnh vỏ và lá của ez-tree giải mã sau khi trang chạy: chụp sớm thì cây trắng bệch */
export const treesReady = (list: TreeTemplate[]) =>
  list.every((t) => [t.branches, t.leaves].every((p) => ((p.material as THREE.MeshStandardMaterial).map?.image as HTMLImageElement | undefined)?.complete !== false))

export function bakeTreeAtlas(gl: THREE.WebGLRenderer, rt: THREE.WebGLRenderTarget, list: TreeTemplate[]) {
  const scene = new THREE.Scene()
  scene.add(new THREE.HemisphereLight('#ffffff', '#8a8a7a', 2.6))
  const sun = new THREE.DirectionalLight('#ffffff', 1.1)
  sun.position.set(0.5, 1, 0.6)
  scene.add(sun)
  const old = { rt: gl.getRenderTarget(), alpha: gl.getClearAlpha(), color: gl.getClearColor(new THREE.Color()), tone: gl.toneMapping, shadow: gl.shadowMap.autoUpdate }
  gl.toneMapping = THREE.NoToneMapping
  gl.shadowMap.autoUpdate = false
  gl.setRenderTarget(rt)
  gl.setClearColor('#3f4a2c', 0)
  gl.clear()
  list.forEach((t, i) => {
    const group = new THREE.Group()
    group.add(new THREE.Mesh(t.branches.geometry, t.branches.material), new THREE.Mesh(t.leaves.geometry, t.leaves.material))
    scene.add(group)
    const h = t.height
    const cam = new THREE.OrthographicCamera(-h / 2, h / 2, h, 0, 0.1, h * 6)
    cam.position.set(0, 0, h * 3)
    rt.viewport.set(i * PX, 0, PX, PX)
    rt.scissor.set(i * PX, 0, PX, PX)
    rt.scissorTest = true
    gl.setRenderTarget(rt)
    gl.render(scene, cam)
    scene.remove(group)
  })
  gl.setRenderTarget(old.rt)
  gl.setClearColor(old.color, old.alpha)
  gl.toneMapping = old.tone
  gl.shadowMap.autoUpdate = old.shadow
}

/** Hai tấm chéo 1 × 1 m, gốc ở giữa đáy; pháp tuyến ngửa lên để hai mặt sáng như nhau */
export function farTreeGeometry(cap: number) {
  const g = new THREE.BufferGeometry()
  const pos: number[] = []
  const uv: number[] = []
  const nor: number[] = []
  const idx: number[] = []
  for (const [c, s] of [[1, 0], [0, 1]]) {
    const b = pos.length / 3
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      pos.push((u - 0.5) * c, v, (u - 0.5) * s)
      uv.push(u, v)
      nor.push(0, 1, 0)
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3)
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('aTile', new THREE.InstancedBufferAttribute(new Float32Array(cap), 1))
  g.setIndex(idx)
  return g
}

export function farTreeMaterial(atlas: THREE.Texture, tiles: number) {
  const m = new THREE.MeshStandardMaterial({ map: atlas, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1 })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aTile;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv.x = (vMapUv.x + aTile) / ${tiles.toFixed(1)};`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      // rìa ảnh trong suốt pha màu nền: chia lại cho alpha để không có viền sẫm
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb /= max(diffuseColor.a, 0.35);')
  }
  m.customProgramCacheKey = () => `far-trees-${tiles}`
  return m
}
