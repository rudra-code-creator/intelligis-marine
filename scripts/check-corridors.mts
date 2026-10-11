/** Quick check: traffic corridor polylines vs land. Run: npx tsx scripts/check-corridors.mts */
import { REGION, TRAFFIC_CORRIDORS } from '../src/lib/geo/regional'
import { chaikin } from '../src/lib/geo/sea-codec'
import { loadLand, minAlong } from './lib/land.mjs'

const { grid, clearLand } = loadLand(REGION.bbox, 0.01)
for (const c of TRAFFIC_CORRIDORS) {
  const sm = chaikin({ pts: c.path, clear: c.path.map(() => 0) })
  let worst = Infinity, at = sm.pts[0]
  for (let k = 0; k < sm.pts.length - 1; k++) {
    const m = minAlong(grid, clearLand, sm.pts[k], sm.pts[k + 1])
    if (m < worst) {
      worst = m
      at = sm.pts[k]
    }
  }
  console.log(`${c.id.padEnd(18)} min clearance ${worst.toFixed(1)} km near ${at.map((v) => v.toFixed(2)).join(',')}`)
}
