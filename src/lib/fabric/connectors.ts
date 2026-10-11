export type ConnectorMode = 'live' | 'simulated' | 'catalogued'
export type ConnectorGroup = 'satellite' | 'vessel' | 'in-situ' | 'seabed' | 'reanalysis' | 'registry'

export interface Connector {
  id: string
  name: string
  nameZh: string
  group: ConnectorGroup
  mode: ConnectorMode
  provider: string
  crs: string
  vdatum: string
  resolution: string
  cadence: string
  epoch: string
  records: string
}

export const CONNECTORS: Connector[] = [
  { id: 'dem', name: 'SRTM + GEBCO terrain & bathymetry', nameZh: 'SRTM + GEBCO 地形与水深', group: 'seabed', mode: 'live', provider: 'AWS Terrain Tiles', crs: 'EPSG:3857 tiles', vdatum: 'EGM96', resolution: '76 m (z11)', cadence: 'static', epoch: '2000 / 2023', records: 'on demand' },
  { id: 'basemap', name: 'Esri Ocean & Imagery basemaps', nameZh: 'Esri 海洋与影像底图', group: 'registry', mode: 'live', provider: 'Esri · GEBCO · NOAA', crs: 'EPSG:3857', vdatum: '—', resolution: 'raster tiles', cadence: 'periodic', epoch: '2026', records: 'tiles on demand' },
  { id: 'ais-region', name: 'Regional AIS (South China Sea, Taiwan Strait, Malacca Strait)', nameZh: '区域 AIS（南海、台湾海峡、马六甲海峡）', group: 'vessel', mode: 'simulated', provider: 'Coastal AIS + S-AIS', crs: 'WGS84', vdatum: '—', resolution: 'point', cadence: '10 s – 3 min', epoch: 'live', records: '~9M / day' },
  { id: 'typhoon', name: 'Tropical cyclone best track & forecast', nameZh: '热带气旋路径与预报', group: 'reanalysis', mode: 'simulated', provider: 'CMA · HKO · JTWC format', crs: 'WGS84', vdatum: '—', resolution: '6-hourly fixes', cadence: '3 h', epoch: 'live', records: 'per storm' },
  { id: 'ais-t', name: 'Terrestrial AIS (Shenzhen VTS)', nameZh: '岸基 AIS（深圳 VTS）', group: 'vessel', mode: 'simulated', provider: 'VTS feed', crs: 'WGS84', vdatum: '—', resolution: 'point', cadence: '2–10 s', epoch: 'live', records: '~1.2M / day' },
  { id: 'ais-s', name: 'Satellite AIS', nameZh: '卫星 AIS', group: 'vessel', mode: 'simulated', provider: 'S-AIS constellation', crs: 'WGS84', vdatum: '—', resolution: 'point', cadence: '~15 min', epoch: 'live', records: '~90k / day' },
  { id: 'ais-archive', name: 'AIS trajectory archive (30 d)', nameZh: 'AIS 轨迹档案（30 天）', group: 'vessel', mode: 'simulated', provider: 'Lineage store', crs: 'WGS84', vdatum: '—', resolution: 'point', cadence: 'batch', epoch: 'rolling 30 d', records: 'compressed' },
  { id: 'tide', name: 'Tide gauges (Chiwan, Yantian)', nameZh: '验潮站（赤湾、盐田）', group: 'in-situ', mode: 'simulated', provider: 'MSA / SOA', crs: 'CGCS2000', vdatum: 'Chart datum', resolution: 'point', cadence: '1 min', epoch: 'live', records: '2 stations' },
  { id: 'buoy', name: 'Wave & met-ocean buoys', nameZh: '波浪与气象海洋浮标', group: 'in-situ', mode: 'simulated', provider: 'SOA buoy network', crs: 'CGCS2000', vdatum: 'MSL', resolution: 'point', cadence: '10 min', epoch: 'live', records: '4 buoys' },
  { id: 'ctd', name: 'CTD / water-quality stations', nameZh: 'CTD / 水质监测站', group: 'in-situ', mode: 'simulated', provider: 'Shenzhen EEB', crs: 'CGCS2000', vdatum: 'MSL', resolution: 'point', cadence: '30 min', epoch: 'live', records: '1 station' },
  { id: 'era5', name: 'ERA5 wind reanalysis (100 m)', nameZh: 'ERA5 风场再分析（100 米）', group: 'reanalysis', mode: 'simulated', provider: 'ECMWF C3S', crs: 'WGS84', vdatum: '—', resolution: '0.25°', cadence: 'hourly', epoch: '1991–2025 mean', records: 'gridded' },
  { id: 'surge', name: 'Storm-surge return levels', nameZh: '风暴潮重现期水位', group: 'reanalysis', mode: 'simulated', provider: 'GTSR-style extremes', crs: 'WGS84', vdatum: 'MSL', resolution: 'coastal points', cadence: 'static', epoch: '1979–2024', records: 'RP 10–200 yr' },
  { id: 'mpa', name: 'Marine protected areas', nameZh: '海洋保护区', group: 'registry', mode: 'simulated', provider: 'Digitised MPA registry', crs: 'CGCS2000', vdatum: '—', resolution: 'polygon', cadence: 'quarterly', epoch: '2025', records: '4 reserves' },
  { id: 'berths', name: 'Port berth & anchorage registry', nameZh: '港口泊位与锚地', group: 'registry', mode: 'simulated', provider: 'Port operators', crs: 'CGCS2000', vdatum: 'Chart datum', resolution: 'polygon', cadence: 'monthly', epoch: '2026', records: '18 berths · 2 anchorages' },
  { id: 'assets', name: 'Coastal asset registry', nameZh: '沿海资产登记', group: 'registry', mode: 'simulated', provider: 'Municipal asset register', crs: 'CGCS2000', vdatum: '—', resolution: 'point', cadence: 'quarterly', epoch: '2026', records: '1,442 assets' },
  { id: 's1', name: 'Sentinel-1 SAR (C-band)', nameZh: '哨兵一号 SAR（C 波段）', group: 'satellite', mode: 'catalogued', provider: 'Copernicus', crs: 'UTM 50N', vdatum: '—', resolution: '10–20 m', cadence: '6–12 d', epoch: 'rolling', records: 'GRD scenes' },
  { id: 's2', name: 'Sentinel-2 MSI optical', nameZh: '哨兵二号多光谱', group: 'satellite', mode: 'catalogued', provider: 'Copernicus', crs: 'UTM 50N', vdatum: '—', resolution: '10 m', cadence: '5 d', epoch: 'rolling', records: 'L2A tiles' },
  { id: 'himawari', name: 'Himawari-9 SST', nameZh: '向日葵九号海表温度', group: 'satellite', mode: 'catalogued', provider: 'JMA', crs: 'WGS84', vdatum: '—', resolution: '2 km', cadence: '10 min', epoch: 'live', records: 'gridded' },
  { id: 'cmems', name: 'Copernicus Marine currents & waves', nameZh: '哥白尼海洋流场与波浪', group: 'reanalysis', mode: 'catalogued', provider: 'CMEMS', crs: 'WGS84', vdatum: 'MSL', resolution: '1/12°', cadence: 'daily', epoch: 'forecast + reanalysis', records: '4D cubes' },
  { id: 'enc', name: 'ENC nautical charts (S-57)', nameZh: '电子海图（S-57）', group: 'seabed', mode: 'catalogued', provider: 'China MSA', crs: 'CGCS2000', vdatum: 'Chart datum', resolution: '1:25k–1:250k', cadence: 'notices', epoch: '2026', records: 'cells' },
  { id: 'mbes', name: 'Multibeam surveys (CARIS / Kongsberg)', nameZh: '多波束测深（CARIS / Kongsberg）', group: 'seabed', mode: 'catalogued', provider: 'Survey contractors', crs: 'CGCS2000', vdatum: 'LAT', resolution: '0.5–2 m', cadence: 'per survey', epoch: '2021–2025', records: 'BAG / GSF' },
  { id: 'typhoon', name: 'Typhoon tracks & forecasts', nameZh: '台风路径与预报', group: 'reanalysis', mode: 'catalogued', provider: 'CMA / HKO', crs: 'WGS84', vdatum: '—', resolution: 'track', cadence: '3 h', epoch: 'live', records: 'advisories' },
]

export function connectorById(id: string): Connector {
  const c = CONNECTORS.find((x) => x.id === id)
  if (!c) throw new Error(`Unknown connector ${id}`)
  return c
}
