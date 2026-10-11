import type { BBox, LngLat, PortId } from '@/lib/geo/region'
import type { Asset, AssetClass } from '@/lib/sim/assets'
import type { VesselType } from '@/lib/sim/ais'

export type Lang = 'en' | 'zh'

export type OperatorName =
  | 'load'
  | 'reproject'
  | 'harmonize_datum'
  | 'surge_model'
  | 'inundate'
  | 'intersect'
  | 'segment_stops'
  | 'within'
  | 'h3_aggregate'
  | 'mcda'
  | 'cluster'
  | 'rank'

export type Crs = 'WGS84' | 'CGCS2000' | 'EPSG:3857' | 'none'
export type VDatum = 'EGM96' | 'NHD85' | 'MSL' | 'CD' | 'none'
export type DataKind = 'raster' | 'vector' | 'trajectory' | 'h3' | 'table' | 'scalar'

export interface DataMeta {
  kind: DataKind
  crs: Crs
  vdatum: VDatum
  unit?: string
}

export interface PlanNode {
  id: string
  op: OperatorName
  label: string
  args: Record<string, string | number | boolean | string[] | Record<string, number>>
  inputs: string[]
  meta: DataMeta
  inserted?: boolean
}

export interface SurgeParams {
  returnPeriod: number
  slr: number
}
export interface SitingWeights {
  wind: number
  depth: number
  shipping: number
  ecology: number
}
export interface SitingParams {
  target: 'wind' | 'ranching'
  weights: SitingWeights
  minDepth: number
  maxDepth: number
}
export interface LoiterParams {
  zone: string
  minHours: number
  days: number
}
export interface PortParams {
  port: PortId
  days: number
}
export interface DarkParams {
  minGapHours: number
}

export type IntentKind = 'surge' | 'siting' | 'loitering' | 'port' | 'dark'

export type IntentCore =
  | { kind: 'surge'; params: SurgeParams }
  | { kind: 'siting'; params: SitingParams }
  | { kind: 'loitering'; params: LoiterParams }
  | { kind: 'port'; params: PortParams }
  | { kind: 'dark'; params: DarkParams }

export type Intent = IntentCore & {
  query: string
  language: Lang
  source: 'llm' | 'parser'
  provider: string
  predicates: string[]
  entities: { text: string; type: string }[]
  temporal: string
}

export interface Plan {
  intent: Intent
  nodes: PlanNode[]
}

export interface ValidationCheck {
  id: string
  label: string
  detail: string
  status: 'pass' | 'fixed' | 'warn'
}

export interface ExecStep {
  nodeId: string
  op: OperatorName
  label: string
  ms: number
  summary: string
}

export interface LineageEntry {
  connector: string
  name: string
  mode: 'live' | 'simulated' | 'catalogued'
  records: string
  crs: string
  vdatum: string
  epoch: string
}

export interface Metric {
  label: string
  value: string
  sub?: string
  tone?: 'teal' | 'amber' | 'red' | 'sky' | 'violet'
}

export interface AssetExposure {
  asset: Asset
  elevation: number
  depth: number
  pFlood: number
  score: number
}

export interface SurgeData {
  returnPeriod: number
  slr: number
  waterLevel: number
  sigma: number
  image: string
  corners: [LngLat, LngLat, LngLat, LngLat]
  floodedKm2: number
  exposed: AssetExposure[]
  assessed: number
  snapped: number
  dropped: number
  byClass: { cls: AssetClass; exposed: number; total: number }[]
  exposedValueM: number
  pixelM: number
}

export interface SitingCell {
  h3: string
  center: LngLat
  depth: number
  wind: number
  shipping: number
  ecology: number
  excluded: string | null
  score: number
}

export interface Site {
  id: string
  rank: number
  cells: string[]
  centroid: LngLat
  areaKm2: number
  capacityMW: number
  meanDepth: number
  meanWind: number
  score: number
  stability: number
}

export interface SitingData {
  target: 'wind' | 'ranching'
  weights: SitingWeights
  cells: SitingCell[]
  sites: Site[]
  excludedCounts: Record<string, number>
}

export interface LoiterEpisode {
  start: number
  end: number
  hours: number
  zoneId: string
  path: LngLat[]
}

export interface LoiterVessel {
  mmsi: string
  name: string
  type: VesselType
  flag: string
  episodes: LoiterEpisode[]
  totalHours: number
  maxHours: number
  risk: number
}

export interface LoiterData {
  zoneIds: string[]
  minHours: number
  days: number
  vessels: LoiterVessel[]
  transitsIgnored: number
  shortStops: number
  pingsScanned: number
}

export interface BerthStat {
  id: string
  name: string
  utilisation: number
  calls: number
  avgBerthH: number
}

export interface PortCall {
  mmsi: string
  name: string
  berth: string
  arrive: number
  waitH: number
  berthH: number
}

export interface PortData {
  port: PortId
  days: number
  berths: BerthStat[]
  calls: PortCall[]
  avgWaitH: number
  p90WaitH: number
  utilisation: number
  dailyWait: number[]
}

export interface DarkGap {
  mmsi: string
  name: string
  type: VesselType
  flag: string
  start: number
  end: number
  hours: number
  lastPos: LngLat
  resumePos: LngLat
  jumpKm: number
  impliedKn: number
  risk: number
}

export interface DarkData {
  minGapHours: number
  gaps: DarkGap[]
  vesselsScanned: number
}

export type ResultData =
  | { kind: 'surge'; data: SurgeData }
  | { kind: 'siting'; data: SitingData }
  | { kind: 'loitering'; data: LoiterData }
  | { kind: 'port'; data: PortData }
  | { kind: 'dark'; data: DarkData }

export type AnalysisResult = ResultData & {
  id: string
  title: string
  narrative: string
  metrics: Metric[]
  confidence: { value: number; method: string }
  lineage: LineageEntry[]
  steps: ExecStep[]
  plan: Plan
  checks: ValidationCheck[]
  elapsedMs: number
  focus: BBox
  createdAt: number
}
