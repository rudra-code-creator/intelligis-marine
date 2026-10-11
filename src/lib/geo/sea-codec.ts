import type { LngLat } from './region'

/** A routed sea track: smoothed by the reader, `clear` is the coastal clearance in km at each vertex. */
export interface SeaTrack {
  pts: LngLat[]
  clear: number[]
}

const SCALE = 1000

function encodeInt(n: number): string {
  let v = n < 0 ? ~(n << 1) : n << 1
  let s = ''
  while (v >= 0x20) {
    s += String.fromCharCode((0x20 | (v & 0x1f)) + 63)
    v >>= 5
  }
  return s + String.fromCharCode(v + 63)
}

/** Polyline-style delta encoding of [lon, lat, clearanceKm] triples. */
export function encodeTrack(track: SeaTrack): string {
  let px = 0, py = 0, pc = 0
  let out = ''
  track.pts.forEach(([x, y], i) => {
    const ix = Math.round(x * SCALE), iy = Math.round(y * SCALE), ic = Math.round(track.clear[i])
    out += encodeInt(ix - px) + encodeInt(iy - py) + encodeInt(ic - pc)
    px = ix
    py = iy
    pc = ic
  })
  return out
}

export function decodeTrack(s: string): SeaTrack {
  const vals: number[] = []
  let i = 0
  while (i < s.length) {
    let shift = 0, v = 0, b: number
    do {
      b = s.charCodeAt(i++) - 63
      v |= (b & 0x1f) << shift
      shift += 5
    } while (b >= 0x20)
    vals.push(v & 1 ? ~(v >> 1) : v >> 1)
  }
  const pts: LngLat[] = []
  const clear: number[] = []
  let x = 0, y = 0, c = 0
  for (let k = 0; k + 2 < vals.length; k += 3) {
    x += vals[k]
    y += vals[k + 1]
    c += vals[k + 2]
    pts.push([x / SCALE, y / SCALE])
    clear.push(c)
  }
  return { pts, clear }
}

/** Chaikin corner cutting; endpoints stay put and repeated vertices keep their corner sharp. */
export function chaikin(track: SeaTrack, iterations = 3): SeaTrack {
  let { pts, clear } = track
  for (let it = 0; it < iterations; it++) {
    if (pts.length < 3) break
    const np: LngLat[] = [pts[0]]
    const nc: number[] = [clear[0]]
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1]
      const ca = clear[i], cb = clear[i + 1]
      if (i > 0) {
        np.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25])
        nc.push(Math.min(ca, cb))
      }
      if (i < pts.length - 2) {
        np.push([ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75])
        nc.push(Math.min(ca, cb))
      }
    }
    np.push(pts[pts.length - 1])
    nc.push(clear[clear.length - 1])
    pts = np
    clear = nc
  }
  return { pts, clear }
}

/** Packed water mask over a lon/lat grid; bit set = navigable water. */
export interface WaterMask {
  west: number
  south: number
  res: number
  cols: number
  rows: number
  bits: string
}

export function maskReader(m: WaterMask): (p: LngLat) => boolean {
  const bin = typeof atob === 'function' ? atob(m.bits) : Buffer.from(m.bits, 'base64').toString('binary')
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return ([x, y]) => {
    const c = Math.floor((x - m.west) / m.res)
    const r = Math.floor((y - m.south) / m.res)
    if (c < 0 || r < 0 || c >= m.cols || r >= m.rows) return true
    const k = r * m.cols + c
    return (bytes[k >> 3] & (1 << (k & 7))) !== 0
  }
}
