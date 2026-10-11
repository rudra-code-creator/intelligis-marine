import { circle } from './region'
import type { BBox, LngLat, NamedZone, Ring, Sensor } from './region'

/** South China Sea operating picture: China (Fuzhou to Beibu Gulf), Taiwan, the Philippines EEZ, Vietnam, the Gulf of Thailand, Malaysia, Singapore and the Malacca Strait. */
export const REGION = {
  id: 'scs',
  name: 'South China Sea',
  nameZh: '南海及周边海域',
  center: [113.2, 13.4] as LngLat,
  zoom: 4.75,
  bbox: [97.5, 0.2, 129.5, 27.2] as BBox,
  view: [99.0, 0.6, 123.0, 26.6] as BBox,
  coastlineKm: 38600,
  seaAreaKm2: 3500000,
}

export type Country = 'CN' | 'HK' | 'TW' | 'VN' | 'PH' | 'MY' | 'SG' | 'TH' | 'KH' | 'BN' | 'ID'
export type PortKind = 'container' | 'bulk' | 'energy' | 'mixed' | 'ferry'

export interface RegionalPort {
  id: string
  name: string
  nameZh: string
  province: string
  country: Country
  locode: string
  kind: PortKind
  pos: LngLat
  /** Pilot boarding point first (where ocean routes end), then the fairway to the berth (berth last). */
  approach: LngLat[]
  /** Relative share of regional traffic. */
  weight: number
}

export interface Gateway {
  id: string
  name: string
  nameZh: string
  /** Where through-traffic enters or leaves the picture. */
  pos: LngLat
  weight: number
}

export const REGIONAL_PORTS: RegionalPort[] = [
  { id: 'nansha', name: 'Guangzhou Nansha', nameZh: '广州南沙港', province: 'Guangdong', country: 'CN', locode: 'CN NSA', kind: 'container', pos: [113.66, 22.68], approach: [[113.8, 22.12], [113.795, 22.2], [113.775, 22.3], [113.755, 22.42], [113.72, 22.6], [113.66, 22.68]], weight: 10 },
  { id: 'hongkong', name: 'Hong Kong Kwai Tsing', nameZh: '香港葵青货柜码头', province: 'Hong Kong SAR', country: 'HK', locode: 'HK HKG', kind: 'container', pos: [114.12, 22.335], approach: [[114.075, 22.1], [114.07, 22.2], [114.095, 22.27], [114.11, 22.3], [114.115, 22.318], [114.12, 22.335]], weight: 9 },
  { id: 'yantian-r', name: 'Shenzhen Yantian', nameZh: '深圳盐田港', province: 'Guangdong', country: 'CN', locode: 'CN YTN', kind: 'container', pos: [114.29, 22.56], approach: [[114.42, 22.12], [114.43, 22.3], [114.435, 22.42], [114.41, 22.48], [114.35, 22.53], [114.3, 22.552]], weight: 10 },
  { id: 'shekou-r', name: 'Shenzhen Shekou', nameZh: '深圳蛇口港', province: 'Guangdong', country: 'CN', locode: 'CN SHK', kind: 'container', pos: [113.88, 22.47], approach: [[113.79, 22.1], [113.8, 22.16], [113.825, 22.28], [113.835, 22.36], [113.855, 22.42], [113.872, 22.455]], weight: 6 },
  { id: 'huizhou', name: 'Huizhou Daya Bay', nameZh: '惠州大亚湾港', province: 'Guangdong', country: 'CN', locode: 'CN HUI', kind: 'energy', pos: [114.66, 22.7], approach: [[114.78, 22.08], [114.74, 22.3], [114.71, 22.46], [114.69, 22.56], [114.66, 22.7]], weight: 3 },
  { id: 'gaolan', name: 'Zhuhai Gaolan', nameZh: '珠海高栏港', province: 'Guangdong', country: 'CN', locode: 'CN ZUH', kind: 'mixed', pos: [113.24, 21.9], approach: [[113.26, 21.75], [113.24, 21.9]], weight: 3 },
  { id: 'shanwei', name: 'Shanwei', nameZh: '汕尾港', province: 'Guangdong', country: 'CN', locode: 'CN SWE', kind: 'mixed', pos: [115.37, 22.74], approach: [[115.42, 22.5], [115.37, 22.72]], weight: 1 },
  { id: 'shantou', name: 'Shantou', nameZh: '汕头港', province: 'Guangdong', country: 'CN', locode: 'CN STG', kind: 'mixed', pos: [116.73, 23.33], approach: [[116.82, 23.1], [116.74, 23.3]], weight: 2 },
  { id: 'yangjiang', name: 'Yangjiang', nameZh: '阳江港', province: 'Guangdong', country: 'CN', locode: 'CN YJI', kind: 'bulk', pos: [111.98, 21.7], approach: [[112.0, 21.45], [111.98, 21.68]], weight: 1 },
  { id: 'maoming', name: 'Maoming Bohe', nameZh: '茂名博贺港', province: 'Guangdong', country: 'CN', locode: 'CN MMI', kind: 'energy', pos: [111.32, 21.44], approach: [[111.35, 21.25], [111.32, 21.43]], weight: 1 },
  { id: 'zhanjiang', name: 'Zhanjiang', nameZh: '湛江港', province: 'Guangdong', country: 'CN', locode: 'CN ZHA', kind: 'bulk', pos: [110.42, 21.18], approach: [[110.78, 20.92], [110.58, 21.03], [110.45, 21.15]], weight: 4 },
  { id: 'beihai', name: 'Beihai', nameZh: '北海港', province: 'Guangxi', country: 'CN', locode: 'CN BHY', kind: 'mixed', pos: [109.08, 21.47], approach: [[109.05, 21.35], [109.08, 21.46]], weight: 1 },
  { id: 'qinzhou', name: 'Qinzhou', nameZh: '钦州港', province: 'Guangxi', country: 'CN', locode: 'CN QZH', kind: 'container', pos: [108.62, 21.68], approach: [[108.68, 21.5], [108.62, 21.66]], weight: 3 },
  { id: 'fangcheng', name: 'Fangchenggang', nameZh: '防城港', province: 'Guangxi', country: 'CN', locode: 'CN FAN', kind: 'bulk', pos: [108.37, 21.58], approach: [[108.5, 21.45], [108.38, 21.56]], weight: 2 },
  { id: 'haikou', name: 'Haikou Xinhai', nameZh: '海口港', province: 'Hainan', country: 'CN', locode: 'CN HAK', kind: 'ferry', pos: [110.28, 20.06], approach: [[110.3, 20.14], [110.28, 20.065]], weight: 2 },
  { id: 'yangpu', name: 'Yangpu', nameZh: '洋浦港', province: 'Hainan', country: 'CN', locode: 'CN YPG', kind: 'container', pos: [109.17, 19.73], approach: [[109.02, 19.75], [109.15, 19.73]], weight: 3 },
  { id: 'dongfang', name: 'Dongfang Basuo', nameZh: '东方八所港', province: 'Hainan', country: 'CN', locode: 'CN DFG', kind: 'energy', pos: [108.62, 19.1], approach: [[108.5, 19.12], [108.61, 19.1]], weight: 1 },
  { id: 'sanya', name: 'Sanya', nameZh: '三亚港', province: 'Hainan', country: 'CN', locode: 'CN SYX', kind: 'mixed', pos: [109.5, 18.23], approach: [[109.47, 18.1], [109.5, 18.22]], weight: 1 },
  { id: 'qinglan', name: 'Wenchang Qinglan', nameZh: '文昌清澜港', province: 'Hainan', country: 'CN', locode: 'CN WEC', kind: 'mixed', pos: [110.85, 19.55], approach: [[110.98, 19.52], [110.86, 19.55]], weight: 0.5 },
  { id: 'haiphong', name: 'Hai Phong Lach Huyen', nameZh: '海防港', province: 'Hai Phong', country: 'VN', locode: 'VN HPH', kind: 'container', pos: [106.9, 20.82], approach: [[107.0, 20.65], [107.0, 20.72], [106.92, 20.8]], weight: 6 },
  { id: 'cailan', name: 'Quang Ninh Cai Lan', nameZh: '广宁盖麟港', province: 'Quang Ninh', country: 'VN', locode: 'VN CLA', kind: 'mixed', pos: [107.05, 20.95], approach: [[107.25, 20.7], [107.2, 20.78], [107.1, 20.9], [107.06, 20.94]], weight: 1.5 },
  { id: 'campha', name: 'Cam Pha', nameZh: '锦普港', province: 'Quang Ninh', country: 'VN', locode: 'VN CPH', kind: 'bulk', pos: [107.33, 20.99], approach: [[107.6, 20.8], [107.55, 20.88], [107.35, 20.97]], weight: 1.5 },
  { id: 'nghison', name: 'Nghi Son', nameZh: '宜山港', province: 'Thanh Hoa', country: 'VN', locode: 'VN NGH', kind: 'energy', pos: [105.84, 19.32], approach: [[106.05, 19.3], [105.86, 19.32]], weight: 1.5 },
  { id: 'cualo', name: 'Cua Lo', nameZh: '炉门港', province: 'Nghe An', country: 'VN', locode: 'VN CLO', kind: 'mixed', pos: [105.74, 18.83], approach: [[105.95, 18.83], [105.76, 18.83]], weight: 0.5 },
  { id: 'vungang', name: 'Vung Ang', nameZh: '永安港', province: 'Ha Tinh', country: 'VN', locode: 'VN VAG', kind: 'bulk', pos: [106.42, 18.11], approach: [[106.58, 18.18], [106.43, 18.11]], weight: 1.5 },
  { id: 'chanmay', name: 'Chan May', nameZh: '真梅港', province: 'Hue', country: 'VN', locode: 'VN CMY', kind: 'mixed', pos: [108.0, 16.33], approach: [[108.12, 16.4], [108.02, 16.34]], weight: 0.5 },
  { id: 'danang', name: 'Da Nang Tien Sa', nameZh: '岘港', province: 'Da Nang', country: 'VN', locode: 'VN DAD', kind: 'container', pos: [108.21, 16.12], approach: [[108.25, 16.2], [108.21, 16.13]], weight: 1.5 },
  { id: 'quynhon', name: 'Quy Nhon', nameZh: '归仁港', province: 'Binh Dinh', country: 'VN', locode: 'VN UIH', kind: 'mixed', pos: [109.24, 13.77], approach: [[109.35, 13.74], [109.26, 13.77]], weight: 1 },
  { id: 'caimep', name: 'Cai Mep – Thi Vai', nameZh: '盖梅–市威港', province: 'Ba Ria–Vung Tau', country: 'VN', locode: 'VN CMT', kind: 'container', pos: [107.03, 10.52], approach: [[107.15, 10.22], [107.0, 10.3], [107.02, 10.42], [107.03, 10.52]], weight: 5 },
  { id: 'fuzhou', name: 'Fuzhou (Min River)', nameZh: '福州港', province: 'Fujian', country: 'CN', locode: 'CN FOC', kind: 'mixed', pos: [119.64, 26.06], approach: [[119.9, 26.0], [119.75, 26.06], [119.66, 26.06]], weight: 3 },
  { id: 'quanzhou', name: 'Quanzhou', nameZh: '泉州港', province: 'Fujian', country: 'CN', locode: 'CN QZJ', kind: 'mixed', pos: [118.7, 24.82], approach: [[118.85, 24.6], [118.71, 24.8]], weight: 2 },
  { id: 'xiamen', name: 'Xiamen Haicang', nameZh: '厦门港', province: 'Fujian', country: 'CN', locode: 'CN XMN', kind: 'container', pos: [118.07, 24.45], approach: [[118.35, 24.3], [118.15, 24.42], [118.08, 24.45]], weight: 6 },
  { id: 'kaohsiung', name: 'Kaohsiung', nameZh: '高雄港', province: 'Taiwan', country: 'TW', locode: 'TW KHH', kind: 'container', pos: [120.28, 22.57], approach: [[120.15, 22.45], [120.27, 22.56]], weight: 6 },
  { id: 'taichung', name: 'Taichung', nameZh: '台中港', province: 'Taiwan', country: 'TW', locode: 'TW TXG', kind: 'bulk', pos: [120.5, 24.28], approach: [[120.3, 24.3], [120.48, 24.28]], weight: 2 },
  { id: 'keelung', name: 'Keelung', nameZh: '基隆港', province: 'Taiwan', country: 'TW', locode: 'TW KEL', kind: 'container', pos: [121.74, 25.15], approach: [[121.78, 25.25], [121.74, 25.16]], weight: 2 },
  { id: 'manila', name: 'Manila South Harbor', nameZh: '马尼拉港', province: 'Metro Manila', country: 'PH', locode: 'PH MNL', kind: 'container', pos: [120.95, 14.59], approach: [[120.45, 14.31], [120.75, 14.48], [120.93, 14.58]], weight: 10 },
  { id: 'mariveles', name: 'Mariveles (Bataan)', nameZh: '马里韦莱斯港', province: 'Bataan', country: 'PH', locode: 'PH MRV', kind: 'energy', pos: [120.49, 14.43], approach: [[120.5, 14.36], [120.49, 14.42]], weight: 1.5 },
  { id: 'subic', name: 'Subic Bay', nameZh: '苏比克湾港', province: 'Zambales', country: 'PH', locode: 'PH SFS', kind: 'mixed', pos: [120.27, 14.81], approach: [[120.15, 14.72], [120.27, 14.8]], weight: 2.5 },
  { id: 'batangas', name: 'Batangas', nameZh: '八打雁港', province: 'Batangas', country: 'PH', locode: 'PH BTG', kind: 'energy', pos: [121.04, 13.75], approach: [[121.0, 13.6], [121.03, 13.7], [121.04, 13.745]], weight: 3.5 },
  { id: 'cebu', name: 'Cebu', nameZh: '宿务港', province: 'Cebu', country: 'PH', locode: 'PH CEB', kind: 'mixed', pos: [123.91, 10.3], approach: [[123.88, 10.18], [123.92, 10.26], [123.912, 10.295]], weight: 4 },
  { id: 'cagayan', name: 'Cagayan de Oro', nameZh: '卡加延德奥罗港', province: 'Misamis Oriental', country: 'PH', locode: 'PH CGY', kind: 'mixed', pos: [124.63, 8.5], approach: [[124.65, 8.7], [124.63, 8.51]], weight: 1.5 },
  { id: 'zamboanga', name: 'Zamboanga', nameZh: '三宝颜港', province: 'Zamboanga', country: 'PH', locode: 'PH ZAM', kind: 'mixed', pos: [122.07, 6.9], approach: [[122.12, 6.82], [122.075, 6.895]], weight: 1 },
  { id: 'singapore', name: 'Singapore Pasir Panjang', nameZh: '新加坡港', province: 'Singapore', country: 'SG', locode: 'SG SIN', kind: 'container', pos: [103.77, 1.27], approach: [[103.8, 1.21], [103.77, 1.26]], weight: 16 },
  { id: 'pelepas', name: 'Tanjung Pelepas', nameZh: '丹戎帕拉帕斯港', province: 'Johor', country: 'MY', locode: 'MY TPP', kind: 'container', pos: [103.55, 1.36], approach: [[103.56, 1.24], [103.55, 1.35]], weight: 6 },
  { id: 'klang', name: 'Port Klang', nameZh: '巴生港', province: 'Selangor', country: 'MY', locode: 'MY PKG', kind: 'container', pos: [101.36, 3.0], approach: [[101.15, 2.88], [101.25, 2.95], [101.34, 3.0]], weight: 9 },
  { id: 'dickson', name: 'Port Dickson', nameZh: '波德申港', province: 'Negeri Sembilan', country: 'MY', locode: 'MY PDI', kind: 'energy', pos: [101.79, 2.52], approach: [[101.68, 2.42], [101.78, 2.51]], weight: 1.5 },
  { id: 'penang', name: 'Penang', nameZh: '槟城港', province: 'Penang', country: 'MY', locode: 'MY PEN', kind: 'mixed', pos: [100.36, 5.42], approach: [[100.15, 5.62], [100.3, 5.55], [100.36, 5.43]], weight: 2 },
  { id: 'dumai', name: 'Dumai', nameZh: '杜迈港', province: 'Riau', country: 'ID', locode: 'ID DUM', kind: 'energy', pos: [101.45, 1.69], approach: [[101.85, 1.95], [101.75, 1.74], [101.6, 1.69], [101.48, 1.69]], weight: 2.5 },
  { id: 'belawan', name: 'Belawan (Medan)', nameZh: '勿拉湾港', province: 'North Sumatra', country: 'ID', locode: 'ID BLW', kind: 'mixed', pos: [98.7, 3.79], approach: [[98.85, 3.98], [98.72, 3.8]], weight: 2 },
  { id: 'kuantan', name: 'Kuantan', nameZh: '关丹港', province: 'Pahang', country: 'MY', locode: 'MY KUA', kind: 'bulk', pos: [103.45, 3.97], approach: [[103.6, 3.95], [103.47, 3.96]], weight: 1 },
  { id: 'kerteh', name: 'Kerteh', nameZh: '甘马挽格底港', province: 'Terengganu', country: 'MY', locode: 'MY KRT', kind: 'energy', pos: [103.45, 4.52], approach: [[103.62, 4.55], [103.47, 4.52]], weight: 1 },
  { id: 'bintulu', name: 'Bintulu LNG', nameZh: '民都鲁液化天然气港', province: 'Sarawak', country: 'MY', locode: 'MY BTU', kind: 'energy', pos: [113.07, 3.27], approach: [[113.0, 3.45], [113.06, 3.28]], weight: 1.5 },
  { id: 'kotakinabalu', name: 'Kota Kinabalu Sapangar', nameZh: '亚庇港', province: 'Sabah', country: 'MY', locode: 'MY BKI', kind: 'mixed', pos: [116.07, 6.02], approach: [[115.95, 6.1], [116.06, 6.03]], weight: 1 },
  { id: 'muara', name: 'Muara', nameZh: '摩拉港', province: 'Brunei', country: 'BN', locode: 'BN MUA', kind: 'mixed', pos: [115.07, 5.03], approach: [[115.0, 5.2], [115.07, 5.04]], weight: 1 },
  { id: 'laemchabang', name: 'Laem Chabang', nameZh: '林查班港', province: 'Chonburi', country: 'TH', locode: 'TH LCH', kind: 'container', pos: [100.88, 13.08], approach: [[100.75, 12.85], [100.87, 13.06]], weight: 6 },
  { id: 'maptaphut', name: 'Map Ta Phut', nameZh: '马达普港', province: 'Rayong', country: 'TH', locode: 'TH MAT', kind: 'energy', pos: [101.15, 12.67], approach: [[101.15, 12.5], [101.15, 12.66]], weight: 2 },
  { id: 'songkhla', name: 'Songkhla', nameZh: '宋卡港', province: 'Songkhla', country: 'TH', locode: 'TH SGZ', kind: 'mixed', pos: [100.59, 7.22], approach: [[100.72, 7.28], [100.6, 7.22]], weight: 0.8 },
  { id: 'sihanoukville', name: 'Sihanoukville', nameZh: '西哈努克港', province: 'Preah Sihanouk', country: 'KH', locode: 'KH KOS', kind: 'mixed', pos: [103.5, 10.64], approach: [[103.3, 10.5], [103.48, 10.63]], weight: 1 },
]

export const GATEWAYS: Gateway[] = [
  { id: 'gw-ecs', name: 'East China Sea (Shanghai, Japan, Korea)', nameZh: '东海方向', pos: [121.1, 27.0], weight: 12 },
  { id: 'gw-luzon', name: 'Luzon Strait (Pacific, Americas)', nameZh: '吕宋海峡方向', pos: [122.9, 20.9], weight: 7 },
  { id: 'gw-malacca', name: 'Malacca Strait (India, Middle East, Europe)', nameZh: '马六甲海峡方向', pos: [97.9, 6.3], weight: 26 },
  { id: 'gw-java', name: 'Java Sea (Indonesia, Australia)', nameZh: '爪哇海方向', pos: [105.9, 0.45], weight: 4 },
  { id: 'gw-sanbernardino', name: 'San Bernardino Strait (Pacific)', nameZh: '圣贝纳迪诺海峡方向', pos: [125.6, 12.9], weight: 2.5 },
  { id: 'gw-celebes', name: 'Celebes Sea (Indonesia, Australia)', nameZh: '苏拉威西海方向', pos: [122.6, 3.2], weight: 2.5 },
]

/** Established deep-sea lanes (traffic separation schemes and customary routes) that through-traffic converges on. */
export const TRAFFIC_CORRIDORS: { id: string; name: string; path: LngLat[] }[] = [
  { id: 'tc-malacca', name: 'Malacca & Singapore Straits TSS', path: [[97.9, 6.3], [98.6, 5.6], [99.3, 5.0], [99.9, 4.3], [100.45, 3.5], [100.9, 2.95], [101.5, 2.45], [102.2, 2.0], [102.8, 1.6], [103.3, 1.25], [103.65, 1.17], [103.9, 1.17], [104.15, 1.23], [104.45, 1.3]] },
  { id: 'tc-scs-trunk', name: 'Singapore – South China Sea trunk', path: [[104.45, 1.3], [104.8, 1.7], [105.5, 3.2], [106.5, 5.4], [107.8, 7.6], [109.2, 10.1], [109.75, 11.6], [110.0, 13.2]] },
  { id: 'tc-scs-hk', name: 'South China Sea – Hong Kong (east of Paracels)', path: [[110.0, 13.2], [112.0, 15.0], [113.3, 16.6], [114.0, 19.0], [114.3, 21.7]] },
  { id: 'tc-gulf-tonkin', name: 'Hainan – Gulf of Tonkin', path: [[110.0, 13.2], [110.4, 15.5], [110.6, 17.0], [109.4, 17.7], [108.2, 18.6], [107.6, 19.8], [107.15, 20.5]] },
  { id: 'tc-coastal-gd', name: 'Guangdong coastal route', path: [[110.9, 20.6], [112.0, 21.2], [112.8, 21.38], [113.35, 21.66], [114.3, 21.9], [116.0, 22.35], [117.2, 22.9]] },
  { id: 'tc-taiwan-strait', name: 'Taiwan Strait', path: [[117.2, 22.9], [118.6, 23.6], [119.5, 24.4], [120.2, 25.4], [121.1, 27.0]] },
  { id: 'tc-bashi', name: 'Bashi Channel', path: [[114.6, 21.8], [117.5, 21.35], [120.0, 21.35], [121.3, 21.45], [122.9, 20.9]] },
  { id: 'tc-manila-north', name: 'Manila – Luzon Strait', path: [[120.3, 14.2], [119.9, 14.7], [119.7, 15.5], [119.6, 17.0], [120.2, 19.0], [120.9, 20.7]] },
  { id: 'tc-verde', name: 'Verde Island Passage – San Bernardino', path: [[120.5, 13.72], [120.8, 13.6], [121.1, 13.6], [121.35, 13.52], [121.6, 13.3], [122.0, 13.05], [122.4, 12.95], [122.9, 12.75], [123.15, 12.64], [123.45, 12.66], [123.65, 12.75], [123.83, 12.65], [123.86, 12.5], [124.12, 12.52], [124.22, 12.66], [124.4, 12.77], [124.8, 12.8], [125.6, 12.9]] },
]

/** Reef areas charted as dangerous to navigation; through-traffic routes around them. */
export const HAZARDS: { id: string; name: string; ring: Ring }[] = [
  { id: 'hz-dangerous-ground', name: 'Dangerous Ground (Spratly reefs)', ring: [[111.9, 8.9], [112.9, 10.9], [114.2, 11.6], [115.6, 11.5], [116.9, 10.7], [116.6, 9.6], [115.7, 8.4], [114.1, 7.4], [112.6, 7.6], [111.9, 8.9]] },
  { id: 'hz-paracels', name: 'Paracel Islands reefs', ring: [[111.15, 15.75], [112.85, 15.75], [112.85, 17.15], [111.15, 17.15], [111.15, 15.75]] },
  { id: 'hz-pratas', name: 'Pratas (Dongsha) Atoll', ring: circle([116.8, 20.7], 22) },
  { id: 'hz-scarborough', name: 'Scarborough Shoal', ring: circle([117.76, 15.17], 14) },
  { id: 'hz-macclesfield-reefs', name: 'Truro Shoal', ring: circle([116.75, 16.33], 10) },
  { id: 'hz-tubbataha', name: 'Tubbataha Reefs', ring: circle([119.9, 8.9], 16) },
  { id: 'hz-apo', name: 'Apo Reef', ring: circle([120.48, 12.67], 9) },
  { id: 'hz-cuyo', name: 'Cuyo Islands shoals', ring: circle([121.0, 11.0], 25) },
]

/** Where ships wait for a berth, cargo or orders. */
export const ANCHORAGES: { id: string; name: string; port: string; center: LngLat; radiusKm: number; count: number }[] = [
  { id: 'an-sg-opl', name: 'Singapore Eastern OPL', port: 'SG SIN', center: [104.32, 1.33], radiusKm: 9, count: 34 },
  { id: 'an-sg-east', name: 'Singapore Eastern Anchorage', port: 'SG SIN', center: [103.93, 1.26], radiusKm: 3, count: 14 },
  { id: 'an-sg-west', name: 'Singapore Western Anchorage', port: 'SG SIN', center: [103.72, 1.215], radiusKm: 2.5, count: 10 },
  { id: 'an-manila', name: 'Manila Bay Anchorage', port: 'PH MNL', center: [120.86, 14.55], radiusKm: 6, count: 26 },
  { id: 'an-batangas', name: 'Batangas Bay Anchorage', port: 'PH BTG', center: [121.0, 13.66], radiusKm: 3, count: 6 },
  { id: 'an-klang', name: 'Port Klang Anchorage', port: 'MY PKG', center: [101.18, 2.9], radiusKm: 5, count: 12 },
  { id: 'an-vungtau', name: 'Vung Tau Anchorage', port: 'VN CMT', center: [107.1, 10.25], radiusKm: 5, count: 12 },
  { id: 'an-sichang', name: 'Ko Sichang Anchorage', port: 'TH LCH', center: [100.78, 13.1], radiusKm: 5, count: 16 },
  { id: 'an-prd', name: 'Pearl River Mouth Anchorage', port: 'CN NSA', center: [113.72, 22.06], radiusKm: 5, count: 14 },
  { id: 'an-kaohsiung', name: 'Kaohsiung Outer Anchorage', port: 'TW KHH', center: [120.17, 22.5], radiusKm: 4, count: 8 },
  { id: 'an-xiamen', name: 'Xiamen Outer Anchorage', port: 'CN XMN', center: [118.3, 24.3], radiusKm: 4, count: 8 },
  { id: 'an-dumai', name: 'Dumai Roads', port: 'ID DUM', center: [101.7, 1.85], radiusKm: 4, count: 8 },
  { id: 'an-haiphong', name: 'Hai Phong Outer Anchorage', port: 'VN HPH', center: [107.05, 20.62], radiusKm: 4, count: 8 },
]

export const REGIONAL_ZONES: NamedZone[] = [
  { id: 'r-mpa-sanya', name: 'Sanya Coral Reef National Nature Reserve', nameZh: '三亚珊瑚礁国家级自然保护区', kind: 'mpa', designation: 'National nature reserve', ring: circle([109.56, 18.17], 7) },
  { id: 'r-mpa-dugong', name: 'Hepu Dugong National Nature Reserve', nameZh: '合浦儒艮国家级自然保护区', kind: 'mpa', designation: 'National nature reserve', ring: [[109.45, 21.37], [109.86, 21.37], [109.86, 21.5], [109.62, 21.53], [109.45, 21.5], [109.45, 21.37]] },
  { id: 'r-mpa-weizhou', name: 'Weizhou Island Coral Reef Marine Park', nameZh: '涠洲岛珊瑚礁国家级海洋公园', kind: 'mpa', designation: 'National marine park', ring: circle([109.12, 21.03], 7) },
  { id: 'r-mpa-xuwen', name: 'Xuwen Coral Reef National Nature Reserve', nameZh: '徐闻珊瑚礁国家级自然保护区', kind: 'mpa', designation: 'National nature reserve', ring: [[109.84, 20.2], [109.96, 20.2], [109.98, 20.42], [109.86, 20.46], [109.84, 20.2]] },
  { id: 'r-mpa-dongzhai', name: 'Dongzhaigang Mangrove Reserve', nameZh: '东寨港红树林国家级自然保护区', kind: 'mpa', designation: 'Ramsar site', ring: circle([110.58, 19.99], 4) },
  { id: 'r-mpa-halong', name: 'Ha Long Bay World Heritage Area', nameZh: '下龙湾世界自然遗产区', kind: 'mpa', designation: 'UNESCO World Heritage', ring: [[107.14, 20.82], [107.3, 20.75], [107.5, 20.82], [107.46, 20.97], [107.2, 20.98], [107.14, 20.82]] },
  { id: 'r-mpa-catba', name: 'Cat Ba Archipelago Biosphere Reserve', nameZh: '吉婆群岛生物圈保护区', kind: 'mpa', designation: 'UNESCO biosphere reserve', ring: circle([107.06, 20.79], 5) },
  { id: 'r-mpa-blv', name: 'Bach Long Vi Marine Protected Area', nameZh: '白龙尾岛海洋保护区', kind: 'mpa', designation: 'National MPA', ring: circle([107.72, 20.13], 9) },
  { id: 'r-mpa-conco', name: 'Con Co Island Marine Protected Area', nameZh: '昏果岛海洋保护区', kind: 'mpa', designation: 'National MPA', ring: circle([107.34, 17.16], 7) },
  { id: 'r-mpa-nanao', name: "Nan'ao Island Marine Reserve", nameZh: '南澳岛海洋保护区', kind: 'mpa', designation: 'Provincial reserve', ring: circle([117.05, 23.38], 8, 40, 0.6) },
  { id: 'r-mpa-xiamen', name: 'Xiamen Chinese White Dolphin Reserve', nameZh: '厦门中华白海豚国家级自然保护区', kind: 'mpa', designation: 'National nature reserve', ring: circle([118.15, 24.5], 6) },
  { id: 'r-mpa-penghu', name: 'South Penghu Marine National Park', nameZh: '澎湖南方四岛国家公园', kind: 'mpa', designation: 'National park', ring: circle([119.6, 23.25], 9) },
  { id: 'r-mpa-kenting', name: 'Kenting National Park (marine)', nameZh: '垦丁国家公园海域', kind: 'mpa', designation: 'National park', ring: circle([120.8, 21.95], 9, 40, 0.8) },
  { id: 'r-mpa-dongsha', name: 'Dongsha Atoll National Park', nameZh: '东沙环礁国家公园', kind: 'mpa', designation: 'National park', ring: circle([116.8, 20.7], 18) },
  { id: 'r-mpa-tubbataha', name: 'Tubbataha Reefs Natural Park', nameZh: '图巴塔哈群礁自然公园', kind: 'mpa', designation: 'UNESCO World Heritage', ring: circle([119.9, 8.9], 16) },
  { id: 'r-mpa-apo', name: 'Apo Reef Natural Park', nameZh: '阿波礁自然公园', kind: 'mpa', designation: 'Protected seascape', ring: circle([120.48, 12.67], 9) },
  { id: 'r-mpa-tunmustapha', name: 'Tun Mustapha Marine Park', nameZh: '敦沙卡兰海洋公园', kind: 'mpa', designation: 'State marine park', ring: circle([117.0, 7.0], 28, 40, 0.8) },
  { id: 'r-mpa-tioman', name: 'Tioman Island Marine Park', nameZh: '刁曼岛海洋公园', kind: 'mpa', designation: 'National marine park', ring: circle([104.17, 2.8], 10) },
  { id: 'r-mpa-redang', name: 'Redang Island Marine Park', nameZh: '热浪岛海洋公园', kind: 'mpa', designation: 'National marine park', ring: circle([103.0, 5.78], 9) },
  { id: 'r-mpa-sisters', name: "Sisters' Islands Marine Park", nameZh: '姐妹岛海洋公园', kind: 'mpa', designation: 'National marine park', ring: circle([103.83, 1.21], 2.5) },
  { id: 'r-mpa-condao', name: 'Con Dao National Park', nameZh: '昆仑岛国家公园', kind: 'mpa', designation: 'National park', ring: circle([106.6, 8.68], 14) },
  { id: 'r-mpa-nhatrang', name: 'Nha Trang Bay MPA', nameZh: '芽庄湾海洋保护区', kind: 'mpa', designation: 'National MPA', ring: circle([109.27, 12.2], 8) },
  { id: 'r-mpa-phuquoc', name: 'Phu Quoc Marine Protected Area', nameZh: '富国岛海洋保护区', kind: 'mpa', designation: 'National MPA', ring: circle([103.95, 10.05], 12) },
]

export type EnergyStatus = 'operating' | 'construction' | 'planned'

export interface WindFarm {
  id: string
  name: string
  nameZh: string
  status: EnergyStatus
  capacityMw: number
  ring: Ring
}

export interface Platform {
  id: string
  name: string
  nameZh: string
  kind: 'oil' | 'gas'
  pos: LngLat
}

const box = (cx: number, cy: number, w: number, h: number): Ring => [[cx - w, cy - h], [cx + w, cy - h], [cx + w, cy + h], [cx - w, cy + h], [cx - w, cy - h]]

export const WIND_FARMS: WindFarm[] = [
  { id: 'wf-shapa', name: 'Yangjiang Shapa Offshore Wind', nameZh: '阳江沙扒海上风电', status: 'operating', capacityMw: 1700, ring: box(111.55, 21.36, 0.12, 0.06) },
  { id: 'wf-nanpeng', name: 'Yangjiang Nanpeng Island Wind', nameZh: '阳江南鹏岛海上风电', status: 'operating', capacityMw: 400, ring: box(111.88, 21.42, 0.06, 0.04) },
  { id: 'wf-houhu', name: 'Shanwei Houhu Offshore Wind', nameZh: '汕尾后湖海上风电', status: 'operating', capacityMw: 500, ring: box(115.62, 22.6, 0.07, 0.04) },
  { id: 'wf-shenquan', name: 'Jieyang Shenquan Offshore Wind', nameZh: '揭阳神泉海上风电', status: 'operating', capacityMw: 900, ring: box(116.25, 22.7, 0.09, 0.05) },
  { id: 'wf-xuwen', name: 'Zhanjiang Wailuo / Xinliao Wind', nameZh: '湛江外罗、新寮海上风电', status: 'operating', capacityMw: 600, ring: box(110.66, 20.58, 0.05, 0.08) },
  { id: 'wf-guishan', name: 'Zhuhai Guishan Offshore Wind', nameZh: '珠海桂山海上风电', status: 'operating', capacityMw: 200, ring: box(113.86, 22.08, 0.03, 0.025) },
  { id: 'wf-dongfang', name: 'Hainan Dongfang CZ1 Offshore Wind', nameZh: '海南东方CZ1海上风电', status: 'construction', capacityMw: 1500, ring: box(108.42, 18.98, 0.06, 0.1) },
  { id: 'wf-danzhou', name: 'Hainan Danzhou Offshore Wind', nameZh: '海南儋州海上风电', status: 'planned', capacityMw: 1200, ring: box(109.05, 19.98, 0.08, 0.06) },
  { id: 'wf-fangcheng', name: 'Guangxi Fangchenggang Offshore Wind', nameZh: '广西防城港海上风电', status: 'construction', capacityMw: 900, ring: box(108.55, 21.28, 0.08, 0.05) },
  { id: 'wf-yangjiang-deep', name: 'Yangjiang Qingzhou Deep-water Wind', nameZh: '阳江青洲深远海风电', status: 'construction', capacityMw: 2000, ring: box(111.75, 21.12, 0.14, 0.07) },
  { id: 'wf-changle', name: 'Fuzhou Changle Offshore Wind', nameZh: '福州长乐外海海上风电', status: 'operating', capacityMw: 1500, ring: box(119.95, 25.85, 0.1, 0.07) },
  { id: 'wf-pinghai', name: 'Putian Pinghai Bay Offshore Wind', nameZh: '莆田平海湾海上风电', status: 'operating', capacityMw: 550, ring: box(119.3, 25.17, 0.06, 0.04) },
  { id: 'wf-formosa', name: 'Formosa 1 & 2 Offshore Wind', nameZh: '海洋风电一期/二期', status: 'operating', capacityMw: 504, ring: box(120.72, 24.68, 0.06, 0.05) },
  { id: 'wf-changhua', name: 'Greater Changhua Offshore Wind', nameZh: '大彰化海上风电', status: 'operating', capacityMw: 2400, ring: box(120.1, 24.1, 0.14, 0.1) },
  { id: 'wf-baclieu', name: 'Bac Lieu Nearshore Wind', nameZh: '薄辽近岸风电', status: 'operating', capacityMw: 99, ring: box(105.78, 9.18, 0.05, 0.04) },
  { id: 'wf-vn-south', name: 'Vietnam South-Central Offshore Wind (planned)', nameZh: '越南中南部海上风电（规划）', status: 'planned', capacityMw: 3500, ring: box(108.9, 10.75, 0.2, 0.12) },
]

export const PLATFORMS: Platform[] = [
  { id: 'pf-liuhua', name: 'Liuhua 11-1 FPSO', nameZh: '流花11-1', kind: 'oil', pos: [115.72, 20.82] },
  { id: 'pf-panyu', name: 'Panyu 4-2 / 5-1', nameZh: '番禺4-2/5-1', kind: 'oil', pos: [114.9, 21.22] },
  { id: 'pf-huizhou', name: 'Huizhou 32-2', nameZh: '惠州32-2', kind: 'oil', pos: [115.3, 21.08] },
  { id: 'pf-lufeng', name: 'Lufeng 13-1', nameZh: '陆丰13-1', kind: 'oil', pos: [116.0, 21.4] },
  { id: 'pf-enping', name: 'Enping 15-1', nameZh: '恩平15-1', kind: 'oil', pos: [114.12, 21.28] },
  { id: 'pf-wenchang', name: 'Wenchang 13-1/13-2', nameZh: '文昌13-1/13-2', kind: 'oil', pos: [111.6, 19.6] },
  { id: 'pf-shenhai', name: 'Lingshui 17-2 "Deep Sea No.1"', nameZh: '陵水17-2"深海一号"', kind: 'gas', pos: [110.5, 17.45] },
  { id: 'pf-yacheng', name: 'Yacheng 13-1', nameZh: '崖城13-1', kind: 'gas', pos: [108.85, 17.45] },
  { id: 'pf-dongfang', name: 'Dongfang 1-1', nameZh: '东方1-1', kind: 'gas', pos: [108.1, 18.9] },
  { id: 'pf-ledong', name: 'Ledong 22-1', nameZh: '乐东22-1', kind: 'gas', pos: [108.35, 18.4] },
  { id: 'pf-weizhou', name: 'Weizhou 12-1', nameZh: '涠洲12-1', kind: 'oil', pos: [108.85, 20.85] },
  { id: 'pf-malampaya', name: 'Malampaya', nameZh: '马拉帕亚', kind: 'gas', pos: [119.05, 11.25] },
  { id: 'pf-bachho', name: 'Bach Ho (White Tiger)', nameZh: '白虎油田', kind: 'oil', pos: [108.0, 9.95] },
  { id: 'pf-sutuden', name: 'Su Tu Den (Black Lion)', nameZh: '黑狮油田', kind: 'oil', pos: [108.45, 10.35] },
  { id: 'pf-kikeh', name: 'Kikeh', nameZh: '基克油田', kind: 'oil', pos: [115.72, 6.35] },
  { id: 'pf-erawan', name: 'Erawan', nameZh: '爱侣湾气田', kind: 'gas', pos: [101.33, 9.1] },
  { id: 'pf-e11', name: 'Central Luconia E11', nameZh: '卢科尼亚E11', kind: 'gas', pos: [112.6, 4.85] },
]

const tg = (id: string, name: string, nameZh: string, position: LngLat, phase: number, amp: number): Sensor => ({ id, name, nameZh, kind: 'tide-gauge', position, depth: 0, datum: 'CD', phase, amp })
const buoy = (id: string, name: string, nameZh: string, position: LngLat, depth: number, phase: number): Sensor => ({ id, name, nameZh, kind: depth > 60 ? 'met-buoy' : 'wave-buoy', position, depth, datum: 'MSL', phase, amp: 0.8 })

export const REGIONAL_SENSORS: Sensor[] = [
  tg('r-tg-quarrybay', 'Hong Kong Quarry Bay Tide Gauge', '香港鲗鱼涌验潮站', [114.213, 22.291], 0.3, 0.9),
  tg('r-tg-shantou', 'Shantou Tide Gauge', '汕头验潮站', [116.69, 23.35], 0.9, 0.85),
  tg('r-tg-shanwei', 'Shanwei Tide Gauge', '汕尾验潮站', [115.36, 22.76], 0.7, 0.8),
  tg('r-tg-zhapo', 'Zhapo Tide Gauge', '闸坡验潮站', [111.82, 21.58], 1.4, 1.05),
  tg('r-tg-zhanjiang', 'Zhanjiang Tide Gauge', '湛江验潮站', [110.41, 21.17], 1.8, 1.6),
  tg('r-tg-beihai', 'Beihai Tide Gauge', '北海验潮站', [109.08, 21.48], 2.6, 1.9),
  tg('r-tg-haikou', 'Haikou Xiuying Tide Gauge', '海口秀英验潮站', [110.28, 20.02], 2.2, 0.9),
  tg('r-tg-sanya', 'Sanya Tide Gauge', '三亚验潮站', [109.5, 18.22], 2.4, 0.7),
  tg('r-tg-hondau', 'Hon Dau Tide Gauge (Hai Phong)', '昏斗验潮站（海防）', [106.8, 20.67], 3.0, 1.8),
  tg('r-tg-danang', 'Da Nang Son Tra Tide Gauge', '岘港山茶验潮站', [108.21, 16.1], 2.9, 0.6),
  buoy('r-mb-prmouth', 'Pearl River Mouth Offshore Met Buoy', '珠江口外海气象浮标', [114.6, 20.9], 110, 0.4),
  buoy('r-wb-qiongzhou', 'Qiongzhou Strait Wave Buoy', '琼州海峡波浪浮标', [110.05, 20.16], 45, 1.9),
  buoy('r-wb-beibu', 'Beibu Gulf Central Buoy', '北部湾中部浮标', [108.2, 20.0], 55, 2.5),
  buoy('r-mb-hainan-se', 'Hainan Southeast Deep-water Buoy', '海南东南深水浮标', [110.9, 17.9], 900, 2.0),
  buoy('r-wb-hue', 'Hue Offshore Wave Buoy', '顺化外海波浪浮标', [107.8, 16.95], 50, 2.8),
  tg('r-tg-fuzhou', 'Fuzhou Meihua Tide Gauge', '福州梅花验潮站', [119.67, 26.0], 0.2, 2.1),
  tg('r-tg-xiamen', 'Xiamen Tide Gauge', '厦门验潮站', [118.07, 24.45], 0.4, 2.0),
  tg('r-tg-kaohsiung', 'Kaohsiung Tide Gauge', '高雄验潮站', [120.29, 22.61], 1.1, 0.6),
  tg('r-tg-keelung', 'Keelung Tide Gauge', '基隆验潮站', [121.75, 25.13], 0.1, 0.4),
  tg('r-tg-manila', 'Manila South Harbor Tide Gauge', '马尼拉南港验潮站', [120.97, 14.58], 1.6, 0.7),
  tg('r-tg-quinhon', 'Quy Nhon Tide Gauge', '归仁验潮站', [109.25, 13.75], 2.7, 0.8),
  tg('r-tg-vungtau', 'Vung Tau Tide Gauge', '头顿验潮站', [107.07, 10.34], 2.5, 1.9),
  tg('r-tg-tanjongpagar', 'Singapore Tanjong Pagar Tide Gauge', '新加坡丹戎巴葛验潮站', [103.85, 1.26], 0.8, 1.2),
  tg('r-tg-klang', 'Port Klang Tide Gauge', '巴生港验潮站', [101.36, 3.05], 1.3, 2.4),
  tg('r-tg-penang', 'Penang Tide Gauge', '槟城验潮站', [100.35, 5.42], 1.5, 1.1),
  tg('r-tg-kk', 'Kota Kinabalu Tide Gauge', '亚庇验潮站', [116.07, 5.98], 2.1, 0.9),
  buoy('r-mb-taiwanstrait', 'Taiwan Strait Met Buoy', '台湾海峡气象浮标', [119.6, 24.4], 70, 0.6),
  buoy('r-mb-luzon', 'Luzon Strait Deep-water Buoy', '吕宋海峡深水浮标', [121.0, 20.5], 2500, 1.2),
  buoy('r-mb-scs-central', 'Central South China Sea Buoy', '南海中部深水浮标', [114.0, 13.0], 4200, 1.7),
  buoy('r-wb-gulfthai', 'Gulf of Thailand Wave Buoy', '泰国湾波浪浮标', [101.5, 9.5], 55, 2.2),
  buoy('r-wb-malacca', 'Malacca Strait Wave Buoy', '马六甲海峡波浪浮标', [101.4, 2.55], 40, 0.9),
]

/** Fishing grounds (box, fleet size, home registry). */
export const FISHING_GROUNDS: { box: BBox; count: number; registry: string[] }[] = [
  { box: [113.5, 20.9, 115.5, 21.7], count: 24, registry: ['YUE'] },
  { box: [115.6, 21.9, 117.0, 22.6], count: 16, registry: ['YUE'] },
  { box: [110.65, 20.35, 111.5, 20.85], count: 14, registry: ['YUE ZHAN'] },
  { box: [109.4, 20.45, 109.75, 21.2], count: 10, registry: ['YUE ZHAN', 'GUI BEI'] },
  { box: [107.8, 20.6, 108.9, 21.2], count: 20, registry: ['GUI FANG', 'GUI BEI', 'QN', 'QN'] },
  { box: [107.6, 19.0, 108.4, 20.2], count: 22, registry: ['QIONG', 'GUI BEI', 'HP', 'TB'] },
  { box: [108.9, 17.4, 110.6, 18.0], count: 18, registry: ['QIONG'] },
  { box: [111.0, 18.6, 111.8, 19.4], count: 12, registry: ['QIONG'] },
  { box: [106.4, 18.6, 107.3, 19.9], count: 22, registry: ['TH', 'NA', 'NĐ'] },
  { box: [107.75, 16.65, 108.6, 17.4], count: 16, registry: ['QT', 'QB', 'TTH', 'ĐNa'] },
  { box: [118.6, 24.6, 119.9, 25.8], count: 22, registry: ['MIN'] },
  { box: [117.6, 23.2, 118.8, 24.2], count: 16, registry: ['MIN', 'YUE'] },
  { box: [119.7, 22.6, 120.1, 23.7], count: 12, registry: ['TWN'] },
  { box: [119.2, 15.4, 119.8, 17.6], count: 12, registry: ['PHL'] },
  { box: [120.0, 11.8, 120.6, 13.0], count: 10, registry: ['PHL'] },
  { box: [108.9, 11.0, 109.6, 14.5], count: 18, registry: ['BĐ', 'PY', 'KH'] },
  { box: [105.4, 7.6, 106.6, 8.9], count: 14, registry: ['CM', 'BL', 'ST'] },
  { box: [103.6, 8.4, 104.7, 9.8], count: 14, registry: ['CM', 'KG'] },
  { box: [100.0, 9.5, 101.6, 12.5], count: 18, registry: ['THA'] },
  { box: [103.3, 5.0, 104.2, 6.2], count: 14, registry: ['MYS'] },
  { box: [115.4, 5.6, 116.4, 6.6], count: 8, registry: ['MYS'] },
  { box: [107.2, 3.2, 108.8, 4.8], count: 10, registry: ['IDN'] },
  { box: [119.85, 16.1, 120.35, 16.55], count: 10, registry: ['PHL'] },
  { box: [123.2, 11.25, 124.0, 11.75], count: 12, registry: ['PHL'] },
  { box: [120.6, 14.4, 120.95, 14.75], count: 8, registry: ['PHL'] },
  { box: [100.0, 3.7, 100.9, 4.7], count: 14, registry: ['MYS'] },
  { box: [99.0, 3.6, 100.0, 4.4], count: 12, registry: ['IDN'] },
]

export interface Place {
  id: string
  name: string
  nameZh: string
  center: LngLat
  zoom: number
  bbox?: BBox
}

export const PLACES: Place[] = [
  { id: 'region', name: 'Whole region', nameZh: '全域', center: REGION.center, zoom: REGION.zoom, bbox: REGION.view },
  { id: 'gba', name: 'Greater Bay Area', nameZh: '粤港澳大湾区', center: [113.95, 22.25], zoom: 8.2 },
  { id: 'shenzhen', name: 'Shenzhen twin', nameZh: '深圳孪生', center: [114.12, 22.47], zoom: 9.6 },
  { id: 'west-gd', name: 'West Guangdong', nameZh: '粤西', center: [111.5, 21.3], zoom: 7.6 },
  { id: 'qiongzhou', name: 'Qiongzhou Strait', nameZh: '琼州海峡', center: [110.2, 20.15], zoom: 9 },
  { id: 'beibu', name: 'Beibu Gulf', nameZh: '北部湾', center: [108.3, 20.4], zoom: 7 },
  { id: 'hainan', name: 'Hainan Island', nameZh: '海南岛', center: [109.9, 19.1], zoom: 7.3 },
  { id: 'haiphong', name: 'Hai Phong & Ha Long', nameZh: '海防与下龙湾', center: [107.05, 20.8], zoom: 9.2 },
  { id: 'central-vn', name: 'Vietnam north-central coast', nameZh: '越南中北部沿海', center: [107.0, 17.6], zoom: 7 },
  { id: 'fujian', name: 'Fujian coast', nameZh: '福建沿海', center: [119.0, 25.0], zoom: 7.4 },
  { id: 'taiwan-strait', name: 'Taiwan Strait', nameZh: '台湾海峡', center: [119.9, 23.9], zoom: 6.8 },
  { id: 'luzon', name: 'Luzon & Manila Bay', nameZh: '吕宋岛与马尼拉湾', center: [120.4, 15.2], zoom: 6.6 },
  { id: 'south-vn', name: 'Southern Vietnam', nameZh: '越南南部', center: [107.3, 10.3], zoom: 7.2 },
  { id: 'gulf-thailand', name: 'Gulf of Thailand', nameZh: '泰国湾', center: [101.8, 10.3], zoom: 6.2 },
  { id: 'borneo', name: 'Borneo coast', nameZh: '婆罗洲沿海', center: [114.6, 5.0], zoom: 6.6 },
  { id: 'malacca', name: 'Malacca Strait', nameZh: '马六甲海峡', center: [101.0, 3.3], zoom: 6.6 },
  { id: 'singapore', name: 'Singapore Strait', nameZh: '新加坡海峡', center: [103.85, 1.24], zoom: 9.6 },
]

export function regionalPortById(id: string): RegionalPort | undefined {
  return REGIONAL_PORTS.find((p) => p.id === id)
}
