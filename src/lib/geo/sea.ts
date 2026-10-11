import data from '@/data/sea-routes.json'
import { TRAFFIC_CORRIDORS } from './regional'
import type { RegionalPort } from './regional'
import type { LngLat } from './region'
import { chaikin, decodeTrack, maskReader } from './sea-codec'
import type { SeaTrack, WaterMask } from './sea-codec'

const index = new Map(data.ids.map((id, i) => [id, i]))
const encoded = data.routes as Record<string, string>
const approaches = data.approaches as unknown as Record<string, LngLat[]>
const cache = new Map<string, SeaTrack>()

/** Smoothed, coastline-aware track between two pilot stations / gateways (ids from REGIONAL_PORTS and GATEWAYS). */
export function seaTrack(from: string, to: string): SeaTrack | null {
  const a = index.get(from), b = index.get(to)
  if (a === undefined || b === undefined || a === b) return null
  const key = a < b ? `${a}.${b}` : `${b}.${a}`
  let t = cache.get(key)
  if (!t) {
    const enc = encoded[key]
    if (!enc) return null
    t = chaikin(decodeTrack(enc))
    cache.set(key, t)
  }
  return a < b ? t : { pts: [...t.pts].reverse(), clear: [...t.clear].reverse() }
}

/** Pilot station → berth fairway that stays in water. */
export function portApproach(port: RegionalPort): LngLat[] {
  return approaches[port.id] ?? port.approach
}

export const isWater: (p: LngLat) => boolean = maskReader(data.mask as WaterMask)

const LANE_LINES = TRAFFIC_CORRIDORS.map((c) => ({ id: c.id, name: c.name, path: chaikin({ pts: c.path, clear: c.path.map(() => 0) }).pts }))

/** Established lanes for the map, smoothed like the tracks that follow them. */
export function laneLines(): { id: string; name: string; path: LngLat[] }[] {
  return LANE_LINES
}
