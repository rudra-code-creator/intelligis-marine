import { SURGE_BBOX } from '@/lib/geo/region'
import type { BBox, LngLat } from '@/lib/geo/region'
import { cellAreaKm2, demIndex, floodToImage, inundate, loadDem, pixelSizeM, sampleDem } from '@/lib/fabric/dem'
import type { DemGrid } from '@/lib/fabric/dem'
import { ASSET_CLASS_META, assetRegistry } from '@/lib/sim/assets'
import type { Asset, AssetClass } from '@/lib/sim/assets'
import { CHART_DATUM_BELOW_MSL } from '@/lib/sim/sensors'
import { mulberry32, gaussian } from '@/lib/sim/rng'
import { fmt, input, lineageFor } from '../execute'
import type { ScenarioRuntime, ShiftableTable } from '../execute'
import type { AssetExposure, SurgeData } from '../types'

const RETURN_PERIODS = [10, 50, 100, 200]
/** Extreme total water level (MSL) from a regional surge-tide reanalysis, Shenzhen coast. */
const RETURN_LEVELS_MSL = [2.05, 2.58, 2.86, 3.12]

function annualMaximaCD(): number[] {
  const rng = mulberry32(1995)
  const out: number[] = []
  for (let y = 1995; y <= 2024; y++) {
    let v = 3.52 + gaussian(rng) * 0.28
    if (y === 2017) v = 4.41
    if (y === 2018) v = 4.58
    out.push(Math.round(v * 100) / 100)
  }
  return out
}

interface SurgeLevel {
  level: number
  sigma: number
  gumbelLevel: number
  tableLevel: number
  slr: number
}

interface Flood {
  dem: DemGrid
  depth: Float32Array
  level: number
}

interface Exposure {
  asset: Asset
  position: LngLat
  elevation: number
  depth: number
  idx: number
}

function quantileZ(k: number, n: number): number {
  const p = (k + 0.5) / n
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239]
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572]
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783]
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416]
  const pl = 0.02425
  if (p < pl) {
    const q = Math.sqrt(-2 * Math.log(p))
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  }
  if (p > 1 - pl) return -quantileZ(n - 1 - k, n)
  const q = p - 0.5
  const r = q * q
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
}

export const surgeRuntime: ScenarioRuntime = {
  ops: {
    async load(node, state, report) {
      switch (node.args.connector) {
        case 'dem': {
          const bbox = String(node.args.bbox).split(',').map(Number) as BBox
          const dem = await loadDem(bbox, Number(node.args.zoom), (d, t) => report(`tiles ${d}/${t}`))
          state.set(node.id, dem)
          return `${dem.tiles} terrain tiles · ${dem.width}×${dem.height} cells · ${Math.round(pixelSizeM(dem))} m`
        }
        case 'assets': {
          const a = assetRegistry()
          state.set(node.id, a)
          return `${fmt.int(a.length)} assets · ${Object.keys(ASSET_CLASS_META).length} classes`
        }
        case 'surge': {
          const t: ShiftableTable & { periods: number[] } = { values: [...RETURN_LEVELS_MSL], periods: RETURN_PERIODS, vdatum: 'MSL' }
          state.set(node.id, t)
          return `RP ${RETURN_PERIODS.join('/')} y · coastal node SZ-07`
        }
        case 'tide': {
          const t: ShiftableTable = { values: annualMaximaCD(), vdatum: 'CD' }
          state.set(node.id, t)
          return `30 annual maxima 1995–2024 · peak ${Math.max(...t.values).toFixed(2)} m CD (Mangkhut 2018)`
        }
        default:
          throw new Error(`Unknown connector ${node.args.connector}`)
      }
    },
    surge_model(node, state) {
      const table = input<ShiftableTable & { periods: number[] }>(state, node, 0)
      const gauge = input<ShiftableTable>(state, node, 1)
      const rp = Number(node.args.returnPeriod)
      const slr = Number(node.args.slr)
      const n = gauge.values.length
      const mean = gauge.values.reduce((s, v) => s + v, 0) / n
      const sd = Math.sqrt(gauge.values.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1))
      const beta = (sd * Math.sqrt(6)) / Math.PI
      const mu = mean - 0.5772 * beta
      const gumbelLevel = mu - beta * Math.log(-Math.log(1 - 1 / rp))
      const tableLevel = table.values[table.periods.indexOf(rp)] ?? table.values[2]
      const level = 0.5 * gumbelLevel + 0.5 * tableLevel + slr
      const out: SurgeLevel = { level, sigma: 0.35, gumbelLevel, tableLevel, slr }
      state.set(node.id, out)
      return `Gumbel fit μ=${mu.toFixed(2)} β=${beta.toFixed(2)} → ${gumbelLevel.toFixed(2)} m · table ${tableLevel.toFixed(2)} m · +SLR ${slr.toFixed(2)} → ${level.toFixed(2)} m NHD85`
    },
    inundate(node, state) {
      const dem = input<DemGrid>(state, node, 0)
      const lvl = input<SurgeLevel>(state, node, 1)
      const depth = inundate(dem, lvl.level, Number(node.args.seaThreshold))
      let km2 = 0
      for (let r = 0; r < dem.height; r++) {
        const a = cellAreaKm2(dem, r)
        for (let c = 0; c < dem.width; c++) if (depth[r * dem.width + c] > 0) km2 += a
      }
      const f: Flood = { dem, depth, level: lvl.level }
      state.set(node.id, f)
      state.set('surge:flood', f)
      state.set('surge:level', lvl)
      state.set('surge:km2', km2)
      return `${fmt.num(km2, 1)} km² connected inundation at ${lvl.level.toFixed(2)} m`
    },
    intersect(node, state) {
      const assets = input<Asset[]>(state, node, 0)
      const flood = input<Flood>(state, node, 1)
      const { dem, depth } = flood
      const out: Exposure[] = []
      let snapped = 0, dropped = 0
      for (const asset of assets) {
        let pos = asset.position
        let z = sampleDem(dem, pos)
        if (Number.isNaN(z)) {
          dropped++
          continue
        }
        let { col, row } = demIndex(dem, pos)
        if (z < 0.3) {
          let best: { c: number; r: number; d: number } | null = null
          const c0 = Math.floor(col), r0 = Math.floor(row)
          for (let dr = -4; dr <= 4; dr++)
            for (let dc = -4; dc <= 4; dc++) {
              const c = c0 + dc, r = r0 + dr
              if (c < 0 || r < 0 || c >= dem.width || r >= dem.height) continue
              if (dem.data[r * dem.width + c] >= 0.3) {
                const d = dc * dc + dr * dr
                if (!best || d < best.d) best = { c, r, d }
              }
            }
          if (!best) {
            dropped++
            continue
          }
          snapped++
          col = best.c + 0.5
          row = best.r + 0.5
          const [tl, tr, , bl] = dem.corners
          pos = [tl[0] + ((tr[0] - tl[0]) * col) / dem.width, tl[1] + ((bl[1] - tl[1]) * row) / dem.height]
          z = dem.data[best.r * dem.width + best.c]
        }
        const idx = Math.floor(row) * dem.width + Math.floor(col)
        out.push({ asset, position: pos, elevation: z, depth: depth[idx] ?? 0, idx })
      }
      state.set(node.id, out)
      state.set('surge:qa', { snapped, dropped })
      const wet = out.filter((e) => e.depth > 0).length
      return `${fmt.int(out.length)} assets sampled · ${snapped} snapped to land · ${dropped} rejected · ${fmt.int(wet)} wet`
    },
    rank(node, state) {
      const ex = input<Exposure[]>(state, node, 0)
      const lvl = state.get('surge:level') as SurgeLevel
      const { dem } = state.get('surge:flood') as Flood
      const samples = Number(node.args.samples)
      const hits = new Uint16Array(ex.length)
      for (let k = 0; k < samples; k++) {
        const L = lvl.level + quantileZ(k, samples) * lvl.sigma
        const d = inundate(dem, L)
        for (let i = 0; i < ex.length; i++) if (d[ex[i].idx] > 0) hits[i]++
      }
      const rows: AssetExposure[] = ex.map((e, i) => {
        const pFlood = hits[i] / samples
        return { asset: { ...e.asset, position: e.position }, elevation: e.elevation, depth: e.depth, pFlood, score: (e.depth + 0.4 * pFlood) * e.asset.criticality }
      })
      rows.sort((a, b) => b.score - a.score)
      const stability = rows.reduce((s, r) => s + Math.max(r.pFlood, 1 - r.pFlood), 0) / Math.max(1, rows.length)
      state.set(node.id, rows)
      state.set('surge:rows', rows)
      state.set('surge:confidence', stability)
      return `${samples} Monte-Carlo inundations (σ ${lvl.sigma} m) · classification stability ${fmt.pct(stability)}`
    },
  },
  finalize(state, base) {
    const rows = state.get('surge:rows') as AssetExposure[]
    const lvl = state.get('surge:level') as SurgeLevel
    const km2 = state.get('surge:km2') as number
    const qa = state.get('surge:qa') as { snapped: number; dropped: number }
    const flood = state.get('surge:flood') as Flood
    const intent = base.plan.intent
    if (intent.kind !== 'surge') throw new Error('Intent mismatch')
    const exposed = rows.filter((r) => r.depth > 0 || r.pFlood >= 0.5)
    const byClassMap = new Map<AssetClass, { exposed: number; total: number }>()
    for (const r of rows) {
      const e = byClassMap.get(r.asset.cls) ?? { exposed: 0, total: 0 }
      e.total++
      if (r.depth > 0 || r.pFlood >= 0.5) e.exposed++
      byClassMap.set(r.asset.cls, e)
    }
    const byClass = [...byClassMap.entries()].map(([cls, v]) => ({ cls, ...v })).sort((a, b) => b.exposed - a.exposed)
    const exposedValueM = exposed.reduce((s, r) => s + r.asset.valueM * Math.min(1, 0.15 + r.depth * 0.25), 0)
    const critical = exposed.filter((r) => r.asset.criticality >= 0.9).length
    const confidence = state.get('surge:confidence') as number
    const data: SurgeData = {
      returnPeriod: intent.params.returnPeriod,
      slr: intent.params.slr,
      waterLevel: lvl.level,
      sigma: lvl.sigma,
      image: floodToImage(flood.dem, flood.depth),
      corners: flood.dem.corners,
      floodedKm2: km2,
      exposed,
      assessed: rows.length,
      snapped: qa.snapped,
      dropped: qa.dropped,
      byClass,
      exposedValueM,
      pixelM: pixelSizeM(flood.dem),
    }
    const top = exposed[0]
    return {
      ...base,
      kind: 'surge',
      data,
      title: `1-in-${data.returnPeriod}-year storm surge${data.slr > 0 ? ` + ${data.slr.toFixed(1)} m SLR` : ''}`,
      narrative: `A 1-in-${data.returnPeriod}-year event${data.slr > 0 ? ` with +${data.slr.toFixed(2)} m sea-level rise` : ''} drives a total water level of ${lvl.level.toFixed(2)} m above the 1985 National Height Datum (chart datum is ${CHART_DATUM_BELOW_MSL.toFixed(2)} m below). ${fmt.num(km2, 1)} km² of land is hydraulically connected to the sea below that level. ${fmt.int(exposed.length)} of ${fmt.int(rows.length)} coastal assets are exposed, including ${critical} critical facilities${top ? `; the highest-ranked is ${top.asset.name} (${top.depth.toFixed(2)} m, P=${fmt.pct(top.pFlood)})` : ''}.`,
      metrics: [
        { label: 'Total water level', value: `${lvl.level.toFixed(2)} m`, sub: 'NHD85 · ±0.35 m', tone: 'sky' },
        { label: 'Inundated land', value: `${fmt.num(km2, 1)} km²`, sub: 'connected to sea', tone: 'teal' },
        { label: 'Assets exposed', value: fmt.int(exposed.length), sub: `of ${fmt.int(rows.length)} assessed`, tone: 'amber' },
        { label: 'Value at risk', value: `¥${fmt.num(exposedValueM / 1000, 2)}B`, sub: 'depth-damage weighted', tone: 'red' },
      ],
      confidence: { value: confidence, method: 'Exposure classification stability across 12 Monte-Carlo water levels (σ 0.35 m)' },
      lineage: lineageFor(base.plan, { assets: `${fmt.int(rows.length)} assets`, dem: `${flood.dem.tiles} tiles · ${(flood.dem.width * flood.dem.height / 1e6).toFixed(1)} M cells`, tide: '30 annual maxima', surge: '4 return periods' }),
      focus: SURGE_BBOX,
    }
  },
}
