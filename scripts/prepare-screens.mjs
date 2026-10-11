// Crops raw console screenshots (browser chrome / OS taskbar removed) into src/assets/screens as WebP.
// Usage: node scripts/prepare-screens.mjs [--info]
import { mkdirSync } from 'node:fs'
import sharp from 'sharp'

const RAW = 'design/screens-raw'
const OUT = 'src/assets/screens'

// Crop boxes as fractions of the source image: [left, top, right, bottom].
const APP = [0.111, 0.054, 1, 0.976]
const MAP = [0.262, 0.1, 0.776, 0.86]
const SHOTS = {
  'region-typhoon': ['region-typhoon', APP],
  'live-gba': ['live-gba', APP],
  'typhoon-cone': ['typhoon-cone', APP],
  density: ['density', [0, 0, 1, 1]],
  'map-live': ['live-gba', MAP],
  'map-typhoon': ['typhoon-cone', MAP],
  'map-region': ['region-typhoon', MAP],
  'map-density': ['density', [0.166, 0.052, 0.748, 0.85]],
}

mkdirSync(OUT, { recursive: true })
for (const [name, [raw, [l, t, r, b]]] of Object.entries(SHOTS)) {
  const src = `${RAW}/${raw}.jpg`
  const { width, height } = await sharp(src).metadata()
  if (process.argv.includes('--info')) {
    console.log(name, `${width}x${height}`)
    continue
  }
  const box = { left: Math.round(l * width), top: Math.round(t * height), width: Math.round((r - l) * width), height: Math.round((b - t) * height) }
  await sharp(src).extract(box).webp({ quality: 88 }).toFile(`${OUT}/${name}.webp`)
  console.log(name, box)
}
