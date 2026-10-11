import type { Lang } from '@/lib/engine/types'

const DICT = {
  twin: { en: 'Shenzhen Marine Twin', zh: '深圳海洋数字孪生' },
  live: { en: 'LIVE', zh: '实时' },
  guidedDemo: { en: 'Guided demo', zh: '引导演示' },
  exportReport: { en: 'Export report', zh: '导出报告' },
  layers: { en: 'Layers', zh: '图层' },
  fabric: { en: 'Data fabric', zh: '数据织网' },
  agents: { en: 'Agents', zh: '智能体' },
  analyst: { en: 'Marine Analyst', zh: '海洋分析师' },
  askPlaceholder: { en: 'Ask the ocean a question…', zh: '向海洋提问……' },
  tryAsking: { en: 'Try asking', zh: '试着提问' },
  parse: { en: 'Semantic parse', zh: '语义解析' },
  plan: { en: 'Plan synthesis', zh: '计划合成' },
  validate: { en: 'Static validation', zh: '静态校验' },
  execute: { en: 'Execution', zh: '执行' },
  lineage: { en: 'Uncertainty & lineage', zh: '不确定性与溯源' },
  confidence: { en: 'Confidence', zh: '置信度' },
  vessels: { en: 'vessels', zh: '艘船舶' },
  sensors: { en: 'sensors', zh: '个传感器' },
  connectors: { en: 'connectors', zh: '个连接器' },
  ingest: { en: 'msgs/s', zh: '条/秒' },
  twin3d: { en: '3D twin', zh: '三维孪生' },
  alerts: { en: 'alerts', zh: '告警' },
  developers: { en: 'API', zh: 'API' },
  simulated: { en: 'Demo build · AIS & sensor feeds simulated · terrain & bathymetry live', zh: '演示版本 · AIS 与传感器数据为模拟 · 地形与水深为实时数据' },
  investigate: { en: 'Investigate', zh: '调查' },
  runAnalysis: { en: 'Run analysis', zh: '运行分析' },
} as const

export type DictKey = keyof typeof DICT

export function t(key: DictKey, lang: Lang): string {
  return DICT[key][lang]
}

export const SUGGESTIONS_ZH = [
  '在海平面上升0.5米的情况下，哪些泊位和沿海资产会受到百年一遇风暴潮的影响？',
  '按风能资源、水深、航运密度和生态约束对海上风电候选场址进行排名。',
  '显示上个月在海洋保护区内徘徊超过两小时的所有船只。',
  '上周盐田港的泊位利用率和锚地等待时间是多少？',
  '过去24小时内哪些船只关闭AIS超过3小时？',
]
