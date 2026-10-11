import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { BBox, LngLat } from '../../src/lib/geo/region'

type Poly = number[][][]

export interface Grid {
  west: number
  south: number
  res: number
  cols: number
  rows: number
}

export const CACHE = join(import.meta.dirname, '..', '.cache')

export function makeGrid(bbox: BBox, res: number): Grid {
  return { west: bbox[0], south: bbox[1], res, cols: Math.round((bbox[2] - bbox[0]) / res), rows: Math.round((bbox[3] - bbox[1]) / res) }
}

export function cellOf(g: Grid, [x, y]: LngLat): number {
  const c = Math.floor((x - g.west) / g.res)
  const r = Math.floor((y - g.south) / g.res)
  if (c < 0 || r < 0 || c >= g.cols || r >= g.rows) return -1
  return r * g.cols + c
}

export function centerOf(g: Grid, idx: number): LngLat {
  const r = Math.floor(idx / g.cols)
  const c = idx - r * g.cols
  return [g.west + (c + 0.5) * g.res, g.south + (r + 0.5) * g.res]
}

export function naturalEarthPolygons(): Poly[] {
  const out: Poly[] = []
  for (const file of ['ne_10m_land.geojson', 'ne_10m_minor_islands.geojson']) {
    const fc = JSON.parse(readFileSync(join(CACHE, file), 'utf8')) as { features: { geometry: { type: string; coordinates: unknown } | null }[] }
    for (const f of fc.features) {
      const g = f.geometry
      if (!g) continue
      if (g.type === 'Polygon') out.push(g.coordinates as Poly)
      else if (g.type === 'MultiPolygon') out.push(...(g.coordinates as Poly[]))
    }
  }
  return out
}

/** Scanline fill (even-odd per polygon) at cell centres, plus every vertex cell so tiny islets survive. */
export function fillPolygons(g: Grid, polys: Poly[], target: Uint8Array) {
  const north = g.south + g.rows * g.res
  const east = g.west + g.cols * g.res
  for (const poly of polys) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    for (const ring of poly) {
      for (const [x, y] of ring) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
    if (maxX < g.west || minX > east || maxY < g.south || minY > north) continue
    const r0 = Math.max(0, Math.ceil((minY - g.south) / g.res - 0.5))
    const r1 = Math.min(g.rows - 1, Math.ceil((maxY - g.south) / g.res - 0.5) - 1)
    if (r1 >= r0) {
      const xs: number[][] = Array.from({ length: r1 - r0 + 1 }, () => [])
      for (const ring of poly) {
        for (let i = 0; i < ring.length - 1; i++) {
          const [ax, ay] = ring[i], [bx, by] = ring[i + 1]
          if (ay === by) continue
          const lo = Math.min(ay, by), hi = Math.max(ay, by)
          const ra = Math.max(r0, Math.ceil((lo - g.south) / g.res - 0.5))
          const rb = Math.min(r1, Math.ceil((hi - g.south) / g.res - 0.5) - 1)
          for (let r = ra; r <= rb; r++) {
            const yc = g.south + (r + 0.5) * g.res
            xs[r - r0].push(ax + ((yc - ay) * (bx - ax)) / (by - ay))
          }
        }
      }
      for (let k = 0; k < xs.length; k++) {
        const row = xs[k].sort((a, b) => a - b)
        const base = (r0 + k) * g.cols
        for (let i = 0; i + 1 < row.length; i += 2) {
          const c0 = Math.max(0, Math.ceil((row[i] - g.west) / g.res - 0.5))
          const c1 = Math.min(g.cols - 1, Math.ceil((row[i + 1] - g.west) / g.res - 0.5) - 1)
          for (let c = c0; c <= c1; c++) target[base + c] = 1
        }
      }
    }
    for (const ring of poly) {
      for (const p of ring) {
        const idx = cellOf(g, p as LngLat)
        if (idx >= 0) target[idx] = 1
      }
    }
  }
}

function dt1d(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array) {
  let k = 0
  v[0] = 0
  z[0] = -Infinity
  z[1] = Infinity
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k])
    while (s <= z[k]) {
      k--
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k])
    }
    k++
    v[k] = q
    z[k] = s
    z[k + 1] = Infinity
  }
  k = 0
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]
  }
}

/** Exact Euclidean distance (km) from every cell to the nearest set cell. */
export function distanceKm(g: Grid, src: Uint8Array): Float32Array {
  const INF = 1e12
  const { cols, rows } = g
  const grid = new Float64Array(cols * rows)
  for (let i = 0; i < grid.length; i++) grid[i] = src[i] ? 0 : INF
  const n = Math.max(cols, rows)
  const f = new Float64Array(n), d = new Float64Array(n), z = new Float64Array(n + 1)
  const v = new Int32Array(n)
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) f[r] = grid[r * cols + c]
    dt1d(f, rows, d, v, z)
    for (let r = 0; r < rows; r++) grid[r * cols + c] = d[r]
  }
  const out = new Float32Array(cols * rows)
  const kmPerCell = g.res * 111.2
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) f[c] = grid[r * cols + c]
    dt1d(f, cols, d, v, z)
    for (let c = 0; c < cols; c++) out[r * cols + c] = Math.sqrt(d[c]) * kmPerCell
  }
  return out
}

export interface Land {
  grid: Grid
  land: Uint8Array
  /** Distance to land (km). */
  clearLand: Float32Array
}

export function loadLand(bbox: BBox, res: number, extra: Poly[] = []): Land & { clearRoute: Float32Array } {
  const grid = makeGrid(bbox, res)
  const land = new Uint8Array(grid.cols * grid.rows)
  fillPolygons(grid, naturalEarthPolygons(), land)
  const clearLand = distanceKm(grid, land)
  let clearRoute = clearLand
  if (extra.length) {
    const blocked = land.slice()
    fillPolygons(grid, extra, blocked)
    clearRoute = distanceKm(grid, blocked)
  }
  return { grid, land, clearLand, clearRoute }
}

export function sampleAt(g: Grid, arr: Float32Array, p: LngLat): number {
  const idx = cellOf(g, p)
  return idx < 0 ? 999 : arr[idx]
}

export function segKm(a: LngLat, b: LngLat): number {
  const ky = 111.2
  const kx = 111.2 * Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180)
  return Math.hypot((b[0] - a[0]) * kx, (b[1] - a[1]) * ky)
}

/** Minimum value of `arr` sampled along a→b every `stepKm`. */
export function minAlong(g: Grid, arr: Float32Array, a: LngLat, b: LngLat, stepKm = 0.4): number {
  const n = Math.max(1, Math.ceil(segKm(a, b) / stepKm))
  let m = Infinity
  for (let i = 0; i <= n; i++) {
    const f = i / n
    const v = sampleAt(g, arr, [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f])
    if (v < m) m = v
  }
  return m
}
