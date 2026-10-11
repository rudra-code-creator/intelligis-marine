import type { BBox, LngLat } from '@/lib/geo/region'

export const TERRARIUM_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'

export interface DemGrid {
  zoom: number
  /** Global pixel coordinate (at this zoom) of grid column 0 / row 0. */
  px0: number
  py0: number
  width: number
  height: number
  data: Float32Array
  /** Corner coordinates of the grid image: top-left, top-right, bottom-right, bottom-left. */
  corners: [LngLat, LngLat, LngLat, LngLat]
  tiles: number
  /** Vertical datum of `data`. Starts as EGM96 and is rewritten by harmonize_datum. */
  vdatum: 'EGM96' | 'NHD85'
}

function lonToPx(lon: number, z: number) {
  return ((lon + 180) / 360) * 256 * 2 ** z
}
function latToPx(lat: number, z: number) {
  const s = Math.sin((lat * Math.PI) / 180)
  return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256 * 2 ** z
}
function pxToLon(px: number, z: number) {
  return (px / (256 * 2 ** z)) * 360 - 180
}
function pxToLat(py: number, z: number) {
  const n = Math.PI - (2 * Math.PI * py) / (256 * 2 ** z)
  return (180 / Math.PI) * Math.atan(Math.sinh(n))
}

const tileCache = new Map<string, Promise<Float32Array>>()

async function fetchTile(z: number, x: number, y: number): Promise<Float32Array> {
  const key = `${z}/${x}/${y}`
  let p = tileCache.get(key)
  if (!p) {
    p = (async () => {
      const res = await fetch(TERRARIUM_URL.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y)))
      if (!res.ok) throw new Error(`Terrain tile ${key} failed (${res.status})`)
      const bmp = await createImageBitmap(await res.blob())
      const canvas = document.createElement('canvas')
      canvas.width = 256
      canvas.height = 256
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!
      ctx.drawImage(bmp, 0, 0)
      const px = ctx.getImageData(0, 0, 256, 256).data
      const out = new Float32Array(256 * 256)
      for (let i = 0; i < out.length; i++) out[i] = px[i * 4] * 256 + px[i * 4 + 1] + px[i * 4 + 2] / 256 - 32768
      return out
    })()
    tileCache.set(key, p)
    p.catch(() => tileCache.delete(key))
  }
  return p
}

export async function loadDem(bbox: BBox, zoom: number, onProgress?: (done: number, total: number) => void): Promise<DemGrid> {
  const [w, s, e, n] = bbox
  const tx0 = Math.floor(lonToPx(w, zoom) / 256)
  const tx1 = Math.floor(lonToPx(e, zoom) / 256)
  const ty0 = Math.floor(latToPx(n, zoom) / 256)
  const ty1 = Math.floor(latToPx(s, zoom) / 256)
  const cols = tx1 - tx0 + 1
  const rows = ty1 - ty0 + 1
  const width = cols * 256
  const height = rows * 256
  const data = new Float32Array(width * height)
  const total = cols * rows
  let done = 0
  const jobs: Promise<void>[] = []
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      jobs.push(
        fetchTile(zoom, tx, ty).then((tile) => {
          const ox = (tx - tx0) * 256
          const oy = (ty - ty0) * 256
          for (let r = 0; r < 256; r++) data.set(tile.subarray(r * 256, r * 256 + 256), (oy + r) * width + ox)
          onProgress?.(++done, total)
        }),
      )
    }
  }
  await Promise.all(jobs)
  const px0 = tx0 * 256
  const py0 = ty0 * 256
  const L = pxToLon(px0, zoom), R = pxToLon(px0 + width, zoom)
  const T = pxToLat(py0, zoom), B = pxToLat(py0 + height, zoom)
  return { zoom, px0, py0, width, height, data, tiles: total, vdatum: 'EGM96', corners: [[L, T], [R, T], [R, B], [L, B]] }
}

export function demIndex(dem: DemGrid, p: LngLat): { col: number; row: number } {
  return { col: lonToPx(p[0], dem.zoom) - dem.px0, row: latToPx(p[1], dem.zoom) - dem.py0 }
}

/** Bilinear elevation sample. Returns NaN outside the grid. */
export function sampleDem(dem: DemGrid, p: LngLat): number {
  const { col, row } = demIndex(dem, p)
  const c0 = Math.floor(col - 0.5), r0 = Math.floor(row - 0.5)
  if (c0 < 0 || r0 < 0 || c0 + 1 >= dem.width || r0 + 1 >= dem.height) return NaN
  const fx = col - 0.5 - c0, fy = row - 0.5 - r0
  const d = dem.data, W = dem.width
  const a = d[r0 * W + c0], b = d[r0 * W + c0 + 1], c = d[(r0 + 1) * W + c0], e = d[(r0 + 1) * W + c0 + 1]
  return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + e * fx * fy
}

export function cellAreaKm2(dem: DemGrid, row: number): number {
  const lat = pxToLat(dem.py0 + row + 0.5, dem.zoom)
  const m = (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (256 * 2 ** dem.zoom)
  return (m * m) / 1e6
}

export function pixelSizeM(dem: DemGrid): number {
  const lat = pxToLat(dem.py0 + dem.height / 2, dem.zoom)
  return (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (256 * 2 ** dem.zoom)
}

/**
 * Connected "bathtub" inundation: a land cell floods only if it lies below the water level
 * AND is hydraulically connected to open sea. Returns flood depth per cell (0 = dry / sea).
 */
export function inundate(dem: DemGrid, waterLevel: number, seaThreshold = -0.5): Float32Array {
  const { width: W, height: Hh, data } = dem
  const depth = new Float32Array(W * Hh)
  const visited = new Uint8Array(W * Hh)
  const queue = new Int32Array(W * Hh)
  let head = 0, tail = 0
  for (let i = 0; i < data.length; i++) {
    if (data[i] <= seaThreshold) {
      visited[i] = 1
      queue[tail++] = i
    }
  }
  while (head < tail) {
    const i = queue[head++]
    const x = i % W
    const nbrs = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]
    for (const j of nbrs) {
      if (j < 0 || j >= data.length || visited[j]) continue
      visited[j] = 1
      const z = data[j]
      if (z < waterLevel) {
        depth[j] = waterLevel - Math.max(z, 0)
        queue[tail++] = j
      }
    }
  }
  return depth
}

/** Render flood depths to a data URL aligned with the DEM grid corners. */
export function floodToImage(dem: DemGrid, depth: Float32Array): string {
  const canvas = document.createElement('canvas')
  canvas.width = dem.width
  canvas.height = dem.height
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(dem.width, dem.height)
  for (let i = 0; i < depth.length; i++) {
    const d = depth[i]
    if (d <= 0) continue
    const t = Math.min(1, d / 2.5)
    img.data[i * 4] = Math.round(34 + (79 - 34) * t)
    img.data[i * 4 + 1] = Math.round(211 - 140 * t)
    img.data[i * 4 + 2] = Math.round(238 - 10 * t)
    img.data[i * 4 + 3] = Math.round(150 + 80 * t)
  }
  ctx.putImageData(img, 0, 0)
  return canvas.toDataURL('image/png')
}
