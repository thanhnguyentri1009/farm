/*
 * Vị trí người chơi dùng chung giữa các hệ thống (biến module, không phải React state: đọc / ghi mỗi khung hình).
 */

export const player = { x: 0, y: 0, z: 0, facing: 0 }

/** Yêu cầu dịch chuyển (leo thang, vào / ra khu vực); RpgPlayer xử lý ở khung hình kế tiếp rồi xoá */
export const teleport: { next: { x: number; y: number; z: number; facing?: number } | null } = { next: null }
