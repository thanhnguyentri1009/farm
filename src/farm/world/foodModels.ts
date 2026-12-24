import { useGLTF } from '@react-three/drei'
import type { ItemKey } from '../state/inventory'

/*
 * Mapping ItemKey → đường dẫn GLB từ Kenney Food Kit.
 * Dùng để hiển thị vật thể 3D thật trong thao trưng bày ở gian hàng.
 */

const BASE = '/assets/models/food/kenney_food-kit/Models/glb'

export const FOOD_MODELS: Partial<Record<ItemKey, string>> = {
  // Cây trồng
  wheat: `${BASE}/loaf-baguette.glb`,
  carrot: `${BASE}/carrot.glb`,
  cabbage: `${BASE}/cabbage.glb`,
  tomato: `${BASE}/tomato.glb`,
  corn: `${BASE}/corn.glb`,
  pumpkin: `${BASE}/pumpkin.glb`,
  strawberry: `${BASE}/strawberry.glb`,
  blueberry: `${BASE}/grapes.glb`, // nho tím, gần giống blueberry
  apple: `${BASE}/apple.glb`,
  orange: `${BASE}/orange.glb`,
  peach: `${BASE}/apple.glb`,      // chưa có model peach, tạm dùng apple
  mango: `${BASE}/lemon.glb`,      // chưa có model mango, tạm dùng lemon

  // Hàng hoá từ vật nuôi
  egg: `${BASE}/egg.glb`,
  milk: `${BASE}/carton.glb`,

  // Cá — tất cả dùng chung model fish
  gudgeon: `${BASE}/fish.glb`,
  minnow: `${BASE}/fish.glb`,
  carp: `${BASE}/fish.glb`,
  perch: `${BASE}/fish.glb`,
  roach: `${BASE}/fish.glb`,
  tench: `${BASE}/fish.glb`,
  catfish: `${BASE}/fish.glb`,
  trout: `${BASE}/fish.glb`,
  snakehead: `${BASE}/fish.glb`,
  bass: `${BASE}/fish.glb`,
  pike: `${BASE}/fish.glb`,
  salmon: `${BASE}/fish.glb`,
  eel: `${BASE}/fish.glb`,
  ghostfish: `${BASE}/fish.glb`,
  sturgeon: `${BASE}/fish.glb`,
  koi: `${BASE}/fish.glb`,
  leviathan: `${BASE}/fish.glb`,

  // Hải sản khác
  shrimp: `${BASE}/mussel.glb`,
  crab: `${BASE}/mussel.glb`,
}

// Preload mọi model dùng được ngay từ đầu để không bị giật khi lần đầu bày hàng
const UNIQUE_PATHS = Array.from(new Set(Object.values(FOOD_MODELS).filter((p): p is string => !!p)))
UNIQUE_PATHS.forEach((path) => useGLTF.preload(path))
