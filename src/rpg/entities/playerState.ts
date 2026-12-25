/*
 * Vị trí người chơi dùng chung giữa các hệ thống (biến module, không phải React state: đọc / ghi mỗi khung hình).
 */

export const player = { x: 0, y: 0, z: 0, facing: 0 }

/** Phần bước mô phỏng cố định đã trôi qua (0..1): hình vẽ nội suy giữa vị trí trước và sau bước để mượt ở mọi fps */
export const sim = { alpha: 0 }

/** Yêu cầu dịch chuyển (leo thang, vào / ra khu vực); RpgPlayer xử lý ở khung hình kế tiếp rồi xoá */
export const teleport: { next: { x: number; y: number; z: number; facing?: number } | null } = { next: null }
