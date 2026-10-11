import { bearingDeg, haversineKm } from '@/lib/geo/region'
import type { LngLat, Ring } from '@/lib/geo/region'

const H = 3600

export interface TyphoonFix {
  t: number
  pos: LngLat
  /** 10-min sustained wind (m/s). */
  vmax: number
  /** Central pressure (hPa). */
  pres: number
}

export interface TyphoonState extends TyphoonFix {
  heading: number
  speedKmh: number
  r34: number
  r50: number
  r64: number
  category: string
  categoryZh: string
}

export const TYPHOON = {
  id: 'ty-2618',
  name: 'Typhoon 2618 (simulated)',
  nameZh: '模拟台风 2618',
}

const TRACK: TyphoonFix[] = [
  { t: -24 * H, pos: [119.6, 16.3], vmax: 38, pres: 965 },
  { t: -12 * H, pos: [118.5, 17.2], vmax: 42, pres: 958 },
  { t: 0, pos: [117.3, 18.1], vmax: 45, pres: 952 },
  { t: 6 * H, pos: [116.4, 18.9], vmax: 48, pres: 945 },
  { t: 12 * H, pos: [115.4, 19.7], vmax: 51, pres: 938 },
  { t: 18 * H, pos: [114.4, 20.4], vmax: 52, pres: 935 },
  { t: 24 * H, pos: [113.4, 21.0], vmax: 48, pres: 943 },
  { t: 36 * H, pos: [111.9, 21.6], vmax: 40, pres: 958 },
  { t: 48 * H, pos: [110.4, 22.2], vmax: 24, pres: 982 },
  { t: 72 * H, pos: [107.8, 22.9], vmax: 14, pres: 996 },
]

const T_MIN = TRACK[0].t
const T_MAX = TRACK[TRACK.length - 1].t

function interp(t: number): TyphoonFix {
  const tc = Math.min(T_MAX, Math.max(T_MIN, t))
  let i = 0
  while (i < TRACK.length - 2 && TRACK[i + 1].t < tc) i++
  const a = TRACK[i], b = TRACK[i + 1]
  const f = (tc - a.t) / (b.t - a.t)
  return {
    t: tc,
    pos: [a.pos[0] + (b.pos[0] - a.pos[0]) * f, a.pos[1] + (b.pos[1] - a.pos[1]) * f],
    vmax: a.vmax + (b.vmax - a.vmax) * f,
    pres: a.pres + (b.pres - a.pres) * f,
  }
}

function category(vmax: number): [string, string] {
  if (vmax >= 51) return ['Super Typhoon', '超强台风']
  if (vmax >= 41.5) return ['Severe Typhoon', '强台风']
  if (vmax >= 32.7) return ['Typhoon', '台风']
  if (vmax >= 24.5) return ['Severe Tropical Storm', '强热带风暴']
  if (vmax >= 17.2) return ['Tropical Storm', '热带风暴']
  return ['Tropical Depression', '热带低压']
}

export function typhoonAt(t: number): TyphoonState {
  const fix = interp(t)
  const ahead = interp(t + H)
  const [cat, catZh] = category(fix.vmax)
  return {
    ...fix,
    heading: bearingDeg(fix.pos, ahead.pos),
    speedKmh: haversineKm(fix.pos, ahead.pos),
    r34: 110 + fix.vmax * 3.6,
    r50: fix.vmax > 25.7 ? fix.vmax * 2.6 : 0,
    r64: fix.vmax > 32.9 ? (fix.vmax - 24) * 2.8 : 0,
    category: cat,
    categoryZh: catZh,
  }
}

/** Observed track from genesis up to time t. */
export function typhoonPast(t: number): LngLat[] {
  const out: LngLat[] = []
  for (let s = T_MIN; s < t; s += H) out.push(interp(s).pos)
  out.push(interp(t).pos)
  return out
}

/** Official-style forecast fixes (+12 h steps) and the uncertainty cone from time t. */
export function typhoonForecast(t: number, hours = 72): { fixes: (TyphoonFix & { lead: number })[]; line: LngLat[]; cone: Ring } {
  const end = Math.min(T_MAX, t + hours * H)
  const line: LngLat[] = []
  const left: LngLat[] = []
  const right: LngLat[] = []
  for (let s = t; s <= end + 1; s += 2 * H) {
    const p = interp(s).pos
    line.push(p)
    const lead = (s - t) / H
    const rKm = 22 + lead * 3.4
    const hdg = (bearingDeg(p, interp(s + H).pos) * Math.PI) / 180
    const kx = 111.32 * Math.cos((p[1] * Math.PI) / 180)
    const dx = (Math.cos(hdg) * rKm) / kx
    const dy = (-Math.sin(hdg) * rKm) / 110.574
    left.push([p[0] - dx, p[1] - dy])
    right.push([p[0] + dx, p[1] + dy])
  }
  const tip = line[line.length - 1]
  const tipT = t + (line.length - 1) * 2 * H
  const tipR = 22 + ((tipT - t) / H) * 3.4
  const h = (bearingDeg(interp(tipT - H).pos, tip) * Math.PI) / 180
  const kx = 111.32 * Math.cos((tip[1] * Math.PI) / 180)
  const cap: LngLat[] = []
  for (let k = 1; k < 10; k++) {
    const th = (k / 10) * Math.PI
    const vx = -Math.cos(h) * Math.cos(th) + Math.sin(h) * Math.sin(th)
    const vy = Math.sin(h) * Math.cos(th) + Math.cos(h) * Math.sin(th)
    cap.push([tip[0] + (vx * tipR) / kx, tip[1] + (vy * tipR) / 110.574])
  }
  const cone: Ring = [...left, ...cap, ...right.reverse(), left[0]]
  const fixes: (TyphoonFix & { lead: number })[] = []
  for (let lead = 12; t + lead * H <= T_MAX && lead <= hours; lead += 12) fixes.push({ ...interp(t + lead * H), lead })
  return { fixes, line, cone }
}

/** Modified-Rankine wind field (m/s) at point p. */
export function typhoonWind(p: LngLat, t: number): number {
  const s = typhoonAt(t)
  const d = Math.max(1, haversineKm(p, s.pos))
  const rmw = 38
  return d < rmw ? s.vmax * (d / rmw) : s.vmax * (rmw / d) ** 0.62
}
