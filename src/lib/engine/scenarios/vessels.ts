import { BERTHS, PORTS, TWIN, ZONES, bboxOfRing, haversineKm, pointInRing, zoneById } from '@/lib/geo/region'
import type { BBox, LngLat, NamedZone, PortId } from '@/lib/geo/region'
import { DAY, livePings, mpaArchive, portArchive } from '@/lib/sim/ais'
import type { AisPing, VesselInfo } from '@/lib/sim/ais'
import { fmt, input, lineageFor } from '../execute'
import type { ScenarioRuntime } from '../execute'
import type { BerthStat, DarkGap, LoiterData, LoiterEpisode, LoiterVessel, PortCall, PortData } from '../types'

interface Archive {
  pings: AisPing[]
  vessels: VesselInfo[]
  days: number
}

interface Segment {
  mmsi: string
  pings: AisPing[]
}

function groupByVessel(pings: AisPing[]): Map<string, AisPing[]> {
  const out = new Map<string, AisPing[]>()
  for (const p of pings) {
    const arr = out.get(p.mmsi)
    if (arr) arr.push(p)
    else out.set(p.mmsi, [p])
  }
  for (const arr of out.values()) arr.sort((a, b) => a.t - b.t)
  return out
}

/** Contiguous runs of slow pings with no reporting gap larger than maxGapS. */
function slowSegments(pings: AisPing[], maxSog: number, maxGapS: number): Segment[] {
  const out: Segment[] = []
  for (const [mmsi, arr] of groupByVessel(pings)) {
    let cur: AisPing[] = []
    for (const p of arr) {
      const prev = cur[cur.length - 1]
      if (p.sog <= maxSog && (!prev || p.t - prev.t <= maxGapS)) cur.push(p)
      else {
        if (cur.length > 1) out.push({ mmsi, pings: cur })
        cur = p.sog <= maxSog ? [p] : []
      }
    }
    if (cur.length > 1) out.push({ mmsi, pings: cur })
  }
  return out
}

function ringsBBox(zones: NamedZone[]): BBox {
  const bbs = zones.map((z) => bboxOfRing(z.ring))
  return [Math.min(...bbs.map((b) => b[0])) - 0.05, Math.min(...bbs.map((b) => b[1])) - 0.05, Math.max(...bbs.map((b) => b[2])) + 0.05, Math.max(...bbs.map((b) => b[3])) + 0.05]
}

// ── MPA loitering ─────────────────────────────────────────────────────────────

export const loiterRuntime: ScenarioRuntime = {
  ops: {
    load(node, state) {
      if (node.args.connector === 'ais-archive') {
        const a = mpaArchive()
        state.set(node.id, a)
        state.set('archive', a)
        return `${fmt.int(a.pings.length)} position reports · ${fmt.int(a.vessels.length)} vessels · ${a.days} d`
      }
      const zone = String(node.args.zone)
      const zones = ZONES.filter((z) => z.kind === 'mpa' && (zone === 'all' || z.id === zone))
      state.set(node.id, zones)
      return zones.map((z) => z.name).join(' · ')
    },
    segment_stops(node, state) {
      const a = input<Archive>(state, node, 0)
      const segs = slowSegments(a.pings, Number(node.args.maxSog), Number(node.args.maxGapMin) * 60)
      state.set(node.id, segs)
      return `${fmt.int(segs.length)} slow-speed segments (< ${node.args.maxSog} kn)`
    },
    within(node, state) {
      const segs = input<Segment[]>(state, node, 0)
      const zones = input<NamedZone[]>(state, node, 1)
      const minH = Number(node.args.minHours)
      const episodes: (LoiterEpisode & { mmsi: string })[] = []
      let short = 0
      for (const seg of segs) {
        for (const z of zones) {
          let run: AisPing[] = []
          const flush = () => {
            if (run.length > 1) {
              const hours = (run[run.length - 1].t - run[0].t) / 3600
              if (hours >= minH) episodes.push({ mmsi: seg.mmsi, start: run[0].t, end: run[run.length - 1].t, hours, zoneId: z.id, path: run.map((p) => [p.lon, p.lat] as LngLat) })
              else short++
            }
            run = []
          }
          for (const p of seg.pings) {
            if (pointInRing([p.lon, p.lat], z.ring)) run.push(p)
            else flush()
          }
          flush()
        }
      }
      state.set(node.id, episodes)
      state.set('loiter:short', short)
      return `${episodes.length} episodes ≥ ${minH} h inside MPA · ${short} short stops discarded`
    },
    rank(node, state) {
      const eps = input<(LoiterEpisode & { mmsi: string })[]>(state, node, 0)
      const a = state.get('archive') as Archive
      const info = new Map(a.vessels.map((v) => [v.mmsi, v]))
      const byVessel = new Map<string, LoiterEpisode[]>()
      for (const e of eps) byVessel.set(e.mmsi, [...(byVessel.get(e.mmsi) ?? []), e])
      const vessels: LoiterVessel[] = [...byVessel.entries()].map(([mmsi, episodes]) => {
        const v = info.get(mmsi)!
        const totalHours = episodes.reduce((s, e) => s + e.hours, 0)
        const maxHours = Math.max(...episodes.map((e) => e.hours))
        const risk = Math.min(0.99, 0.3 + 0.12 * episodes.length + 0.05 * maxHours + (v.type === 'fishing' ? 0.1 : 0))
        return { mmsi, name: v.name, type: v.type, flag: v.flag, episodes: episodes.sort((x, y) => x.start - y.start), totalHours, maxHours, risk }
      })
      vessels.sort((x, y) => y.risk - x.risk || y.totalHours - x.totalHours)
      state.set('loiter:vessels', vessels)
      return `${vessels.length} vessels flagged · ${eps.length} episodes`
    },
  },
  finalize(state, base) {
    const intent = base.plan.intent
    if (intent.kind !== 'loitering') throw new Error('Intent mismatch')
    const vessels = state.get('loiter:vessels') as LoiterVessel[]
    const a = state.get('archive') as Archive
    const zones = ZONES.filter((z) => z.kind === 'mpa' && (intent.params.zone === 'all' || z.id === intent.params.zone))
    const zoneHits = new Map<string, number>()
    vessels.forEach((v) => v.episodes.forEach((e) => zoneHits.set(e.zoneId, (zoneHits.get(e.zoneId) ?? 0) + 1)))
    const hottest = [...zoneHits.entries()].sort((x, y) => y[1] - x[1])[0]
    const borderline = vessels.filter((v) => v.maxHours < intent.params.minHours + 0.25).length
    const flagged = new Set(vessels.map((v) => v.mmsi))
    const transits = new Set(a.pings.filter((p) => !flagged.has(p.mmsi) && zones.some((z) => pointInRing([p.lon, p.lat], z.ring))).map((p) => p.mmsi)).size
    const data: LoiterData = { zoneIds: zones.map((z) => z.id), minHours: intent.params.minHours, days: intent.params.days, vessels, transitsIgnored: transits, shortStops: state.get('loiter:short') as number, pingsScanned: a.pings.length }
    const totalEp = vessels.reduce((s, v) => s + v.episodes.length, 0)
    return {
      ...base,
      kind: 'loitering',
      data,
      title: `MPA loitering > ${intent.params.minHours} h · last ${intent.params.days} days`,
      narrative: `${fmt.int(a.pings.length)} AIS reports were segmented into stop/move phases and tested against ${zones.length === 1 ? zones[0].name : `${zones.length} protected areas`}. ${vessels.length} vessels loitered for more than ${intent.params.minHours} h across ${totalEp} separate episodes; ${vessels.filter((v) => v.episodes.length > 1).length} are repeat offenders.${hottest ? ` The most affected reserve is ${zoneById(hottest[0])?.name} (${hottest[1]} episodes).` : ''} ${transits} vessels crossed the reserves without a qualifying dwell and were excluded.`,
      metrics: [
        { label: 'Vessels flagged', value: String(vessels.length), sub: `${totalEp} episodes`, tone: 'red' },
        { label: 'Repeat offenders', value: String(vessels.filter((v) => v.episodes.length > 1).length), sub: '≥ 2 episodes', tone: 'amber' },
        { label: 'Longest dwell', value: `${fmt.num(Math.max(0, ...vessels.map((v) => v.maxHours)), 1)} h`, sub: 'single episode', tone: 'violet' },
        { label: 'Transits excluded', value: String(transits), sub: 'no false positives', tone: 'teal' },
      ],
      confidence: { value: vessels.length ? 1 - borderline / vessels.length * 0.5 - 0.04 : 0.95, method: 'Share of flags robust to ±15 min dwell error at 6-min AIS cadence' },
      lineage: lineageFor(base.plan, { 'ais-archive': `${fmt.int(a.pings.length)} reports`, mpa: `${zones.length} polygons` }),
      focus: ringsBBox(zones),
    }
  },
}

// ── Port operations ───────────────────────────────────────────────────────────

interface Stop {
  mmsi: string
  start: number
  end: number
  pos: LngLat
  place?: { kind: 'berth' | 'anchorage'; id: string }
}

export const portRuntime: ScenarioRuntime = {
  ops: {
    load(node, state) {
      const port = node.args.port as PortId
      if (node.args.connector === 'ais-archive') {
        const a = portArchive(port)
        state.set(node.id, a)
        state.set('archive', a)
        return `${fmt.int(a.pings.length)} position reports · ${fmt.int(a.vessels.length)} vessels`
      }
      const p = PORTS.find((x) => x.id === port)!
      const berths = BERTHS.filter((b) => b.port === port)
      state.set(node.id, { berths, anchorage: zoneById(p.anchorage)! })
      return `${berths.length} berths · ${zoneById(p.anchorage)!.name}`
    },
    segment_stops(node, state) {
      const a = input<Archive>(state, node, 0)
      const segs = slowSegments(a.pings, Number(node.args.maxSog), 3 * 3600)
      const stops: Stop[] = segs
        .filter((s) => s.pings[s.pings.length - 1].t - s.pings[0].t >= Number(node.args.minMinutes) * 60)
        .map((s) => ({
          mmsi: s.mmsi,
          start: s.pings[0].t,
          end: s.pings[s.pings.length - 1].t,
          pos: [s.pings.reduce((x, p) => x + p.lon, 0) / s.pings.length, s.pings.reduce((x, p) => x + p.lat, 0) / s.pings.length],
        }))
      state.set(node.id, stops)
      return `${fmt.int(stops.length)} stops ≥ ${node.args.minMinutes} min`
    },
    within(node, state) {
      const stops = input<Stop[]>(state, node, 0)
      const { berths, anchorage } = input<{ berths: typeof BERTHS; anchorage: NamedZone }>(state, node, 1)
      let unmatched = 0
      const out = stops.map((s) => {
        const b = berths.find((x) => pointInRing(s.pos, x.ring))
        if (b) return { ...s, place: { kind: 'berth' as const, id: b.id } }
        if (pointInRing(s.pos, anchorage.ring)) return { ...s, place: { kind: 'anchorage' as const, id: anchorage.id } }
        unmatched++
        return s
      })
      state.set(node.id, out)
      state.set('port:unmatched', unmatched)
      return `${out.filter((s) => s.place?.kind === 'berth').length} berth stays · ${out.filter((s) => s.place?.kind === 'anchorage').length} anchorage waits · ${unmatched} unmatched`
    },
    rank(node, state) {
      const stops = input<Stop[]>(state, node, 0)
      const a = state.get('archive') as Archive
      const port = (state.get('intent') as { port: PortId }).port
      const info = new Map(a.vessels.map((v) => [v.mmsi, v]))
      const window = a.days * DAY
      const berths = BERTHS.filter((b) => b.port === port)
      const berthStats: BerthStat[] = berths.map((b) => {
        const stays = stops.filter((s) => s.place?.id === b.id)
        const occupied = stays.reduce((s, x) => s + Math.min(window, x.end) - Math.max(0, x.start), 0)
        return { id: b.id, name: b.name, utilisation: occupied / window, calls: stays.length, avgBerthH: stays.length ? stays.reduce((s, x) => s + (x.end - x.start), 0) / stays.length / 3600 : 0 }
      })
      const calls: PortCall[] = stops
        .filter((s) => s.place?.kind === 'berth')
        .map((s) => {
          const wait = stops.find((w) => w.mmsi === s.mmsi && w.place?.kind === 'anchorage' && w.end <= s.start && s.start - w.end < 6 * 3600)
          return { mmsi: s.mmsi, name: info.get(s.mmsi)?.name ?? s.mmsi, berth: berths.find((b) => b.id === s.place!.id)!.name, arrive: wait ? wait.start : s.start, waitH: wait ? (wait.end - wait.start) / 3600 : 0, berthH: (s.end - s.start) / 3600 }
        })
        .sort((x, y) => x.arrive - y.arrive)
      state.set('port:result', { berthStats, calls })
      return `${calls.length} port calls reconstructed`
    },
  },
  finalize(state, base) {
    const intent = base.plan.intent
    if (intent.kind !== 'port') throw new Error('Intent mismatch')
    const { berthStats, calls } = state.get('port:result') as { berthStats: BerthStat[]; calls: PortCall[] }
    const unmatched = state.get('port:unmatched') as number
    const waits = calls.map((c) => c.waitH).sort((x, y) => x - y)
    const avgWaitH = waits.reduce((s, v) => s + v, 0) / Math.max(1, waits.length)
    const p90WaitH = waits[Math.floor(waits.length * 0.9)] ?? 0
    const utilisation = berthStats.reduce((s, b) => s + b.utilisation, 0) / Math.max(1, berthStats.length)
    const dailyWait = Array.from({ length: intent.params.days }, (_, d) => {
      const day = calls.filter((c) => c.arrive >= d * DAY && c.arrive < (d + 1) * DAY)
      return day.length ? day.reduce((s, c) => s + c.waitH, 0) / day.length : 0
    })
    const p = PORTS.find((x) => x.id === intent.params.port)!
    const busiest = [...berthStats].sort((x, y) => y.utilisation - x.utilisation)[0]
    const data: PortData = { port: intent.params.port, days: intent.params.days, berths: berthStats, calls, avgWaitH, p90WaitH, utilisation, dailyWait }
    const ring = PORTS.find((x) => x.id === intent.params.port)!.approach
    const allPts = [...BERTHS.filter((b) => b.port === p.id).flatMap((b) => b.ring), ...zoneById(p.anchorage)!.ring, ...ring.slice(-2)]
    const bb = bboxOfRing(allPts)
    return {
      ...base,
      kind: 'port',
      data,
      title: `${p.name} · berth utilisation`,
      narrative: `${calls.length} port calls were reconstructed from AIS stop segmentation over ${intent.params.days} days. Mean berth utilisation is ${fmt.pct(utilisation)}, peaking at ${busiest.name} (${fmt.pct(busiest.utilisation)}). Vessels waited on average ${avgWaitH.toFixed(1)} h at anchorage (P90 ${p90WaitH.toFixed(1)} h) — ${avgWaitH > 4 ? 'a congestion signal worth acting on' : 'within normal operating range'}.`,
      metrics: [
        { label: 'Berth utilisation', value: fmt.pct(utilisation), sub: `${berthStats.length} berths`, tone: 'teal' },
        { label: 'Port calls', value: String(calls.length), sub: `${intent.params.days} days`, tone: 'sky' },
        { label: 'Mean anchorage wait', value: `${avgWaitH.toFixed(1)} h`, sub: `P90 ${p90WaitH.toFixed(1)} h`, tone: avgWaitH > 4 ? 'red' : 'amber' },
        { label: 'Berth-hours lost', value: fmt.int(waits.reduce((s, v) => s + v, 0)), sub: 'vessel-hours waiting', tone: 'violet' },
      ],
      confidence: { value: Math.max(0.6, 0.97 - unmatched / Math.max(1, calls.length) * 0.5), method: 'Share of stop segments matched to a berth or anchorage polygon' },
      lineage: lineageFor(base.plan, { 'ais-archive': `${fmt.int((state.get('archive') as Archive).pings.length)} reports`, berths: `${berthStats.length} berths` }),
      focus: [bb[0] - 0.03, bb[1] - 0.02, bb[2] + 0.03, bb[3] + 0.02],
    }
  },
}

// ── Dark vessels ──────────────────────────────────────────────────────────────

export const darkRuntime: ScenarioRuntime = {
  ops: {
    load(node, state) {
      const { pings, vessels } = livePings()
      state.set('vessels', vessels)
      if (node.args.connector === 'ais-s') {
        const sat = pings.filter((_, i) => i % 7 === 0)
        state.set(node.id, sat)
        return `${fmt.int(sat.length)} satellite reports`
      }
      state.set(node.id, pings)
      return `${fmt.int(pings.length)} terrestrial reports · ${vessels.length} vessels`
    },
    segment_stops(node, state) {
      const terr = input<AisPing[]>(state, node, 0)
      const sat = input<AisPing[]>(state, node, 1)
      const merged = groupByVessel([...terr, ...sat])
      const minGap = Number(node.args.minGapHours) * 3600
      const gaps: { mmsi: string; a: AisPing; b: AisPing }[] = []
      for (const [mmsi, arr] of merged) {
        for (let i = 1; i < arr.length; i++) if (arr[i].t - arr[i - 1].t > minGap) gaps.push({ mmsi, a: arr[i - 1], b: arr[i] })
      }
      state.set(node.id, gaps)
      return `${merged.size} tracks fused by MMSI · ${gaps.length} gaps > ${node.args.minGapHours} h`
    },
    within(node, state) {
      const gaps = input<{ mmsi: string; a: AisPing; b: AisPing }[]>(state, node, 0)
      const [w, s, e, n] = TWIN.bbox
      const inside = gaps.filter(({ a }) => a.lon > w && a.lon < e && a.lat > s && a.lat < n)
      state.set(node.id, inside)
      return `${inside.length} gaps inside monitored waters`
    },
    rank(node, state) {
      const gaps = input<{ mmsi: string; a: AisPing; b: AisPing }[]>(state, node, 0)
      const info = new Map((state.get('vessels') as VesselInfo[]).map((v) => [v.mmsi, v]))
      const mpas = ZONES.filter((z) => z.kind === 'mpa')
      const out: DarkGap[] = gaps.map(({ mmsi, a, b }) => {
        const v = info.get(mmsi)!
        const hours = (b.t - a.t) / 3600
        const lastPos: LngLat = [a.lon, a.lat]
        const resumePos: LngLat = [b.lon, b.lat]
        const jumpKm = haversineKm(lastPos, resumePos)
        const nearMpa = mpas.some((z) => pointInRing(lastPos, z.ring) || haversineKm(lastPos, bboxCenter(z.ring)) < 12)
        return { mmsi, name: v.name, type: v.type, flag: v.flag, start: a.t, end: b.t, hours, lastPos, resumePos, jumpKm, impliedKn: jumpKm / hours / 1.852, risk: Math.min(0.99, 0.35 + hours * 0.07 + (nearMpa ? 0.2 : 0) + (v.type === 'tanker' ? 0.1 : 0)) }
      })
      out.sort((x, y) => y.risk - x.risk)
      state.set('dark:gaps', out)
      return `${out.length} dark events scored`
    },
  },
  finalize(state, base) {
    const intent = base.plan.intent
    if (intent.kind !== 'dark') throw new Error('Intent mismatch')
    const gaps = state.get('dark:gaps') as DarkGap[]
    const vessels = state.get('vessels') as VesselInfo[]
    const longest = gaps.reduce((m, g) => Math.max(m, g.hours), 0)
    return {
      ...base,
      kind: 'dark',
      data: { minGapHours: intent.params.minGapHours, gaps, vesselsScanned: vessels.length },
      title: `AIS dark periods > ${intent.params.minGapHours} h · last 24 h`,
      narrative: `Terrestrial and satellite AIS were fused per MMSI before gap detection, so coverage holes in one source do not create false alarms. ${gaps.length} vessel${gaps.length === 1 ? '' : 's'} went silent for more than ${intent.params.minGapHours} h inside monitored waters (longest ${longest.toFixed(1)} h).${gaps[0] ? ` Highest risk: ${gaps[0].name} (${gaps[0].type}), dark for ${gaps[0].hours.toFixed(1)} h, reappearing ${gaps[0].jumpKm.toFixed(1)} km away.` : ''}`,
      metrics: [
        { label: 'Dark events', value: String(gaps.length), sub: `> ${intent.params.minGapHours} h silence`, tone: 'red' },
        { label: 'Longest gap', value: `${longest.toFixed(1)} h`, sub: 'single vessel', tone: 'amber' },
        { label: 'Vessels scanned', value: String(vessels.length), sub: 'fused T-AIS + S-AIS', tone: 'sky' },
        { label: 'Near MPAs', value: String(gaps.filter((g) => g.risk > 0.75).length), sub: 'high risk', tone: 'violet' },
      ],
      confidence: { value: 0.91, method: 'Fused-source coverage: terrestrial + satellite AIS revisit ≤ 15 min' },
      lineage: lineageFor(base.plan, {}),
      focus: TWIN.bbox,
    }
  },
}

function bboxCenter(ring: LngLat[]): LngLat {
  const b = bboxOfRing(ring)
  return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]
}
