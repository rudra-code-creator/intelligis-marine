export type LngLat = [number, number]
export type Ring = LngLat[]
export type BBox = [number, number, number, number]

export interface NamedZone {
  id: string
  name: string
  nameZh: string
  kind: 'mpa' | 'anchorage' | 'channel' | 'lease' | 'monitoring'
  designation?: string
  ring: Ring
}

export interface Berth {
  id: string
  port: PortId
  name: string
  ring: Ring
  quay: [LngLat, LngLat]
}

export type PortId = 'yantian' | 'shekou'

export interface Port {
  id: PortId
  name: string
  nameZh: string
  center: LngLat
  anchorage: string
  approach: LngLat[]
}

export interface Sensor {
  id: string
  name: string
  nameZh: string
  kind: 'tide-gauge' | 'wave-buoy' | 'ctd' | 'met-buoy'
  position: LngLat
  depth: number
  datum: 'CD' | 'MSL'
  phase: number
  amp: number
}

export const TWIN = {
  id: 'shenzhen',
  name: 'Shenzhen Marine Twin',
  nameZh: '深圳海洋数字孪生',
  center: [114.12, 22.47] as LngLat,
  zoom: 9.6,
  bbox: [113.6, 22.1, 115.05, 22.82] as BBox,
  coastlineKm: 260.7,
  seaAreaKm2: 2030,
}

export const SURGE_BBOX: BBox = [113.76, 22.42, 114.62, 22.74]
export const SITING_BBOX: BBox = [114.56, 22.16, 115.02, 22.48]

function rect(w: number, s: number, e: number, n: number): Ring {
  return [[w, s], [e, s], [e, n], [w, n], [w, s]]
}

export function circle(center: LngLat, radiusKm: number, steps = 40, squash = 1): Ring {
  const [lon, lat] = center
  const dLat = radiusKm / 110.574
  const dLon = radiusKm / (111.32 * Math.cos((lat * Math.PI) / 180))
  const ring: Ring = []
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2
    const wobble = 1 + 0.08 * Math.sin(a * 3 + lon) + 0.05 * Math.cos(a * 5 + lat)
    ring.push([lon + Math.cos(a) * dLon * wobble, lat + Math.sin(a) * dLat * wobble * squash])
  }
  return ring
}

export const ZONES: NamedZone[] = [
  {
    id: 'mpa-dolphin',
    name: 'Pearl River Estuary White Dolphin Reserve',
    nameZh: '珠江口中华白海豚国家级自然保护区',
    kind: 'mpa',
    designation: 'National nature reserve · core zone',
    ring: [[113.66, 22.2], [113.76, 22.19], [113.785, 22.27], [113.775, 22.36], [113.73, 22.39], [113.67, 22.35], [113.65, 22.27], [113.66, 22.2]],
  },
  {
    id: 'mpa-neilingding',
    name: 'Neilingding Island Marine Buffer',
    nameZh: '内伶仃岛海洋缓冲区',
    kind: 'mpa',
    designation: 'Neilingding–Futian NNR · marine buffer',
    ring: circle([113.795, 22.417], 3.2),
  },
  {
    id: 'mpa-dapeng-coral',
    name: 'Dapeng Bay Coral Reef Reserve',
    nameZh: '大鹏湾珊瑚礁保护区',
    kind: 'mpa',
    designation: 'Municipal marine reserve · coral & seagrass',
    ring: [[114.425, 22.49], [114.468, 22.485], [114.476, 22.52], [114.468, 22.552], [114.435, 22.548], [114.42, 22.52], [114.425, 22.49]],
  },
  {
    id: 'mpa-daya',
    name: 'Daya Bay Aquatic Germplasm Reserve',
    nameZh: '大亚湾水产资源保护区',
    kind: 'mpa',
    designation: 'Provincial aquatic reserve · spawning grounds',
    ring: [[114.585, 22.53], [114.66, 22.52], [114.7, 22.57], [114.68, 22.63], [114.61, 22.64], [114.585, 22.59], [114.585, 22.53]],
  },
  {
    id: 'anch-mirs',
    name: 'Mirs Bay Anchorage',
    nameZh: '大鹏湾锚地',
    kind: 'anchorage',
    ring: circle([114.39, 22.51], 2.2, 32, 0.8),
  },
  {
    id: 'anch-west',
    name: 'Western Approaches Anchorage',
    nameZh: '西部航道锚地',
    kind: 'anchorage',
    ring: circle([113.835, 22.36], 2.4, 32, 0.8),
  },
  {
    id: 'lease-ranch-1',
    name: 'Dapeng Marine Ranching Demo Zone',
    nameZh: '大鹏海洋牧场示范区',
    kind: 'lease',
    ring: rect(114.535, 22.455, 114.575, 22.485),
  },
]

export const PORTS: Port[] = [
  {
    id: 'yantian',
    name: 'Yantian International Container Terminals',
    nameZh: '盐田国际集装箱码头',
    center: [114.278, 22.572],
    anchorage: 'anch-mirs',
    approach: [[114.42, 22.16], [114.43, 22.3], [114.435, 22.42], [114.41, 22.48], [114.35, 22.53], [114.3, 22.552]],
  },
  {
    id: 'shekou',
    name: 'Shekou · Chiwan Container Terminals',
    nameZh: '蛇口·赤湾集装箱码头',
    center: [113.885, 22.47],
    anchorage: 'anch-west',
    approach: [[113.8, 22.16], [113.825, 22.28], [113.835, 22.36], [113.855, 22.42], [113.872, 22.455]],
  },
]

function berthsAlong(port: PortId, prefix: string, from: LngLat, to: LngLat, count: number, offset: LngLat): Berth[] {
  const out: Berth[] = []
  for (let i = 0; i < count; i++) {
    const t0 = i / count + 0.008
    const t1 = (i + 1) / count - 0.008
    const a: LngLat = [from[0] + (to[0] - from[0]) * t0, from[1] + (to[1] - from[1]) * t0]
    const b: LngLat = [from[0] + (to[0] - from[0]) * t1, from[1] + (to[1] - from[1]) * t1]
    out.push({
      id: `${port}-b${i + 1}`,
      port,
      name: `${prefix} ${i + 1}`,
      quay: [a, b],
      ring: [a, b, [b[0] + offset[0], b[1] + offset[1]], [a[0] + offset[0], a[1] + offset[1]], a],
    })
  }
  return out
}

export const BERTHS: Berth[] = [
  ...berthsAlong('yantian', 'Yantian Berth', [114.252, 22.5765], [114.304, 22.5715], 10, [0, -0.0016]),
  ...berthsAlong('shekou', 'Chiwan/Shekou Berth', [113.879, 22.462], [113.893, 22.486], 8, [-0.0017, 0]),
]

export interface Lane {
  id: string
  name: string
  path: LngLat[]
  width: number
}

export const LANES: Lane[] = [
  { id: 'lane-west', name: 'Tonggu–Western Fairway', path: [[113.79, 22.12], [113.8, 22.16], [113.825, 22.28], [113.835, 22.36], [113.855, 22.42], [113.872, 22.455]], width: 1.4 },
  { id: 'lane-prd', name: 'Lingding Channel (to Guangzhou)', path: [[113.8, 22.16], [113.79, 22.3], [113.8, 22.45], [113.775, 22.58], [113.72, 22.68], [113.665, 22.73], [113.635, 22.76], [113.62, 22.8], [113.6, 22.83], [113.58, 22.86]], width: 1.6 },
  { id: 'lane-east', name: 'Mirs Bay Fairway (Yantian)', path: [[114.42, 22.12], [114.42, 22.16], [114.43, 22.3], [114.435, 22.42], [114.41, 22.48], [114.35, 22.53], [114.3, 22.552]], width: 1.4 },
  { id: 'lane-daya', name: 'Daya Bay Fairway (Huizhou)', path: [[114.78, 22.12], [114.74, 22.3], [114.71, 22.46], [114.69, 22.56], [114.66, 22.7]], width: 1.2 },
  { id: 'lane-coastal', name: 'South China Sea Coastal Route', path: [[113.6, 22.13], [114.0, 22.1], [114.45, 22.14], [114.9, 22.2], [115.1, 22.24]], width: 2.2 },
]

export const SENSORS: Sensor[] = [
  { id: 'tg-chiwan', name: 'Chiwan Tide Gauge', nameZh: '赤湾验潮站', kind: 'tide-gauge', position: [113.886, 22.466], depth: 0, datum: 'CD', phase: 0, amp: 1.0 },
  { id: 'tg-yantian', name: 'Yantian Tide Gauge', nameZh: '盐田验潮站', kind: 'tide-gauge', position: [114.283, 22.567], depth: 0, datum: 'CD', phase: 0.35, amp: 0.85 },
  { id: 'wb-dapeng', name: 'Dapeng Bay Wave Buoy', nameZh: '大鹏湾波浪浮标', kind: 'wave-buoy', position: [114.4, 22.505], depth: 18, datum: 'MSL', phase: 0.5, amp: 0.9 },
  { id: 'mb-estuary', name: 'Pearl Estuary Met-Ocean Buoy', nameZh: '珠江口气象海洋浮标', kind: 'met-buoy', position: [113.81, 22.27], depth: 12, datum: 'MSL', phase: 1.1, amp: 1.1 },
  { id: 'wb-daya', name: 'Daya Bay Wave Buoy', nameZh: '大亚湾波浪浮标', kind: 'wave-buoy', position: [114.66, 22.5], depth: 16, datum: 'MSL', phase: 0.8, amp: 0.95 },
  { id: 'mb-shelf', name: 'Outer Shelf Met-Ocean Buoy', nameZh: '外海气象海洋浮标', kind: 'met-buoy', position: [114.86, 22.24], depth: 34, datum: 'MSL', phase: 1.6, amp: 1.2 },
  { id: 'ctd-szbay', name: 'Shenzhen Bay CTD Station', nameZh: '深圳湾温盐深站', kind: 'ctd', position: [113.965, 22.493], depth: 5, datum: 'MSL', phase: 0.2, amp: 0.7 },
]

/** Approximate Shenzhen–Hong Kong boundary: assets must sit north of this latitude for a given longitude. */
export function shenzhenSouthLimit(lon: number): number {
  const pts: LngLat[] = [[113.7, 22.4], [113.9, 22.47], [113.98, 22.5], [114.05, 22.515], [114.1, 22.528], [114.2, 22.54], [114.235, 22.548], [114.26, 22.4], [115.1, 22.4]]
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i]
    const [x1, y1] = pts[i + 1]
    if (lon >= x0 && lon <= x1) return y0 + ((lon - x0) / (x1 - x0)) * (y1 - y0)
  }
  return 22.4
}

export function zoneById(id: string): NamedZone | undefined {
  return ZONES.find((z) => z.id === id)
}

export function bboxOfRing(ring: Ring): BBox {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity
  for (const [x, y] of ring) {
    if (x < w) w = x
    if (y < s) s = y
    if (x > e) e = x
    if (y > n) n = y
  }
  return [w, s, e, n]
}

export function pointInRing(p: LngLat, ring: Ring): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

export function haversineKm(a: LngLat, b: LngLat): number {
  const R = 6371
  const dLat = ((b[1] - a[1]) * Math.PI) / 180
  const dLon = ((b[0] - a[0]) * Math.PI) / 180
  const la1 = (a[1] * Math.PI) / 180
  const la2 = (b[1] * Math.PI) / 180
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export function distanceToPolylineKm(p: LngLat, path: LngLat[]): number {
  let best = Infinity
  const kx = 111.32 * Math.cos((p[1] * Math.PI) / 180)
  const ky = 110.574
  for (let i = 0; i < path.length - 1; i++) {
    const ax = (path[i][0] - p[0]) * kx, ay = (path[i][1] - p[1]) * ky
    const bx = (path[i + 1][0] - p[0]) * kx, by = (path[i + 1][1] - p[1]) * ky
    const dx = bx - ax, dy = by - ay
    const len2 = dx * dx + dy * dy
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2))
    const cx = ax + t * dx, cy = ay + t * dy
    best = Math.min(best, Math.hypot(cx, cy))
  }
  return best
}

export function bearingDeg(a: LngLat, b: LngLat): number {
  const kx = Math.cos((a[1] * Math.PI) / 180)
  const ang = (Math.atan2((b[0] - a[0]) * kx, b[1] - a[1]) * 180) / Math.PI
  return (ang + 360) % 360
}
