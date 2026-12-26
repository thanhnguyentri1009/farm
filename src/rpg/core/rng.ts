/** Bộ sinh số ngẫu nhiên có seed (mulberry32): cùng seed → cùng chuỗi, để thế giới / hàng hoá / hầm ngục tái lập được */
export type Rng = () => number

export function rng(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Gộp nhiều số thành một seed (vd. ngày + thành phố + mục đích) */
export function seedOf(...parts: (number | string)[]) {
  let h = 2166136261
  for (const p of parts) {
    const s = String(p)
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
    h = Math.imul(h ^ 0x9e37, 16777619)
  }
  return h >>> 0
}

export const pick = <T>(r: Rng, list: readonly T[]): T => list[Math.floor(r() * list.length)]
export const between = (r: Rng, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1))

/** Chọn theo trọng số: weights[i] là xác suất tương đối của phần tử i */
export function weighted<T>(r: Rng, items: readonly T[], weights: readonly number[]): T {
  const total = weights.reduce((a, b) => a + b, 0)
  let x = r() * total
  for (let i = 0; i < items.length; i++) {
    x -= weights[i]
    if (x < 0) return items[i]
  }
  return items[items.length - 1]
}

/** Xáo trộn (bản sao) */
export function shuffle<T>(r: Rng, list: readonly T[]): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
