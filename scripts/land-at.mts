/** Debug: ASCII land map around ports or points. Usage: npx tsx scripts/land-at.mts <halfWidthDeg> <portId|lon,lat>... */
import { REGIONAL_PORTS } from '../src/lib/geo/regional'
import type { LngLat } from '../src/lib/geo/region'
import { cellOf, makeGrid, naturalEarthPolygons, fillPolygons } from './lib/land.mjs'

const [halfArg, ...targets] = process.argv.slice(2)
const half = Number(halfArg)
const polys = naturalEarthPolygons()
for (const target of targets) {
  const port = REGIONAL_PORTS.find((p) => p.id === target)
  const center: LngLat = port ? port.approach[Math.floor(port.approach.length / 2)] : (target.split(',').map(Number) as LngLat)
  const res = half <= 0.3 ? 0.01 : 0.02
  const grid = makeGrid([center[0] - half, center[1] - half, center[0] + half, center[1] + half], res)
  const land = new Uint8Array(grid.cols * grid.rows)
  fillPolygons(grid, polys, land)
  const marks = new Map<number, string>()
  port?.approach.forEach((p, i) => marks.set(cellOf(grid, p), String(i)))
  console.log(`\n${target} res ${res}  x: ${grid.west.toFixed(2)}..${(grid.west + grid.cols * res).toFixed(2)}`)
  for (let r = grid.rows - 1; r >= 0; r--) {
    let line = ''
    for (let c = 0; c < grid.cols; c++) {
      const k = r * grid.cols + c
      line += marks.get(k) ?? (land[k] ? '#' : '.')
    }
    console.log(`${(grid.south + (r + 0.5) * res).toFixed(2).padStart(6)} ${line}`)
  }
}
