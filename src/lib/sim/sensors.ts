import { SENSORS } from '@/lib/geo/region'
import type { LngLat, Sensor } from '@/lib/geo/region'
import { REGIONAL_SENSORS } from '@/lib/geo/regional'
import { noise2 } from './rng'
import { typhoonWind } from './typhoon'

/** Chart datum (theoretical lowest tide) sits this far below mean sea level in Shenzhen waters. */
export const CHART_DATUM_BELOW_MSL = 1.52
/** EGM96 geoid heights (terrain tiles) relative to the 1985 National Height Datum used by Shenzhen. */
export const EGM96_TO_NHD85 = -0.28

const H = 3600
const CONSTITUENTS = [
  { amp: 0.55, period: 12.42 * H, phase: 0.4 },
  { amp: 0.22, period: 12.0 * H, phase: 1.1 },
  { amp: 0.38, period: 23.93 * H, phase: 2.0 },
  { amp: 0.3, period: 25.82 * H, phase: 0.7 },
]

/** Astronomical tide relative to MSL (metres). */
export function astronomicalTide(t: number, sensor: Sensor): number {
  let h = 0
  for (const c of CONSTITUENTS) h += c.amp * sensor.amp * Math.cos((2 * Math.PI * t) / c.period + c.phase + sensor.phase)
  return h
}

/** Meteorological residual (storm swell building through the evening). */
export function surgeResidual(t: number, sensor: Sensor): number {
  const peak = 18.6 * H + sensor.phase * 1800
  const bump = 0.46 * Math.exp(-(((t - peak) / (2.4 * H)) ** 2))
  return bump * (sensor.id === 'tg-yantian' ? 1 : 0.7) + 0.03 * noise2(t / 5000, sensor.phase)
}

export interface SensorReading {
  waterLevelMsl: number
  waterLevelRaw: number
  predictedMsl: number
  hs: number
  sst: number
  wind: number
  salinity: number
  dissolvedO2: number
}

function isRegional(sensor: Sensor): boolean {
  return sensor.id.startsWith('r-')
}

function readRegional(sensor: Sensor, t: number): SensorReading {
  const predicted = astronomicalTide(t, sensor)
  const ambient = 6 + 2 * noise2(t / 7000, sensor.phase)
  const wind = Math.max(ambient, typhoonWind(sensor.position, t) * (sensor.depth > 0 ? 1 : 0.8))
  const exposure = sensor.depth > 15 ? 1 : sensor.depth > 0 ? 0.6 : 0.3
  const residual = 0.0011 * Math.max(0, wind - 8) ** 2 * (sensor.depth > 0 ? 0.35 : 1) + 0.03 * noise2(t / 5000, sensor.phase)
  const msl = predicted + residual
  const lat = sensor.position[1]
  return {
    waterLevelMsl: msl,
    waterLevelRaw: sensor.datum === 'CD' ? msl + CHART_DATUM_BELOW_MSL * sensor.amp : msl,
    predictedMsl: predicted,
    hs: 0.6 + 0.25 * Math.sin(t / 9000 + sensor.phase) + 0.0075 * wind * wind * exposure,
    sst: 28.6 - (lat - 16) * 0.32 + 0.5 * Math.sin((t / 86400) * 2 * Math.PI - 1.2) - Math.min(sensor.depth, 200) * 0.004,
    wind,
    salinity: 33.4 - (sensor.depth === 0 ? 2.2 : 0) + 0.3 * Math.sin(t / 11000 + sensor.phase),
    dissolvedO2: 6.4 + 0.4 * Math.sin(t / 15000 + sensor.phase),
  }
}

export function readSensor(sensor: Sensor, t: number): SensorReading {
  if (isRegional(sensor)) return readRegional(sensor, t)
  const predicted = astronomicalTide(t, sensor)
  const msl = predicted + surgeResidual(t, sensor)
  const raw = sensor.datum === 'CD' ? msl + CHART_DATUM_BELOW_MSL : msl
  const storm = Math.exp(-(((t - 18.6 * H) / (3.5 * H)) ** 2))
  return {
    waterLevelMsl: msl,
    waterLevelRaw: raw,
    predictedMsl: predicted,
    hs: 0.55 + 0.25 * Math.sin(t / 9000 + sensor.phase) + 1.1 * storm * (sensor.depth > 15 ? 1 : 0.5),
    sst: 27.1 + 0.6 * Math.sin((t / 86400) * 2 * Math.PI - 1.2) - sensor.depth * 0.02,
    wind: 6.5 + 2 * noise2(t / 7000, sensor.phase) + 7 * storm,
    salinity: 31.2 + sensor.depth * 0.05 - (sensor.id === 'ctd-szbay' ? 5.4 : 0) + 0.3 * Math.sin(t / 11000),
    dissolvedO2: 6.6 + 0.5 * Math.sin(t / 15000 + sensor.phase) - (sensor.id === 'ctd-szbay' ? 1.3 : 0),
  }
}

export function sensorSeries(sensor: Sensor, from: number, to: number, step = 900): { t: number; v: number; p: number }[] {
  const out: { t: number; v: number; p: number }[] = []
  for (let t = from; t <= to; t += step) {
    const r = readSensor(sensor, t)
    out.push({ t, v: r.waterLevelMsl, p: r.predictedMsl })
  }
  return out
}

export function sensorById(id: string): Sensor | undefined {
  return SENSORS.find((s) => s.id === id) ?? REGIONAL_SENSORS.find((s) => s.id === id)
}

/** ERA5-style 100 m hub-height mean wind speed sample (m/s). */
export function meanWind100m(p: LngLat): number {
  const seaward = Math.max(0, (22.6 - p[1]) * 6 + (p[0] - 114.5) * 2.2)
  return 6.3 + Math.min(2.6, seaward * 0.55) + 0.35 * noise2(p[0] * 9, p[1] * 9)
}
