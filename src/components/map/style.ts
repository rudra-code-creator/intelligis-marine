import type { LayerSpecification, StyleSpecification } from 'maplibre-gl'
import type { VesselType } from '@/lib/sim/ais'

export type RGB = [number, number, number]

export const VESSEL_COLORS: Record<VesselType, RGB> = {
  container: [56, 189, 248],
  tanker: [251, 146, 60],
  bulk: [167, 139, 250],
  lng: [244, 114, 182],
  ferry: [250, 204, 21],
  fishing: [45, 212, 191],
  tug: [148, 163, 184],
  dredger: [163, 230, 53],
  passenger: [253, 224, 71],
  cargo: [129, 140, 248],
  other: [203, 213, 225],
}

export const VESSEL_LABEL: Record<VesselType, string> = {
  container: 'Container',
  tanker: 'Tanker',
  bulk: 'Bulk carrier',
  lng: 'LNG carrier',
  ferry: 'Ferry',
  fishing: 'Fishing',
  tug: 'Tug',
  dredger: 'Dredger',
  passenger: 'Passenger',
  cargo: 'Cargo',
  other: 'Other / unknown',
}

export const ARROW_ICON = {
  url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><path d="M32 4 L50 56 L32 46 L14 56 Z" fill="white"/></svg>',
  )}`,
  width: 64,
  height: 64,
  anchorY: 32,
  mask: true,
}

export const TYPHOON_ICON = {
  url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="-64 -64 128 128"><g fill="none" stroke-linecap="round"><path d="M0 -14 C 22 -14 34 -34 18 -56" stroke="#fb923c" stroke-width="11"/><path d="M0 14 C -22 14 -34 34 -18 56" stroke="#fb923c" stroke-width="11"/><path d="M0 -14 C 22 -14 34 -34 18 -56" stroke="#fff7ed" stroke-width="3"/><path d="M0 14 C -22 14 -34 34 -18 56" stroke="#fff7ed" stroke-width="3"/></g><circle r="18" fill="#7c2d12" stroke="#fb923c" stroke-width="6"/><circle r="6" fill="#fff7ed"/></svg>',
  )}`,
  width: 128,
  height: 128,
  anchorY: 64,
  mask: false,
}

export type BasemapId = 'esri-ocean' | 'esri-imagery' | 'esri-light' | 'esri-dark' | 'carto-dark'

const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services'
const ESRI_ATTRIBUTION = 'Basemap © Esri, Garmin, GEBCO, NOAA NGDC, Maxar, and other contributors'

export const BASEMAPS: Record<BasemapId, { label: string; labelZh: string; base: string; ref?: string; maxzoom: number; attribution: string; dark: boolean }> = {
  'esri-ocean': { label: 'Esri Ocean', labelZh: 'Esri 海洋', base: `${ESRI}/Ocean/World_Ocean_Base/MapServer/tile/{z}/{y}/{x}`, ref: `${ESRI}/Ocean/World_Ocean_Reference/MapServer/tile/{z}/{y}/{x}`, maxzoom: 10, attribution: ESRI_ATTRIBUTION, dark: false },
  'esri-imagery': { label: 'Esri Imagery', labelZh: 'Esri 影像', base: `${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`, ref: `${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`, maxzoom: 18, attribution: ESRI_ATTRIBUTION, dark: true },
  'esri-light': { label: 'Esri Light Gray', labelZh: 'Esri 浅灰', base: `${ESRI}/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}`, ref: `${ESRI}/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}`, maxzoom: 16, attribution: ESRI_ATTRIBUTION, dark: false },
  'esri-dark': { label: 'Esri Dark Gray', labelZh: 'Esri 深灰', base: `${ESRI}/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}`, ref: `${ESRI}/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}`, maxzoom: 16, attribution: ESRI_ATTRIBUTION, dark: true },
  'carto-dark': { label: 'CARTO Dark', labelZh: 'CARTO 深色', base: 'https://basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}.png', ref: 'https://basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}.png', maxzoom: 18, attribution: '© CARTO © OpenStreetMap contributors', dark: true },
}

export const BASEMAP_IDS = Object.keys(BASEMAPS) as BasemapId[]

/** Every basemap lives in one style and is toggled by visibility, so custom sources survive a switch. */
export function basemapStyle(active: BasemapId): StyleSpecification {
  const sources: StyleSpecification['sources'] = {}
  const base: LayerSpecification[] = []
  const ref: LayerSpecification[] = []
  for (const id of BASEMAP_IDS) {
    const b = BASEMAPS[id]
    const visibility = id === active ? 'visible' : 'none'
    sources[`${id}-base`] = { type: 'raster', tiles: [b.base], tileSize: 256, maxzoom: b.maxzoom, attribution: b.attribution }
    base.push({ id: `${id}-base`, type: 'raster', source: `${id}-base`, layout: { visibility } })
    if (b.ref) {
      sources[`${id}-ref`] = { type: 'raster', tiles: [b.ref], tileSize: 256, maxzoom: b.maxzoom }
      ref.push({ id: `${id}-ref`, type: 'raster', source: `${id}-ref`, layout: { visibility } })
    }
  }
  return {
    version: 8,
    sources,
    layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#04101f' } }, ...base, { id: 'overlay-anchor', type: 'background', paint: { 'background-opacity': 0 } }, ...ref],
  }
}

export function scoreColor(v: number): RGB {
  const stops: [number, RGB][] = [
    [0, [12, 40, 82]],
    [0.35, [14, 116, 144]],
    [0.6, [45, 212, 191]],
    [0.8, [250, 204, 21]],
    [1, [251, 113, 133]],
  ]
  for (let i = 1; i < stops.length; i++) {
    if (v <= stops[i][0]) {
      const [a, ca] = stops[i - 1]
      const [b, cb] = stops[i]
      const f = (v - a) / (b - a)
      return [0, 1, 2].map((k) => Math.round(ca[k] + (cb[k] - ca[k]) * f)) as RGB
    }
  }
  return stops[stops.length - 1][1]
}
