import { cellToLatLng, getHexagonAreaAvg, gridDisk, latLngToCell, polygonToCells, UNITS } from 'h3-js'
import { LANES, SITING_BBOX, ZONES, distanceToPolylineKm, pointInRing } from '@/lib/geo/region'
import type { BBox, LngLat } from '@/lib/geo/region'
import { loadDem, pixelSizeM, sampleDem } from '@/lib/fabric/dem'
import type { DemGrid } from '@/lib/fabric/dem'
import { livePings } from '@/lib/sim/ais'
import type { AisPing } from '@/lib/sim/ais'
import { meanWind100m } from '@/lib/sim/sensors'
import { mulberry32 } from '@/lib/sim/rng'
import { fmt, input, lineageFor } from '../execute'
import type { ScenarioRuntime } from '../execute'
import type { Site, SitingCell, SitingData, SitingWeights } from '../types'

const RES = 7
const CELL_KM2 = getHexagonAreaAvg(RES, UNITS.km2)

function depthSuitability(depth: number, target: SitingData['target']): number {
  const [lo, hi] = target === 'wind' ? [15, 35] : [8, 20]
  if (depth >= lo && depth <= hi) return 1
  const d = depth < lo ? lo - depth : depth - hi
  return Math.max(0, 1 - d / (target === 'wind' ? 18 : 10))
}

export function scoreCells(cells: SitingCell[], weights: SitingWeights, target: SitingData['target']): SitingCell[] {
  const maxShip = Math.max(1, ...cells.map((c) => c.shipping))
  return cells.map((c) => {
    if (c.excluded) return { ...c, score: 0 }
    const windN = Math.max(0, Math.min(1, (c.wind - 6.3) / 2.6))
    const depthN = depthSuitability(c.depth, target)
    const shipN = 1 - Math.log1p(c.shipping) / Math.log1p(maxShip)
    const ecoN = 1 - c.ecology
    const sum = weights.wind + weights.depth + weights.shipping + weights.ecology
    return { ...c, score: (weights.wind * windN + weights.depth * depthN + weights.shipping * shipN + weights.ecology * ecoN) / sum }
  })
}

export function clusterSites(cells: SitingCell[], target: SitingData['target'], topQuantile = 0.8, minCells = 3): Site[] {
  const eligible = cells.filter((c) => !c.excluded).map((c) => c.score).sort((a, b) => a - b)
  const threshold = eligible[Math.floor(eligible.length * topQuantile)] ?? 1
  const byId = new Map(cells.map((c) => [c.h3, c]))
  const good = new Set(cells.filter((c) => !c.excluded && c.score >= threshold).map((c) => c.h3))
  const seen = new Set<string>()
  const sites: Site[] = []
  for (const start of good) {
    if (seen.has(start)) continue
    const comp: string[] = []
    const stack = [start]
    seen.add(start)
    while (stack.length) {
      const h = stack.pop()!
      comp.push(h)
      for (const n of gridDisk(h, 1)) {
        if (good.has(n) && !seen.has(n)) {
          seen.add(n)
          stack.push(n)
        }
      }
    }
    if (comp.length < minCells) continue
    const cs = comp.map((h) => byId.get(h)!)
    const centroid: LngLat = [cs.reduce((s, c) => s + c.center[0], 0) / cs.length, cs.reduce((s, c) => s + c.center[1], 0) / cs.length]
    const meanScore = cs.reduce((s, c) => s + c.score, 0) / cs.length
    const areaKm2 = cs.length * CELL_KM2
    sites.push({
      id: `S${sites.length + 1}`,
      rank: 0,
      cells: comp,
      centroid,
      areaKm2,
      capacityMW: target === 'wind' ? areaKm2 * 4.5 : 0,
      meanDepth: cs.reduce((s, c) => s + c.depth, 0) / cs.length,
      meanWind: cs.reduce((s, c) => s + c.wind, 0) / cs.length,
      score: meanScore * (0.85 + 0.15 * Math.min(1, cs.length / 14)),
      stability: 0,
    })
  }
  sites.sort((a, b) => b.score - a.score)
  return sites.slice(0, 6).map((s, i) => ({ ...s, id: `S${i + 1}`, rank: i + 1 }))
}

export function rankStability(cells: SitingCell[], sites: Site[], weights: SitingWeights, target: SitingData['target'], samples = 60, jitter = 0.25): Site[] {
  if (!sites.length) return sites
  const rng = mulberry32(42)
  const keep = new Array(sites.length).fill(0)
  for (let k = 0; k < samples; k++) {
    const w: SitingWeights = {
      wind: weights.wind * (1 + (rng() * 2 - 1) * jitter),
      depth: weights.depth * (1 + (rng() * 2 - 1) * jitter),
      shipping: weights.shipping * (1 + (rng() * 2 - 1) * jitter),
      ecology: weights.ecology * (1 + (rng() * 2 - 1) * jitter),
    }
    const scored = new Map(scoreCells(cells, w, target).map((c) => [c.h3, c.score]))
    const order = sites
      .map((s, i) => ({ i, v: s.cells.reduce((a, h) => a + (scored.get(h) ?? 0), 0) / s.cells.length }))
      .sort((a, b) => b.v - a.v)
    order.forEach((o, pos) => {
      if (Math.abs(pos - o.i) <= (o.i < 3 ? 0 : 1)) keep[o.i]++
    })
  }
  return sites.map((s, i) => ({ ...s, stability: keep[i] / samples }))
}

/** Re-run MCDA → cluster → rank for new weights (used by the live weight sliders). */
export function rescoreSiting(data: SitingData, weights: SitingWeights): SitingData {
  const cells = scoreCells(data.cells, weights, data.target)
  const sites = rankStability(cells, clusterSites(cells, data.target), weights, data.target, 30)
  return { ...data, weights, cells, sites }
}

interface Cube {
  cells: SitingCell[]
}

export const sitingRuntime: ScenarioRuntime = {
  ops: {
    async load(node, state, report) {
      switch (node.args.connector) {
        case 'dem': {
          const bbox = String(node.args.bbox).split(',').map(Number) as BBox
          const dem = await loadDem(bbox, Number(node.args.zoom), (d, t) => report(`tiles ${d}/${t}`))
          state.set(node.id, dem)
          return `${dem.tiles} bathymetry tiles · ${Math.round(pixelSizeM(dem))} m cells`
        }
        case 'ais-t': {
          const { pings } = livePings()
          state.set(node.id, pings)
          return `${fmt.int(pings.length)} position reports`
        }
        case 'era5': {
          state.set(node.id, meanWind100m)
          return '0.25° climatology, bilinear'
        }
        case 'mpa': {
          state.set(node.id, { zones: ZONES.filter((z) => z.kind === 'mpa'), lanes: LANES })
          return `${ZONES.filter((z) => z.kind === 'mpa').length} MPAs · ${LANES.length} fairways`
        }
        default:
          throw new Error(`Unknown connector ${node.args.connector}`)
      }
    },
    h3_aggregate(node, state) {
      const dem = input<DemGrid>(state, node, 0)
      const pings = input<AisPing[]>(state, node, 1)
      const wind = input<typeof meanWind100m>(state, node, 2)
      const [w, s, e, n] = String(node.args.bbox).split(',').map(Number)
      const hexes = polygonToCells([[[w, s], [e, s], [e, n], [w, n], [w, s]]], RES, true)
      const counts = new Map<string, number>()
      for (const p of pings) {
        if (p.lon < w || p.lon > e || p.lat < s || p.lat > n) continue
        const h = latLngToCell(p.lat, p.lon, RES)
        counts.set(h, (counts.get(h) ?? 0) + 1)
      }
      const mpas = ZONES.filter((z) => z.kind === 'mpa')
      const cells: SitingCell[] = hexes.map((h) => {
        const [lat, lng] = cellToLatLng(h)
        const center: LngLat = [lng, lat]
        const z = sampleDem(dem, center)
        let ecoDist = Infinity
        for (const zn of mpas) {
          if (pointInRing(center, zn.ring)) ecoDist = 0
          else ecoDist = Math.min(ecoDist, distanceToPolylineKm(center, zn.ring))
        }
        return { h3: h, center, depth: -z, wind: wind(center), shipping: counts.get(h) ?? 0, ecology: Math.exp(-ecoDist / 6), excluded: null, score: 0 }
      })
      state.set(node.id, { cells } satisfies Cube)
      return `${fmt.int(cells.length)} H3 r7 cells (${CELL_KM2.toFixed(2)} km²) × 4 criteria`
    },
    within(node, state) {
      const cube = input<Cube>(state, node, 0)
      const { zones, lanes } = input<{ zones: typeof ZONES; lanes: typeof LANES }>(state, node, 1)
      const minD = Number(node.args.minDepth), maxD = Number(node.args.maxDepth), buf = Number(node.args.fairwayBufferKm)
      const counts: Record<string, number> = { land: 0, depth: 0, mpa: 0, fairway: 0 }
      const cells = cube.cells.map((c) => {
        let excluded: string | null = null
        if (c.depth <= 0) excluded = 'land'
        else if (zones.some((z) => pointInRing(c.center, z.ring))) excluded = 'mpa'
        else if (lanes.some((l) => distanceToPolylineKm(c.center, l.path) < buf + l.width / 2)) excluded = 'fairway'
        else if (c.depth < minD || c.depth > maxD) excluded = 'depth'
        if (excluded) counts[excluded]++
        return { ...c, excluded }
      })
      state.set(node.id, { cells } satisfies Cube)
      state.set('siting:excluded', counts)
      return `excluded land ${counts.land} · MPA ${counts.mpa} · fairway ${counts.fairway} · depth ${counts.depth}`
    },
    mcda(node, state) {
      const intent = state.get('intent') as { target: SitingData['target'] }
      const cube = input<Cube>(state, node, 0)
      const weights = node.args.weights as unknown as SitingWeights
      const cells = scoreCells(cube.cells, weights, intent.target)
      state.set(node.id, { cells } satisfies Cube)
      const ok = cells.filter((c) => !c.excluded)
      return `${ok.length} feasible cells scored · max ${Math.max(...ok.map((c) => c.score)).toFixed(2)}`
    },
    cluster(node, state) {
      const intent = state.get('intent') as { target: SitingData['target'] }
      const cube = input<Cube>(state, node, 0)
      const sites = clusterSites(cube.cells, intent.target, Number(node.args.topQuantile), Number(node.args.minCells))
      state.set(node.id, { cells: cube.cells, sites })
      return `${sites.length} contiguous candidate sites (top ${Math.round((1 - Number(node.args.topQuantile)) * 100)}% cells)`
    },
    rank(node, state) {
      const intent = state.get('intent') as { target: SitingData['target']; weights: SitingWeights }
      const { cells, sites } = input<{ cells: SitingCell[]; sites: Site[] }>(state, node, 0)
      const ranked = rankStability(cells, sites, intent.weights, intent.target, Number(node.args.samples), Number(node.args.jitter))
      state.set('siting:result', { cells, sites: ranked })
      return `${Number(node.args.samples)} weight perturbations (±${Math.round(Number(node.args.jitter) * 100)}%) · top-site stability ${fmt.pct(ranked[0]?.stability ?? 0)}`
    },
  },
  finalize(state, base) {
    const intent = base.plan.intent
    if (intent.kind !== 'siting') throw new Error('Intent mismatch')
    const { cells, sites } = state.get('siting:result') as { cells: SitingCell[]; sites: Site[] }
    const data: SitingData = { target: intent.params.target, weights: intent.params.weights, cells, sites, excludedCounts: state.get('siting:excluded') as Record<string, number> }
    const totalMW = sites.slice(0, 3).reduce((s, x) => s + x.capacityMW, 0)
    const top = sites[0]
    const wind = data.target === 'wind'
    return {
      ...base,
      kind: 'siting',
      data,
      title: wind ? 'Offshore wind site suitability' : 'Marine ranching site suitability',
      narrative: top
        ? `${fmt.int(cells.length)} H3 cells were screened against bathymetry, wind climatology, live shipping density and ecological proximity. After hard exclusions (MPAs, fairways ±1.5 km, depth outside ${intent.params.minDepth}–${intent.params.maxDepth} m LAT), ${sites.length} contiguous sites emerge. Site ${top.id} ranks first: ${fmt.num(top.areaKm2, 0)} km² at ${top.meanDepth.toFixed(0)} m mean depth${wind ? `, ${top.meanWind.toFixed(1)} m/s mean wind, ≈${fmt.int(top.capacityMW)} MW` : ''}, holding rank in ${fmt.pct(top.stability)} of weight perturbations.`
        : 'No contiguous site satisfies all constraints. Relax depth limits or ecological weighting.',
      metrics: [
        { label: 'Cells screened', value: fmt.int(cells.length), sub: 'H3 resolution 7', tone: 'sky' },
        { label: 'Feasible area', value: `${fmt.int(cells.filter((c) => !c.excluded).length * CELL_KM2)} km²`, sub: 'after exclusions', tone: 'teal' },
        { label: 'Candidate sites', value: String(sites.length), sub: 'contiguous clusters', tone: 'violet' },
        wind ? { label: 'Top-3 capacity', value: `${fmt.num(totalMW / 1000, 2)} GW`, sub: '4.5 MW/km²', tone: 'amber' } : { label: 'Top site area', value: `${fmt.int(top?.areaKm2 ?? 0)} km²`, sub: 'lease-ready', tone: 'amber' },
      ],
      confidence: { value: top?.stability ?? 0, method: 'Top-site rank stability across 60 Monte-Carlo weight perturbations (±25%)' },
      lineage: lineageFor(base.plan, { 'ais-t': `${fmt.int(livePings().pings.length)} reports` }),
      focus: SITING_BBOX,
    }
  },
}
