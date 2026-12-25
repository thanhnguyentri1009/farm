import type * as THREE from 'three'

/**
 * Vật liệu sáng lên về đêm (cửa sổ có đèn…): [độ phát sáng ban ngày, ban đêm].
 * Chế độ nào có chu kỳ ngày đêm thì cập nhật (RPG: DayNight); chế độ khác giữ giá trị ban ngày
 */
export const nightGlow = new Map<THREE.MeshStandardMaterial, readonly [day: number, night: number]>()
