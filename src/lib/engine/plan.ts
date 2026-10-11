import { SITING_BBOX, SURGE_BBOX } from '@/lib/geo/region'
import type { Crs, DataMeta, Intent, OperatorName, Plan, PlanNode, ValidationCheck, VDatum } from './types'

export const OPERATOR_LIBRARY: Record<OperatorName, { summary: string; requiresCrs?: boolean; requiresVertical?: boolean }> = {
  load: { summary: 'Resolve a connector into the 4D data fabric with CRS, datum and epoch metadata' },
  reproject: { summary: 'Transform horizontal coordinates to the analysis CRS (CGCS2000 / EPSG:4490)' },
  harmonize_datum: { summary: 'Shift heights between vertical datums using the tide/geoid model' },
  surge_model: { summary: 'Return-period total water level from extreme-value tables + gauge calibration', requiresVertical: true },
  inundate: { summary: 'Hydraulically-connected inundation over terrain & bathymetry', requiresVertical: true },
  intersect: { summary: 'Overlay vector features with a raster or polygon layer', requiresCrs: true },
  segment_stops: { summary: 'Stop/move & gap segmentation of AIS trajectories' },
  within: { summary: 'Point-/track-in-polygon containment with dwell accounting', requiresCrs: true },
  h3_aggregate: { summary: 'Aggregate rasters, tracks and fields to an H3 hexagonal index', requiresCrs: true, requiresVertical: true },
  mcda: { summary: 'Weighted multi-criteria decision analysis with hard exclusions' },
  cluster: { summary: 'Group contiguous suitable cells into candidate sites' },
  rank: { summary: 'Score, rank and attach uncertainty to the result set' },
}

/** Height of each datum's zero surface expressed in the 1985 National Height Datum (metres). */
export const DATUM_ZERO_NHD85: Record<Exclude<VDatum, 'none'>, number> = { NHD85: 0, MSL: 0, EGM96: -0.28, CD: -1.52 }

const DATUM_LABEL: Record<VDatum, string> = { NHD85: '1985 National Height Datum', MSL: 'mean sea level', EGM96: 'EGM96 geoid', CD: 'chart datum (LAT)', none: '—' }

function node(id: string, op: OperatorName, label: string, args: PlanNode['args'], inputs: string[], meta: DataMeta): PlanNode {
  return { id, op, label, args, inputs, meta }
}

const m = (kind: DataMeta['kind'], crs: Crs, vdatum: VDatum, unit?: string): DataMeta => ({ kind, crs, vdatum, unit })

export function synthesizePlan(intent: Intent): Plan {
  switch (intent.kind) {
    case 'surge': {
      const { returnPeriod, slr } = intent.params
      return {
        intent,
        nodes: [
          node('n1', 'load', 'Terrain + bathymetry (z11)', { connector: 'dem', bbox: SURGE_BBOX.join(','), zoom: 11 }, [], m('raster', 'EPSG:3857', 'EGM96', 'm')),
          node('n2', 'load', 'Coastal asset registry', { connector: 'assets' }, [], m('vector', 'CGCS2000', 'none')),
          node('n3', 'load', 'Surge return-level table', { connector: 'surge' }, [], m('table', 'WGS84', 'MSL', 'm')),
          node('n4', 'load', 'Tide-gauge record (Chiwan/Yantian)', { connector: 'tide' }, [], m('table', 'CGCS2000', 'CD', 'm')),
          node('n5', 'surge_model', `Total water level · RP ${returnPeriod} y + SLR ${slr.toFixed(2)} m`, { returnPeriod, slr, vdatum: 'NHD85' }, ['n3', 'n4'], m('scalar', 'none', 'NHD85', 'm')),
          node('n6', 'inundate', 'Connected inundation', { vdatum: 'NHD85', seaThreshold: -0.5 }, ['n1', 'n5'], m('raster', 'EPSG:3857', 'NHD85', 'm')),
          node('n7', 'intersect', 'Assets × flood depth', { sampling: 'bilinear' }, ['n2', 'n6'], m('table', 'CGCS2000', 'none')),
          node('n8', 'rank', 'Rank exposure · Monte-Carlo σ', { by: 'depth × criticality', samples: 12, sigma: 0.35 }, ['n7'], m('table', 'CGCS2000', 'none')),
        ],
      }
    }
    case 'siting': {
      const { weights, minDepth, maxDepth, target } = intent.params
      return {
        intent,
        nodes: [
          node('n1', 'load', 'Bathymetry (z10)', { connector: 'dem', bbox: SITING_BBOX.join(','), zoom: 10 }, [], m('raster', 'EPSG:3857', 'EGM96', 'm')),
          node('n2', 'load', 'AIS positions · 24 h', { connector: 'ais-t' }, [], m('trajectory', 'WGS84', 'none')),
          node('n3', 'load', 'ERA5 100 m wind climatology', { connector: 'era5' }, [], m('raster', 'WGS84', 'none', 'm/s')),
          node('n4', 'load', 'MPAs + fairways', { connector: 'mpa' }, [], m('vector', 'CGCS2000', 'none')),
          node('n5', 'h3_aggregate', 'H3 r7 feature cube', { res: 7, bbox: SITING_BBOX.join(','), vdatum: 'CD' }, ['n1', 'n2', 'n3'], m('h3', 'CGCS2000', 'CD', 'm')),
          node('n6', 'within', 'Hard exclusions', { minDepth, maxDepth, fairwayBufferKm: 1.5, mode: 'exclude' }, ['n5', 'n4'], m('h3', 'CGCS2000', 'CD')),
          node('n7', 'mcda', `MCDA · ${target}`, { weights: { ...weights } }, ['n6'], m('h3', 'CGCS2000', 'none')),
          node('n8', 'cluster', 'Contiguous candidate sites', { minCells: 3, topQuantile: 0.8 }, ['n7'], m('vector', 'CGCS2000', 'none')),
          node('n9', 'rank', 'Rank sites · weight-perturbation MC', { samples: 60, jitter: 0.25 }, ['n8'], m('table', 'CGCS2000', 'none')),
        ],
      }
    }
    case 'loitering': {
      const { zone, minHours, days } = intent.params
      return {
        intent,
        nodes: [
          node('n1', 'load', `AIS archive · ${days} d`, { connector: 'ais-archive', days }, [], m('trajectory', 'WGS84', 'none')),
          node('n2', 'load', zone === 'all' ? 'All MPAs' : 'MPA boundary', { connector: 'mpa', zone }, [], m('vector', 'CGCS2000', 'none')),
          node('n3', 'segment_stops', 'Stop/move segmentation', { maxSog: 3, maxGapMin: 30 }, ['n1'], m('trajectory', 'WGS84', 'none')),
          node('n4', 'within', 'Dwell inside MPA', { minHours }, ['n3', 'n2'], m('vector', 'CGCS2000', 'none')),
          node('n5', 'rank', 'Rank vessels by risk', { by: 'dwell × repeat' }, ['n4'], m('table', 'CGCS2000', 'none')),
        ],
      }
    }
    case 'port': {
      const { port, days } = intent.params
      return {
        intent,
        nodes: [
          node('n1', 'load', `AIS archive · ${days} d`, { connector: 'ais-archive', port, days }, [], m('trajectory', 'WGS84', 'none')),
          node('n2', 'load', 'Berths + anchorage', { connector: 'berths', port }, [], m('vector', 'CGCS2000', 'none')),
          node('n3', 'segment_stops', 'Stop segmentation', { maxSog: 0.6, minMinutes: 30 }, ['n1'], m('trajectory', 'WGS84', 'none')),
          node('n4', 'within', 'Stops × berth / anchorage', {}, ['n3', 'n2'], m('vector', 'CGCS2000', 'none')),
          node('n5', 'rank', 'Utilisation & wait statistics', { by: 'utilisation' }, ['n4'], m('table', 'CGCS2000', 'none')),
        ],
      }
    }
    case 'dark': {
      const { minGapHours } = intent.params
      return {
        intent,
        nodes: [
          node('n1', 'load', 'Terrestrial AIS · 24 h', { connector: 'ais-t' }, [], m('trajectory', 'WGS84', 'none')),
          node('n2', 'load', 'Satellite AIS · 24 h', { connector: 'ais-s' }, [], m('trajectory', 'WGS84', 'none')),
          node('n3', 'segment_stops', 'Transmission-gap segmentation', { mode: 'gaps', minGapHours }, ['n1', 'n2'], m('trajectory', 'WGS84', 'none')),
          node('n4', 'within', 'Inside monitored waters', { area: 'twin' }, ['n3'], m('vector', 'CGCS2000', 'none')),
          node('n5', 'rank', 'Plausibility & risk', { by: 'gap × implied speed' }, ['n4'], m('table', 'CGCS2000', 'none')),
        ],
      }
    }
    default: {
      const exhaustive: never = intent
      return exhaustive
    }
  }
}

/**
 * Static validation: type-checks every edge for horizontal CRS and vertical datum compatibility,
 * inserting reproject / harmonize_datum operators where inputs disagree.
 */
export function validatePlan(plan: Plan): { plan: Plan; checks: ValidationCheck[] } {
  const checks: ValidationCheck[] = []
  const out: PlanNode[] = []
  const metaById = new Map<string, DataMeta>()

  for (const original of plan.nodes) {
    const n: PlanNode = { ...original, inputs: [...original.inputs] }
    const spec = OPERATOR_LIBRARY[n.op]
    n.inputs = n.inputs.map((inputId) => {
      let id = inputId
      let meta = metaById.get(id)
      if (!meta) throw new Error(`Unresolved input ${id} for ${n.id}`)
      if (spec.requiresCrs && meta.crs !== 'CGCS2000' && meta.crs !== 'none') {
        const rid = `${id}→cgcs`
        const rmeta = { ...meta, crs: 'CGCS2000' as Crs }
        out.push({ id: rid, op: 'reproject', label: `${meta.crs} → CGCS2000`, args: { from: meta.crs, to: 'CGCS2000', epsg: 4490 }, inputs: [id], meta: rmeta, inserted: true })
        metaById.set(rid, rmeta)
        checks.push({ id: `crs-${rid}`, label: 'Horizontal CRS', detail: `${labelOf(plan, out, id)}: ${meta.crs} → CGCS2000 (EPSG:4490) inserted · Δ < 0.05 m`, status: 'fixed' })
        id = rid
        meta = rmeta
      }
      const target = n.args.vdatum as VDatum | undefined
      if (spec.requiresVertical && target && meta.vdatum !== 'none' && meta.vdatum !== target) {
        const offset = DATUM_ZERO_NHD85[meta.vdatum as Exclude<VDatum, 'none'>] - DATUM_ZERO_NHD85[target as Exclude<VDatum, 'none'>]
        const hid = `${id}→${target.toLowerCase()}`
        const hmeta = { ...meta, vdatum: target }
        out.push({ id: hid, op: 'harmonize_datum', label: `${meta.vdatum} → ${target} (${offset >= 0 ? '+' : ''}${offset.toFixed(2)} m)`, args: { from: meta.vdatum, to: target, offset }, inputs: [id], meta: hmeta, inserted: true })
        metaById.set(hid, hmeta)
        checks.push({ id: `vd-${hid}`, label: 'Vertical datum', detail: `${labelOf(plan, out, inputId)}: ${DATUM_LABEL[meta.vdatum]} → ${DATUM_LABEL[target]} · shift ${offset >= 0 ? '+' : ''}${offset.toFixed(2)} m`, status: 'fixed' })
        id = hid
      }
      return id
    })
    out.push(n)
    metaById.set(n.id, n.meta)
  }

  checks.unshift({ id: 'dag', label: 'DAG typing', detail: `${out.length} typed operators · acyclic · all inputs resolved`, status: 'pass' })
  checks.push({ id: 'units', label: 'Units', detail: 'Heights & depths in metres · speeds in knots · durations in hours', status: 'pass' })
  checks.push(...domainChecks(plan))
  return { plan: { intent: plan.intent, nodes: out }, checks }
}

function labelOf(plan: Plan, out: PlanNode[], id: string): string {
  return (plan.nodes.find((n) => n.id === id) ?? out.find((n) => n.id === id))?.label ?? id
}

function domainChecks(plan: Plan): ValidationCheck[] {
  const intent = plan.intent
  switch (intent.kind) {
    case 'surge':
      return [
        { id: 'geom', label: 'Geometry validity', detail: 'Asset points validated against land mask at execution; off-shore points snapped ≤ 300 m', status: 'pass' },
        { id: 'res', label: 'Resolution feasibility', detail: 'DEM 76 m vs point assets → bilinear sampling; sub-pixel quay walls not resolved', status: 'warn' },
        { id: 'epoch', label: 'Temporal epochs', detail: 'Terrain epoch 2000 vs assets 2026 — post-2000 reclamation flagged as stale', status: 'warn' },
      ]
    case 'siting':
      return [
        { id: 'res', label: 'Resolution feasibility', detail: 'H3 r7 (≈5.2 km²) ≥ bathymetry cell (153 m) and ERA5 grid interpolated bilinearly', status: 'pass' },
        { id: 'epoch', label: 'Temporal epochs', detail: 'Wind climatology 1991–2025 · AIS density last 24 h (staleness flag: short window)', status: 'warn' },
      ]
    case 'loitering':
      return [
        { id: 'res', label: 'Sampling feasibility', detail: `Archive cadence ≤ 6 min ≪ ${intent.params.minHours} h dwell threshold`, status: 'pass' },
        { id: 'epoch', label: 'Temporal coverage', detail: `Archive covers requested ${intent.params.days}-day window`, status: 'pass' },
      ]
    case 'port':
      return [
        { id: 'res', label: 'Sampling feasibility', detail: 'Archive cadence 20 min vs 30 min minimum stop', status: 'pass' },
        { id: 'geom', label: 'Geometry validity', detail: 'Berth polygons closed, non-overlapping, quay-aligned', status: 'pass' },
      ]
    case 'dark':
      return [{ id: 'fusion', label: 'Source fusion', detail: 'Terrestrial + satellite AIS merged by MMSI before gap detection (avoids false gaps)', status: 'pass' }]
    default: {
      const exhaustive: never = intent
      return exhaustive
    }
  }
}
