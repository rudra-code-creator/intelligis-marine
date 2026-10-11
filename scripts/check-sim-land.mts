/** Samples every simulated track against the Natural Earth 10 m coastline. Run: npx tsx scripts/check-sim-land.mts */
import { BERTHS } from '../src/lib/geo/region'
import type { LngLat } from '../src/lib/geo/region'
import { REGION, REGIONAL_PORTS } from '../src/lib/geo/regional'
import { portApproach } from '../src/lib/geo/sea'
import { displayFleet } from '../src/lib/sim/regional'
import { loadLand, sampleAt, segKm } from './lib/land.mjs'

const t0 = Date.now()
const fleet = displayFleet()
console.log(`${fleet.length} vessels generated in ${Date.now() - t0} ms`)
const { grid, clearLand } = loadLand(REGION.bbox, 0.01)

const berths: LngLat[] = [
  ...REGIONAL_PORTS.map((p) => portApproach(p).at(-1)!),
  ...BERTHS.map((b) => b.ring[0]),
]
const nearBerth = (q: LngLat) => berths.some((b) => segKm(q, b) < 2)

let samples = 0, onLand = 0
const offenders = new Map<string, { n: number; at: LngLat; type: string }>()
const hotspots = new Map<string, number>()
const hotspotVessels = new Map<string, Set<string>>()
for (const v of fleet) {
  for (let i = 0; i < v.path.length - 1; i++) {
    const a = v.path[i], b = v.path[i + 1]
    const n = Math.max(1, Math.ceil(segKm(a, b) / 0.3))
    for (let s = 0; s < n; s++) {
      const q: LngLat = [a[0] + ((b[0] - a[0]) * s) / n, a[1] + ((b[1] - a[1]) * s) / n]
      samples++
      if (sampleAt(grid, clearLand, q) > 0 || nearBerth(q)) continue
      onLand++
      const o = offenders.get(v.mmsi) ?? { n: 0, at: q, type: `${v.type} ${v.name} → ${v.destination}` }
      o.n++
      offenders.set(v.mmsi, o)
      const key = `${q[0].toFixed(1)},${q[1].toFixed(1)}`
      hotspots.set(key, (hotspots.get(key) ?? 0) + 1)
      hotspotVessels.set(key, (hotspotVessels.get(key) ?? new Set()).add(`${v.type} ${v.name}`))
    }
  }
}
console.log(`${samples} samples, ${onLand} on land (${((onLand / samples) * 100).toFixed(3)} %), ${offenders.size} vessels affected`)
console.log('hotspots (0.1° cells, samples):')
for (const [k, n] of [...hotspots.entries()].sort((x, y) => y[1] - x[1]).slice(0, 25)) {
  const who = [...(hotspotVessels.get(k) ?? [])]
  console.log(`  ${k}  ${n}  ${who.slice(0, 3).join(' | ')}${who.length > 3 ? ` +${who.length - 3}` : ''}`)
}
console.log('worst vessels:')
for (const [mmsi, o] of [...offenders.entries()].sort((x, y) => y[1].n - x[1].n).slice(0, 15)) console.log(`  ${mmsi} ${o.type}  ${o.n} samples near ${o.at.map((x) => x.toFixed(3))}`)
