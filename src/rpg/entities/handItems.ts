import * as THREE from 'three'
import { loadModel } from '../../shared/character/characterLoader'

/*
 * Model đồ cầm tay phải cho từng món (ô tiện ích đang cầm, cúp khi đào).
 * Đồ ăn / cúp dùng GLB Kenney có sẵn trong dự án; bình thuốc, cuộn giấy, đuốc dựng từ hình khối (không thêm asset).
 * Quy ước giống vũ khí KayKit: gốc toạ độ ở lòng bàn tay, trục dài của món dọc theo +Y.
 */

const KENNEY = `${import.meta.env.BASE_URL}assets/models`
const FOOD = `${KENNEY}/food/kenney_food-kit/Models/glb`
const TOOLS = `${KENNEY}/tools/kenney_survival-kit/Models/glb`

type GlbSpec = { url: string; size: number; grip: number }
type HandSpec = { kind: 'potion'; color: string } | { kind: 'scroll'; ribbon: string } | { kind: 'torch' } | ({ kind: 'glb' } & GlbSpec)

/** size = cạnh dài nhất (m); grip = chỗ nắm tính từ đáy theo tỉ lệ chiều cao (0.5 = giữa) */
function specOf(id: string): HandSpec | null {
  if (id.startsWith('pot-hp')) return { kind: 'potion', color: '#d8322a' }
  if (id.startsWith('pot-mp')) return { kind: 'potion', color: '#2f6fd8' }
  if (id === 'antidote') return { kind: 'potion', color: '#3fae4a' }
  if (id === 'scroll-return') return { kind: 'scroll', ribbon: '#3b6fc4' }
  if (id === 'scroll-fire') return { kind: 'scroll', ribbon: '#d8582a' }
  if (id === 'torch') return { kind: 'torch' }
  if (id === 'food-bread') return { kind: 'glb', url: `${FOOD}/bread.glb`, size: 0.22, grip: 0.5 }
  if (id === 'food-jerky') return { kind: 'glb', url: `${FOOD}/meat-cooked.glb`, size: 0.2, grip: 0.5 }
  if (id === 'pick-wood' || id === 'pick-copper') return { kind: 'glb', url: `${TOOLS}/tool-pickaxe.glb`, size: 0.6, grip: 0.18 }
  if (id.startsWith('pick-')) return { kind: 'glb', url: `${TOOLS}/tool-pickaxe-upgraded.glb`, size: 0.62, grip: 0.18 }
  return null
}

export const hasHandModel = (id: string) => specOf(id) !== null

// ─── hình khối dùng chung (tạo một lần ở module) ───
const M = {
  glass: new THREE.MeshStandardMaterial({ color: '#dcebf2', roughness: 0.08, metalness: 0, transparent: true, opacity: 0.45 }),
  cork: new THREE.MeshStandardMaterial({ color: '#9a6a3c', roughness: 0.9 }),
  paper: new THREE.MeshStandardMaterial({ color: '#efe0b8', roughness: 0.85 }),
  wood: new THREE.MeshStandardMaterial({ color: '#6b4a2b', roughness: 0.9 }),
  wrap: new THREE.MeshStandardMaterial({ color: '#3a2a1c', roughness: 1 }),
  flame: new THREE.MeshBasicMaterial({ color: '#ffb347', toneMapped: false }),
  flameCore: new THREE.MeshBasicMaterial({ color: '#fff1b0', toneMapped: false }),
}
const liquids = new Map<string, THREE.MeshStandardMaterial>()
const liquid = (c: string) => {
  let m = liquids.get(c)
  if (!m) liquids.set(c, (m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.25, emissive: c, emissiveIntensity: 0.15 })))
  return m
}
const G = {
  body: new THREE.SphereGeometry(0.05, 14, 10),
  fill: new THREE.SphereGeometry(0.044, 14, 10, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65),
  neck: new THREE.CylinderGeometry(0.016, 0.02, 0.05, 10),
  cork: new THREE.CylinderGeometry(0.019, 0.016, 0.022, 10),
  roll: new THREE.CylinderGeometry(0.024, 0.024, 0.2, 14),
  rollEnd: new THREE.CylinderGeometry(0.028, 0.028, 0.012, 14),
  ribbon: new THREE.TorusGeometry(0.026, 0.006, 6, 16),
  stick: new THREE.CylinderGeometry(0.016, 0.02, 0.42, 8),
  head: new THREE.CylinderGeometry(0.03, 0.022, 0.08, 8),
  flame: new THREE.ConeGeometry(0.032, 0.11, 8),
  flameCore: new THREE.ConeGeometry(0.016, 0.06, 8),
}
const ribbons = new Map<string, THREE.MeshStandardMaterial>()
const ribbon = (c: string) => {
  let m = ribbons.get(c)
  if (!m) ribbons.set(c, (m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 })))
  return m
}

function mesh(g: THREE.BufferGeometry, m: THREE.Material, y = 0, cast = true) {
  const o = new THREE.Mesh(g, m)
  o.position.y = y
  o.castShadow = cast
  return o
}

function potion(color: string) {
  const g = new THREE.Group()
  g.add(mesh(G.fill, liquid(color), 0.02, false))
  g.add(mesh(G.body, M.glass, 0.02))
  g.add(mesh(G.neck, M.glass, 0.085))
  g.add(mesh(G.cork, M.cork, 0.118))
  return g
}

function scroll(c: string) {
  const g = new THREE.Group()
  g.add(mesh(G.roll, M.paper, 0.02))
  for (const y of [-0.08, 0.12]) g.add(mesh(G.rollEnd, M.wood, y))
  const r = mesh(G.ribbon, ribbon(c), 0.02)
  r.rotation.x = Math.PI / 2
  g.add(r)
  return g
}

function torch() {
  const g = new THREE.Group()
  g.add(mesh(G.stick, M.wood, 0.08))
  g.add(mesh(G.head, M.wrap, 0.31))
  g.add(mesh(G.flame, M.flame, 0.4, false))
  g.add(mesh(G.flameCore, M.flameCore, 0.385, false))
  return g
}

/** GLB Kenney: cân theo cạnh dài nhất, đưa chỗ nắm về gốc toạ độ */
async function glb(s: GlbSpec) {
  const src = (await loadModel(s.url)).scene
  const box = new THREE.Box3().setFromObject(src)
  const size = box.getSize(new THREE.Vector3())
  const k = s.size / Math.max(size.x, size.y, size.z)
  const inner = src.clone()
  inner.scale.setScalar(k)
  inner.position.set(-(box.min.x + size.x / 2) * k, -(box.min.y + size.y * s.grip) * k, -(box.min.z + size.z / 2) * k)
  inner.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = true
  })
  const g = new THREE.Group()
  g.add(inner)
  return g
}

/** Tạo model cầm tay cho món `id` (null nếu món không có hình cầm tay: vật liệu, giáp…) */
export async function buildHandItem(id: string): Promise<THREE.Object3D | null> {
  const s = specOf(id)
  if (!s) return null
  if (s.kind === 'potion') return potion(s.color)
  if (s.kind === 'scroll') return scroll(s.ribbon)
  if (s.kind === 'torch') return torch()
  return glb(s)
}
