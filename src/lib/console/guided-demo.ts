'use client'

import { SUGGESTIONS } from '@/lib/engine'
import { TWIN } from '@/lib/geo/region'
import { REGION, REGIONAL_PORTS } from '@/lib/geo/regional'
import { displayFleet } from '@/lib/sim/regional'
import { CONNECTORS } from '@/lib/fabric/connectors'
import { SUGGESTIONS_ZH } from '@/lib/i18n'
import { useConsole } from '@/store/console'
import { runQuery } from './run-query'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

let session = 0

function alive(id: number) {
  return session === id && useConsole.getState().demo.active
}

export function stopGuidedDemo() {
  session++
  useConsole.getState().setDemo({ active: false, caption: '', sub: '' })
}

export async function startGuidedDemo() {
  const id = ++session
  const s = useConsole.getState()
  const zh = s.lang === 'zh'
  const q = zh ? SUGGESTIONS_ZH : SUGGESTIONS
  const cap = (step: number, caption: string, sub: string) => useConsole.getState().setDemo({ active: true, step, caption, sub })

  s.select(null)
  s.setView3d(false)
  s.setLeftTab('layers')
  s.setSpeed(300)
  s.setPlaying(true)
  s.setT(7 * 3600)
  s.setLayer('typhoon', true)
  s.flyTo({ center: REGION.center, zoom: REGION.zoom, bbox: REGION.view, pitch: 0, bearing: 0, duration: 2600 })
  cap(1, zh ? '南海全域实时海洋态势：福州、台湾海峡至新加坡与马六甲海峡' : 'One live operating picture of the South China Sea, from Fuzhou to the Malacca Strait', zh ? `${displayFleet().length} 艘船舶 · ${REGIONAL_PORTS.length} 个港口 · 保护区、海上风电与油气平台 · 模拟台风实时追踪` : `${displayFleet().length} vessels · ${REGIONAL_PORTS.length} ports · MPAs, offshore wind & oil/gas · a simulated typhoon tracked live`)
  await sleep(7000)
  if (!alive(id)) return

  useConsole.getState().flyTo({ center: TWIN.center, zoom: 9.3, pitch: 38, bearing: -12, duration: 3600 })
  cap(2, zh ? '深圳 2,030 平方公里海域的实时数字孪生' : "A live digital twin of Shenzhen's 2,030 km² sea area", zh ? `融合 AIS 船舶、浮标与验潮站、实时地形与水深 —— ${CONNECTORS.length} 个数据连接器统一于一个四维参考框架` : `Fused AIS vessel tracks · buoys & tide gauges · live terrain & bathymetry — ${CONNECTORS.length} connectors in one 4D reference frame`)
  await sleep(7500)
  if (!alive(id)) return

  cap(3, zh ? '用自然语言向海洋提问' : 'Ask the ocean a question in plain language', zh ? '语言模型只做规划；确定性引擎完成计算、校验基准面并给出置信度' : 'The LLM only plans · a deterministic engine computes, harmonises datums and attaches confidence')
  const surge = await runQuery(q[0])
  if (!alive(id)) return
  if (surge)
    cap(4, zh ? `${surge.metrics[2].value} 项沿海资产暴露于风暴潮` : `${surge.metrics[2].value} coastal assets exposed — in ${(surge.elapsedMs / 1000).toFixed(1)} s, not weeks`, zh ? '真实地形 + 极值拟合 + 连通淹没 + 蒙特卡洛不确定性' : 'Real terrain · Gumbel extreme-value fit · connected inundation · Monte-Carlo uncertainty per asset')
  await sleep(7500)
  if (!alive(id)) return

  useConsole.getState().setView3d(true)
  cap(5, zh ? '海上风电选址 —— 三维多准则排名' : 'Offshore wind siting — multi-criteria ranking in 3D', zh ? '水深、风能、航运密度与生态约束，在 H3 网格上实时计算' : 'Bathymetry, wind resource, live shipping density and ecology on an H3 grid · weights re-rank live')
  await runQuery(q[1])
  if (!alive(id)) return
  await sleep(8000)
  if (!alive(id)) return

  useConsole.getState().setView3d(false)
  cap(6, zh ? '合规监测：谁在保护区内徘徊？' : 'Compliance: who loitered inside protected areas?', zh ? '30 天 AIS 轨迹 → 停留/航行分段 → 保护区内停留时长' : '30 days of AIS → stop/move segmentation → dwell inside each reserve, ranked by risk')
  await runQuery(q[2])
  if (!alive(id)) return
  await sleep(7000)
  if (!alive(id)) return

  const st = useConsole.getState()
  st.setLeftTab('agents')
  st.setT(17.6 * 3600)
  st.setSpeed(300)
  st.flyTo({ center: [114.3, 22.5], zoom: 10.3, pitch: 45, bearing: 10, duration: 2600 })
  cap(7, zh ? '自主智能体持续监测，无需提问即可告警' : 'Autonomous agents watch continuously — and alert without being asked', zh ? '保护区入侵、AIS 暗船、风暴潮残差、海况与港口拥堵' : 'MPA intrusion · dark vessels · surge residuals · sea state · port congestion')
  await sleep(9000)
  if (!alive(id)) return

  cap(8, zh ? '每个答案都可验证' : 'Every answer is verifiable', zh ? '可回放的流程、数据溯源与置信区间 —— 一键导出报告' : 'Replayable pipeline · data lineage · confidence bounds — export a publication-grade report in one click')
  await sleep(6000)
  if (alive(id)) stopGuidedDemo()
}
