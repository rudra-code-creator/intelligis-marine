import { shenzhenSouthLimit } from '@/lib/geo/region'
import type { LngLat } from '@/lib/geo/region'
import { mulberry32, range } from './rng'

export type AssetClass =
  | 'berth'
  | 'container-yard'
  | 'substation'
  | 'hospital'
  | 'school'
  | 'metro'
  | 'wastewater'
  | 'fuel-terminal'
  | 'data-centre'
  | 'warehouse'
  | 'road'
  | 'residential'

export interface Asset {
  id: string
  name: string
  cls: AssetClass
  district: string
  position: LngLat
  criticality: number
  valueM: number
}

export const ASSET_CLASS_META: Record<AssetClass, { label: string; labelZh: string; criticality: number; valueM: [number, number]; color: [number, number, number] }> = {
  berth: { label: 'Berth', labelZh: '泊位', criticality: 0.9, valueM: [120, 420], color: [56, 189, 248] },
  'container-yard': { label: 'Container yard', labelZh: '集装箱堆场', criticality: 0.7, valueM: [60, 220], color: [96, 165, 250] },
  substation: { label: 'Substation', labelZh: '变电站', criticality: 1, valueM: [40, 160], color: [250, 204, 21] },
  hospital: { label: 'Hospital', labelZh: '医院', criticality: 1, valueM: [200, 900], color: [244, 63, 94] },
  school: { label: 'School', labelZh: '学校', criticality: 0.75, valueM: [20, 90], color: [251, 146, 60] },
  metro: { label: 'Metro station', labelZh: '地铁站', criticality: 0.85, valueM: [80, 300], color: [167, 139, 250] },
  wastewater: { label: 'Wastewater plant', labelZh: '污水处理厂', criticality: 0.85, valueM: [60, 260], color: [45, 212, 191] },
  'fuel-terminal': { label: 'Fuel / LNG terminal', labelZh: '燃料/LNG码头', criticality: 0.95, valueM: [150, 800], color: [239, 68, 68] },
  'data-centre': { label: 'Data centre', labelZh: '数据中心', criticality: 0.9, valueM: [150, 600], color: [129, 140, 248] },
  warehouse: { label: 'Logistics warehouse', labelZh: '物流仓库', criticality: 0.5, valueM: [15, 80], color: [148, 163, 184] },
  road: { label: 'Arterial road segment', labelZh: '主干道路段', criticality: 0.65, valueM: [10, 60], color: [203, 213, 225] },
  residential: { label: 'Residential block', labelZh: '住宅街区', criticality: 0.6, valueM: [40, 240], color: [253, 224, 71] },
}

interface District {
  name: string
  box: [number, number, number, number]
  count: number
  mix: Partial<Record<AssetClass, number>>
}

const DISTRICTS: District[] = [
  { name: 'Qianhai', box: [113.865, 22.505, 113.925, 22.56], count: 190, mix: { 'data-centre': 2, substation: 2, metro: 2, residential: 5, road: 4, warehouse: 2, school: 1, hospital: 0.4 } },
  { name: 'Shekou', box: [113.885, 22.468, 113.945, 22.51], count: 200, mix: { 'container-yard': 3, warehouse: 3, residential: 4, road: 3, metro: 1.5, substation: 1.5, school: 1, hospital: 0.4, 'fuel-terminal': 0.4 } },
  { name: 'Houhai · Shenzhen Bay', box: [113.94, 22.5, 113.995, 22.535], count: 200, mix: { residential: 6, road: 3, metro: 2, school: 1.5, hospital: 0.6, substation: 1, 'data-centre': 0.6 } },
  { name: 'Futian Coast', box: [113.995, 22.515, 114.07, 22.54], count: 160, mix: { residential: 5, road: 3, metro: 2, substation: 1, school: 1, hospital: 0.5, wastewater: 0.4 } },
  { name: "Bao'an Xixiang", box: [113.83, 22.56, 113.885, 22.62], count: 170, mix: { residential: 4, warehouse: 3, road: 3, substation: 1.2, school: 1, wastewater: 0.6, metro: 1 } },
  { name: 'Airport & Fuyong', box: [113.79, 22.6, 113.85, 22.68], count: 120, mix: { warehouse: 4, road: 3, substation: 1, 'fuel-terminal': 0.6, residential: 2, 'data-centre': 0.5 } },
  { name: 'Mawan · Dachan Bay', box: [113.845, 22.48, 113.89, 22.56], count: 110, mix: { 'container-yard': 3, warehouse: 2, road: 2, substation: 1, 'fuel-terminal': 0.8, residential: 1 } },
  { name: 'Yantian', box: [114.215, 22.555, 114.33, 22.605], count: 150, mix: { 'container-yard': 4, warehouse: 3, road: 3, residential: 3, substation: 1, school: 0.8, hospital: 0.3, metro: 0.6 } },
  { name: 'Dameisha · Xiaomeisha', box: [114.29, 22.585, 114.345, 22.615], count: 50, mix: { residential: 4, road: 2, school: 0.5, substation: 0.5 } },
  { name: 'Dapeng · Kuichong', box: [114.44, 22.56, 114.56, 22.63], count: 80, mix: { residential: 3, road: 2, 'fuel-terminal': 0.6, substation: 0.8, school: 0.6, wastewater: 0.4 } },
]

const NAMED: Omit<Asset, 'id' | 'criticality' | 'valueM'>[] = [
  { name: 'Bao’an International Airport — Runway 2 threshold', cls: 'road', district: 'Airport & Fuyong', position: [113.8, 22.625] },
  { name: 'Qianhai 220 kV Substation', cls: 'substation', district: 'Qianhai', position: [113.897, 22.533] },
  { name: 'Shenzhen Bay Port (border crossing)', cls: 'road', district: 'Houhai · Shenzhen Bay', position: [113.948, 22.503] },
  { name: 'Nanshan Hospital (coastal campus)', cls: 'hospital', district: 'Shekou', position: [113.926, 22.507] },
  { name: 'Xixiang Wastewater Treatment Plant', cls: 'wastewater', district: "Bao'an Xixiang", position: [113.856, 22.578] },
  { name: 'Binhai Avenue — Houhai section', cls: 'road', district: 'Houhai · Shenzhen Bay', position: [113.96, 22.515] },
  { name: 'Shekou Container Terminal — Yard C', cls: 'container-yard', district: 'Shekou', position: [113.896, 22.474] },
  { name: 'Mawan Fuel Terminal', cls: 'fuel-terminal', district: 'Mawan · Dachan Bay', position: [113.868, 22.49] },
  { name: 'Yantian Container Yard — Phase III', cls: 'container-yard', district: 'Yantian', position: [114.29, 22.578] },
  { name: 'Dapeng LNG Receiving Terminal', cls: 'fuel-terminal', district: 'Dapeng · Kuichong', position: [114.466, 22.597] },
  { name: 'Qianhai Data Exchange Campus', cls: 'data-centre', district: 'Qianhai', position: [113.903, 22.522] },
  { name: 'Futian Mangrove Metro Interchange', cls: 'metro', district: 'Futian Coast', position: [114.02, 22.528] },
]

let cache: Asset[] | null = null

export function assetRegistry(): Asset[] {
  if (cache) return cache
  const rng = mulberry32(1284)
  const out: Asset[] = []
  let n = 0
  for (const a of NAMED) {
    const meta = ASSET_CLASS_META[a.cls]
    out.push({ ...a, id: `A${String(++n).padStart(5, '0')}`, criticality: meta.criticality, valueM: Math.round(range(rng, meta.valueM[0], meta.valueM[1]) * 1.5) })
  }
  for (const d of DISTRICTS) {
    const entries = Object.entries(d.mix) as [AssetClass, number][]
    const total = entries.reduce((s, [, w]) => s + w, 0)
    let placed = 0
    let guard = 0
    while (placed < d.count && guard++ < d.count * 20) {
      const p: LngLat = [range(rng, d.box[0], d.box[2]), range(rng, d.box[1], d.box[3])]
      if (p[1] < shenzhenSouthLimit(p[0])) continue
      let r = rng() * total
      let cls: AssetClass = entries[0][0]
      for (const [c, w] of entries) {
        r -= w
        if (r <= 0) {
          cls = c
          break
        }
      }
      const meta = ASSET_CLASS_META[cls]
      const seq = String(++n).padStart(5, '0')
      out.push({
        id: `A${seq}`,
        name: `${meta.label} ${d.name.split(' ')[0]}-${seq.slice(-3)}`,
        cls,
        district: d.name,
        position: p,
        criticality: meta.criticality,
        valueM: Math.round(range(rng, meta.valueM[0], meta.valueM[1])),
      })
      placed++
    }
  }
  cache = out
  return out
}
