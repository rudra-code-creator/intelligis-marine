import WebSocket from 'ws'
import { REGION } from '@/lib/geo/regional'

const STREAM_URL = 'wss://stream.aisstream.io/v0/stream'
const MESSAGE_TYPES = ['PositionReport', 'StandardClassBPositionReport', 'ExtendedClassBPositionReport', 'ShipStaticData', 'StaticDataReport']
/** Keep a track point at most every 2 minutes, and only once the vessel has moved. */
const TRACK_STEP_S = 120
const TRACK_MIN_MOVE_DEG = 0.0005
const TRACK_MAX_POINTS = 180
const VESSEL_TTL_S = 6 * 3600
/** Close the upstream socket when no console has polled for this long. */
const IDLE_CLOSE_MS = 10 * 60_000

export type RelayStatus = 'no-key' | 'connecting' | 'live' | 'reconnecting' | 'error' | 'idle'

interface Track {
  mmsi: number
  name: string
  callsign: string
  imo: number
  shipType: number
  destination: string
  lengthM: number
  lat: number
  lon: number
  sog: number
  cog: number
  heading: number
  nav: number
  /** Epoch seconds of the last position fix. */
  ts: number
  /** Epoch ms of the last change of any kind. */
  updated: number
  /** Flat [lon, lat, epochSeconds, …]. */
  pts: number[]
}

interface Relay {
  ws: WebSocket | null
  status: RelayStatus
  error?: string
  vessels: Map<number, Track>
  msgs: number
  rateSamples: [number, number][]
  connectedAt: number
  lastPoll: number
  retry: number
  reconnectTimer?: ReturnType<typeof setTimeout>
  sweeper?: ReturnType<typeof setInterval>
}

export interface WireVessel {
  mmsi: number
  name: string
  callsign: string
  imo: number
  shipType: number
  destination: string
  lengthM: number
  lat: number
  lon: number
  sog: number
  cog: number
  heading: number
  nav: number
  ts: number
  /** Flat [lon, lat, epochSeconds, …] of track points newer than `since`. */
  pts: number[]
}

export interface RelaySnapshot {
  provider: 'aisstream.io'
  status: RelayStatus
  error?: string
  serverTime: number
  connectedAt: number
  msgs: number
  rate: number
  total: number
  vessels: WireVessel[]
}

const g = globalThis as unknown as { __aisRelay?: Relay }

function relay(): Relay {
  g.__aisRelay ??= { ws: null, status: 'idle', vessels: new Map(), msgs: 0, rateSamples: [], connectedAt: 0, lastPoll: 0, retry: 0 }
  return g.__aisRelay
}

const round = (x: number, d = 5) => Math.round(x * 10 ** d) / 10 ** d

function clean(s: unknown): string {
  return typeof s === 'string' ? s.replace(/@+/g, '').trim() : ''
}

function track(r: Relay, mmsi: number): Track {
  let t = r.vessels.get(mmsi)
  if (!t) {
    t = { mmsi, name: '', callsign: '', imo: 0, shipType: 0, destination: '', lengthM: 0, lat: NaN, lon: NaN, sog: 0, cog: 0, heading: 511, nav: 15, ts: 0, updated: 0, pts: [] }
    r.vessels.set(mmsi, t)
  }
  return t
}

interface PositionPayload {
  Latitude: number
  Longitude: number
  Sog: number
  Cog: number
  TrueHeading: number
  NavigationalStatus?: number
}

interface Dimension {
  A: number
  B: number
}

function onPosition(r: Relay, mmsi: number, shipName: string, p: PositionPayload) {
  if (!(Math.abs(p.Latitude) <= 90 && Math.abs(p.Longitude) <= 180)) return
  const t = track(r, mmsi)
  const now = Date.now()
  const nowS = Math.floor(now / 1000)
  t.lat = round(p.Latitude)
  t.lon = round(p.Longitude)
  t.sog = p.Sog >= 102.2 ? 0 : round(p.Sog, 1)
  t.cog = p.Cog >= 360 ? t.cog : round(p.Cog, 1)
  t.heading = p.TrueHeading
  if (typeof p.NavigationalStatus === 'number') t.nav = p.NavigationalStatus
  if (!t.name && shipName) t.name = shipName
  t.ts = nowS
  t.updated = now
  const n = t.pts.length
  const moved = n === 0 || Math.abs(t.pts[n - 3] - t.lon) + Math.abs(t.pts[n - 2] - t.lat) > TRACK_MIN_MOVE_DEG
  if (n === 0 || (moved && nowS - t.pts[n - 1] >= TRACK_STEP_S)) {
    t.pts.push(t.lon, t.lat, nowS)
    if (t.pts.length > TRACK_MAX_POINTS * 3) t.pts.splice(0, t.pts.length - TRACK_MAX_POINTS * 3)
  }
}

function setLength(t: Track, d: Dimension | undefined) {
  if (d && d.A + d.B > 0) t.lengthM = d.A + d.B
}

function handle(r: Relay, raw: WebSocket.RawData) {
  let msg: { error?: string; MessageType?: string; MetaData?: { MMSI?: number; ShipName?: string }; Message?: Record<string, unknown> }
  try {
    msg = JSON.parse(raw.toString())
  } catch {
    return
  }
  if (msg.error) {
    r.status = 'error'
    r.error = msg.error
    return
  }
  if (r.status !== 'live') {
    r.status = 'live'
    r.error = undefined
    r.retry = 0
    r.connectedAt = Date.now()
  }
  const type = msg.MessageType ?? ''
  const mmsi = msg.MetaData?.MMSI
  const body = msg.Message?.[type]
  if (!mmsi || !body) return
  r.msgs++
  const shipName = clean(msg.MetaData?.ShipName)
  switch (type) {
    case 'PositionReport':
    case 'StandardClassBPositionReport':
    case 'ExtendedClassBPositionReport':
      onPosition(r, mmsi, shipName, body as PositionPayload)
      return
    case 'ShipStaticData': {
      const s = body as { Name?: string; CallSign?: string; ImoNumber?: number; Type?: number; Destination?: string; Dimension?: Dimension }
      const t = track(r, mmsi)
      t.name = clean(s.Name) || t.name || shipName
      t.callsign = clean(s.CallSign) || t.callsign
      t.imo = s.ImoNumber || t.imo
      t.shipType = s.Type || t.shipType
      t.destination = clean(s.Destination) || t.destination
      setLength(t, s.Dimension)
      t.updated = Date.now()
      return
    }
    case 'StaticDataReport': {
      const s = body as { ReportA?: { Valid?: boolean; Name?: string }; ReportB?: { Valid?: boolean; ShipType?: number; CallSign?: string; Dimension?: Dimension } }
      const t = track(r, mmsi)
      if (s.ReportA?.Valid) t.name = clean(s.ReportA.Name) || t.name
      if (s.ReportB?.Valid) {
        t.shipType = s.ReportB.ShipType || t.shipType
        t.callsign = clean(s.ReportB.CallSign) || t.callsign
        setLength(t, s.ReportB.Dimension)
      }
      t.updated = Date.now()
      return
    }
    default:
      return
  }
}

function connect(r: Relay) {
  const key = process.env.AISSTREAM_API_KEY
  if (!key) {
    r.status = 'no-key'
    return
  }
  r.status = r.retry ? 'reconnecting' : 'connecting'
  const [w, s, e, n] = REGION.bbox
  const ws = new WebSocket(STREAM_URL, { perMessageDeflate: true })
  r.ws = ws
  ws.on('open', () => ws.send(JSON.stringify({ APIKey: key, BoundingBoxes: [[[s, w], [n, e]]], FilterMessageTypes: MESSAGE_TYPES })))
  ws.on('message', (data) => handle(r, data))
  ws.on('error', (err) => {
    r.error = err.message
  })
  ws.on('close', (code, reason) => {
    if (r.ws !== ws) return
    r.ws = null
    if (r.status === 'idle') return
    if (reason.length) r.error = reason.toString()
    r.status = r.status === 'error' ? 'error' : 'reconnecting'
    r.retry++
    const delay = Math.min(60_000, 2000 * 2 ** Math.min(5, r.retry)) * (code === 1008 || r.status === 'error' ? 3 : 1)
    r.reconnectTimer = setTimeout(() => {
      r.reconnectTimer = undefined
      if (Date.now() - r.lastPoll < IDLE_CLOSE_MS) connect(r)
      else r.status = 'idle'
    }, delay)
  })
}

function sweep(r: Relay) {
  const cutoff = Math.floor(Date.now() / 1000) - VESSEL_TTL_S
  for (const [mmsi, t] of r.vessels) {
    if (t.ts && t.ts < cutoff) r.vessels.delete(mmsi)
    else if (t.pts.length && t.pts[2] < cutoff) {
      let i = 0
      while (i < t.pts.length && t.pts[i + 2] < cutoff) i += 3
      t.pts.splice(0, i)
    }
  }
  if (r.ws && Date.now() - r.lastPoll > IDLE_CLOSE_MS) {
    r.status = 'idle'
    r.ws.close()
    r.ws = null
  }
}

/** Starts (or keeps alive) the upstream AISStream connection for the regional bounding box. */
export function ensureRelay(): void {
  const r = relay()
  r.lastPoll = Date.now()
  r.sweeper ??= setInterval(() => sweep(r), 60_000)
  if (r.ws || r.reconnectTimer) return
  if (r.status === 'no-key' && !process.env.AISSTREAM_API_KEY) return
  connect(r)
}

/** Vessels changed since `since` (epoch ms); `since = 0` returns everything with full tracks. */
export function relaySnapshot(since: number): RelaySnapshot {
  const r = relay()
  const now = Date.now()
  r.rateSamples.push([now, r.msgs])
  while (r.rateSamples.length > 2 && now - r.rateSamples[0][0] > 15_000) r.rateSamples.shift()
  const [t0, m0] = r.rateSamples[0]
  const rate = now - t0 > 500 ? ((r.msgs - m0) * 1000) / (now - t0) : 0
  const sinceS = since / 1000
  const vessels: WireVessel[] = []
  for (const t of r.vessels.values()) {
    if (t.updated <= since || Number.isNaN(t.lat)) continue
    let i = 0
    if (since) while (i < t.pts.length && t.pts[i + 2] <= sinceS) i += 3
    vessels.push({
      mmsi: t.mmsi,
      name: t.name,
      callsign: t.callsign,
      imo: t.imo,
      shipType: t.shipType,
      destination: t.destination,
      lengthM: t.lengthM,
      lat: t.lat,
      lon: t.lon,
      sog: t.sog,
      cog: t.cog,
      heading: t.heading,
      nav: t.nav,
      ts: t.ts,
      pts: i ? t.pts.slice(i) : t.pts,
    })
  }
  return { provider: 'aisstream.io', status: r.status, error: r.error, serverTime: now, connectedAt: r.connectedAt, msgs: r.msgs, rate: Math.round(rate * 10) / 10, total: r.vessels.size, vessels }
}
