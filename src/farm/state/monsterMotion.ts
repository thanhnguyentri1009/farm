/*
 * Vị trí + trạng thái runtime của quái, không giữ trong React state để tránh re-render mỗi frame.
 * Store chỉ giữ HP, kind, state (idle/chase/attack/dying). Position, facing, velocity ở đây.
 */

export type MonsterMotion = {
  x: number
  z: number
  facing: number
  vx: number
  vz: number
  /** Thời điểm (ms, performance.now()) cho lần đánh tiếp theo */
  nextAttackAt: number
  /** Thời điểm quái bị trúng đòn gần nhất — để hiệu ứng flash đỏ */
  lastHitAt: number
}

export const motions = new Map<number, MonsterMotion>()

export function addMotion(id: number, x: number, z: number) {
  motions.set(id, { x, z, facing: 0, vx: 0, vz: 0, nextAttackAt: 0, lastHitAt: 0 })
}

export function removeMotion(id: number) {
  motions.delete(id)
}

export function clearMotions() {
  motions.clear()
}

// ─── Ore node positions (chỉ x, z — cục đá không di chuyển) ───────────────

export const nodePositions = new Map<number, { x: number; z: number }>()

export function addNodePos(id: number, x: number, z: number) {
  nodePositions.set(id, { x, z })
}
export function removeNodePos(id: number) {
  nodePositions.delete(id)
}
export function clearNodePositions() {
  nodePositions.clear()
}
