import { BERTHS, LANES, PORTS, ZONES, bboxOfRing, bearingDeg, haversineKm, pointInRing, zoneById } from '@/lib/geo/region'
import type { LngLat, PortId, Ring } from '@/lib/geo/region'
import { gaussian, mulberry32, pick, range } from './rng'
import type { Rng } from './rng'

export const DAY = 86400
/** Simulation day: Saturday 10 Oct 2026, 00:00 China Standard Time. */
export const DAY_START_MS = Date.UTC(2026, 9, 9, 16, 0, 0)

export type VesselType = 'container' | 'cargo' | 'tanker' | 'bulk' | 'lng' | 'ferry' | 'fishing' | 'tug' | 'dredger' | 'passenger' | 'other'

export interface TripSegment {
  path: LngLat[]
  times: number[]
}

export interface Vessel {
  mmsi: string
  name: string
  type: VesselType
  flag: string
  lengthM: number
  destination: string
  path: LngLat[]
  times: number[]
  speeds: number[]
  gaps: [number, number][]
  segments: TripSegment[]
  tag?: 'loiter' | 'dark'
}

export interface VesselState {
  pos: LngLat
  heading: number
  sog: number
  dark: boolean
}

export interface AisPing {
  mmsi: string
  t: number
  lon: number
  lat: number
  sog: number
}

export interface VesselInfo {
  mmsi: string
  name: string
  type: VesselType
  flag: string
  lengthM: number
}

const KN_TO_KMS = 1.852 / 3600

export const FLAGS: [string, string][] = [['413', 'CN'], ['477', 'HK'], ['563', 'SG'], ['636', 'LR'], ['351', 'PA'], ['538', 'MH'], ['440', 'KR'], ['431', 'JP']]
const LINERS = ['COSCO SHIPPING', 'MSC', 'EVER', 'OOCL', 'CMA CGM', 'MAERSK', 'YM', 'ONE', 'HMM', 'ZIM', 'WAN HAI']
export const WORDS = ['AQUARIUS', 'GALAXY', 'HARMONY', 'ORCHID', 'PEGASUS', 'NEPTUNE', 'SERENITY', 'LOTUS', 'AURORA', 'PHOENIX', 'MERIDIAN', 'TRIUMPH', 'JADE', 'HORIZON', 'SAPPHIRE', 'VIRGO', 'ATLAS', 'CRYSTAL', 'DOLPHIN', 'ZENITH', 'EMERALD', 'OCEANIA', 'FORTUNE', 'SPIRIT']

function mmsiFor(rng: Rng, chinaBias = 0.4): { mmsi: string; flag: string } {
  const [mid, flag] = rng() < chinaBias ? FLAGS[0] : pick(rng, FLAGS)
  return { mmsi: `${mid}${String(Math.floor(range(rng, 100000, 999999))).padStart(6, '0')}`, flag }
}

function nameFor(rng: Rng, type: VesselType, idx: number): string {
  switch (type) {
    case 'container':
      return `${pick(rng, LINERS)} ${pick(rng, WORDS)}`
    case 'tanker':
      return `PACIFIC ${pick(rng, WORDS)}`
    case 'bulk':
      return `${pick(rng, ['GOLDEN', 'GREAT', 'NAVIOS', 'STAR'])} ${pick(rng, WORDS)}`
    case 'lng':
      return `DAPENG ${pick(rng, ['SUN', 'MOON', 'STAR'])}`
    case 'ferry':
      return `SHEKOU EXPRESS ${(idx % 9) + 1}`
    case 'fishing':
      return `YUE ${pick(rng, ['DONG', 'SHEN', 'HUI'])} YU ${Math.floor(range(rng, 10000, 99999))}`
    case 'tug':
      return `${pick(rng, ['YANTIAN', 'CHIWAN', 'SHEKOU'])} TUG ${(idx % 12) + 1}`
    case 'dredger':
      return `HANG JUN ${Math.floor(range(rng, 1000, 9999))}`
    case 'passenger':
      return `PEARL ${pick(rng, WORDS)}`
    case 'cargo':
      return `${pick(rng, ['XIN', 'HAI', 'ZHONG'])} ${pick(rng, WORDS)}`
    case 'other':
      return `VESSEL ${idx}`
    default: {
      const exhaustive: never = type
      return exhaustive
    }
  }
}

export class TripBuilder {
  path: LngLat[] = []
  times: number[] = []
  speeds: number[] = []
  t: number

  constructor(start: LngLat, t0: number) {
    this.t = t0
    this.push(start, 0)
  }

  private push(p: LngLat, sog: number) {
    this.path.push(p)
    this.times.push(this.t)
    this.speeds.push(sog)
  }

  get last(): LngLat {
    return this.path[this.path.length - 1]
  }

  sail(points: LngLat[], kn: number, rng: Rng, jitterKm = 0.12, stepKm = 0.7) {
    for (const target of points) {
      const from = this.last
      const dist = haversineKm(from, target)
      const steps = Math.max(1, Math.ceil(dist / stepKm))
      for (let i = 1; i <= steps; i++) {
        const f = i / steps
        const j = i === steps ? 0 : jitterKm / 111
        const p: LngLat = [from[0] + (target[0] - from[0]) * f + gaussian(rng) * j, from[1] + (target[1] - from[1]) * f + gaussian(rng) * j]
        const seg = haversineKm(this.last, p)
        const v = kn * range(rng, 0.94, 1.06)
        this.t += seg / (v * KN_TO_KMS)
        this.push(p, v)
      }
    }
  }

  dwell(seconds: number, rng: Rng, driftKm = 0.03) {
    const steps = Math.max(1, Math.round(seconds / 1200))
    const base = this.last
    for (let i = 0; i < steps; i++) {
      this.t += seconds / steps
      this.push([base[0] + gaussian(rng) * (driftKm / 111), base[1] + gaussian(rng) * (driftKm / 111)], range(rng, 0, 0.3))
    }
  }

  wander(ring: Ring | null, box: [number, number, number, number], seconds: number, kn: [number, number], rng: Rng, accept?: (p: LngLat) => boolean) {
    const end = this.t + seconds
    let heading = rng() * Math.PI * 2
    while (this.t < end) {
      heading += gaussian(rng) * 0.6
      const v = range(rng, kn[0], kn[1])
      const dt = 600
      const km = v * KN_TO_KMS * dt
      const cur = this.last
      let next: LngLat = [cur[0] + (Math.sin(heading) * km) / (111.32 * Math.cos((cur[1] * Math.PI) / 180)), cur[1] + (Math.cos(heading) * km) / 110.574]
      const inBox = next[0] > box[0] && next[0] < box[2] && next[1] > box[1] && next[1] < box[3]
      if (!inBox || (ring && !pointInRing(next, ring)) || (accept && !accept(next))) {
        heading += Math.PI * range(rng, 0.7, 1.3)
        next = cur
      }
      this.t += dt
      this.push(next, v)
    }
  }

  build(): TripSegment & { speeds: number[] } {
    return { path: this.path, times: this.times, speeds: this.speeds }
  }
}

function berthPoint(berthId: string): LngLat {
  const b = BERTHS.find((x) => x.id === berthId)!
  const r = b.ring
  return [(r[0][0] + r[1][0] + r[2][0] + r[3][0]) / 4, (r[0][1] + r[1][1] + r[2][1] + r[3][1]) / 4]
}

function zoneCenter(id: string): LngLat {
  const [w, s, e, n] = bboxOfRing(zoneById(id)!.ring)
  return [(w + e) / 2, (s + n) / 2]
}

export function makeVessel(rng: Rng, type: VesselType, idx: number, trip: TripSegment & { speeds: number[] }, destination: string, lengthM: number, tag?: Vessel['tag'], gaps: [number, number][] = []): Vessel {
  const { mmsi, flag } = mmsiFor(rng, type === 'fishing' || type === 'ferry' || type === 'tug' || type === 'dredger' ? 1 : 0.35)
  const segments = splitByGaps(trip, gaps)
  return { mmsi, flag, type, name: nameFor(rng, type, idx), lengthM, destination, path: trip.path, times: trip.times, speeds: trip.speeds, gaps, segments, tag }
}

function splitByGaps(trip: TripSegment, gaps: [number, number][]): TripSegment[] {
  if (!gaps.length) return [{ path: trip.path, times: trip.times }]
  const out: TripSegment[] = []
  let cur: TripSegment = { path: [], times: [] }
  for (let i = 0; i < trip.times.length; i++) {
    const t = trip.times[i]
    const inGap = gaps.some(([a, b]) => t > a && t < b)
    if (inGap) {
      if (cur.path.length > 1) out.push(cur)
      cur = { path: [], times: [] }
      continue
    }
    cur.path.push(trip.path[i])
    cur.times.push(t)
  }
  if (cur.path.length > 1) out.push(cur)
  return out
}

function portCallCycle(rng: Rng, port: PortId, idx: number, type: VesselType): Vessel {
  const p = PORTS.find((x) => x.id === port)!
  const berths = BERTHS.filter((b) => b.port === port)
  const anchorage = zoneCenter(p.anchorage)
  const tb = new TripBuilder(p.approach[0], range(rng, -34, -2) * 3600)
  while (tb.t < DAY + 3600) {
    const offsetKm = range(rng, -0.35, 0.35) / 111
    const inbound = p.approach.slice(1).map(([x, y]) => [x + offsetKm, y] as LngLat)
    tb.sail(inbound.slice(0, -1), range(rng, 12, 16), rng)
    if (rng() < 0.55) {
      tb.sail([[anchorage[0] + gaussian(rng) * 0.008, anchorage[1] + gaussian(rng) * 0.006]], 7, rng)
      tb.dwell(range(rng, 1, port === 'yantian' ? 11 : 6) * 3600, rng, 0.05)
    }
    tb.sail([inbound[inbound.length - 1]], 6, rng)
    tb.sail([berthPoint(pick(rng, berths).id)], 3, rng, 0.01)
    tb.dwell(range(rng, 7, 18) * 3600, rng, 0.004)
    tb.sail([...p.approach].reverse().map(([x, y]) => [x - offsetKm, y] as LngLat), range(rng, 12, 16), rng)
    tb.dwell(range(rng, 3, 12) * 3600, rng, 2)
  }
  const len = type === 'container' ? range(rng, 220, 400) : range(rng, 150, 250)
  return makeVessel(rng, type, idx, tb.build(), port === 'yantian' ? 'CN YTN' : 'CN SHK', Math.round(len))
}

export function shuttle(rng: Rng, path: LngLat[], type: VesselType, idx: number, kn: [number, number], pauseH: [number, number], destination: [string, string], gaps: [number, number][] = [], tag?: Vessel['tag']): Vessel {
  let forward = rng() < 0.5
  const start = forward ? path[0] : path[path.length - 1]
  const tb = new TripBuilder(start, range(rng, -8, 0) * 3600)
  const lateral = range(rng, -0.5, 0.5) / 111
  while (tb.t < DAY + 3600) {
    const pts = (forward ? path : [...path].reverse()).map(([x, y]) => [x + lateral, y] as LngLat)
    tb.sail(pts.slice(1), range(rng, kn[0], kn[1]), rng, 0.15)
    tb.dwell(range(rng, pauseH[0], pauseH[1]) * 3600, rng, 0.02)
    forward = !forward
  }
  const len = type === 'ferry' ? range(rng, 35, 50) : type === 'tug' ? range(rng, 28, 38) : range(rng, 120, 330)
  return makeVessel(rng, type, idx, tb.build(), forward ? destination[0] : destination[1], Math.round(len), tag, gaps)
}

export function fishing(rng: Rng, idx: number, box: [number, number, number, number], gaps: [number, number][] = [], tag?: Vessel['tag']): Vessel {
  const start: LngLat = [range(rng, box[0], box[2]), range(rng, box[1], box[3])]
  const tb = new TripBuilder(start, -3600)
  tb.wander(null, box, DAY + 7200, [0.5, 6], rng)
  return makeVessel(rng, 'fishing', idx, tb.build(), 'FISHING GROUNDS', Math.round(range(rng, 18, 40)), tag, gaps)
}

function loiterer(rng: Rng, idx: number, zoneId: string, enterH: number, stayH: number, waitAt?: LngLat): Vessel {
  const zone = zoneById(zoneId)!
  const c = zoneCenter(zoneId)
  const bb = bboxOfRing(zone.ring)
  const outside: LngLat = waitAt ?? [bb[2] + 0.06, bb[1] - 0.04]
  const tb = new TripBuilder(outside, enterH * 3600 - 2.2 * 3600)
  tb.dwell(1.2 * 3600, rng, 0.2)
  tb.sail([c], 7, rng)
  tb.wander(zone.ring, bb, stayH * 3600, [0.3, 2.4], rng)
  tb.sail([outside], 8, rng)
  tb.dwell(Math.max(0, DAY + 3600 - tb.t), rng, 0.3)
  return makeVessel(rng, 'fishing', idx, tb.build(), 'FISHING GROUNDS', Math.round(range(rng, 22, 36)), 'loiter')
}

let fleetCache: Vessel[] | null = null

export function liveFleet(): Vessel[] {
  if (fleetCache) return fleetCache
  const rng = mulberry32(20261010)
  const v: Vessel[] = []
  let i = 0
  for (let k = 0; k < 24; k++) v.push(portCallCycle(rng, 'yantian', i++, k % 6 === 0 ? 'bulk' : 'container'))
  for (let k = 0; k < 20; k++) v.push(portCallCycle(rng, 'shekou', i++, k % 5 === 0 ? 'tanker' : 'container'))
  const prd = LANES.find((l) => l.id === 'lane-prd')!.path
  for (let k = 0; k < 26; k++) v.push(shuttle(rng, prd, pick(rng, ['container', 'bulk', 'tanker'] as const), i++, [10, 14], [2, 7], ['CN GZG', 'OUTBOUND']))
  const coastal = LANES.find((l) => l.id === 'lane-coastal')!.path
  for (let k = 0; k < 22; k++) v.push(shuttle(rng, coastal, pick(rng, ['container', 'tanker', 'bulk', 'passenger'] as const), i++, [12, 17], [3, 9], ['SG SIN', 'CN XMN']))
  const daya = LANES.find((l) => l.id === 'lane-daya')!.path
  for (let k = 0; k < 9; k++) v.push(shuttle(rng, daya, k % 3 === 0 ? 'lng' : 'tanker', i++, [10, 13], [4, 10], ['CN HUI', 'OUTBOUND']))
  const ferry: LngLat[] = [[113.912, 22.483], [113.87, 22.44], [113.8, 22.36], [113.62, 22.24]]
  for (let k = 0; k < 8; k++) v.push(shuttle(rng, ferry, 'ferry', i++, [24, 30], [0.3, 0.7], ['MO MFM', 'CN SHK']))
  const tugY: LngLat[] = [[114.278, 22.566], [114.31, 22.548], [114.345, 22.53], [114.385, 22.51]]
  const tugS: LngLat[] = [[113.874, 22.466], [113.86, 22.43], [113.84, 22.37]]
  for (let k = 0; k < 4; k++) v.push(shuttle(rng, tugY, 'tug', i++, [6, 10], [0.5, 2], ['CN YTN', 'ANCHORAGE']))
  for (let k = 0; k < 4; k++) v.push(shuttle(rng, tugS, 'tug', i++, [6, 10], [0.5, 2], ['CN SHK', 'ANCHORAGE']))
  v.push(shuttle(rng, [[113.835, 22.33], [113.85, 22.4], [113.862, 22.44]], 'dredger', i++, [2, 4], [1, 3], ['CHANNEL', 'CHANNEL']))
  v.push(shuttle(rng, [[114.43, 22.36], [114.435, 22.44]], 'dredger', i++, [2, 4], [1, 3], ['CHANNEL', 'CHANNEL']))

  const grounds: [number, number, number, number][] = [
    [114.36, 22.485, 114.46, 22.53],
    [114.52, 22.2, 114.95, 22.42],
    [113.68, 22.18, 113.79, 22.32],
    [113.95, 22.1, 114.2, 22.16],
    [114.72, 22.45, 114.85, 22.56],
  ]
  for (let k = 0; k < 34; k++) v.push(fishing(rng, i++, grounds[k % grounds.length]))

  v.push(loiterer(rng, i++, 'mpa-dolphin', 8.2, 4.6))
  v.push(loiterer(rng, i++, 'mpa-dapeng-coral', 11.5, 3.4, [114.44, 22.44]))
  v.push(loiterer(rng, i++, 'mpa-daya', 15.0, 5.2))
  v.push(loiterer(rng, i++, 'mpa-neilingding', 19.4, 2.8))

  v.push(fishing(rng, i++, [114.55, 22.22, 114.9, 22.4], [[9.6 * 3600, 14.1 * 3600]], 'dark'))
  v.push(fishing(rng, i++, [113.7, 22.2, 113.78, 22.3], [[12.4 * 3600, 16.9 * 3600]], 'dark'))
  v.push(shuttle(rng, prd, 'tanker', i++, [9, 11], [2, 4], ['UNKNOWN', 'UNKNOWN'], [[16.8 * 3600, 21.5 * 3600]], 'dark'))
  v.push(fishing(rng, i++, [114.36, 22.485, 114.46, 22.53], [[6.3 * 3600, 8.1 * 3600]], 'dark'))
  v.push(fishing(rng, i++, [114.72, 22.45, 114.85, 22.56], [[13.2 * 3600, 14.6 * 3600]], 'dark'))

  fleetCache = v
  return v
}

export function vesselStateAt(v: Vessel, t: number): VesselState | null {
  const { times, path } = v
  if (t < times[0] || t > times[times.length - 1]) return null
  let lo = 0, hi = times.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (times[mid] <= t) lo = mid
    else hi = mid
  }
  const span = times[hi] - times[lo]
  const f = span > 0 ? (t - times[lo]) / span : 0
  const a = path[lo], b = path[hi]
  const pos: LngLat = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]
  const moving = haversineKm(a, b) > 0.02
  const heading = moving ? bearingDeg(a, b) : bearingDeg(path[Math.max(0, lo - 1)], a)
  const dark = v.gaps.some(([g0, g1]) => t > g0 && t < g1)
  return { pos, heading, sog: v.speeds[hi], dark }
}

export function lastKnownBefore(v: Vessel, t: number): { pos: LngLat; t: number } | null {
  let best = -1
  for (let i = 0; i < v.times.length && v.times[i] <= t; i++) best = i
  return best >= 0 ? { pos: v.path[best], t: v.times[best] } : null
}

/** Flatten the live 24 h fleet into raw position reports (one per trajectory vertex, gaps removed). */
export function livePings(): { pings: AisPing[]; vessels: VesselInfo[] } {
  const fleet = liveFleet()
  const pings: AisPing[] = []
  for (const v of fleet) {
    for (let i = 0; i < v.times.length; i++) {
      const t = v.times[i]
      if (t < 0 || t > DAY) continue
      if (v.gaps.some(([a, b]) => t > a && t < b)) continue
      pings.push({ mmsi: v.mmsi, t, lon: v.path[i][0], lat: v.path[i][1], sog: v.speeds[i] })
    }
  }
  return { pings, vessels: fleet.map(({ mmsi, name, type, flag, lengthM }) => ({ mmsi, name, type, flag, lengthM })) }
}

// ── 30-day MPA archive ────────────────────────────────────────────────────────

let mpaArchiveCache: { pings: AisPing[]; vessels: VesselInfo[]; days: number } | null = null

export function mpaArchive(): { pings: AisPing[]; vessels: VesselInfo[]; days: number } {
  if (mpaArchiveCache) return mpaArchiveCache
  const rng = mulberry32(3010)
  const days = 30
  const pings: AisPing[] = []
  const vessels: VesselInfo[] = []
  const mpas = ZONES.filter((z) => z.kind === 'mpa')
  const loiterCount: Record<string, number> = { 'mpa-dolphin': 9, 'mpa-neilingding': 3, 'mpa-dapeng-coral': 6, 'mpa-daya': 5 }
  let idx = 0
  for (const zone of mpas) {
    const bb = bboxOfRing(zone.ring)
    const c: LngLat = [(bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2]
    for (let k = 0; k < 26; k++) {
      const type = pick(rng, ['container', 'bulk', 'ferry', 'tanker'] as const)
      const { mmsi, flag } = mmsiFor(rng)
      vessels.push({ mmsi, flag, type, name: nameFor(rng, type, idx++), lengthM: Math.round(range(rng, 40, 300)) })
      const a: LngLat = [bb[0] - 0.03, range(rng, bb[1], bb[3])]
      const b: LngLat = [bb[2] + 0.03, range(rng, bb[1], bb[3])]
      const tb = new TripBuilder(a, range(rng, 0, days * DAY))
      tb.sail([b], range(rng, 9, 15), rng)
      const trip = tb.build()
      trip.path.forEach((p, i) => pings.push({ mmsi, t: trip.times[i], lon: p[0], lat: p[1], sog: trip.speeds[i] }))
    }
    for (let k = 0; k < (loiterCount[zone.id] ?? 3); k++) {
      const { mmsi, flag } = mmsiFor(rng, 0.92)
      vessels.push({ mmsi, flag, type: 'fishing', name: nameFor(rng, 'fishing', idx++), lengthM: Math.round(range(rng, 18, 42)) })
      const episodes = 1 + Math.floor(rng() * 5)
      for (let e = 0; e < episodes; e++) {
        const tb = new TripBuilder([bb[2] + 0.05, bb[1] - 0.03], range(rng, 0, (days - 1) * DAY))
        tb.sail([[c[0] + gaussian(rng) * 0.004, c[1] + gaussian(rng) * 0.004]], 8, rng)
        const stayH = Math.exp(gaussian(rng) * 0.65 + 0.85)
        tb.wander(zone.ring, bb, Math.min(11, stayH) * 3600, [0.3, 2.6], rng)
        tb.sail([[bb[2] + 0.05, bb[3] + 0.02]], 8, rng)
        const trip = tb.build()
        trip.path.forEach((p, i) => pings.push({ mmsi, t: trip.times[i], lon: p[0], lat: p[1], sog: trip.speeds[i] }))
      }
    }
  }
  pings.sort((x, y) => (x.mmsi === y.mmsi ? x.t - y.t : x.mmsi < y.mmsi ? -1 : 1))
  mpaArchiveCache = { pings, vessels, days }
  return mpaArchiveCache
}

// ── 7-day port archive ────────────────────────────────────────────────────────

let portArchiveCache: Record<PortId, { pings: AisPing[]; vessels: VesselInfo[]; days: number }> | null = null

export function portArchive(port: PortId): { pings: AisPing[]; vessels: VesselInfo[]; days: number } {
  if (!portArchiveCache) {
    const build = (pid: PortId, seed: number) => {
      const rng = mulberry32(seed)
      const days = 7
      const p = PORTS.find((x) => x.id === pid)!
      const anchorage = zoneCenter(p.anchorage)
      const pings: AisPing[] = []
      const vessels: VesselInfo[] = []
      const berths = BERTHS.filter((b) => b.port === pid)
      let idx = 0
      for (const berth of berths) {
        let t = range(rng, -6, 4) * 3600
        const congestion = pid === 'yantian' ? range(rng, 0.8, 1.3) : range(rng, 0.4, 0.9)
        while (t < days * DAY) {
          const type = rng() < 0.85 ? 'container' : 'bulk'
          const { mmsi, flag } = mmsiFor(rng, 0.35)
          vessels.push({ mmsi, flag, type, name: nameFor(rng, type, idx++), lengthM: Math.round(range(rng, 200, 400)) })
          const waitH = rng() < 0.3 ? 0 : Math.max(0, gaussian(rng) * 3 + 5 * congestion)
          const tb = new TripBuilder([anchorage[0] + gaussian(rng) * 0.01, anchorage[1] + gaussian(rng) * 0.008], t - waitH * 3600 - 2 * 3600)
          if (waitH > 0) tb.dwell(waitH * 3600, rng, 0.05)
          tb.sail([berthPoint(berth.id)], 5, rng, 0.01)
          const berthH = range(rng, 9, 22) * (pid === 'yantian' ? 1.05 : 0.85)
          tb.dwell(berthH * 3600, rng, 0.004)
          tb.sail([anchorage], 9, rng)
          const trip = tb.build()
          trip.path.forEach((pt, i) => {
            if (trip.times[i] >= 0 && trip.times[i] <= days * DAY) pings.push({ mmsi, t: trip.times[i], lon: pt[0], lat: pt[1], sog: trip.speeds[i] })
          })
          t = trip.times[trip.times.length - 1] + range(rng, 0.5, 9) * 3600 / congestion
        }
      }
      pings.sort((x, y) => (x.mmsi === y.mmsi ? x.t - y.t : x.mmsi < y.mmsi ? -1 : 1))
      return { pings, vessels, days }
    }
    portArchiveCache = { yantian: build('yantian', 711), shekou: build('shekou', 712) }
  }
  return portArchiveCache[port]
}

export function formatClock(t: number): string {
  const s = ((Math.floor(t) % DAY) + DAY) % DAY
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}
