import { ANCHORAGES, FISHING_GROUNDS, GATEWAYS, REGIONAL_PORTS } from '@/lib/geo/regional'
import type { Country, Gateway, RegionalPort } from '@/lib/geo/regional'
import { haversineKm } from '@/lib/geo/region'
import type { LngLat } from '@/lib/geo/region'
import { isWater, portApproach, seaTrack } from '@/lib/geo/sea'
import { DAY, TripBuilder, WORDS, liveFleet, makeVessel, shuttle } from './ais'
import type { AisPing, Vessel, VesselType } from './ais'
import { gaussian, mulberry32, pick, range } from './rng'
import type { Rng } from './rng'

type Endpoint = { kind: 'port'; port: RegionalPort } | { kind: 'gateway'; gw: Gateway }

interface RoutePoint {
  p: LngLat
  /** Harbour fairway points: sailed slowly and never offset. */
  fixed: boolean
  /** Sea room either side (km). */
  clear: number
}

function idOf(e: Endpoint): string {
  return e.kind === 'port' ? e.port.id : e.gw.id
}

/** Ocean leg between two pilot stations / gateways, harbour legs excluded. */
function seaLeg(a: Endpoint, b: Endpoint): RoutePoint[] {
  const t = seaTrack(idOf(a), idOf(b))
  if (!t) return []
  return t.pts.map((p, i) => ({ p, fixed: false, clear: t.clear[i] }))
}

function inbound(port: RegionalPort): RoutePoint[] {
  return portApproach(port).slice(1).map((p) => ({ p, fixed: true, clear: 0 }))
}

function outbound(port: RegionalPort): RoutePoint[] {
  return [...portApproach(port)].reverse().map((p) => ({ p, fixed: true, clear: 0 }))
}

function locode(e: Endpoint): string {
  return e.kind === 'port' ? e.port.locode : e.gw.name.split(' (')[0].toUpperCase()
}

const PORT_ENDPOINTS: { e: Endpoint; w: number }[] = REGIONAL_PORTS.map((port) => ({ e: { kind: 'port' as const, port }, w: port.weight }))
const GATEWAY_ENDPOINTS: { e: Endpoint; w: number }[] = GATEWAYS.map((gw) => ({ e: { kind: 'gateway' as const, gw }, w: gw.weight }))
const ENDPOINTS = [...PORT_ENDPOINTS, ...GATEWAY_ENDPOINTS]

/** Through-traffic that crosses the region without calling (relative weight). */
const THROUGH: Record<string, number> = {
  'gw-malacca|gw-ecs': 22,
  'gw-malacca|gw-luzon': 9,
  'gw-malacca|gw-java': 3,
  'gw-malacca|gw-sanbernardino': 2,
  'gw-java|gw-ecs': 4,
  'gw-java|gw-luzon': 2,
  'gw-celebes|gw-ecs': 3,
}

function throughWeight(a: Gateway, b: Gateway): number {
  return THROUGH[`${a.id}|${b.id}`] ?? THROUGH[`${b.id}|${a.id}`] ?? 0
}

function weighted<T>(rng: Rng, items: { e: T; w: number }[]): T {
  const total = items.reduce((s, x) => s + x.w, 0)
  let r = rng() * total
  for (const x of items) {
    r -= x.w
    if (r <= 0) return x.e
  }
  return items[items.length - 1].e
}

function nextDestination(rng: Rng, from: Endpoint): Endpoint {
  const options = ENDPOINTS.flatMap((x) => {
    if (x.e === from) return []
    if (from.kind === 'gateway' && x.e.kind === 'gateway') {
      const w = throughWeight(from.gw, x.e.gw)
      return w ? [{ e: x.e, w }] : []
    }
    return [x]
  })
  return weighted(rng, options)
}

const TYPE_MIX: { e: VesselType; w: number }[] = [
  { e: 'container', w: 42 },
  { e: 'bulk', w: 24 },
  { e: 'tanker', w: 20 },
  { e: 'lng', w: 3 },
  { e: 'cargo', w: 7 },
  { e: 'passenger', w: 4 },
]

const SPEED: Record<VesselType, [number, number]> = {
  container: [14, 19],
  cargo: [10, 14],
  other: [6, 12],
  bulk: [10, 13],
  tanker: [11, 14],
  lng: [15, 18],
  passenger: [15, 20],
  ferry: [16, 22],
  fishing: [0.5, 6],
  tug: [6, 10],
  dredger: [2, 4],
}

const LOCAL_LINES: Partial<Record<Country, string[]>> = {
  VN: ['VINALINES', 'VOSCO', 'HAI AN', 'GLS', 'VIMC', 'TRUONG HAI'],
  TW: ['EVER', 'YM', 'WAN HAI', 'TS', 'U-MING'],
  PH: ['2GO', 'MV LORENZO', 'OCEANIC', 'MV TRANS-ASIA', 'STARLITE'],
  MY: ['MISC', 'BUNGA', 'MTT', 'GLOBAL MERIDIAN', 'NAUTICA'],
  SG: ['KOTA', 'PACIFIC', 'OCEAN TIARA', 'EAGLE', 'SENTOSA'],
  TH: ['RCL', 'THAI', 'SIAM', 'PRECIOUS'],
  KH: ['ANGKOR', 'MEKONG'],
  BN: ['BRUNEI', 'SERI'],
  ID: ['MERATUS', 'TEMAS', 'SPIL', 'PERTAMINA'],
}
const MID: Record<Country, string> = { CN: '413', HK: '477', TW: '416', VN: '574', PH: '548', MY: '533', SG: '563', TH: '567', KH: '515', BN: '508', ID: '525' }

function identity(rng: Rng, country: Country): { mmsi: string; flag: Country } {
  return { mmsi: `${MID[country]}${String(Math.floor(range(rng, 100000, 999999))).padStart(6, '0')}`, flag: country }
}

function pointAlong(pts: RoutePoint[], f: number): { pos: LngLat; rest: RoutePoint[] } {
  const legs = pts.slice(1).map((x, i) => haversineKm(pts[i].p, x.p))
  const total = legs.reduce((s, x) => s + x, 0)
  let target = f * total
  for (let i = 0; i < legs.length; i++) {
    if (target <= legs[i]) {
      const a = pts[i].p, b = pts[i + 1].p
      const k = legs[i] > 0 ? target / legs[i] : 0
      return { pos: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], rest: pts.slice(i + 1) }
    }
    target -= legs[i]
  }
  return { pos: pts[pts.length - 1].p, rest: [] }
}

/** Shift each ocean vertex to starboard (right of the direction of travel) so opposing traffic forms separate bands. */
function keepStarboard(pts: RoutePoint[], laneKm: number): LngLat[] {
  return pts.map(({ p, fixed, clear }, i) => {
    if (fixed) return p
    const a = pts[Math.max(0, i - 1)].p, b = pts[Math.min(pts.length - 1, i + 1)].p
    const kx = 111.32 * Math.cos((p[1] * Math.PI) / 180)
    const dx = (b[0] - a[0]) * kx, dy = (b[1] - a[1]) * 110.57
    const len = Math.hypot(dx, dy)
    if (len === 0) return p
    const off = Math.min(laneKm, clear * 0.3)
    return [p[0] + ((dy / len) * off) / kx, p[1] - ((dx / len) * off) / 110.57]
  })
}

function nearWater(rng: Rng, c: LngLat, radiusKm: number): LngLat | null {
  for (let k = 0; k < 40; k++) {
    const r = radiusKm * Math.sqrt(rng())
    const a = rng() * Math.PI * 2
    const q: LngLat = [c[0] + (Math.cos(a) * r) / (111.32 * Math.cos((c[1] * Math.PI) / 180)), c[1] + (Math.sin(a) * r) / 110.57]
    if (isWater(q)) return q
  }
  return null
}

function transitVessel(rng: Rng, idx: number): Vessel {
  const type = weighted(rng, TYPE_MIX)
  let from = weighted(rng, ENDPOINTS)
  let to = nextDestination(rng, from)
  const localPort = [from, to].find((e): e is Extract<Endpoint, { kind: 'port' }> => e.kind === 'port' && e.port.country in LOCAL_LINES)
  const local = localPort && rng() < 0.5 ? localPort.port.country : null
  const laneKm = 0.8 + Math.abs(gaussian(rng)) * 1.6
  const kn = range(rng, SPEED[type][0], SPEED[type][1])
  const harbourKn = Math.max(6, kn * 0.5)
  const entering = from.kind === 'gateway' && rng() < 0.55
  const t0 = entering ? range(rng, -1, 21) * 3600 : -1800
  const startAtBerth = !entering && from.kind === 'port' && rng() < 0.22

  const first: RoutePoint[] = [...(from.kind === 'port' ? outbound(from.port) : []), ...seaLeg(from, to).slice(from.kind === 'port' ? 1 : 0)]
  const { pos, rest } = entering || startAtBerth ? { pos: first[0].p, rest: first.slice(1) } : pointAlong(first, rng())
  const tb = new TripBuilder(pos, t0)
  if (startAtBerth) tb.dwell(range(rng, 1, 10) * 3600, rng, 0.006)
  const firstDest = locode(to)
  let leg = rest
  while (tb.t < DAY + 3600) {
    const offset = keepStarboard(leg, laneKm)
    for (let i = 0; i < leg.length && tb.t <= DAY + 3600; i++) {
      tb.sail([offset[i]], leg[i].fixed ? harbourKn : kn, rng, leg[i].fixed ? 0.02 : 0.06, leg[i].fixed ? 0.8 : 3)
    }
    if (to.kind === 'gateway' || tb.t > DAY + 3600) break
    if (rng() < 0.4) {
      const anchor = nearWater(rng, portApproach(to.port)[0], 5)
      if (anchor) {
        tb.sail([anchor], harbourKn, rng, 0.02, 0.8)
        tb.dwell(range(rng, 2, 14) * 3600, rng, 0.12)
      }
    }
    for (const { p } of inbound(to.port)) tb.sail([p], harbourKn, rng, 0.02, 0.8)
    tb.dwell(range(rng, 6, 20) * 3600, rng, 0.006)
    from = to
    to = nextDestination(rng, from)
    leg = [...outbound(from.port), ...seaLeg(from, to).slice(1)]
  }
  const base = makeVessel(rng, type, idx, tb.build(), firstDest, Math.round(type === 'container' ? range(rng, 180, 400) : range(rng, 120, 290)))
  const lines = local ? LOCAL_LINES[local] : undefined
  return local && lines ? { ...base, ...identity(rng, local), name: `${pick(rng, lines)} ${pick(rng, WORDS)}` } : base
}

function anchoredVessel(rng: Rng, idx: number, at: LngLat, port: string): Vessel {
  const type = pick(rng, ['bulk', 'bulk', 'tanker', 'tanker', 'container', 'cargo', 'lng'] as const)
  const tb = new TripBuilder(at, -3600)
  tb.dwell(DAY + 7200, rng, 0.15)
  return makeVessel(rng, type, idx, tb.build(), port, Math.round(range(rng, 120, 330)))
}

function fishingBoat(rng: Rng, idx: number, box: [number, number, number, number]): Vessel | null {
  for (let k = 0; k < 60; k++) {
    const start: LngLat = [range(rng, box[0], box[2]), range(rng, box[1], box[3])]
    if (!isWater(start)) continue
    const tb = new TripBuilder(start, -3600)
    tb.wander(null, box, DAY + 7200, [0.5, 6], rng, isWater)
    return makeVessel(rng, 'fishing', idx, tb.build(), 'FISHING GROUNDS', Math.round(range(rng, 18, 40)))
  }
  return null
}

const REGISTRY_COUNTRY: Record<string, Country> = {
  YUE: 'CN',
  QIONG: 'CN',
  GUI: 'CN',
  MIN: 'CN',
  TWN: 'TW',
  PHL: 'PH',
  MYS: 'MY',
  THA: 'TH',
  IDN: 'ID',
}

function registryCountry(r: string): Country {
  return REGISTRY_COUNTRY[r.split(' ')[0]] ?? 'VN'
}

function fishingName(rng: Rng, registry: string): string {
  const n = Math.floor(range(rng, 10000, 99999))
  const country = registryCountry(registry)
  switch (country) {
    case 'CN':
      return `${registry} YU ${n}`
    case 'TW':
      return `${pick(rng, ['SHIN', 'JIN', 'FONG', 'HSIN'])} ${pick(rng, ['CHUN', 'HAI', 'YU', 'FA'])} ${n % 900 + 100}`
    case 'PH':
      return `FB ${pick(rng, ['MARIA', 'SANTO NIÑO', 'JOSHUA', 'LADY', 'GOLDEN'])} ${n % 90 + 1}`
    case 'MY':
      return `${pick(rng, ['TRF', 'KNF', 'SSF'])} ${n % 9000 + 1000}`
    case 'TH':
      return `${pick(rng, ['SOR', 'CHOKE', 'NAWA'])} ${pick(rng, ['SAMUT', 'CHAROEN', 'PATTANA'])} ${n % 90 + 1}`
    case 'ID':
      return `KM ${pick(rng, ['SINAR', 'BAHARI', 'MINA', 'NATUNA'])} ${n % 90 + 1}`
    case 'VN':
      return `${registry}-${n}-TS`
    case 'HK':
    case 'SG':
    case 'KH':
    case 'BN':
      return `${registry} ${n}`
    default: {
      const never: never = country
      return never
    }
  }
}

let regionalCache: Vessel[] | null = null

/** Simulated South China Sea traffic from Fuzhou to the Malacca Strait (separate from the Shenzhen twin fleet used by analyses). */
export function regionalFleet(): Vessel[] {
  if (regionalCache) return regionalCache
  const rng = mulberry32(20261011)
  const v: Vessel[] = []
  let i = 5000
  for (let k = 0; k < 820; k++) v.push(transitVessel(rng, i++))

  for (const a of ANCHORAGES) {
    for (let k = 0; k < a.count; k++) {
      const at = nearWater(rng, a.center, a.radiusKm)
      if (at) v.push(anchoredVessel(rng, i++, at, a.port))
    }
  }

  const qiongzhou: LngLat[] = [[110.28, 20.065], [110.26, 20.12], [110.22, 20.2], [110.21, 20.252]]
  for (let k = 0; k < 14; k++) {
    const f = shuttle(rng, qiongzhou, 'ferry', i++, [12, 15], [0.4, 1.1], ['CN HAK', 'CN XUW'])
    v.push({ ...f, ...identity(rng, 'CN'), name: `${pick(rng, ['QIONGZHOU', 'ZIJING', 'DESHENG', 'WUZHISHAN', 'YUEHAI TIEDAO'])} ${(k % 9) + 1}` })
  }
  const weizhou: LngLat[] = [[109.03, 21.475], [108.99, 21.43], [109.06, 21.3], [109.11, 21.075]]
  for (let k = 0; k < 4; k++) {
    const f = shuttle(rng, weizhou, 'ferry', i++, [18, 24], [0.8, 2], ['CN BHY', 'WEIZHOU IS.'])
    v.push({ ...f, ...identity(rng, 'CN'), name: `BEIBU GULF ${pick(rng, ['PEARL', 'STAR', 'EXPRESS'])} ${k + 1}` })
  }
  const catba: LngLat[] = [[106.8, 20.78], [106.9, 20.73], [107.0, 20.69], [107.06, 20.7]]
  for (let k = 0; k < 4; k++) {
    const f = shuttle(rng, catba, 'ferry', i++, [14, 20], [0.5, 1.5], ['VN HPH', 'CAT BA'])
    v.push({ ...f, ...identity(rng, 'VN'), name: `CAT BA EXPRESS ${k + 1}` })
  }
  const batam: LngLat[] = [[103.835, 1.258], [103.87, 1.22], [103.92, 1.175], [103.94, 1.155]]
  for (let k = 0; k < 8; k++) {
    const f = shuttle(rng, batam, 'ferry', i++, [20, 26], [0.3, 0.9], ['SG SIN', 'ID BTH'])
    v.push({ ...f, ...identity(rng, k % 2 ? 'ID' : 'SG'), name: `${pick(rng, ['BATAM FAST', 'MAJESTIC', 'SINDO'])} ${k + 1}` })
  }
  const calapan: LngLat[] = [[121.035, 13.745], [121.02, 13.68], [121.0, 13.625], [121.12, 13.598], [121.16, 13.5], [121.16, 13.44]]
  for (let k = 0; k < 10; k++) {
    const f = shuttle(rng, calapan, 'ferry', i++, [12, 16], [0.5, 1.5], ['PH BTG', 'PH CPN'])
    v.push({ ...f, ...identity(rng, 'PH'), name: `${pick(rng, ['MONTENEGRO', 'STARLITE', 'SUPERCAT', 'FASTCAT'])} ${pick(rng, WORDS)}` })
  }
  const dumaiMelaka: LngLat[] = [[101.48, 1.69], [101.6, 1.69], [101.75, 1.74], [102.0, 1.95], [102.24, 2.18]]
  for (let k = 0; k < 4; k++) {
    const f = shuttle(rng, dumaiMelaka, 'ferry', i++, [22, 28], [1, 3], ['ID DUM', 'MY MKZ'])
    v.push({ ...f, ...identity(rng, k % 2 ? 'ID' : 'MY'), name: `${pick(rng, ['INDOMAL', 'DUMAI LINE', 'TUNAS RUPAT'])} ${k + 1}` })
  }

  for (const g of FISHING_GROUNDS) {
    for (let k = 0; k < g.count; k++) {
      const reg = pick(rng, g.registry)
      const f = fishingBoat(rng, i++, g.box)
      if (f) v.push({ ...f, ...identity(rng, registryCountry(reg)), name: fishingName(rng, reg) })
    }
  }
  regionalCache = v
  return v
}

let displayCache: Vessel[] | null = null

/** Everything drawn on the map: Shenzhen twin fleet plus regional traffic. */
export function displayFleet(): Vessel[] {
  if (!displayCache) displayCache = [...liveFleet(), ...regionalFleet()]
  return displayCache
}

/** Regional position reports for density surfaces. */
export function regionalPings(): AisPing[] {
  const out: AisPing[] = []
  for (const v of regionalFleet()) {
    for (let i = 0; i < v.times.length; i++) {
      const t = v.times[i]
      if (t < 0 || t > DAY) continue
      out.push({ mmsi: v.mmsi, t, lon: v.path[i][0], lat: v.path[i][1], sog: v.speeds[i] })
    }
  }
  return out
}
