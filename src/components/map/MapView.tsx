'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import maplibregl from 'maplibre-gl'
import type { ImageSource, LayerSpecification, Map as MlMap } from 'maplibre-gl'
import { MapboxOverlay } from '@deck.gl/mapbox'
import type { Layer, PickingInfo } from '@deck.gl/core'
import { H3HexagonLayer, TripsLayer } from '@deck.gl/geo-layers'
import { IconLayer, PathLayer, PolygonLayer, ScatterplotLayer, TextLayer } from '@deck.gl/layers'
import { latLngToCell } from 'h3-js'
import { BERTHS, LANES, PORTS, SENSORS, TWIN, ZONES, bboxOfRing } from '@/lib/geo/region'
import type { LngLat, Sensor } from '@/lib/geo/region'
import { PLATFORMS, REGION, REGIONAL_PORTS, REGIONAL_SENSORS, REGIONAL_ZONES, WIND_FARMS } from '@/lib/geo/regional'
import { laneLines, portApproach } from '@/lib/geo/sea'
import type { Platform, RegionalPort } from '@/lib/geo/regional'
import { TERRARIUM_URL, loadDem, sampleDem } from '@/lib/fabric/dem'
import type { DemGrid } from '@/lib/fabric/dem'
import { lastKnownBefore, livePings, vesselStateAt } from '@/lib/sim/ais'
import type { Vessel, VesselState } from '@/lib/sim/ais'
import { displayFleet, regionalPings } from '@/lib/sim/regional'
import { readSensor } from '@/lib/sim/sensors'
import { TYPHOON, typhoonAt, typhoonForecast, typhoonPast } from '@/lib/sim/typhoon'
import { ASSET_CLASS_META } from '@/lib/sim/assets'
import type { AssetExposure, SitingCell } from '@/lib/engine/types'
import { activeRun, liveAisActive, useConsole } from '@/store/console'
import type { LayerId, Selection } from '@/store/console'
import { liveFixes, liveTrails, navStatusLabel } from '@/lib/live/ais-client'
import type { LiveFix } from '@/lib/live/ais-client'
import type { Lang } from '@/lib/engine/types'
import { analysisLayers } from './analysis-layers'
import { registerMap } from './registry'
import FallbackMap from './FallbackMap'
import { ARROW_ICON, BASEMAPS, BASEMAP_IDS, TYPHOON_ICON, VESSEL_COLORS, VESSEL_LABEL, basemapStyle } from './style'
import type { BasemapId } from './style'

const FONT = 'Helvetica Neue, Arial, sans-serif'

interface LiveVessel {
  v: Vessel
  s: VesselState
}

function zonesGeoJson(): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: [...ZONES, ...REGIONAL_ZONES].map((z) => ({ type: 'Feature', properties: { id: z.id, kind: z.kind, name: z.name }, geometry: { type: 'Polygon', coordinates: [z.ring] } })),
  }
}

function lanesGeoJson(): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: [
      ...LANES.map((l) => ({ type: 'Feature' as const, properties: { id: l.id, name: l.name, regional: false }, geometry: { type: 'LineString' as const, coordinates: l.path } })),
      ...laneLines().map((l) => ({ type: 'Feature' as const, properties: { id: l.id, name: l.name, regional: true }, geometry: { type: 'LineString' as const, coordinates: l.path } })),
      ...REGIONAL_PORTS.map((p) => ({ type: 'Feature' as const, properties: { id: `appr-${p.id}`, name: `${p.name} approach`, regional: true }, geometry: { type: 'LineString' as const, coordinates: portApproach(p) } })),
    ],
  }
}

function windGeoJson(): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: WIND_FARMS.map((w) => ({ type: 'Feature', properties: { id: w.id, status: w.status }, geometry: { type: 'Polygon', coordinates: [w.ring] } })),
  }
}

const ALL_SENSORS: Sensor[] = [...SENSORS, ...REGIONAL_SENSORS]

const PORT_COLOR: Record<RegionalPort['country'], [number, number, number]> = {
  CN: [186, 230, 253],
  HK: [199, 210, 254],
  TW: [165, 243, 252],
  VN: [253, 224, 71],
  PH: [253, 186, 116],
  MY: [134, 239, 172],
  SG: [252, 165, 165],
  TH: [216, 180, 254],
  KH: [249, 168, 212],
  BN: [190, 242, 100],
  ID: [253, 230, 138],
}

interface MapLabel {
  pos: LngLat
  name: string
  nameZh: string
  kind: 'mpa' | 'port' | 'anchorage' | 'lease' | 'monitoring' | 'rport' | 'rmpa' | 'wind' | 'platform'
  minZoom: number
  maxZoom: number
}

const LABEL_STEPS = [5.9, 6.8, 7.2, 7.4, 7.8, 8.6]

const LABEL_COLOR: Record<MapLabel['kind'], [number, number, number, number]> = {
  mpa: [134, 239, 172, 220],
  rmpa: [134, 239, 172, 210],
  port: [186, 230, 253, 235],
  rport: [224, 242, 254, 240],
  anchorage: [253, 230, 138, 200],
  lease: [196, 181, 253, 200],
  monitoring: [196, 181, 253, 200],
  wind: [217, 249, 157, 210],
  platform: [253, 186, 116, 210],
}

function labelLayer(kind: MapLabel['kind'], L: Record<LayerId, boolean>): boolean {
  switch (kind) {
    case 'mpa':
    case 'rmpa':
    case 'anchorage':
    case 'lease':
    case 'monitoring':
      return L.mpa
    case 'port':
      return L.berths || L.ports
    case 'rport':
      return L.ports
    case 'wind':
    case 'platform':
      return L.energy
    default: {
      const exhaustive: never = kind
      return exhaustive
    }
  }
}

function liveAisLayers(fixes: LiveFix[], L: Record<LayerId, boolean>, sel: Selection, iconScale: number, pulse: number): Layer[] {
  const out: Layer[] = []
  const isSel = (d: LiveFix) => sel?.kind === 'vessel' && sel.mmsi === d.v.mmsi
  const select = (info: PickingInfo<LiveFix>) => {
    if (info.object) useConsole.getState().select({ kind: 'vessel', mmsi: info.object.v.mmsi })
  }
  if (L.trails)
    out.push(
      new PathLayer<{ mmsi: string; path: LngLat[]; type: Vessel['type'] }>({
        id: 'live-trails',
        data: liveTrails(),
        getPath: (d) => d.path,
        getColor: (d) => [...VESSEL_COLORS[d.type], 120],
        widthMinPixels: 1.3,
        capRounded: true,
        jointRounded: true,
      }),
    )
  if (!L.vessels) return out
  const moving = fixes.filter((f) => f.v.sog >= 0.5 && !f.stale)
  const still = fixes.filter((f) => f.v.sog < 0.5 || f.stale)
  out.push(
    new ScatterplotLayer<LiveFix>({
      id: 'live-moored',
      data: still,
      getPosition: (d) => d.pos,
      getRadius: 2.6 * Math.max(0.8, iconScale),
      radiusUnits: 'pixels',
      getFillColor: (d) => (isSel(d) ? [255, 255, 255, 255] : [...VESSEL_COLORS[d.v.type], d.stale ? 90 : 200]),
      getLineColor: [3, 10, 23, 200],
      stroked: true,
      lineWidthMinPixels: 0.8,
      pickable: true,
      onClick: select,
    }),
    new ScatterplotLayer<LiveFix>({
      id: 'live-glow',
      data: moving,
      getPosition: (d) => d.pos,
      getRadius: (d) => 120 + d.v.lengthM * 0.9,
      radiusMinPixels: 5 * iconScale,
      radiusMaxPixels: 16 * iconScale,
      getFillColor: (d) => [...VESSEL_COLORS[d.v.type], 45],
    }),
    new IconLayer<LiveFix>({
      id: 'live-vessels',
      data: moving,
      getIcon: () => ARROW_ICON,
      getPosition: (d) => d.pos,
      getAngle: (d) => -d.heading,
      getSize: (d) => 10 + Math.min(14, (d.v.lengthM || 80) / 28),
      sizeUnits: 'pixels',
      sizeScale: iconScale,
      getColor: (d) => (isSel(d) ? [255, 255, 255, 255] : [...VESSEL_COLORS[d.v.type], 255]),
      pickable: true,
      onClick: select,
    }),
  )
  const chosen = sel?.kind === 'vessel' ? fixes.find((f) => f.v.mmsi === sel.mmsi) : undefined
  if (chosen) {
    out.push(
      new PathLayer<{ p: LngLat[] }>({ id: 'sel-track', data: [{ p: [...chosen.v.path, chosen.pos] }], getPath: (d) => d.p, getColor: [255, 255, 255, 200], widthMinPixels: 2 }),
      new ScatterplotLayer<LiveFix>({
        id: 'sel-ring',
        data: [chosen],
        getPosition: (d) => d.pos,
        getRadius: 10 + pulse * 10,
        radiusUnits: 'pixels',
        filled: false,
        stroked: true,
        getLineColor: [255, 255, 255, Math.round(220 * (1 - pulse))],
        lineWidthMinPixels: 1.5,
      }),
    )
  }
  return out
}

function typhoonLayers(t: number, now: number, lang: Lang): Layer[] {
  const s = typhoonAt(t)
  const past = typhoonPast(t)
  const fc = typhoonForecast(t)
  const radii = [
    { r: s.r34, c: [250, 204, 21] },
    { r: s.r50, c: [249, 115, 22] },
    { r: s.r64, c: [239, 68, 68] },
  ].filter((x) => x.r > 0)
  const label = lang === 'zh' ? `${TYPHOON.nameZh} · ${s.categoryZh}` : `${TYPHOON.name} · ${s.category}`
  const stats = `${s.vmax.toFixed(0)} m/s · ${s.pres.toFixed(0)} hPa · ${Math.round(s.speedKmh)} km/h`
  return [
    new PolygonLayer<{ ring: LngLat[] }>({
      id: 'ty-cone',
      data: [{ ring: fc.cone }],
      getPolygon: (d) => d.ring,
      getFillColor: [255, 255, 255, 20],
      getLineColor: [255, 255, 255, 110],
      lineWidthMinPixels: 1,
      updateTriggers: { getPolygon: t },
    }),
    new ScatterplotLayer<{ r: number; c: number[] }>({
      id: 'ty-radii',
      data: radii,
      getPosition: () => s.pos,
      getRadius: (d) => d.r * 1000,
      getFillColor: (d) => [d.c[0], d.c[1], d.c[2], 22],
      getLineColor: (d) => [d.c[0], d.c[1], d.c[2], 170],
      stroked: true,
      lineWidthMinPixels: 1.2,
      updateTriggers: { getPosition: t, getRadius: t },
    }),
    new PathLayer<{ p: LngLat[]; c: [number, number, number, number]; w: number }>({
      id: 'ty-track',
      data: [
        { p: past, c: [249, 115, 22, 230], w: 2.6 },
        { p: fc.line, c: [255, 255, 255, 170], w: 1.4 },
      ],
      getPath: (d) => d.p,
      getColor: (d) => d.c,
      getWidth: (d) => d.w,
      widthUnits: 'pixels',
      capRounded: true,
      jointRounded: true,
      updateTriggers: { getPath: t },
    }),
    new ScatterplotLayer<{ pos: LngLat; lead: number; vmax: number }>({
      id: 'ty-fixes',
      data: fc.fixes,
      getPosition: (d) => d.pos,
      getRadius: 4,
      radiusUnits: 'pixels',
      getFillColor: (d) => (d.vmax >= 32.7 ? [249, 115, 22, 255] : d.vmax >= 17.2 ? [250, 204, 21, 255] : [148, 163, 184, 255]),
      getLineColor: [255, 255, 255, 220],
      stroked: true,
      lineWidthMinPixels: 1,
      updateTriggers: { getPosition: t },
    }),
    new TextLayer<{ pos: LngLat; lead: number }>({
      id: 'ty-fix-labels',
      data: fc.fixes,
      getPosition: (d) => d.pos,
      getText: (d) => `+${d.lead}h`,
      getSize: 10,
      getColor: [255, 255, 255, 200],
      getPixelOffset: [14, 0],
      fontFamily: FONT,
      fontWeight: 700,
      outlineWidth: 2.5,
      outlineColor: [3, 10, 23, 230],
      fontSettings: { sdf: true },
      updateTriggers: { getPosition: t },
    }),
    new IconLayer<{ pos: LngLat }>({
      id: 'ty-eye',
      data: [{ pos: s.pos }],
      getIcon: () => TYPHOON_ICON,
      getPosition: (d) => d.pos,
      getSize: 46,
      sizeUnits: 'pixels',
      getAngle: () => -((now / 6) % 360),
      pickable: true,
      updateTriggers: { getPosition: t, getAngle: now },
    }),
    new TextLayer<{ pos: LngLat }>({
      id: 'ty-label',
      data: [{ pos: s.pos }],
      getPosition: (d) => d.pos,
      getText: () => `${label}\n${stats}`,
      characterSet: 'auto',
      getSize: 11.5,
      getColor: [255, 237, 213, 255],
      getPixelOffset: [0, 42],
      fontFamily: FONT,
      fontWeight: 700,
      lineHeight: 1.25,
      outlineWidth: 3,
      outlineColor: [3, 10, 23, 235],
      fontSettings: { sdf: true },
      updateTriggers: { getPosition: t, getText: [Math.round(t / 600), lang] },
    }),
  ]
}

function windLabel(status: string): string {
  return status === 'operating' ? '' : status === 'construction' ? ' (under construction)' : ' (planned)'
}

function berthsGeoJson(): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: BERTHS.map((b) => ({ type: 'Feature', properties: { id: b.id, name: b.name }, geometry: { type: 'Polygon', coordinates: [b.ring] } })),
  }
}

const OVERLAY_ANCHOR = 'overlay-anchor'

function reliefOpacity(basemap: BasemapId): number {
  return BASEMAPS[basemap].dark ? 0.8 : 0.32
}

export default function MapView() {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MlMap | null>(null)
  const overlayRef = useRef<MapboxOverlay | null>(null)
  const overlayAttached = useRef(false)
  const hudDem = useRef<DemGrid | null>(null)
  const hudDemRegional = useRef<DemGrid | null>(null)
  const [ready, setReady] = useState(false)
  const [glOk, setGlOk] = useState(webglAvailable)
  const [cursor, setCursor] = useState<{ lng: number; lat: number; z: number | null } | null>(null)

  const fleet = useMemo(() => displayFleet(), [])
  const trips = useMemo(
    () => fleet.flatMap((v) => v.segments.map((seg) => ({ path: seg.path, timestamps: seg.times, color: VESSEL_COLORS[v.type], dark: v.tag === 'dark' }))),
    [fleet],
  )
  const density = useMemo(() => {
    const surface = (pings: { lat: number; lon: number }[], res: number) => {
      const counts = new Map<string, number>()
      for (const p of pings) {
        const h = latLngToCell(p.lat, p.lon, res)
        counts.set(h, (counts.get(h) ?? 0) + 1)
      }
      const max = Math.max(...counts.values())
      return [...counts.entries()].map(([h, c]) => ({ h, c, n: Math.log1p(c) / Math.log1p(max) }))
    }
    return { local: surface(livePings().pings, 8), regional: surface(regionalPings(), 5) }
  }, [])
  const labels = useMemo<MapLabel[]>(() => {
    const centre = (ring: LngLat[]): LngLat => {
      const b = bboxOfRing(ring)
      return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]
    }
    return [
      ...ZONES.flatMap((z) => (z.kind === 'channel' ? [] : [{ pos: centre(z.ring), name: z.name, nameZh: z.nameZh, kind: z.kind, minZoom: 8.6, maxZoom: 24 }])),
      ...PORTS.map((p) => ({ pos: [p.center[0] + 0.012, p.center[1] + 0.012] as LngLat, name: p.name, nameZh: p.nameZh, kind: 'port' as const, minZoom: 8.6, maxZoom: 24 })),
      ...REGIONAL_PORTS.map((p) => ({
        pos: p.pos,
        name: p.name,
        nameZh: p.nameZh,
        kind: 'rport' as const,
        minZoom: p.weight >= 3 ? 0 : p.weight >= 1 ? 5.9 : 6.8,
        maxZoom: p.id.endsWith('-r') ? 8.6 : 24,
      })),
      ...REGIONAL_ZONES.map((z) => ({ pos: centre(z.ring), name: z.name, nameZh: z.nameZh, kind: 'rmpa' as const, minZoom: 7.4, maxZoom: 24 })),
      ...WIND_FARMS.map((w) => ({ pos: centre(w.ring), name: `${w.name}${windLabel(w.status)}`, nameZh: w.nameZh, kind: 'wind' as const, minZoom: 7.8, maxZoom: 24 })),
      ...PLATFORMS.map((p) => ({ pos: [p.pos[0], p.pos[1] - 0.05] as LngLat, name: p.name, nameZh: p.nameZh, kind: 'platform' as const, minZoom: 7.2, maxZoom: 24 })),
    ]
  }, [])

  // ── map init ────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!containerRef.current || !glOk) return
    let map: MlMap
    try {
      map = createMap(containerRef.current)
    } catch {
      queueMicrotask(() => setGlOk(false))
      return
    }
    map.on('webglcontextlost', () => setGlOk(false))
    mapRef.current = map
    registerMap(map)
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right')

    const overlay = new MapboxOverlay({ interleaved: true, layers: [], getTooltip: tooltip })
    overlayRef.current = overlay

    map.on('load', () => {
      const demSource = { type: 'raster-dem' as const, tiles: [TERRARIUM_URL], encoding: 'terrarium' as const, tileSize: 256, maxzoom: 13 }
      map.addSource('dem-relief', demSource)
      map.addSource('dem-hs', demSource)
      map.addSource('dem-terrain', demSource)
      const before = OVERLAY_ANCHOR
      map.addLayer(
        {
          id: 'bathy-relief',
          type: 'color-relief',
          source: 'dem-relief',
          paint: {
            'color-relief-color': ['interpolate', ['linear'], ['elevation'], -4000, '#01040d', -1000, '#031030', -200, '#041a3f', -80, '#020b1f', -40, '#03183d', -25, '#05285a', -15, '#063a72', -8, '#0a5487', -4, '#0f6f97', -1.5, '#138a9e', -0.2, 'rgba(19,138,158,0)', 0, 'rgba(0,0,0,0)'],
            'color-relief-opacity': reliefOpacity(useConsole.getState().basemap),
          },
        } as LayerSpecification,
        before,
      )
      map.addLayer(
        {
          id: 'hillshade',
          type: 'hillshade',
          source: 'dem-hs',
          paint: { 'hillshade-exaggeration': 0.45, 'hillshade-shadow-color': '#000814', 'hillshade-highlight-color': 'rgba(45,212,191,0.22)', 'hillshade-accent-color': '#06223f' },
        },
        before,
      )
      map.addSource('zones', { type: 'geojson', data: zonesGeoJson() })
      map.addSource('lanes', { type: 'geojson', data: lanesGeoJson() })
      map.addSource('berths', { type: 'geojson', data: berthsGeoJson() })
      map.addLayer({ id: 'mpa-fill', type: 'fill', source: 'zones', filter: ['==', ['get', 'kind'], 'mpa'], paint: { 'fill-color': '#22c55e', 'fill-opacity': 0.1 } })
      map.addLayer({ id: 'mpa-line', type: 'line', source: 'zones', filter: ['==', ['get', 'kind'], 'mpa'], paint: { 'line-color': '#4ade80', 'line-width': 1.4, 'line-dasharray': [3, 2], 'line-opacity': 0.85 } })
      map.addLayer({ id: 'lease-fill', type: 'fill', source: 'zones', filter: ['==', ['get', 'kind'], 'lease'], paint: { 'fill-color': '#a78bfa', 'fill-opacity': 0.14 } })
      map.addLayer({ id: 'lease-line', type: 'line', source: 'zones', filter: ['==', ['get', 'kind'], 'lease'], paint: { 'line-color': '#c4b5fd', 'line-width': 1 } })
      map.addLayer({ id: 'anch-fill', type: 'fill', source: 'zones', filter: ['==', ['get', 'kind'], 'anchorage'], paint: { 'fill-color': '#facc15', 'fill-opacity': 0.05 } })
      map.addLayer({ id: 'anch-line', type: 'line', source: 'zones', filter: ['==', ['get', 'kind'], 'anchorage'], paint: { 'line-color': '#facc15', 'line-width': 1, 'line-dasharray': [1, 2], 'line-opacity': 0.7 } })
      map.addSource('windfarms', { type: 'geojson', data: windGeoJson() })
      map.addLayer({ id: 'wind-fill', type: 'fill', source: 'windfarms', paint: { 'fill-color': ['match', ['get', 'status'], 'operating', '#a3e635', 'construction', '#facc15', '#94a3b8'], 'fill-opacity': 0.16 } })
      map.addLayer({ id: 'wind-line', type: 'line', source: 'windfarms', paint: { 'line-color': ['match', ['get', 'status'], 'operating', '#bef264', 'construction', '#fde047', '#cbd5e1'], 'line-width': 1.2, 'line-opacity': 0.85 } })
      map.addLayer({ id: 'lanes-halo', type: 'line', source: 'lanes', filter: ['!', ['get', 'regional']], paint: { 'line-color': '#38bdf8', 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 6, 12, 26], 'line-opacity': 0.05 } })
      map.addLayer({ id: 'lanes-line', type: 'line', source: 'lanes', filter: ['!', ['get', 'regional']], paint: { 'line-color': '#7dd3fc', 'line-width': 1, 'line-dasharray': [6, 4], 'line-opacity': 0.45 } })
      map.addLayer({ id: 'rlanes-halo', type: 'line', source: 'lanes', filter: ['get', 'regional'], paint: { 'line-color': '#38bdf8', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 3, 9, 14], 'line-opacity': 0.07 } })
      map.addLayer({ id: 'rlanes-line', type: 'line', source: 'lanes', filter: ['get', 'regional'], paint: { 'line-color': '#7dd3fc', 'line-width': 0.9, 'line-dasharray': [4, 3], 'line-opacity': 0.35 } })
      map.addLayer({ id: 'berths-fill', type: 'fill', source: 'berths', paint: { 'fill-color': '#38bdf8', 'fill-opacity': 0.35 } })
      map.addControl(overlay as unknown as maplibregl.IControl)
      overlayAttached.current = true
      setReady(true)
    })

    map.on('mousemove', (e) => {
      const p: LngLat = [e.lngLat.lng, e.lngLat.lat]
      const local = hudDem.current ? sampleDem(hudDem.current, p) : NaN
      const z = Number.isNaN(local) && hudDemRegional.current ? sampleDem(hudDemRegional.current, p) : local
      setCursor({ lng: e.lngLat.lng, lat: e.lngLat.lat, z: Number.isNaN(z) ? null : z })
    })

    loadDem([TWIN.bbox[0], TWIN.bbox[1], TWIN.bbox[2], TWIN.bbox[3]], 9)
      .then((d) => (hudDem.current = d))
      .catch(() => undefined)
    loadDem([REGION.bbox[0], REGION.bbox[1], REGION.bbox[2], REGION.bbox[3]], 6)
      .then((d) => (hudDemRegional.current = d))
      .catch(() => undefined)

    return () => {
      overlayAttached.current = false
      setReady(false)
      registerMap(null)
      map.remove()
      mapRef.current = null
    }
  }, [glOk])

  // ── layer visibility, 3D, camera ────────────────────────────────────────────
  const layers = useConsole((s) => s.layers)
  const view3d = useConsole((s) => s.view3d)
  const camera = useConsole((s) => s.camera)
  const result = useConsole((s) => activeRun(s)?.result)
  const basemap = useConsole((s) => s.basemap)

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    for (const id of BASEMAP_IDS) {
      const vis = id === basemap ? 'visible' : 'none'
      map.setLayoutProperty(`${id}-base`, 'visibility', vis)
      if (map.getLayer(`${id}-ref`)) map.setLayoutProperty(`${id}-ref`, 'visibility', vis)
    }
    map.setPaintProperty('bathy-relief', 'color-relief-opacity', reliefOpacity(basemap))
  }, [basemap, ready])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const vis = (on: boolean) => (on ? 'visible' : 'none')
    for (const id of ['bathy-relief', 'hillshade']) map.setLayoutProperty(id, 'visibility', vis(layers.bathymetry))
    for (const id of ['mpa-fill', 'mpa-line', 'lease-fill', 'lease-line', 'anch-fill', 'anch-line']) map.setLayoutProperty(id, 'visibility', vis(layers.mpa))
    for (const id of ['lanes-halo', 'lanes-line', 'rlanes-halo', 'rlanes-line']) map.setLayoutProperty(id, 'visibility', vis(layers.lanes))
    for (const id of ['wind-fill', 'wind-line']) map.setLayoutProperty(id, 'visibility', vis(layers.energy))
    map.setLayoutProperty('berths-fill', 'visibility', vis(layers.berths))
    if (map.getLayer('flood')) map.setLayoutProperty('flood', 'visibility', vis(layers.analysis))
  }, [layers, ready])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    if (view3d) {
      map.setTerrain({ source: 'dem-terrain', exaggeration: 3 })
      map.easeTo({ pitch: 62, bearing: -18, duration: 1600 })
    } else {
      map.setTerrain(null)
      map.easeTo({ pitch: 0, bearing: 0, duration: 1200 })
    }
  }, [view3d, ready])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || !camera) return
    if (camera.bbox) {
      const [w, s, e, n] = camera.bbox
      map.fitBounds([[w, s], [e, n]], { padding: { top: 70, bottom: 120, left: 40, right: 40 }, pitch: camera.pitch ?? map.getPitch(), bearing: camera.bearing ?? map.getBearing(), duration: camera.duration ?? 1800 })
    } else if (camera.center) {
      map.flyTo({ center: camera.center, zoom: camera.zoom ?? map.getZoom(), pitch: camera.pitch ?? map.getPitch(), bearing: camera.bearing ?? map.getBearing(), duration: camera.duration ?? 1800, essential: true })
    }
  }, [camera, ready])

  // flood raster for storm-surge results
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const surge = result?.kind === 'surge' ? result.data : null
    const src = map.getSource('flood') as ImageSource | undefined
    if (!surge) {
      if (map.getLayer('flood')) map.removeLayer('flood')
      if (src) map.removeSource('flood')
      return
    }
    if (src) src.updateImage({ url: surge.image, coordinates: surge.corners })
    else {
      map.addSource('flood', { type: 'image', url: surge.image, coordinates: surge.corners })
      map.addLayer({ id: 'flood', type: 'raster', source: 'flood', paint: { 'raster-opacity': 0, 'raster-opacity-transition': { duration: 1400 }, 'raster-resampling': 'nearest' } }, map.getLayer('mpa-fill') ? 'mpa-fill' : undefined)
      requestAnimationFrame(() => map.setPaintProperty('flood', 'raster-opacity', 0.85))
    }
  }, [result, ready])

  // ── animation loop ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!ready) return
    let raf = 0
    let last = performance.now()
    const frame = (now: number) => {
      const dtReal = Math.min(0.1, (now - last) / 1000)
      last = now
      const st = useConsole.getState()
      if (st.playing) st.advance(dtReal * st.speed)
      const t = useConsole.getState().t
      const pulse = (now % 2000) / 2000
      const live: LiveVessel[] = []
      const dark: { v: Vessel; pos: LngLat; since: number }[] = []
      const fixes = liveAisActive(st) ? liveFixes() : null
      if (!fixes)
        for (const v of fleet) {
          const s = vesselStateAt(v, t)
          if (!s) continue
          if (s.dark) {
            const lk = lastKnownBefore(v, v.gaps.find(([a, b]) => t > a && t < b)![0])
            if (lk) dark.push({ v, pos: lk.pos, since: lk.t })
          } else live.push({ v, s })
        }
      const sel = st.selection
      if (st.follow && sel?.kind === 'vessel') {
        const pos = fixes ? fixes.find((x) => x.v.mmsi === sel.mmsi)?.pos : live.find((x) => x.v.mmsi === sel.mmsi)?.s.pos
        if (pos) mapRef.current?.jumpTo({ center: pos })
      }
      if (overlayAttached.current) overlayRef.current?.setProps({ layers: buildLayers(t, now, pulse, live, dark, fixes) })
      raf = requestAnimationFrame(frame)
    }

    const labelCache: { bucket: number; layers: Record<LayerId, boolean> | null; data: MapLabel[] } = { bucket: -1, layers: null, data: [] }

    const buildLayers = (t: number, now: number, pulse: number, live: LiveVessel[], dark: { v: Vessel; pos: LngLat; since: number }[], fixes: LiveFix[] | null): Layer[] => {
      const st = useConsole.getState()
      const L = st.layers
      const run = activeRun(st)
      const sel = st.selection
      const out: Layer[] = []
      const zoom = mapRef.current?.getZoom() ?? REGION.zoom
      const iconScale = zoom < 6.5 ? 0.55 : zoom < 8 ? 0.72 : 1
      if (L.density)
        for (const [id, data, elev] of [['density-regional', density.regional, 26000], ['density', density.local, 1400]] as const)
          out.push(
            new H3HexagonLayer<{ h: string; c: number; n: number }>({
              id,
              data,
              getHexagon: (d) => d.h,
              extruded: st.view3d,
              elevationScale: elev,
              getElevation: (d) => d.n,
              getFillColor: (d) => [Math.round(20 + 230 * d.n * d.n), Math.round(120 + 100 * d.n), Math.round(200 - 120 * d.n), Math.round(40 + 150 * d.n)],
              stroked: false,
              pickable: false,
            }),
          )
      if (L.typhoon) out.push(...typhoonLayers(t, now, st.lang))
      if (L.energy)
        out.push(
          new ScatterplotLayer<Platform>({
            id: 'platforms',
            data: PLATFORMS,
            getPosition: (d) => d.pos,
            getRadius: 4.5,
            radiusUnits: 'pixels',
            getFillColor: (d) => (d.kind === 'gas' ? [232, 121, 249, 255] : [251, 146, 60, 255]),
            getLineColor: [3, 10, 23, 255],
            stroked: true,
            lineWidthMinPixels: 1.5,
            pickable: true,
          }),
          new ScatterplotLayer<Platform>({
            id: 'platform-flare',
            data: PLATFORMS,
            getPosition: (d) => d.pos,
            getRadius: 5 + pulse * 9,
            radiusUnits: 'pixels',
            filled: false,
            stroked: true,
            getLineColor: (d) => (d.kind === 'gas' ? [232, 121, 249, Math.round(180 * (1 - pulse))] : [251, 146, 60, Math.round(180 * (1 - pulse))]),
            lineWidthMinPixels: 1,
            updateTriggers: { getRadius: pulse, getLineColor: pulse },
          }),
        )
      if (L.ports)
        out.push(
          new ScatterplotLayer<RegionalPort>({
            id: 'rport-pulse',
            data: REGIONAL_PORTS.filter((p) => p.weight >= 3),
            getPosition: (d) => d.pos,
            getRadius: (d) => 6 + d.weight * 0.8 + pulse * 14,
            radiusUnits: 'pixels',
            filled: false,
            stroked: true,
            getLineColor: (d) => [...PORT_COLOR[d.country], Math.round(170 * (1 - pulse))],
            lineWidthMinPixels: 1.2,
            updateTriggers: { getRadius: pulse, getLineColor: pulse },
          }),
          new ScatterplotLayer<RegionalPort>({
            id: 'rports',
            data: REGIONAL_PORTS,
            getPosition: (d) => d.pos,
            getRadius: (d) => 3 + Math.sqrt(d.weight) * 1.6,
            radiusUnits: 'pixels',
            getFillColor: (d) => [...PORT_COLOR[d.country], 255],
            getLineColor: [3, 10, 23, 255],
            stroked: true,
            lineWidthMinPixels: 1.5,
            pickable: true,
            onClick: (info: PickingInfo<RegionalPort>) => {
              if (info.object) useConsole.getState().flyTo({ center: info.object.pos, zoom: Math.max(9.5, zoom), duration: 1800 })
            },
          }),
        )
      if (L.analysis && run?.result) out.push(...analysisLayers(run.result, pulse, st.view3d))
      if (fixes) out.push(...liveAisLayers(fixes, L, sel, iconScale, pulse))
      if (L.trails && !fixes)
        out.push(
          new TripsLayer<(typeof trips)[number]>({
            id: 'trails',
            data: trips,
            getPath: (d) => d.path,
            getTimestamps: (d) => d.timestamps,
            getColor: (d) => d.color,
            currentTime: t,
            trailLength: 3000,
            fadeTrail: true,
            widthMinPixels: 1.8,
            capRounded: true,
            jointRounded: true,
            opacity: 0.85,
          }),
        )
      if (L.vessels && !fixes) {
        out.push(
          new ScatterplotLayer<LiveVessel>({
            id: 'vessel-glow',
            data: live,
            getPosition: (d) => d.s.pos,
            getRadius: (d) => 120 + d.v.lengthM * 0.9,
            radiusMinPixels: 5 * iconScale,
            radiusMaxPixels: 16 * iconScale,
            getFillColor: (d) => [...VESSEL_COLORS[d.v.type], 45],
            updateTriggers: { getPosition: t },
          }),
          new IconLayer<LiveVessel>({
            id: 'vessels',
            data: live,
            getIcon: () => ARROW_ICON,
            getPosition: (d) => d.s.pos,
            getAngle: (d) => -d.s.heading,
            getSize: (d) => 10 + Math.min(14, d.v.lengthM / 28),
            sizeUnits: 'pixels',
            sizeScale: iconScale,
            getColor: (d) => (sel?.kind === 'vessel' && sel.mmsi === d.v.mmsi ? [255, 255, 255, 255] : [...VESSEL_COLORS[d.v.type], 255]),
            pickable: true,
            updateTriggers: { getPosition: t, getAngle: t, getColor: sel },
            onClick: (info: PickingInfo<LiveVessel>) => {
              if (info.object) useConsole.getState().select({ kind: 'vessel', mmsi: info.object.v.mmsi })
            },
          }),
          new ScatterplotLayer<{ v: Vessel; pos: LngLat; since: number }>({
            id: 'dark-vessels',
            data: dark,
            getPosition: (d) => d.pos,
            getRadius: 200 + pulse * 900,
            radiusMinPixels: 3 + pulse * 12,
            filled: false,
            stroked: true,
            getLineColor: [251, 113, 133, Math.round(255 * (1 - pulse))],
            lineWidthMinPixels: 2,
            pickable: true,
            updateTriggers: { getRadius: pulse, getLineColor: pulse },
            onClick: (info: PickingInfo<{ v: Vessel }>) => {
              if (info.object) useConsole.getState().select({ kind: 'vessel', mmsi: info.object.v.mmsi })
            },
          }),
          new TextLayer<{ v: Vessel; pos: LngLat; since: number }>({
            id: 'dark-labels',
            data: dark,
            getPosition: (d) => d.pos,
            getText: () => 'AIS DARK',
            getSize: 10,
            getColor: [251, 113, 133, 255],
            getPixelOffset: [0, -16],
            fontFamily: FONT,
            fontWeight: 700,
          }),
        )
        if (sel?.kind === 'vessel') {
          const v = fleet.find((x) => x.mmsi === sel.mmsi)
          if (v) {
            const idx = v.times.findIndex((x) => x > t)
            const past = v.path.slice(Math.max(0, idx - 400), Math.max(0, idx))
            out.push(new PathLayer({ id: 'sel-track', data: [{ p: past }], getPath: (d: { p: LngLat[] }) => d.p, getColor: [255, 255, 255, 160], widthMinPixels: 1.5, updateTriggers: { getPath: t } }))
          }
        }
      }
      if (L.sensors) {
        out.push(
          new ScatterplotLayer<Sensor>({
            id: 'sensor-ring',
            data: ALL_SENSORS,
            getPosition: (d) => d.position,
            getRadius: 250 + pulse * 1300,
            radiusMinPixels: 4 + pulse * 10,
            filled: false,
            stroked: true,
            getLineColor: (d) => (d.kind === 'tide-gauge' ? [250, 204, 21, Math.round(200 * (1 - pulse))] : [45, 212, 191, Math.round(200 * (1 - pulse))]),
            lineWidthMinPixels: 1.2,
            updateTriggers: { getRadius: pulse, getLineColor: pulse },
          }),
          new ScatterplotLayer<Sensor>({
            id: 'sensors',
            data: ALL_SENSORS,
            getPosition: (d) => d.position,
            getRadius: 220,
            radiusMinPixels: 4.5 * Math.max(0.75, iconScale),
            getFillColor: (d) => (d.kind === 'tide-gauge' ? [250, 204, 21, 255] : d.kind === 'met-buoy' ? [125, 211, 252, 255] : [45, 212, 191, 255]),
            getLineColor: [3, 10, 23, 255],
            stroked: true,
            lineWidthMinPixels: 2,
            pickable: true,
            onClick: (info: PickingInfo<Sensor>) => {
              if (info.object) useConsole.getState().select({ kind: 'sensor', id: info.object.id })
            },
          }),
        )
      }
      const bucket = LABEL_STEPS.filter((s) => zoom >= s).length
      if (labelCache.bucket !== bucket || labelCache.layers !== L) {
        labelCache.bucket = bucket
        labelCache.layers = L
        labelCache.data = labels.filter((l) => zoom >= l.minZoom && zoom < l.maxZoom && labelLayer(l.kind, L))
      }
      out.push(
        new TextLayer<MapLabel>({
          id: 'zone-labels',
          data: labelCache.data,
          getPosition: (d) => d.pos,
          getText: (d) => (st.lang === 'zh' ? d.nameZh : d.name),
          characterSet: 'auto',
          getSize: (d) => (d.kind === 'port' ? 12 : d.kind === 'rport' ? 11.5 : 10.5),
          getColor: (d) => LABEL_COLOR[d.kind],
          getPixelOffset: (d) => (d.kind === 'rport' ? [0, -13] : [0, 0]),
          fontFamily: FONT,
          fontWeight: 600,
          outlineWidth: 3,
          outlineColor: [3, 10, 23, 230],
          fontSettings: { sdf: true },
          updateTriggers: { getText: st.lang },
        }),
      )
      return out
    }

    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [ready, fleet, trips, density, labels])

  if (!glOk) return <FallbackMap />

  return (
    <div className="absolute inset-0">
      {/* maplibre's unlayered `.maplibregl-map { position: relative }` overrides Tailwind's `absolute`, so size by height instead */}
      <div ref={containerRef} className="h-full w-full" />
      {cursor && (
        <div className="pointer-events-none absolute bottom-[132px] left-3 z-10 rounded-md bg-abyss/80 px-2.5 py-1.5 font-mono text-[10.5px] text-slate-300 ring-1 ring-white/10 backdrop-blur">
          <span className="text-slate-500">LAT</span> {cursor.lat.toFixed(4)}° <span className="ml-2 text-slate-500">LON</span> {cursor.lng.toFixed(4)}°
          {cursor.z !== null && (
            <span className={cursor.z < 0 ? 'ml-2 text-sky-300' : 'ml-2 text-emerald-300'}>
              {cursor.z < 0 ? `DEPTH ${(-cursor.z).toFixed(1)} m` : `ELEV ${cursor.z.toFixed(1)} m`}
            </span>
          )}
          <span className="ml-2 text-slate-500">CGCS2000 · NHD85</span>
        </div>
      )}
    </div>
  )
}

function createMap(container: HTMLDivElement): MlMap {
  return new maplibregl.Map({
    container,
    style: basemapStyle(useConsole.getState().basemap),
    bounds: [[REGION.view[0], REGION.view[1]], [REGION.view[2], REGION.view[3]]],
    fitBoundsOptions: { padding: { top: 40, bottom: 110, left: 20, right: 20 } },
    minZoom: 3,
    pitch: 0,
    maxPitch: 75,
    attributionControl: { compact: true, customAttribution: 'Terrain & bathymetry: AWS Terrain Tiles (SRTM, GEBCO, ETOPO1) · IntelliGIS Marine' },
    canvasContextAttributes: { preserveDrawingBuffer: true, antialias: true },
  })
}

function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'))
  } catch {
    return false
  }
}

function tooltip(info: PickingInfo): { html: string } | null {
  const o = info.object as unknown
  if (!o || !info.layer) return null
  const id = info.layer.id
  if (id === 'vessels') {
    const { v, s } = o as LiveVessel
    return { html: `<b>${v.name}</b><br/><span class="muted">${VESSEL_LABEL[v.type]} · ${v.flag} · MMSI ${v.mmsi}</span><br/>${s.sog.toFixed(1)} kn · ${Math.round(s.heading)}° · → ${v.destination}` }
  }
  if (id === 'live-vessels' || id === 'live-moored') {
    const { v, ageS } = o as LiveFix
    const age = ageS < 90 ? `${Math.round(ageS)} s ago` : `${Math.round(ageS / 60)} min ago`
    return { html: `<b>${v.name}</b> <span style="color:#14b8a6">● LIVE</span><br/><span class="muted">${VESSEL_LABEL[v.type]} · ${v.flag} · MMSI ${v.mmsi}</span><br/>${v.sog.toFixed(1)} kn · ${Math.round(v.cog)}° · ${navStatusLabel(v.nav)}${v.destination ? ` · → ${v.destination}` : ''}<br/><span class="muted">last fix ${age}</span>` }
  }
  if (id === 'rports') {
    const p = o as RegionalPort
    return { html: `<b>${p.name}</b> · ${p.nameZh}<br/><span class="muted">${p.province} · ${p.locode} · ${p.kind} port</span><br/>Click to zoom in` }
  }
  if (id === 'platforms') {
    const p = o as Platform
    return { html: `<b>${p.name}</b> · ${p.nameZh}<br/><span class="muted">Offshore ${p.kind} production · 500 m safety zone</span>` }
  }
  if (id === 'ty-eye') {
    const s = typhoonAt(useConsole.getState().t)
    return { html: `<b>${TYPHOON.name}</b> · ${s.category}<br/>${s.vmax.toFixed(0)} m/s · ${s.pres.toFixed(0)} hPa · moving ${Math.round(s.heading)}° at ${Math.round(s.speedKmh)} km/h<br/><span class="muted">Gale radius ${Math.round(s.r34)} km · storm ${Math.round(s.r50)} km · typhoon ${Math.round(s.r64)} km</span>` }
  }
  if (id === 'sensors') {
    const sensor = o as Sensor
    const r = readSensor(sensor, useConsole.getState().t)
    return { html: `<b>${sensor.name}</b><br/>Water level ${r.waterLevelMsl.toFixed(2)} m MSL · Hs ${r.hs.toFixed(2)} m<br/>SST ${r.sst.toFixed(1)} °C · wind ${r.wind.toFixed(1)} m/s` }
  }
  if (id === 'surge-assets' || id === 'surge-cols') {
    const e = o as AssetExposure
    return { html: `<b>${e.asset.name}</b><br/><span class="muted">${ASSET_CLASS_META[e.asset.cls].label} · ${e.asset.district}</span><br/>Ground ${e.elevation.toFixed(1)} m · flood depth <b>${e.depth.toFixed(2)} m</b><br/>P(flood) ${(e.pFlood * 100).toFixed(0)}% · ¥${e.asset.valueM}M` }
  }
  if (id === 'siting-hex') {
    const c = o as SitingCell
    return { html: c.excluded ? `<b>Excluded</b> · ${c.excluded}` : `<b>Suitability ${(c.score * 100).toFixed(0)}</b><br/>Depth ${c.depth.toFixed(0)} m LAT · wind ${c.wind.toFixed(2)} m/s<br/>AIS reports ${c.shipping} · eco proximity ${(c.ecology * 100).toFixed(0)}%` }
  }
  if (id === 'loiter-tracks') {
    const d = o as { v: { name: string; type: string; mmsi: string }; e: { hours: number } }
    return { html: `<b>${d.v.name}</b><br/>${d.v.type} · MMSI ${d.v.mmsi}<br/>Dwell <b>${d.e.hours.toFixed(1)} h</b> inside MPA` }
  }
  if (id === 'port-berths') {
    const d = o as { b: { name: string }; s: { utilisation: number; calls: number; avgBerthH: number } }
    return { html: `<b>${d.b.name}</b><br/>Utilisation ${(d.s.utilisation * 100).toFixed(0)}% · ${d.s.calls} calls · avg ${d.s.avgBerthH.toFixed(1)} h` }
  }
  if (id === 'dark-arcs') {
    const g = o as { name: string; hours: number; jumpKm: number; impliedKn: number }
    return { html: `<b>${g.name}</b><br/>Dark ${g.hours.toFixed(1)} h · reappeared ${g.jumpKm.toFixed(1)} km away (${g.impliedKn.toFixed(1)} kn implied)` }
  }
  return null
}
