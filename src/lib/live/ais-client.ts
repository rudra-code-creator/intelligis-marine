import type { LngLat } from '@/lib/geo/region'
import type { VesselType } from '@/lib/sim/ais'
import { useConsole } from '@/store/console'
import type { AisStatus } from '@/store/console'
import type { RelaySnapshot } from './ais-relay'

const POLL_MS = 3000
const POLL_IDLE_MS = 15000
/** Vessels silent for longer than this are hidden from the live picture. */
const HIDE_AFTER_S = 45 * 60
const STALE_AFTER_S = 10 * 60
const DEAD_RECKON_MAX_S = 300
const TRAIL_WINDOW_S = 2 * 3600

export interface LiveTrack {
  mmsi: string
  name: string
  callsign: string
  imo: number
  shipType: number
  type: VesselType
  flag: string
  destination: string
  lengthM: number
  lat: number
  lon: number
  sog: number
  cog: number
  heading: number
  nav: number
  /** Epoch seconds of the last position fix (server clock). */
  ts: number
  path: LngLat[]
  times: number[]
}

export interface LiveFix {
  v: LiveTrack
  pos: LngLat
  heading: number
  ageS: number
  stale: boolean
}

const vessels = new Map<string, LiveTrack>()
let version = 0
let since = 0
let clockOffsetMs = 0
let timer: ReturnType<typeof setTimeout> | null = null
let running = false
let synced = false
let trailCache: { version: number; data: { mmsi: string; path: LngLat[]; type: VesselType }[] } = { version: -1, data: [] }

/** AIS ship-type code (ITU-R M.1371) to display class. */
export function vesselTypeFromAis(code: number, name: string): VesselType {
  if (/\bLNG\b/.test(name)) return 'lng'
  if (code === 30) return 'fishing'
  if (code === 31 || code === 32 || code === 52 || code === 50 || code === 53) return 'tug'
  if (code === 33) return 'dredger'
  if (code >= 40 && code <= 49) return 'ferry'
  if (code >= 60 && code <= 69) return 'passenger'
  if (code >= 70 && code <= 79) return 'cargo'
  if (code >= 80 && code <= 89) return 'tanker'
  return 'other'
}

const MID_FLAGS: [number, number, string][] = [
  [412, 414, 'CN'], [477, 477, 'HK'], [453, 453, 'MO'], [416, 416, 'TW'], [574, 574, 'VN'], [563, 566, 'SG'], [533, 533, 'MY'], [525, 525, 'ID'],
  [548, 548, 'PH'], [567, 567, 'TH'], [431, 432, 'JP'], [440, 441, 'KR'], [351, 357, 'PA'], [370, 373, 'PA'], [636, 637, 'LR'], [538, 538, 'MH'],
  [209, 212, 'CY'], [215, 215, 'MT'], [229, 229, 'MT'], [248, 249, 'MT'], [256, 256, 'MT'], [232, 235, 'GB'], [244, 246, 'NL'], [219, 220, 'DK'],
  [257, 259, 'NO'], [308, 311, 'BS'], [341, 341, 'KN'], [503, 503, 'AU'], [366, 369, 'US'], [419, 419, 'IN'], [511, 511, 'PW'], [667, 667, 'SL'],
]

export function flagFromMmsi(mmsi: string): string {
  const mid = Number(mmsi.slice(0, 3))
  return MID_FLAGS.find(([a, b]) => mid >= a && mid <= b)?.[2] ?? '—'
}

const NAV_STATUS = ['Under way (engine)', 'At anchor', 'Not under command', 'Restricted manoeuvrability', 'Constrained by draught', 'Moored', 'Aground', 'Engaged in fishing', 'Under way (sailing)']

export function navStatusLabel(code: number): string {
  return NAV_STATUS[code] ?? 'Not reported'
}

export function liveVessel(mmsi: string): LiveTrack | undefined {
  return vessels.get(mmsi)
}

export function liveVersion(): number {
  return version
}

export function serverNowS(): number {
  return (Date.now() + clockOffsetMs) / 1000
}

function merge(snap: RelaySnapshot) {
  for (const w of snap.vessels) {
    const mmsi = String(w.mmsi)
    const name = w.name || `MMSI ${mmsi}`
    let v = vessels.get(mmsi)
    if (!v) {
      v = { mmsi, name, callsign: '', imo: 0, shipType: 0, type: 'other', flag: flagFromMmsi(mmsi), destination: '', lengthM: 0, lat: w.lat, lon: w.lon, sog: 0, cog: 0, heading: 511, nav: 15, ts: 0, path: [], times: [] }
      vessels.set(mmsi, v)
    }
    v.name = name
    v.callsign = w.callsign
    v.imo = w.imo
    v.shipType = w.shipType
    v.type = vesselTypeFromAis(w.shipType, name)
    v.destination = w.destination
    v.lengthM = w.lengthM
    v.lat = w.lat
    v.lon = w.lon
    v.sog = w.sog
    v.cog = w.cog
    v.heading = w.heading
    v.nav = w.nav
    v.ts = w.ts
    const lastT = v.times.length ? v.times[v.times.length - 1] : -Infinity
    for (let i = 0; i < w.pts.length; i += 3) {
      if (w.pts[i + 2] <= lastT) continue
      v.path.push([w.pts[i], w.pts[i + 1]])
      v.times.push(w.pts[i + 2])
    }
  }
  const cutoff = snap.serverTime / 1000 - 6 * 3600
  for (const [mmsi, v] of vessels) if (v.ts < cutoff) vessels.delete(mmsi)
  if (snap.vessels.length) version++
}

function syncClockToRealTime() {
  const st = useConsole.getState()
  const cst = ((Date.now() / 1000 + 8 * 3600) % 86400 + 86400) % 86400
  st.setT(cst)
  st.setSpeed(1)
  st.setPlaying(true)
}

async function poll() {
  let status: AisStatus = 'offline'
  try {
    const res = await fetch(`/api/ais/live?since=${since}`, { cache: 'no-store' })
    if (!res.ok) throw new Error(`relay HTTP ${res.status}`)
    const snap = (await res.json()) as RelaySnapshot
    clockOffsetMs = snap.serverTime - Date.now()
    merge(snap)
    since = snap.serverTime - 1500
    status = snap.status
    const now = snap.serverTime / 1000
    let visible = 0
    for (const v of vessels.values()) if (now - v.ts < HIDE_AFTER_S) visible++
    useConsole.getState().setAis({ status, error: snap.error, total: snap.total, visible, rate: snap.rate, updatedAt: Date.now() })
    if (status === 'live' && visible > 0 && !synced && useConsole.getState().aisMode === 'live') {
      synced = true
      syncClockToRealTime()
    }
  } catch (e) {
    useConsole.getState().setAis({ status: 'offline', error: e instanceof Error ? e.message : 'relay unreachable' })
  }
  if (running) timer = setTimeout(poll, status === 'live' || status === 'connecting' || status === 'reconnecting' ? POLL_MS : POLL_IDLE_MS)
}

export function startLiveAis() {
  if (running) return
  running = true
  void poll()
}

export function stopLiveAis() {
  running = false
  synced = false
  if (timer) clearTimeout(timer)
  timer = null
}

/** Current positions, dead-reckoned from the last fix along course over ground. */
export function liveFixes(): LiveFix[] {
  const now = serverNowS()
  const out: LiveFix[] = []
  for (const v of vessels.values()) {
    const ageS = now - v.ts
    if (ageS > HIDE_AFTER_S) continue
    const course = v.heading < 360 ? v.heading : v.cog
    let pos: LngLat = [v.lon, v.lat]
    if (v.sog >= 0.5 && ageS < STALE_AFTER_S) {
      const km = (v.sog * 1.852 * Math.min(ageS, DEAD_RECKON_MAX_S)) / 3600
      const c = (v.cog * Math.PI) / 180
      pos = [v.lon + (Math.sin(c) * km) / (111.32 * Math.cos((v.lat * Math.PI) / 180)), v.lat + (Math.cos(c) * km) / 110.574]
    }
    out.push({ v, pos, heading: course, ageS, stale: ageS > STALE_AFTER_S })
  }
  return out
}

/** Recent track lines, rebuilt only when new data arrives. */
export function liveTrails(): { mmsi: string; path: LngLat[]; type: VesselType }[] {
  if (trailCache.version === version) return trailCache.data
  const cutoff = serverNowS() - TRAIL_WINDOW_S
  const data: { mmsi: string; path: LngLat[]; type: VesselType }[] = []
  for (const v of vessels.values()) {
    let i = 0
    while (i < v.times.length && v.times[i] < cutoff) i++
    const path = v.path.slice(i)
    if (path.length > 1) data.push({ mmsi: v.mmsi, path: [...path, [v.lon, v.lat]], type: v.type })
  }
  trailCache = { version, data }
  return data
}
