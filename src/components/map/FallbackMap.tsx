'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { cellToBoundary, latLngToCell } from 'h3-js'
import { BERTHS, LANES, PORTS, SENSORS, ZONES, bboxOfRing, zoneById } from '@/lib/geo/region'
import type { LngLat, Sensor } from '@/lib/geo/region'
import { PLATFORMS, REGION, REGIONAL_PORTS, REGIONAL_SENSORS, REGIONAL_ZONES, WIND_FARMS } from '@/lib/geo/regional'
import { laneLines, portApproach } from '@/lib/geo/sea'
import type { Country } from '@/lib/geo/regional'
import { lastKnownBefore, livePings, vesselStateAt } from '@/lib/sim/ais'
import type { Vessel, VesselType } from '@/lib/sim/ais'
import { liveFixes, liveTrails, liveVessel } from '@/lib/live/ais-client'
import { displayFleet, regionalPings } from '@/lib/sim/regional'
import { TYPHOON, typhoonAt, typhoonForecast, typhoonPast } from '@/lib/sim/typhoon'
import { ASSET_CLASS_META } from '@/lib/sim/assets'
import type { AnalysisResult } from '@/lib/engine/types'
import { activeRun, liveAisActive, useConsole } from '@/store/console'
import type { CameraRequest } from '@/store/console'
import { registerMap } from './registry'
import { BASEMAPS, VESSEL_COLORS, VESSEL_LABEL, scoreColor } from './style'
import type { RGB } from './style'

const TILE = 256
const FONT = '600 11px Inter, Helvetica Neue, Arial, sans-serif'
const MIN_ZOOM = 4
const MAX_ZOOM = 15
const ALL_SENSORS: Sensor[] = [...SENSORS, ...REGIONAL_SENSORS]
const PORT_FILL: Record<Country, string> = {
  CN: '#bae6fd',
  HK: '#c7d2fe',
  TW: '#a5f3fc',
  VN: '#fde047',
  PH: '#fdba74',
  MY: '#86efac',
  SG: '#fca5a5',
  TH: '#d8b4fe',
  KH: '#f9a8d4',
  BN: '#bef264',
  ID: '#fde68a',
}
const WIND_STROKE = { operating: '#bef264', construction: '#fde047', planned: '#cbd5e1' } as const

/** MapLibre zoom convention: the world is 512·2^z pixels wide. */
function worldPx([lng, lat]: LngLat, zoom: number): [number, number] {
  const size = 512 * 2 ** zoom
  const s = Math.sin((lat * Math.PI) / 180)
  return [((lng + 180) / 360) * size, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * size]
}

function unproject(x: number, y: number, zoom: number): LngLat {
  const size = 512 * 2 ** zoom
  const lng = (x / size) * 360 - 180
  const n = Math.PI - (2 * Math.PI * y) / size
  return [lng, (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)))]
}

const rgba = (c: RGB | number[], a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2)

interface View {
  center: LngLat
  zoom: number
}

interface Flight {
  from: View
  to: View
  start: number
  duration: number
}

export default function FallbackMap() {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const view = useRef<View>({ center: REGION.center, zoom: REGION.zoom })
  const flight = useRef<Flight | null>(null)
  const size = useRef({ w: 1, h: 1, dpr: 1 })
  const tiles = useRef(new Map<string, HTMLImageElement>())
  const floodImg = useRef<{ src: string; img: HTMLImageElement } | null>(null)
  const hexCache = useRef(new Map<string, LngLat[]>())
  const [hover, setHover] = useState<{ x: number; y: number; html: string } | null>(null)
  const [cursor, setCursor] = useState<LngLat | null>(null)

  const fleet = useMemo(() => displayFleet(), [])
  const density = useMemo(() => {
    const surface = (pings: { lat: number; lon: number }[], res: number) => {
      const counts = new Map<string, number>()
      for (const p of pings) {
        const h = latLngToCell(p.lat, p.lon, res)
        counts.set(h, (counts.get(h) ?? 0) + 1)
      }
      const max = Math.max(...counts.values())
      return [...counts.entries()].map(([h, n]) => ({ h, v: Math.sqrt(n / max) }))
    }
    return [...surface(regionalPings(), 5), ...surface(livePings().pings, 8)]
  }, [])

  const hex = (h: string): LngLat[] => {
    let b = hexCache.current.get(h)
    if (!b) {
      b = cellToBoundary(h, true) as LngLat[]
      hexCache.current.set(h, b)
    }
    return b
  }

  const tile = (url: string): HTMLImageElement | null => {
    let img = tiles.current.get(url)
    if (!img) {
      img = new Image()
      img.crossOrigin = 'anonymous'
      img.src = url
      tiles.current.set(url, img)
    }
    return img.complete && img.naturalWidth > 0 ? img : null
  }

  // ── sizing + registry ───────────────────────────────────────────────────────
  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    if (!wrap || !canvas) return
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const { width, height } = wrap.getBoundingClientRect()
      size.current = { w: Math.max(1, width), h: Math.max(1, height), dpr }
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(wrap)
    registerMap({
      getCanvas: () => canvas,
      getCenter: () => ({ lng: view.current.center[0], lat: view.current.center[1] }),
      getZoom: () => view.current.zoom,
      getBearing: () => 0,
      triggerRepaint: () => undefined,
    })
    return () => {
      ro.disconnect()
      registerMap(null)
    }
  }, [])

  // ── camera requests ─────────────────────────────────────────────────────────
  const camera = useConsole((s) => s.camera)
  useEffect(() => {
    if (!camera) return
    flight.current = { from: { ...view.current }, to: targetView(camera, size.current), start: performance.now(), duration: camera.duration ?? 1600 }
  }, [camera])

  // ── render loop ─────────────────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    let raf = 0
    let last = performance.now()

    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const st = useConsole.getState()
      if (st.playing) st.advance(dt * st.speed)
      const t = useConsole.getState().t
      const pulse = (now % 2000) / 2000

      const f = flight.current
      if (f) {
        const k = Math.min(1, (now - f.start) / f.duration)
        const e = ease(k)
        view.current = {
          center: [f.from.center[0] + (f.to.center[0] - f.from.center[0]) * e, f.from.center[1] + (f.to.center[1] - f.from.center[1]) * e],
          zoom: f.from.zoom + (f.to.zoom - f.from.zoom) * e - Math.sin(Math.PI * e) * Math.min(1.2, Math.abs(f.to.zoom - f.from.zoom) * 0.3 + 0.4),
        }
        if (k >= 1) flight.current = null
      }

      const sel = st.selection
      if (st.follow && sel?.kind === 'vessel') {
        const f = shownVessels(fleet, st, t).shown.find((x) => x.mmsi === sel.mmsi)
        if (f) view.current = { ...view.current, center: f.pos }
      }

      draw(ctx, t, pulse, st)
      raf = requestAnimationFrame(frame)
    }

    const draw = (c: CanvasRenderingContext2D, t: number, pulse: number, st: ReturnType<typeof useConsole.getState>) => {
      const { w, h, dpr } = size.current
      const { center, zoom } = view.current
      const [cx, cy] = worldPx(center, zoom)
      const P = (p: LngLat): [number, number] => {
        const [x, y] = worldPx(p, zoom)
        return [x - cx + w / 2, y - cy + h / 2]
      }
      const L = st.layers
      const sel = st.selection
      const bm = BASEMAPS[st.basemap]
      c.setTransform(dpr, 0, 0, dpr, 0, 0)
      c.fillStyle = '#04101f'
      c.fillRect(0, 0, w, h)

      const drawTiles = (template: string) => {
        const tz = Math.max(1, Math.min(bm.maxzoom, Math.round(zoom + 1)))
        const scale = (512 * 2 ** zoom) / (TILE * 2 ** tz)
        const ts = TILE * scale
        const x0 = Math.floor((cx - w / 2) / ts), x1 = Math.floor((cx + w / 2) / ts)
        const y0 = Math.max(0, Math.floor((cy - h / 2) / ts)), y1 = Math.min(2 ** tz - 1, Math.floor((cy + h / 2) / ts))
        for (let ty = y0; ty <= y1; ty++)
          for (let tx = x0; tx <= x1; tx++) {
            const wx = ((tx % 2 ** tz) + 2 ** tz) % 2 ** tz
            const img = tile(template.replace('{z}', String(tz)).replace('{x}', String(wx)).replace('{y}', String(ty)))
            if (img) c.drawImage(img, Math.floor(tx * ts - cx + w / 2), Math.floor(ty * ts - cy + h / 2), Math.ceil(ts) + 1, Math.ceil(ts) + 1)
          }
      }
      const poly = (ring: LngLat[], fill?: string, stroke?: string, width = 1, dash?: number[]) => {
        c.beginPath()
        ring.forEach((p, i) => {
          const [x, y] = P(p)
          if (i) c.lineTo(x, y)
          else c.moveTo(x, y)
        })
        c.closePath()
        if (fill) {
          c.fillStyle = fill
          c.fill()
        }
        if (stroke) {
          c.setLineDash(dash ?? [])
          c.strokeStyle = stroke
          c.lineWidth = width
          c.stroke()
          c.setLineDash([])
        }
      }
      const line = (path: LngLat[], stroke: string, width: number, dash?: number[]) => {
        if (path.length < 2) return
        c.beginPath()
        path.forEach((p, i) => {
          const [x, y] = P(p)
          if (i) c.lineTo(x, y)
          else c.moveTo(x, y)
        })
        c.setLineDash(dash ?? [])
        c.strokeStyle = stroke
        c.lineWidth = width
        c.lineCap = 'round'
        c.lineJoin = 'round'
        c.stroke()
        c.setLineDash([])
      }
      const ring = (p: LngLat, r: number, stroke: string, width = 2) => {
        const [x, y] = P(p)
        c.beginPath()
        c.arc(x, y, r, 0, Math.PI * 2)
        c.strokeStyle = stroke
        c.lineWidth = width
        c.stroke()
      }
      const dot = (p: LngLat, r: number, fill: string, stroke?: string) => {
        const [x, y] = P(p)
        c.beginPath()
        c.arc(x, y, r, 0, Math.PI * 2)
        c.fillStyle = fill
        c.fill()
        if (stroke) {
          c.strokeStyle = stroke
          c.lineWidth = 1
          c.stroke()
        }
      }
      const label = (p: LngLat, text: string, color: string, bg?: string, dx = 0, dy = 0, align: CanvasTextAlign = 'center') => {
        const [x, y] = P(p)
        c.font = FONT
        c.textAlign = align
        c.textBaseline = 'middle'
        if (bg) {
          const tw = c.measureText(text).width
          const bx = align === 'start' ? x + dx - 5 : x + dx - tw / 2 - 5
          c.fillStyle = bg
          c.beginPath()
          c.roundRect(bx, y + dy - 9, tw + 10, 18, 4)
          c.fill()
        } else {
          c.lineWidth = 3
          c.strokeStyle = 'rgba(3,10,23,0.9)'
          c.strokeText(text, x + dx, y + dy)
        }
        c.fillStyle = color
        c.fillText(text, x + dx, y + dy)
      }

      drawTiles(bm.base)

      const run = activeRun(st)
      const result = L.analysis ? run?.result : undefined
      if (result?.kind === 'surge') {
        const d = result.data
        if (floodImg.current?.src !== d.image) {
          const img = new Image()
          img.src = d.image
          floodImg.current = { src: d.image, img }
        }
        const img = floodImg.current.img
        if (img.complete && img.naturalWidth) {
          const [x0, y0] = P(d.corners[0])
          const [x1, y1] = P(d.corners[2])
          c.globalAlpha = 0.85
          c.imageSmoothingEnabled = false
          c.drawImage(img, x0, y0, x1 - x0, y1 - y0)
          c.imageSmoothingEnabled = true
          c.globalAlpha = 1
        }
      }

      if (L.density) for (const d of density) poly(hex(d.h), rgba([250, 204, 21], 0.08 + d.v * 0.5))
      if (L.mpa) {
        for (const z of ZONES) {
          if (z.kind === 'mpa') poly(z.ring, 'rgba(34,197,94,0.12)', 'rgba(74,222,128,0.9)', 1.4, [6, 4])
          else if (z.kind === 'lease') poly(z.ring, 'rgba(167,139,250,0.16)', 'rgba(196,181,253,0.9)', 1)
          else poly(z.ring, 'rgba(250,204,21,0.06)', 'rgba(250,204,21,0.75)', 1, [2, 4])
        }
        for (const z of REGIONAL_ZONES) poly(z.ring, 'rgba(34,197,94,0.14)', 'rgba(74,222,128,0.9)', 1.2, [5, 3])
      }
      if (L.lanes) {
        for (const l of laneLines()) line(l.path, 'rgba(125,211,252,0.32)', 0.9, [4, 4])
        for (const p of REGIONAL_PORTS) line(portApproach(p), 'rgba(125,211,252,0.32)', 0.9, [4, 4])
        for (const l of LANES) {
          line(l.path, 'rgba(56,189,248,0.12)', 10)
          line(l.path, 'rgba(125,211,252,0.6)', 1, [8, 6])
        }
      }
      if (L.energy) for (const wf of WIND_FARMS) poly(wf.ring, wf.status === 'operating' ? 'rgba(163,230,53,0.18)' : 'rgba(250,204,21,0.12)', WIND_STROKE[wf.status], 1.1)
      if (L.berths) for (const b of BERTHS) poly(b.ring, 'rgba(56,189,248,0.4)')

      if (bm.ref) drawTiles(bm.ref)

      if (result) drawAnalysis(result, pulse, { poly, line, ring, dot, label, hex })

      if (L.typhoon) {
        const ty = typhoonAt(t)
        const fc = typhoonForecast(t)
        poly(fc.cone, 'rgba(255,255,255,0.07)', 'rgba(255,255,255,0.45)', 1)
        const kmPx = (512 * 2 ** zoom) / (40075 * Math.cos((ty.pos[1] * Math.PI) / 180))
        const [ex, ey] = P(ty.pos)
        for (const [r, col] of [[ty.r34, '250,204,21'], [ty.r50, '249,115,22'], [ty.r64, '239,68,68']] as const) {
          if (r <= 0) continue
          c.beginPath()
          c.arc(ex, ey, r * kmPx, 0, Math.PI * 2)
          c.fillStyle = `rgba(${col},0.08)`
          c.fill()
          c.strokeStyle = `rgba(${col},0.7)`
          c.lineWidth = 1.2
          c.stroke()
        }
        line(typhoonPast(t), 'rgba(249,115,22,0.95)', 2.6)
        line(fc.line, 'rgba(255,255,255,0.7)', 1.4, [5, 4])
        for (const f of fc.fixes) {
          dot(f.pos, 4, f.vmax >= 32.7 ? '#f97316' : f.vmax >= 17.2 ? '#facc15' : '#94a3b8', '#ffffff')
          label(f.pos, `+${f.lead}h`, '#ffffff', undefined, 22, 0)
        }
        c.save()
        c.translate(ex, ey)
        c.rotate(-((performance.now() / 6) % 360) * (Math.PI / 180))
        c.lineCap = 'round'
        for (const sgn of [1, -1]) {
          c.beginPath()
          c.moveTo(0, -10 * sgn)
          c.bezierCurveTo(17 * sgn, -10 * sgn, 26 * sgn, -26 * sgn, 13 * sgn, -42 * sgn)
          c.strokeStyle = '#fb923c'
          c.lineWidth = 8
          c.stroke()
          c.strokeStyle = '#fff7ed'
          c.lineWidth = 2
          c.stroke()
        }
        c.beginPath()
        c.arc(0, 0, 13, 0, Math.PI * 2)
        c.fillStyle = '#7c2d12'
        c.fill()
        c.strokeStyle = '#fb923c'
        c.lineWidth = 4
        c.stroke()
        c.beginPath()
        c.arc(0, 0, 4.5, 0, Math.PI * 2)
        c.fillStyle = '#fff7ed'
        c.fill()
        c.restore()
        const tyZh = st.lang === 'zh'
        label(ty.pos, `${tyZh ? TYPHOON.nameZh : TYPHOON.name} · ${tyZh ? ty.categoryZh : ty.category}`, '#ffedd5', 'rgba(67,20,7,0.85)', 0, 52)
        label(ty.pos, `${ty.vmax.toFixed(0)} m/s · ${ty.pres.toFixed(0)} hPa · ${Math.round(ty.speedKmh)} km/h`, '#fed7aa', undefined, 0, 72)
      }

      if (L.energy)
        for (const p of PLATFORMS) {
          ring(p.pos, 5 + pulse * 9, p.kind === 'gas' ? `rgba(232,121,249,${0.7 * (1 - pulse)})` : `rgba(251,146,60,${0.7 * (1 - pulse)})`, 1)
          dot(p.pos, 4, p.kind === 'gas' ? '#e879f9' : '#fb923c', '#030a17')
        }
      if (L.ports)
        for (const p of REGIONAL_PORTS) {
          if (p.weight >= 3) ring(p.pos, 6 + p.weight * 0.8 + pulse * 14, `rgba(186,230,253,${0.65 * (1 - pulse)})`, 1.2)
          dot(p.pos, 3 + Math.sqrt(p.weight) * 1.6, PORT_FILL[p.country], '#030a17')
        }

      const { shown, dark, live: isLive } = shownVessels(fleet, st, t)

      if (L.trails) {
        if (isLive) for (const tr of liveTrails()) line(tr.path, rgba(VESSEL_COLORS[tr.type], 0.45), 1.3)
        else
          for (const s of shown) {
            const pts = s.trail()
            if (pts.length > 1) line(pts, rgba(VESSEL_COLORS[s.type], 0.45), 1.5)
          }
      }
      if (sel?.kind === 'vessel' && isLive) {
        const lv = liveVessel(sel.mmsi)
        if (lv) line([...lv.path, [lv.lon, lv.lat]], 'rgba(255,255,255,0.8)', 2)
      }

      if (L.sensors)
        for (const s of ALL_SENSORS) {
          ring(s.position, 6 + pulse * 14, s.kind === 'tide-gauge' ? `rgba(250,204,21,${0.8 * (1 - pulse)})` : `rgba(45,212,191,${0.8 * (1 - pulse)})`, 1.5)
          dot(s.position, zoom < 7 ? 3.5 : 4.5, s.kind === 'tide-gauge' ? '#facc15' : s.kind === 'met-buoy' ? '#7dd3fc' : '#2dd4bf', '#030a17')
        }

      if (L.vessels) {
        for (const d of dark) {
          ring(d.pos, 6 + pulse * 18, `rgba(251,113,133,${1 - pulse})`, 2)
          dot(d.pos, 4, '#fb7185', '#030a17')
        }
        for (const { mmsi, type, pos, heading, moving } of shown) {
          const [x, y] = P(pos)
          if (x < -20 || y < -20 || x > w + 20 || y > h + 20) continue
          const selected = sel?.kind === 'vessel' && sel.mmsi === mmsi
          if (!moving) {
            dot(pos, selected ? 4.5 : 2.6, selected ? '#ffffff' : rgba(VESSEL_COLORS[type], 0.85), 'rgba(3,10,23,0.8)')
            if (selected) ring(pos, 14 + pulse * 6, 'rgba(255,255,255,0.8)', 1.5)
            continue
          }
          const s = Math.max(3.2, Math.min(9, zoom * 0.9 - 1.5)) * (selected ? 1.4 : 1)
          c.save()
          c.translate(x, y)
          c.rotate((heading * Math.PI) / 180)
          c.beginPath()
          c.moveTo(0, -s * 1.3)
          c.lineTo(s * 0.8, s)
          c.lineTo(0, s * 0.55)
          c.lineTo(-s * 0.8, s)
          c.closePath()
          c.fillStyle = selected ? '#ffffff' : rgba(VESSEL_COLORS[type])
          c.fill()
          c.strokeStyle = 'rgba(3,10,23,0.85)'
          c.lineWidth = 1
          c.stroke()
          c.restore()
          if (selected) ring(pos, 14 + pulse * 6, 'rgba(255,255,255,0.8)', 1.5)
        }
      }

      const zh = st.lang === 'zh'
      if (zoom >= 8.6) {
        if (L.mpa) for (const z of ZONES) if (z.kind === 'mpa') label(centerOf(z.ring), zh ? z.nameZh : z.name, '#86efac')
        for (const p of PORTS) label([p.center[0] + 0.012, p.center[1] + 0.012], zh ? p.nameZh : p.name, '#bae6fd')
      }
      if (L.mpa && zoom >= 7.4) for (const z of REGIONAL_ZONES) label(centerOf(z.ring), zh ? z.nameZh : z.name, '#86efac')
      if (L.energy && zoom >= 7.8) for (const wf of WIND_FARMS) label(centerOf(wf.ring), zh ? wf.nameZh : wf.name, '#d9f99d')
      if (L.energy && zoom >= 7.2) for (const p of PLATFORMS) label(p.pos, zh ? p.nameZh : p.name, '#fdba74', undefined, 0, 13)
      if (L.ports)
        for (const p of REGIONAL_PORTS) {
          const minZ = p.weight >= 3 ? 0 : p.weight >= 1 ? 5.9 : 6.8
          if (zoom < minZ || (p.id.endsWith('-r') && zoom >= 8.6)) continue
          label(p.pos, zh ? p.nameZh : p.name, '#e0f2fe', undefined, 0, -13)
        }
    }

    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [fleet, density])

  // ── interaction ─────────────────────────────────────────────────────────────
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null)

  const toLngLat = (clientX: number, clientY: number): LngLat => {
    const r = canvasRef.current!.getBoundingClientRect()
    const { center, zoom } = view.current
    const [cx, cy] = worldPx(center, zoom)
    return unproject(cx + clientX - r.left - r.width / 2, cy + clientY - r.top - r.height / 2, zoom)
  }

  const pick = (clientX: number, clientY: number) => {
    const r = canvasRef.current!.getBoundingClientRect()
    const { center, zoom } = view.current
    const [cx, cy] = worldPx(center, zoom)
    const t = useConsole.getState().t
    const sx = clientX - r.left, sy = clientY - r.top
    const near = (p: LngLat) => {
      const [x, y] = worldPx(p, zoom)
      return Math.hypot(x - cx + r.width / 2 - sx, y - cy + r.height / 2 - sy)
    }
    let best: { d: number; v?: Shown; sensor?: Sensor } = { d: 12 }
    for (const v of shownVessels(fleet, useConsole.getState(), t).shown) {
      const d = near(v.pos)
      if (d < best.d) best = { d, v }
    }
    for (const s of ALL_SENSORS) {
      const d = near(s.position)
      if (d < best.d) best = { d, sensor: s }
    }
    return best
  }

  return (
    <div ref={wrapRef} className="absolute inset-0 overflow-hidden">
      <canvas
        ref={canvasRef}
        className="h-full w-full cursor-grab active:cursor-grabbing"
        style={{ touchAction: 'none' }}
        onPointerDown={(e) => {
          ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
          drag.current = { x: e.clientX, y: e.clientY, moved: false }
          flight.current = null
        }}
        onPointerMove={(e) => {
          setCursor(toLngLat(e.clientX, e.clientY))
          const d = drag.current
          if (d) {
            const dx = e.clientX - d.x, dy = e.clientY - d.y
            if (Math.abs(dx) + Math.abs(dy) > 2) d.moved = true
            const { center, zoom } = view.current
            const [cx, cy] = worldPx(center, zoom)
            view.current = { center: unproject(cx - dx, cy - dy, zoom), zoom }
            d.x = e.clientX
            d.y = e.clientY
            useConsole.getState().setFollow(false)
            return
          }
          const b = pick(e.clientX, e.clientY)
          const r = canvasRef.current!.getBoundingClientRect()
          if (b.v) setHover({ x: e.clientX - r.left, y: e.clientY - r.top, html: `${b.v.name} · ${VESSEL_LABEL[b.v.type]} · ${b.v.flag}` })
          else if (b.sensor) setHover({ x: e.clientX - r.left, y: e.clientY - r.top, html: `${b.sensor.name} · ${b.sensor.kind}` })
          else setHover(null)
        }}
        onPointerUp={(e) => {
          const d = drag.current
          drag.current = null
          if (d && !d.moved) {
            const b = pick(e.clientX, e.clientY)
            const select = useConsole.getState().select
            if (b.v) select({ kind: 'vessel', mmsi: b.v.mmsi })
            else if (b.sensor) select({ kind: 'sensor', id: b.sensor.id })
          }
        }}
        onPointerLeave={() => {
          setHover(null)
          setCursor(null)
        }}
        onWheel={(e) => {
          const r = canvasRef.current!.getBoundingClientRect()
          const nz = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, view.current.zoom - e.deltaY * 0.0022))
          const anchor = toLngLat(e.clientX, e.clientY)
          const [ax, ay] = worldPx(anchor, nz)
          const ox = e.clientX - r.left - r.width / 2, oy = e.clientY - r.top - r.height / 2
          view.current = { center: unproject(ax - ox, ay - oy, nz), zoom: nz }
          flight.current = null
        }}
      />
      {hover && (
        <div className="pointer-events-none absolute z-10 rounded-md bg-abyss/90 px-2 py-1 text-[11px] text-white ring-1 ring-white/15" style={{ left: hover.x + 12, top: hover.y + 12 }}>
          {hover.html}
        </div>
      )}
      <div className="absolute right-3 top-3 z-10 flex flex-col overflow-hidden rounded-lg bg-abyss/80 ring-1 ring-white/10 backdrop-blur">
        {[
          ['+', 0.8],
          ['−', -0.8],
        ].map(([s, dz]) => (
          <button
            key={s}
            onClick={() => {
              const v = view.current
              flight.current = { from: { ...v }, to: { center: v.center, zoom: Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, v.zoom + (dz as number))) }, start: performance.now(), duration: 350 }
            }}
            className="h-8 w-8 text-[16px] text-slate-200 hover:bg-white/10"
          >
            {s}
          </button>
        ))}
      </div>
      {cursor && (
        <div className="pointer-events-none absolute bottom-[132px] left-3 z-10 rounded-md bg-abyss/80 px-2.5 py-1.5 font-mono text-[10.5px] text-slate-300 ring-1 ring-white/10 backdrop-blur">
          <span className="text-slate-500">LAT</span> {cursor[1].toFixed(4)}° <span className="ml-2 text-slate-500">LON</span> {cursor[0].toFixed(4)}°<span className="ml-2 text-slate-500">CGCS2000</span>
        </div>
      )}
      <div className="pointer-events-none absolute bottom-[118px] left-3 z-10 rounded bg-abyss/70 px-1.5 py-0.5 text-[9px] text-slate-400 ring-1 ring-white/10">2D compatibility renderer · WebGL unavailable in this browser</div>
    </div>
  )
}

interface Shown {
  mmsi: string
  name: string
  type: VesselType
  flag: string
  pos: LngLat
  heading: number
  moving: boolean
  trail: () => LngLat[]
}

function shownVessels(fleet: Vessel[], st: Parameters<typeof liveAisActive>[0], t: number): { shown: Shown[]; dark: { v: Vessel; pos: LngLat }[]; live: boolean } {
  if (liveAisActive(st)) {
    const shown = liveFixes().map((f) => ({
      mmsi: f.v.mmsi,
      name: f.v.name,
      type: f.v.type,
      flag: f.v.flag,
      pos: f.pos,
      heading: f.heading,
      moving: f.v.sog >= 0.5 && !f.stale,
      trail: () => f.v.path,
    }))
    return { shown, dark: [], live: true }
  }
  const shown: Shown[] = []
  const dark: { v: Vessel; pos: LngLat }[] = []
  for (const v of fleet) {
    const s = vesselStateAt(v, t)
    if (!s) continue
    if (s.dark) {
      const gap = v.gaps.find(([a, b]) => t > a && t < b)
      const lk = gap && lastKnownBefore(v, gap[0])
      if (lk) dark.push({ v, pos: lk.pos })
      continue
    }
    shown.push({
      mmsi: v.mmsi,
      name: v.name,
      type: v.type,
      flag: v.flag,
      pos: s.pos,
      heading: s.heading,
      moving: true,
      trail: () => {
        const pts: LngLat[] = []
        for (let i = 0; i < v.times.length; i++) if (v.times[i] >= t - 2400 && v.times[i] <= t) pts.push(v.path[i])
        return pts
      },
    })
  }
  return { shown, dark, live: false }
}

function centerOf(ring: LngLat[]): LngLat {
  const b = bboxOfRing(ring)
  return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]
}

function targetView(cam: CameraRequest, s: { w: number; h: number }): View {
  if (cam.bbox) {
    const [w, south, e, n] = cam.bbox
    const pad = { x: 80, y: 190 }
    const [x0, y0] = worldPx([w, n], 0)
    const [x1, y1] = worldPx([e, south], 0)
    const zoom = Math.log2(Math.min((s.w - pad.x) / Math.max(1e-9, x1 - x0), (s.h - pad.y) / Math.max(1e-9, y1 - y0)))
    return { center: [(w + e) / 2, (south + n) / 2], zoom: Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom)) }
  }
  return { center: cam.center ?? REGION.center, zoom: cam.zoom ?? REGION.zoom }
}

interface Painter {
  poly: (ring: LngLat[], fill?: string, stroke?: string, width?: number, dash?: number[]) => void
  line: (path: LngLat[], stroke: string, width: number, dash?: number[]) => void
  ring: (p: LngLat, r: number, stroke: string, width?: number) => void
  dot: (p: LngLat, r: number, fill: string, stroke?: string) => void
  label: (p: LngLat, text: string, color: string, bg?: string, dx?: number, dy?: number, align?: CanvasTextAlign) => void
  hex: (h: string) => LngLat[]
}

function drawAnalysis(result: AnalysisResult, pulse: number, g: Painter) {
  switch (result.kind) {
    case 'surge': {
      const exposed = result.data.exposed.slice(0, 600)
      for (const d of exposed) g.dot(d.asset.position, Math.min(7, 2.5 + d.depth * 2.2), rgba(ASSET_CLASS_META[d.asset.cls].color, 0.9), 'rgba(3,10,23,1)')
      exposed.slice(0, 5).forEach((d, i) => {
        g.ring(d.asset.position, 8 + pulse * 18, `rgba(251,113,133,${1 - pulse})`, 2)
        g.label(d.asset.position, `#${i + 1}  ${d.asset.name.length > 34 ? d.asset.name.slice(0, 33) + '…' : d.asset.name}`, '#ffe4e6', 'rgba(76,5,25,0.85)', 14, -12, 'start')
      })
      return
    }
    case 'siting': {
      const siteCells = new Set(result.data.sites.flatMap((s) => s.cells))
      for (const cell of result.data.cells) {
        if (cell.excluded === 'land') continue
        if (cell.excluded) g.poly(g.hex(cell.h3), 'rgba(120,30,50,0.28)')
        else g.poly(g.hex(cell.h3), rgba(scoreColor(cell.score), siteCells.has(cell.h3) ? 0.9 : 0.55), 'rgba(45,212,191,0.18)', 0.6)
      }
      for (const s of result.data.sites) for (const h of s.cells) g.poly(g.hex(h), undefined, s.rank === 1 ? 'rgba(250,204,21,1)' : 'rgba(255,255,255,0.75)', 1.2)
      for (const s of result.data.sites) g.label(s.centroid, `${s.id} · ${s.capacityMW ? `${Math.round(s.capacityMW)} MW` : `${Math.round(s.areaKm2)} km²`}`, s.rank === 1 ? '#111827' : '#e2ecf6', s.rank === 1 ? 'rgba(250,204,21,0.95)' : 'rgba(6,19,42,0.88)')
      return
    }
    case 'loitering': {
      for (const v of result.data.vessels)
        for (const e of v.episodes) {
          g.line(e.path, 'rgba(244,63,94,0.25)', 8)
          g.line(e.path, v.risk > 0.75 ? 'rgba(251,113,133,1)' : 'rgba(251,191,36,0.9)', 1.6)
          if (v.risk > 0.75) g.ring(e.path[Math.floor(e.path.length / 2)], 6 + pulse * 20, `rgba(251,113,133,${0.9 * (1 - pulse)})`, 1.5)
        }
      return
    }
    case 'port': {
      const stats = new Map(result.data.berths.map((b) => [b.id, b]))
      const anch = zoneById(result.data.port === 'yantian' ? 'anch-mirs' : 'anch-west')
      if (anch) g.poly(anch.ring, `rgba(250,204,21,${0.1 + 0.12 * pulse})`, 'rgba(250,204,21,0.8)', 1.5)
      for (const b of BERTHS.filter((x) => x.port === result.data.port)) {
        const s = stats.get(b.id)
        if (!s) continue
        g.poly(b.ring, rgba(scoreColor(s.utilisation), 0.9), 'rgba(255,255,255,0.8)', 1)
        g.label(b.ring[2], `${Math.round(s.utilisation * 100)}%`, '#ffffff', 'rgba(6,19,42,0.85)')
      }
      return
    }
    case 'dark': {
      for (const d of result.data.gaps) {
        g.line([d.lastPos, d.resumePos], 'rgba(251,113,133,0.9)', 2, [5, 4])
        g.ring(d.lastPos, 8 + pulse * 24, `rgba(251,113,133,${1 - pulse})`, 2)
        g.dot(d.resumePos, 4, '#facc15', '#030a17')
        g.label(d.lastPos, `${d.name} · dark ${d.hours.toFixed(1)} h`, '#ffe4e6', 'rgba(76,5,25,0.85)', 14, -12, 'start')
      }
      return
    }
    default: {
      const exhaustive: never = result
      return exhaustive
    }
  }
}
