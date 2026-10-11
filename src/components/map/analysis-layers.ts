import { H3HexagonLayer } from '@deck.gl/geo-layers'
import { ArcLayer, ColumnLayer, PathLayer, PolygonLayer, ScatterplotLayer, TextLayer } from '@deck.gl/layers'
import type { Layer } from '@deck.gl/core'
import { cellToBoundary } from 'h3-js'
import { BERTHS, zoneById } from '@/lib/geo/region'
import type { LngLat } from '@/lib/geo/region'
import { ASSET_CLASS_META } from '@/lib/sim/assets'
import type { AnalysisResult, AssetExposure, BerthStat, DarkGap, LoiterVessel, Site, SitingCell } from '@/lib/engine/types'
import { scoreColor } from './style'

const FONT = 'Helvetica Neue, Arial, sans-serif'

export function analysisLayers(result: AnalysisResult, pulse: number, view3d: boolean): Layer[] {
  switch (result.kind) {
    case 'surge': {
      const exposed = result.data.exposed.slice(0, 600)
      return [
        view3d
          ? new ColumnLayer<AssetExposure>({
              id: 'surge-cols',
              data: exposed,
              diskResolution: 12,
              radius: 70,
              extruded: true,
              elevationScale: 220,
              getPosition: (d) => d.asset.position,
              getElevation: (d) => Math.max(0.15, d.depth),
              getFillColor: (d) => [...ASSET_CLASS_META[d.asset.cls].color, 230],
              pickable: true,
            })
          : new ScatterplotLayer<AssetExposure>({
              id: 'surge-assets',
              data: exposed,
              getPosition: (d) => d.asset.position,
              getRadius: (d) => 60 + d.depth * 90,
              radiusMinPixels: 2.5,
              radiusMaxPixels: 14,
              getFillColor: (d) => [...ASSET_CLASS_META[d.asset.cls].color, 220],
              getLineColor: [3, 10, 23, 255],
              lineWidthMinPixels: 1,
              stroked: true,
              pickable: true,
            }),
        new ScatterplotLayer<AssetExposure>({
          id: 'surge-top-ring',
          data: exposed.slice(0, 5),
          getPosition: (d) => d.asset.position,
          getRadius: 260 + pulse * 380,
          getFillColor: [0, 0, 0, 0],
          getLineColor: [251, 113, 133, Math.round(255 * (1 - pulse))],
          stroked: true,
          filled: false,
          lineWidthMinPixels: 2,
          updateTriggers: { getRadius: pulse, getLineColor: pulse },
        }),
        new TextLayer<AssetExposure>({
          id: 'surge-top-labels',
          data: exposed.slice(0, 5),
          getPosition: (d) => d.asset.position,
          getText: (d, { index }) => `#${index + 1}  ${d.asset.name.length > 34 ? d.asset.name.slice(0, 33) + '…' : d.asset.name}`,
          getSize: 11,
          getColor: [255, 228, 230, 255],
          getPixelOffset: [12, -12],
          getTextAnchor: 'start',
          fontFamily: FONT,
          fontWeight: 600,
          background: true,
          getBackgroundColor: [76, 5, 25, 210],
          backgroundPadding: [5, 3],
        }),
      ]
    }
    case 'siting': {
      const cells = result.data.cells
      const siteOf = new Map<string, Site>()
      result.data.sites.forEach((s) => s.cells.forEach((h) => siteOf.set(h, s)))
      return [
        new H3HexagonLayer<SitingCell>({
          id: 'siting-hex',
          data: cells,
          getHexagon: (d) => d.h3,
          extruded: view3d,
          elevationScale: 9000,
          getElevation: (d) => (d.excluded ? 0 : d.score),
          getFillColor: (d) => (d.excluded ? (d.excluded === 'land' ? [0, 0, 0, 0] : [120, 30, 50, 70]) : [...scoreColor(d.score), siteOf.has(d.h3) ? 235 : 150]),
          getLineColor: (d) => (siteOf.has(d.h3) ? [255, 255, 255, 220] : [45, 212, 191, 40]),
          lineWidthMinPixels: 1,
          stroked: true,
          wireframe: view3d,
          pickable: true,
          updateTriggers: { getFillColor: result.data.weights, getElevation: result.data.weights, getLineColor: result.data.weights },
          transitions: { getElevation: 600, getFillColor: 400 },
        }),
        new PolygonLayer<Site>({
          id: 'siting-site-outline',
          data: result.data.sites,
          getPolygon: (s) => s.cells.map((h) => cellToBoundary(h, true)),
          filled: false,
          stroked: true,
          getLineColor: (s) => (s.rank === 1 ? [250, 204, 21, 255] : [255, 255, 255, 180]),
          lineWidthMinPixels: 1.5,
          updateTriggers: { getPolygon: result.data.weights },
        }),
        new TextLayer<Site>({
          id: 'siting-labels',
          data: result.data.sites,
          getPosition: (s) => [...s.centroid, view3d ? s.score * 9000 + 600 : 0] as unknown as LngLat,
          getText: (s) => `${s.id} · ${s.capacityMW ? `${Math.round(s.capacityMW)} MW` : `${Math.round(s.areaKm2)} km²`}`,
          getSize: 13,
          fontWeight: 700,
          getColor: (s) => (s.rank === 1 ? [17, 24, 39, 255] : [226, 236, 246, 255]),
          background: true,
          getBackgroundColor: (s) => (s.rank === 1 ? [250, 204, 21, 240] : [6, 19, 42, 220]),
          backgroundPadding: [6, 3],
          fontFamily: FONT,
          updateTriggers: { getText: result.data.weights, getPosition: result.data.weights },
        }),
      ]
    }
    case 'loitering': {
      const eps = result.data.vessels.flatMap((v) => v.episodes.map((e) => ({ v, e })))
      return [
        new PathLayer<{ v: LoiterVessel; e: LoiterVessel['episodes'][number] }>({
          id: 'loiter-glow',
          data: eps,
          getPath: (d) => d.e.path,
          getColor: [244, 63, 94, 60],
          getWidth: 9,
          widthMinPixels: 6,
          capRounded: true,
          jointRounded: true,
        }),
        new PathLayer<{ v: LoiterVessel; e: LoiterVessel['episodes'][number] }>({
          id: 'loiter-tracks',
          data: eps,
          getPath: (d) => d.e.path,
          getColor: (d) => (d.v.risk > 0.75 ? [251, 113, 133, 255] : [251, 191, 36, 230]),
          widthMinPixels: 1.6,
          capRounded: true,
          jointRounded: true,
          pickable: true,
        }),
        new ScatterplotLayer<{ v: LoiterVessel; e: LoiterVessel['episodes'][number] }>({
          id: 'loiter-pulse',
          data: eps.filter((d) => d.v.risk > 0.75),
          getPosition: (d) => d.e.path[Math.floor(d.e.path.length / 2)],
          getRadius: 150 + pulse * 600,
          filled: false,
          stroked: true,
          getLineColor: [251, 113, 133, Math.round(220 * (1 - pulse))],
          lineWidthMinPixels: 1.5,
          updateTriggers: { getRadius: pulse, getLineColor: pulse },
        }),
      ]
    }
    case 'port': {
      const stats = new Map(result.data.berths.map((b) => [b.id, b]))
      const berths = BERTHS.filter((b) => b.port === result.data.port).map((b) => ({ b, s: stats.get(b.id)! }))
      const anch = zoneById(result.data.port === 'yantian' ? 'anch-mirs' : 'anch-west')!
      return [
        new PolygonLayer<{ b: (typeof BERTHS)[number]; s: BerthStat }>({
          id: 'port-berths',
          data: berths,
          getPolygon: (d) => d.b.ring,
          extruded: true,
          getElevation: (d) => d.s.utilisation * (view3d ? 900 : 1),
          getFillColor: (d) => [...scoreColor(d.s.utilisation), 230],
          getLineColor: [255, 255, 255, 200],
          lineWidthMinPixels: 1,
          pickable: true,
        }),
        new TextLayer<{ b: (typeof BERTHS)[number]; s: BerthStat }>({
          id: 'port-labels',
          data: berths,
          getPosition: (d) => [d.b.ring[2][0], d.b.ring[2][1], view3d ? d.s.utilisation * 900 + 80 : 0] as unknown as LngLat,
          getText: (d) => `${Math.round(d.s.utilisation * 100)}%`,
          getSize: 11,
          fontWeight: 700,
          getColor: [255, 255, 255, 255],
          background: true,
          getBackgroundColor: [6, 19, 42, 220],
          backgroundPadding: [4, 2],
          fontFamily: FONT,
        }),
        new PolygonLayer({
          id: 'port-anchorage',
          data: [anch],
          getPolygon: (z: typeof anch) => z.ring,
          getFillColor: [250, 204, 21, 30 + Math.round(30 * pulse)],
          getLineColor: [250, 204, 21, 200],
          lineWidthMinPixels: 1.5,
          updateTriggers: { getFillColor: pulse },
        }),
      ]
    }
    case 'dark': {
      return [
        new ArcLayer<DarkGap>({
          id: 'dark-arcs',
          data: result.data.gaps,
          getSourcePosition: (d) => d.lastPos,
          getTargetPosition: (d) => d.resumePos,
          getSourceColor: [251, 113, 133, 255],
          getTargetColor: [250, 204, 21, 255],
          getWidth: 3,
          getHeight: 0.6,
          pickable: true,
        }),
        new ScatterplotLayer<DarkGap>({
          id: 'dark-last',
          data: result.data.gaps,
          getPosition: (d) => d.lastPos,
          getRadius: 300 + pulse * 1400,
          filled: false,
          stroked: true,
          getLineColor: [251, 113, 133, Math.round(255 * (1 - pulse))],
          lineWidthMinPixels: 2,
          updateTriggers: { getRadius: pulse, getLineColor: pulse },
        }),
        new TextLayer<DarkGap>({
          id: 'dark-labels',
          data: result.data.gaps,
          getPosition: (d) => d.lastPos,
          getText: (d) => `${d.name} · dark ${d.hours.toFixed(1)} h`,
          getSize: 11,
          getPixelOffset: [12, -10],
          getTextAnchor: 'start',
          getColor: [255, 228, 230, 255],
          background: true,
          getBackgroundColor: [76, 5, 25, 210],
          backgroundPadding: [5, 3],
          fontFamily: FONT,
          fontWeight: 600,
        }),
      ]
    }
    default: {
      const exhaustive: never = result
      return exhaustive
    }
  }
}
