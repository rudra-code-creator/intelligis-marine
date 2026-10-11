import { ZONES, pointInRing, zoneById } from '@/lib/geo/region'
import type { LngLat } from '@/lib/geo/region'
import { DAY, formatClock, liveFleet, vesselStateAt } from './ais'
import { readSensor, sensorById } from './sensors'

export type AgentId = 'mpa-sentinel' | 'dark-watch' | 'surge-watch' | 'congestion' | 'sea-state'

export interface AgentDef {
  id: AgentId
  name: string
  nameZh: string
  description: string
  cadence: string
  query: string
}

export const AGENTS: AgentDef[] = [
  { id: 'mpa-sentinel', name: 'MPA Sentinel', nameZh: '保护区哨兵', description: 'Slow-moving vessels inside marine protected areas for > 90 min', cadence: 'every AIS report', query: 'Show me every vessel that loitered inside the marine protected area for more than two hours last month.' },
  { id: 'dark-watch', name: 'Dark-Vessel Watch', nameZh: '暗船监视', description: 'AIS silence > 60 min across fused terrestrial + satellite feeds', cadence: '1 min', query: 'Which vessels went dark for more than 3 hours in the last 24 hours?' },
  { id: 'surge-watch', name: 'Surge Watch', nameZh: '风暴潮监视', description: 'Tide-gauge residual vs astronomical prediction > 0.30 m', cadence: '1 min', query: 'Which berths and coastal assets are exposed to a 1-in-100-year storm surge under +0.5 m sea level rise?' },
  { id: 'sea-state', name: 'Sea-State Monitor', nameZh: '海况监测', description: 'Significant wave height > 1.6 m at any wave buoy', cadence: '10 min', query: 'Which berths and coastal assets are exposed to a 1-in-10-year storm surge?' },
  { id: 'congestion', name: 'Port Congestion', nameZh: '港口拥堵', description: 'Anchorage queue ≥ 6 vessels at Mirs Bay', cadence: '10 min', query: 'What was berth utilisation and anchorage waiting time at Yantian last week?' },
]

export interface Alert {
  id: string
  agent: AgentId
  t: number
  severity: 'info' | 'warning' | 'critical'
  title: string
  detail: string
  position: LngLat
  mmsi?: string
  sensorId?: string
}

let cache: Alert[] | null = null

export function scheduledAlerts(): Alert[] {
  if (cache) return cache
  const out: Alert[] = []
  const fleet = liveFleet()
  const mpas = ZONES.filter((z) => z.kind === 'mpa')

  for (const v of fleet) {
    for (const z of mpas) {
      let since: number | null = null
      for (let t = 0; t <= DAY; t += 300) {
        const s = vesselStateAt(v, t)
        const inside = s && !s.dark && s.sog < 3 && pointInRing(s.pos, z.ring)
        if (inside) {
          since ??= t
          if (t - since >= 5400) {
            out.push({ id: `mpa-${v.mmsi}-${z.id}`, agent: 'mpa-sentinel', t, severity: 'critical', title: `${v.name} loitering in ${z.name}`, detail: `${v.type} · MMSI ${v.mmsi} · inside since ${formatClock(since)} · ${s.sog.toFixed(1)} kn`, position: s.pos, mmsi: v.mmsi })
            break
          }
        } else since = null
      }
    }
    for (const [g0, g1] of v.gaps) {
      if (g1 - g0 < 3600) continue
      const s = vesselStateAt(v, g0)
      if (!s) continue
      out.push({ id: `dark-${v.mmsi}-${g0}`, agent: 'dark-watch', t: g0 + 3600, severity: 'warning', title: `${v.name} went dark`, detail: `${v.type} · MMSI ${v.mmsi} · last report ${formatClock(g0)} · ${s.sog.toFixed(1)} kn heading ${Math.round(s.heading)}°`, position: s.pos, mmsi: v.mmsi })
    }
  }

  const yt = sensorById('tg-yantian')!
  for (let t = 0; t <= DAY; t += 60) {
    const r = readSensor(yt, t)
    if (r.waterLevelMsl - r.predictedMsl > 0.3) {
      out.push({ id: 'surge-yantian', agent: 'surge-watch', t, severity: 'critical', title: 'Surge residual +0.30 m at Yantian', detail: `Observed ${r.waterLevelRaw.toFixed(2)} m CD vs predicted ${(r.predictedMsl + 1.52).toFixed(2)} m CD · typhoon swell building`, position: yt.position, sensorId: yt.id })
      break
    }
  }
  const db = sensorById('wb-dapeng')!
  for (let t = 0; t <= DAY; t += 600) {
    const r = readSensor(db, t)
    if (r.hs > 1.6) {
      out.push({ id: 'seastate-dapeng', agent: 'sea-state', t, severity: 'warning', title: `Hs ${r.hs.toFixed(1)} m at Dapeng Bay buoy`, detail: `Wind ${r.wind.toFixed(1)} m/s · small-craft advisory threshold exceeded`, position: db.position, sensorId: db.id })
      break
    }
  }

  const anch = zoneById('anch-mirs')!
  let lastAlert = -Infinity
  for (let t = 0; t <= DAY; t += 600) {
    let n = 0
    for (const v of fleet) {
      const s = vesselStateAt(v, t)
      if (s && s.sog < 1 && pointInRing(s.pos, anch.ring)) n++
    }
    if (n >= 6 && t - lastAlert > 6 * 3600) {
      lastAlert = t
      out.push({ id: `congestion-${t}`, agent: 'congestion', t, severity: 'info', title: `${n} vessels queued at Mirs Bay anchorage`, detail: 'Yantian berth demand exceeds availability · expected wait > 4 h', position: [114.39, 22.51] })
    }
  }

  out.sort((a, b) => a.t - b.t)
  cache = out
  return out
}
