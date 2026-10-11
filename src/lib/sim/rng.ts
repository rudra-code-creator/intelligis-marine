export type Rng = () => number

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function range(rng: Rng, min: number, max: number): number {
  return min + rng() * (max - min)
}

export function pick<T>(rng: Rng, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)]
}

export function gaussian(rng: Rng): number {
  const u = Math.max(rng(), 1e-9)
  const v = rng()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

/** Smooth deterministic value noise in roughly [-1, 1]. */
export function noise2(x: number, y: number): number {
  return (
    0.5 * Math.sin(x * 1.7 + Math.cos(y * 1.3)) +
    0.3 * Math.sin(y * 2.9 - x * 0.7 + 1.3) +
    0.2 * Math.cos((x + y) * 4.1 + 0.4)
  )
}
