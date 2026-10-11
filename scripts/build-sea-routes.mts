/**
 * Builds src/data/sea-routes.json: coastline-aware tracks between every port pilot station and
 * traffic gateway, harbour approaches where the hand-drawn fairway clips land, and a coarse water
 * mask. Coastline: Natural Earth 10 m ne_10m_land.geojson and ne_10m_minor_islands.geojson
 * (github.com/nvkelso/natural-earth-vector/tree/master/geojson) saved into scripts/.cache.
 * Run: npx tsx scripts/build-sea-routes.mts
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { GATEWAYS, HAZARDS, REGION, REGIONAL_PORTS, TRAFFIC_CORRIDORS } from '../src/lib/geo/regional'
import type { RegionalPort } from '../src/lib/geo/regional'
import type { LngLat } from '../src/lib/geo/region'
import { chaikin, encodeTrack } from '../src/lib/geo/sea-codec'
import type { SeaTrack, WaterMask } from '../src/lib/geo/sea-codec'
import { CACHE, cellOf, centerOf, distanceKm, loadLand, makeGrid, minAlong, sampleAt, segKm } from './lib/land.mjs'
import type { Grid } from './lib/land.mjs'

const FINE = 0.01
const COARSE_FACTOR = 4
const MASK_RES = 0.05
const OFFSHORE_KM = 28
const PASSABLE = 0.9

class Heap {
  idx: number[] = []
  key: number[] = []
  push(i: number, k: number) {
    const { idx, key } = this
    let n = idx.length
    idx.push(i)
    key.push(k)
    while (n > 0) {
      const p = (n - 1) >> 1
      if (key[p] <= key[n]) break
      ;[idx[p], idx[n]] = [idx[n], idx[p]]
      ;[key[p], key[n]] = [key[n], key[p]]
      n = p
    }
  }
  pop(): [number, number] {
    const { idx, key } = this
    const top: [number, number] = [idx[0], key[0]]
    const li = idx.pop()!, lk = key.pop()!
    if (idx.length) {
      idx[0] = li
      key[0] = lk
      let n = 0
      for (;;) {
        const l = 2 * n + 1, r = l + 1
        let m = n
        if (l < idx.length && key[l] < key[m]) m = l
        if (r < idx.length && key[r] < key[m]) m = r
        if (m === n) break
        ;[idx[m], idx[n]] = [idx[n], idx[m]]
        ;[key[m], key[n]] = [key[n], key[m]]
        n = m
      }
    }
    return top
  }
  get size() {
    return this.idx.length
  }
}

const N8: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]

/** Dijkstra over a grid window with a per-cell cost density (Infinity = blocked). */
function dijkstra(g: Grid, density: Float32Array, src: number, win?: [number, number, number, number]): { prev: Int32Array; dist: Float64Array } {
  const [c0, r0, c1, r1] = win ?? [0, 0, g.cols - 1, g.rows - 1]
  const n = g.cols * g.rows
  const dist = new Float64Array(n).fill(Infinity)
  const prev = new Int32Array(n).fill(-1)
  const h = new Heap()
  const kmY = g.res * 111.2
  dist[src] = 0
  h.push(src, 0)
  while (h.size) {
    const [cur, d] = h.pop()
    if (d > dist[cur]) continue
    const r = Math.floor(cur / g.cols), c = cur - r * g.cols
    const kmX = kmY * Math.cos(((g.south + (r + 0.5) * g.res) * Math.PI) / 180)
    for (const [dc, dr] of N8) {
      const nr = r + dr, nc = c + dc
      if (nr < r0 || nc < c0 || nr > r1 || nc > c1) continue
      const nb = nr * g.cols + nc
      if (!Number.isFinite(density[nb])) continue
      if (dc && dr && (!Number.isFinite(density[r * g.cols + nc]) || !Number.isFinite(density[nr * g.cols + c]))) continue
      const nd = d + Math.hypot(dc * kmX, dr * kmY) * (density[cur] + density[nb]) * 0.5
      if (nd < dist[nb]) {
        dist[nb] = nd
        prev[nb] = cur
        h.push(nb, nd)
      }
    }
  }
  return { prev, dist }
}

const t0 = Date.now()
const { grid: fine, land, clearLand, clearRoute } = loadLand(REGION.bbox, FINE, HAZARDS.map((h) => [h.ring]))
console.log(`raster ${fine.cols}x${fine.rows} in ${Date.now() - t0} ms`)

const coarse = makeGrid(REGION.bbox, FINE * COARSE_FACTOR)
const nCoarse = coarse.cols * coarse.rows
const cClear = new Float32Array(nCoarse)
for (let r = 0; r < coarse.rows; r++) {
  for (let c = 0; c < coarse.cols; c++) {
    let m = Infinity
    for (let dr = 1; dr <= 2; dr++) for (let dc = 1; dc <= 2; dc++) m = Math.min(m, clearRoute[(r * COARSE_FACTOR + dr) * fine.cols + c * COARSE_FACTOR + dc])
    cClear[r * coarse.cols + c] = m
  }
}

const lanes = new Uint8Array(nCoarse)
for (const { path } of TRAFFIC_CORRIDORS) {
  for (let k = 0; k < path.length - 1; k++) {
    const a = path[k], b = path[k + 1]
    const n = Math.ceil(segKm(a, b))
    for (let s = 0; s <= n; s++) {
      const idx = cellOf(coarse, [a[0] + ((b[0] - a[0]) * s) / n, a[1] + ((b[1] - a[1]) * s) / n])
      if (idx >= 0) lanes[idx] = 1
    }
  }
}
const laneKm = distanceKm(coarse, lanes)
const penalty = (c: number) => (c >= OFFSHORE_KM ? 0 : 2.2 * ((OFFSHORE_KM - c) / OFFSHORE_KM) ** 2)
const laneFactor = (d: number) => (d <= 6 ? 0.66 : d >= 32 ? 1 : 0.66 + (0.34 * (d - 6)) / 26)
const density = new Float32Array(nCoarse)
for (let k = 0; k < nCoarse; k++) density[k] = cClear[k] < PASSABLE ? Infinity : (1 + penalty(cClear[k])) * laneFactor(laneKm[k])

const densityAt = (p: LngLat) => {
  const idx = cellOf(coarse, p)
  return idx < 0 ? Infinity : density[idx]
}

/** Cost of sailing straight from a to b through the density field. */
function segCost(a: LngLat, b: LngLat): number {
  const len = segKm(a, b)
  const n = Math.max(1, Math.ceil(len / 1.5))
  let sum = 0
  for (let s = 0; s < n; s++) {
    const f = (s + 0.5) / n
    const d = densityAt([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f])
    if (!Number.isFinite(d)) return Infinity
    sum += d
  }
  return (sum / n) * len
}

interface EndpointDef {
  id: string
  sea: LngLat
}
const endpoints: EndpointDef[] = [
  ...REGIONAL_PORTS.map((p) => ({ id: p.id, sea: p.approach[0] })),
  ...GATEWAYS.map((g) => ({ id: g.id, sea: g.pos })),
]

const problems: string[] = []

function snap(e: EndpointDef): number {
  const here = cellOf(coarse, e.sea)
  const [c0, r0] = [here % coarse.cols, Math.floor(here / coarse.cols)]
  let best = -1, bestD = Infinity
  for (let rad = 0; rad <= 6 && best < 0; rad++) {
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue
        const r = r0 + dr, c = c0 + dc
        if (r < 0 || c < 0 || r >= coarse.rows || c >= coarse.cols) continue
        const idx = r * coarse.cols + c
        if (cClear[idx] < 2) continue
        const p = centerOf(coarse, idx)
        if (minAlong(fine, clearLand, e.sea, p) <= 0) continue
        const d = segKm(e.sea, p)
        if (d < bestD) {
          bestD = d
          best = idx
        }
      }
    }
  }
  if (best < 0) problems.push(`${e.id}: no navigable cell near pilot station ${e.sea}`)
  return best
}

const startCell = endpoints.map(snap)
for (const e of endpoints) {
  const c = sampleAt(fine, clearLand, e.sea)
  if (c < 0.5) problems.push(`${e.id}: pilot station ${e.sea} is on land (clearance ${c.toFixed(2)} km)`)
}

function need(minClear: number): number {
  return Math.max(0.5, Math.min(9, minClear * 0.75))
}

/** Any-angle simplification: a shortcut is taken only if it is no costlier and keeps its coastal clearance. */
function simplify(pts: LngLat[], clear: number[]): LngLat[] {
  const prefix = [0]
  for (let k = 1; k < pts.length; k++) prefix.push(prefix[k - 1] + segKm(pts[k - 1], pts[k]) * (densityAt(pts[k - 1]) + densityAt(pts[k])) * 0.5)
  const ok = (a: number, b: number) => {
    if (b === a + 1) return true
    if (segCost(pts[a], pts[b]) > (prefix[b] - prefix[a]) * 1.01 + 0.3) return false
    let m = Infinity
    for (let k = a; k <= b; k++) m = Math.min(m, clear[k])
    return minAlong(fine, clearRoute, pts[a], pts[b]) >= need(m)
  }
  const out: LngLat[] = [pts[0]]
  let i = 0
  while (i < pts.length - 1) {
    let good = i + 1
    let step = 1
    while (good + step < pts.length && ok(i, good + step)) {
      good += step
      step *= 2
    }
    let lo = good, hi = Math.min(pts.length - 1, good + step)
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (ok(i, mid)) lo = mid
      else hi = mid
    }
    if (hi !== lo && ok(i, hi)) lo = hi
    out.push(pts[lo])
    i = lo
  }
  return out
}

function trackClear(pts: LngLat[]): number[] {
  const seg = pts.slice(1).map((p, k) => minAlong(fine, clearRoute, pts[k], p))
  return pts.map((_, k) => Math.max(0, Math.min(60, Math.min(seg[k - 1] ?? Infinity, seg[k] ?? Infinity))))
}

/** Duplicate corners whose smoothed curve would cut too close to land or reef. */
function smoothSafely(raw: LngLat[]): SeaTrack {
  let pts = raw
  for (let attempt = 0; attempt < 40; attempt++) {
    const clear = trackClear(pts)
    const sm = chaikin({ pts, clear })
    let bad = -1
    for (let k = 0; k < sm.pts.length - 1 && bad < 0; k++) {
      const a = sm.pts[k], b = sm.pts[k + 1]
      const nearEnd = segKm(a, raw[0]) < 3 || segKm(b, raw[raw.length - 1]) < 3
      if (minAlong(fine, clearRoute, a, b) < (nearEnd ? 0.3 : 1.0)) bad = k
    }
    if (bad < 0) return { pts, clear }
    const mid: LngLat = sm.pts[bad]
    let best = 1, bestD = Infinity
    for (let k = 1; k < pts.length - 1; k++) {
      const d = segKm(pts[k], mid)
      if (d < bestD) {
        bestD = d
        best = k
      }
    }
    pts = [...pts.slice(0, best + 1), pts[best], ...pts.slice(best + 1)]
  }
  return { pts, clear: trackClear(pts) }
}

const routes: Record<string, string> = {}
const allTracks: SeaTrack[] = []
let vertices = 0
const t1 = Date.now()
for (let i = 0; i < endpoints.length; i++) {
  if (startCell[i] < 0) continue
  const { prev } = dijkstra(coarse, density, startCell[i])
  for (let j = i + 1; j < endpoints.length; j++) {
    if (startCell[j] < 0) continue
    const cells: number[] = []
    for (let cur = startCell[j]; cur !== -1; cur = prev[cur]) cells.push(cur)
    if (cells[cells.length - 1] !== startCell[i]) {
      problems.push(`unreachable: ${endpoints[i].id} → ${endpoints[j].id}`)
      continue
    }
    cells.reverse()
    const pts: LngLat[] = [endpoints[i].sea, ...cells.map((c) => centerOf(coarse, c)), endpoints[j].sea]
    const clear = [sampleAt(fine, clearRoute, endpoints[i].sea), ...cells.map((c) => cClear[c]), sampleAt(fine, clearRoute, endpoints[j].sea)]
    const track = smoothSafely(simplify(pts, clear))
    track.pts = track.pts.map(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000])
    routes[`${i}.${j}`] = encodeTrack(track)
    allTracks.push(track)
    vertices += track.pts.length
  }
  process.stdout.write(`\r${i + 1}/${endpoints.length} sources`)
}
console.log(`\nroutes ${Object.keys(routes).length}, vertices ${vertices}, ${((Date.now() - t1) / 1000).toFixed(1)} s`)

function landAlongKm(pts: LngLat[], skipEndKm: number): number {
  let onLand = 0
  const end = pts[pts.length - 1]
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1]
    const n = Math.max(1, Math.ceil(segKm(a, b) / 0.2))
    for (let s = 0; s <= n; s++) {
      const q: LngLat = [a[0] + ((b[0] - a[0]) * s) / n, a[1] + ((b[1] - a[1]) * s) / n]
      if (segKm(q, end) < skipEndKm) continue
      if (sampleAt(fine, clearLand, q) <= 0) onLand++
    }
  }
  return onLand * 0.2
}

const fineDensity = new Float32Array(fine.cols * fine.rows)
for (let k = 0; k < fineDensity.length; k++) fineDensity[k] = land[k] ? Infinity : 1 + 1.5 * Math.max(0, (2.5 - clearLand[k]) / 2.5)

/** Route a harbour approach through water on the fine raster when the hand-drawn fairway clips land. */
function autoApproach(p: RegionalPort): LngLat[] | null {
  const pilot = p.approach[0]
  const xs = [...p.approach.map((q) => q[0]), p.pos[0]], ys = [...p.approach.map((q) => q[1]), p.pos[1]]
  const pad = 0.2
  const win: [number, number, number, number] = [
    Math.max(0, Math.floor((Math.min(...xs) - pad - fine.west) / FINE)),
    Math.max(0, Math.floor((Math.min(...ys) - pad - fine.south) / FINE)),
    Math.min(fine.cols - 1, Math.ceil((Math.max(...xs) + pad - fine.west) / FINE)),
    Math.min(fine.rows - 1, Math.ceil((Math.max(...ys) + pad - fine.south) / FINE)),
  ]
  const src = cellOf(fine, pilot)
  if (land[src]) return null
  const { prev, dist } = dijkstra(fine, fineDensity, src, win)
  let goal = -1, goalD = Infinity
  for (let r = win[1]; r <= win[3]; r++) {
    for (let c = win[0]; c <= win[2]; c++) {
      const k = r * fine.cols + c
      if (!Number.isFinite(dist[k])) continue
      const d = segKm(centerOf(fine, k), p.pos)
      if (d < goalD) {
        goalD = d
        goal = k
      }
    }
  }
  if (goal < 0 || goalD > 6) return null
  const cells: number[] = []
  for (let cur = goal; cur !== -1; cur = prev[cur]) cells.push(cur)
  cells.reverse()
  const pts: LngLat[] = [pilot, ...cells.slice(1).map((c) => centerOf(fine, c))]
  const clear = [clearLand[src], ...cells.slice(1).map((c) => clearLand[c])]
  const out: LngLat[] = [pts[0]]
  let i = 0
  while (i < pts.length - 1) {
    let j = pts.length - 1
    for (; j > i + 1; j--) {
      let m = Infinity
      for (let k = i; k <= j; k++) m = Math.min(m, clear[k])
      if (minAlong(fine, clearLand, pts[i], pts[j], 0.2) >= Math.min(1.2, Math.max(0.5, m * 0.7))) break
    }
    out.push(pts[j])
    i = j
  }
  return out.map(([x, y]) => [Math.round(x * 10000) / 10000, Math.round(y * 10000) / 10000])
}

const approaches: Record<string, LngLat[]> = {}
for (const p of REGIONAL_PORTS) {
  const bad = landAlongKm(p.approach, 1.2)
  if (bad < 0.5) continue
  const auto = autoApproach(p)
  if (!auto) {
    problems.push(`${p.id}: approach crosses ${bad.toFixed(1)} km of land and could not be re-routed`)
    continue
  }
  approaches[p.id] = auto
  console.log(`${p.id}: hand fairway crossed ${bad.toFixed(1)} km of land → routed approach (${auto.length} pts, berth ${segKm(auto[auto.length - 1], p.pos).toFixed(1)} km from marker)`)
}

for (const c of TRAFFIC_CORRIDORS) {
  const sm = chaikin({ pts: c.path, clear: c.path.map(() => 0) })
  for (let k = 0; k < sm.pts.length - 1; k++) {
    const m = minAlong(fine, clearLand, sm.pts[k], sm.pts[k + 1])
    if (m < 1) problems.push(`${c.id}: lane touches land near ${sm.pts[k].map((v) => v.toFixed(2))}`)
  }
}

const mg = makeGrid(REGION.bbox, MASK_RES)
const bytes = new Uint8Array(Math.ceil((mg.cols * mg.rows) / 8))
for (let k = 0; k < mg.cols * mg.rows; k++) {
  if (sampleAt(fine, clearLand, centerOf(mg, k)) >= 3) bytes[k >> 3] |= 1 << (k & 7)
}
const mask: WaterMask = { ...mg, bits: Buffer.from(bytes).toString('base64') }

const out = { ids: endpoints.map((e) => e.id), routes, approaches, mask }
const file = join(import.meta.dirname, '..', 'src', 'data', 'sea-routes.json')
writeFileSync(file, JSON.stringify(out))
console.log(`wrote ${file} (${(JSON.stringify(out).length / 1024).toFixed(0)} KB)`)

const pv = makeGrid(REGION.bbox, 0.02)
const img = Buffer.alloc(pv.cols * pv.rows * 3)
for (let r = 0; r < pv.rows; r++) {
  for (let c = 0; c < pv.cols; c++) {
    const p = centerOf(pv, r * pv.cols + c)
    const o = ((pv.rows - 1 - r) * pv.cols + c) * 3
    const l = land[cellOf(fine, p)]
    const hz = !l && sampleAt(fine, clearRoute, p) === 0
    img[o] = l ? 70 : hz ? 90 : 12
    img[o + 1] = l ? 70 : hz ? 40 : 22
    img[o + 2] = l ? 70 : hz ? 40 : 40
  }
}
for (const t of allTracks) {
  const sm = chaikin(t)
  for (let k = 0; k < sm.pts.length - 1; k++) {
    const a = sm.pts[k], b = sm.pts[k + 1]
    const n = Math.max(1, Math.ceil(segKm(a, b)))
    for (let s = 0; s <= n; s++) {
      const idx = cellOf(pv, [a[0] + ((b[0] - a[0]) * s) / n, a[1] + ((b[1] - a[1]) * s) / n])
      if (idx < 0) continue
      const r = Math.floor(idx / pv.cols), c = idx - r * pv.cols
      const o = ((pv.rows - 1 - r) * pv.cols + c) * 3
      img[o] = Math.min(255, img[o] + 18)
      img[o + 1] = Math.min(255, img[o + 1] + 45)
      img[o + 2] = Math.min(255, img[o + 2] + 60)
    }
  }
}
await sharp(img, { raw: { width: pv.cols, height: pv.rows, channels: 3 } }).png().toFile(join(CACHE, 'routes.png'))

if (problems.length) {
  console.log(`\n${problems.length} problem(s):`)
  for (const p of problems) console.log('  - ' + p)
} else console.log('no problems')
