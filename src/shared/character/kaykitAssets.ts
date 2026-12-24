/*
 * Cấu hình bộ KayKit Adventurers: đường dẫn file, vũ khí của từng class, độ lệch khi gắn vũ khí vào tay.
 * Tên mesh / xương lấy từ docs/kaykit-inventory.md (đọc từ file thật), không đoán.
 */

const BASE = `${import.meta.env.BASE_URL}assets/models/kaykit/`

export type ModelId = 'Knight' | 'Ranger' | 'Mage' | 'Rogue' | 'Rogue_Hooded' | 'Barbarian'
export type WeaponId = 'sword_1handed' | 'shield_badge_color' | 'bow_withString' | 'staff'
export type Hand = 'right' | 'left'

export const MODEL_URL = (id: ModelId) => `${BASE}characters/${id}.glb`
export const WEAPON_URL = (id: WeaponId) => `${BASE}weapons/${id}.gltf`
export const ANIMATION_URLS = [`${BASE}animations/Rig_Medium_General.glb`, `${BASE}animations/Rig_Medium_MovementBasic.glb`]

/** Xương gắn vũ khí. Three.js bỏ dấu chấm khi nạp (handslot.r → handslotr) nên dò cả hai tên */
export const HAND_BONES: Record<Hand, string[]> = { right: ['handslot.r', 'handslotr'], left: ['handslot.l', 'handslotl'] }

/** Vũ khí gắn vào tay: vị trí (m, theo đơn vị gốc của model) + góc xoay (rad) so với xương handslot */
export type WeaponMount = { id: WeaponId; hand: Hand; pos?: [number, number, number]; rot?: [number, number, number] }

/** Vũ khí theo loại (logic chiến đấu dùng sword / bow / staff) */
export const WEAPON_MOUNTS: Record<'sword' | 'bow' | 'staff', WeaponMount[]> = {
  sword: [
    { id: 'sword_1handed', hand: 'right' },
    { id: 'shield_badge_color', hand: 'left' },
  ],
  bow: [{ id: 'bow_withString', hand: 'left' }],
  staff: [{ id: 'staff', hand: 'right' }],
}

/** Phụ kiện bỏ qua khi đo chiều cao (mũ, giáp đầu, ống tên) */
export const ACCESSORY_MESHES = ['Helmet', 'HelmetVisor', 'Hat', 'BearHat', 'Quiver', 'Mask']

/** Chiều cao nhân vật trong game (m) */
export const CHARACTER_HEIGHT = 1.75
/** Model mặc định nhìn về +z (giống hướng di chuyển của game); đổi nếu ngược */
export const MODEL_YAW = 0
