import { useGLTF } from '@react-three/drei'
import type { CropId } from '../data/crops'

/*
 * Model GLB dùng để hiển thị TRÁI CHÍN trên cây/dây/bụi (farm).
 * Lá, thân, cành vẫn là procedural; chỉ trái thay thế để trông thật.
 * Khác với foodModels.ts (gian hàng) ở chỗ: chỉ map cây có trái rõ ràng.
 */

const BASE = '/assets/models/food/kenney_food-kit/Models/glb'

export const CROP_FRUIT_MODEL: Partial<Record<CropId, string>> = {
  tomato: `${BASE}/tomato.glb`,
  corn: `${BASE}/corn.glb`,
  pumpkin: `${BASE}/pumpkin.glb`,
  strawberry: `${BASE}/strawberry.glb`,
  apple: `${BASE}/apple.glb`,
  orange: `${BASE}/orange.glb`,
  peach: `${BASE}/apple.glb`,   // chưa có peach trong kit, tạm dùng apple
  mango: `${BASE}/lemon.glb`,   // chưa có mango, tạm dùng lemon vàng
}

// Preload sẵn mọi model để không bị giật khi cây đầu tiên ra trái
const UNIQUE = Array.from(new Set(Object.values(CROP_FRUIT_MODEL).filter((p): p is string => !!p)))
UNIQUE.forEach((path) => useGLTF.preload(path))
