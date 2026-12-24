/** Độ cao đặt công trình: chỗ cao nhất dưới nền (5 điểm), phần móng phía thấp sẽ lún xuống đất */
export function baseHeight(x: number, z: number, rotY: number, w: number, d: number, getHeight: (x: number, z: number) => number) {
  const c = Math.cos(rotY)
  const s = Math.sin(rotY)
  let h = -Infinity
  for (const [a, b] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
    [0, 0],
  ]) {
    const lx = (a * w) / 2
    const lz = (b * d) / 2
    h = Math.max(h, getHeight(x + lx * c + lz * s, z - lx * s + lz * c))
  }
  return h
}
