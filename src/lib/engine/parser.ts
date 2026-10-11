import type { Intent, IntentCore, Lang, SitingWeights } from './types'

const ZONE_ALIASES: [RegExp, string, string][] = [
  [/dolphin|white dolphin|pearl river estuary|白海豚|珠江口/i, 'mpa-dolphin', 'Pearl River Estuary White Dolphin Reserve'],
  [/coral|dapeng bay|珊瑚|大鹏湾/i, 'mpa-dapeng-coral', 'Dapeng Bay Coral Reef Reserve'],
  [/daya|大亚湾/i, 'mpa-daya', 'Daya Bay Aquatic Germplasm Reserve'],
  [/neilingding|内伶仃/i, 'mpa-neilingding', 'Neilingding Island Marine Buffer'],
]

function num(re: RegExp, text: string): number | null {
  const m = text.match(re)
  if (!m) return null
  const v = m.slice(1).find((x) => x !== undefined)
  return v === undefined ? null : parseFloat(v)
}

export function detectLanguage(text: string): Lang {
  return /[\u4e00-\u9fff]/.test(text) ? 'zh' : 'en'
}

export function classify(text: string): IntentCore | null {
  const q = text.toLowerCase()

  if (/\bdark\b|ais gap|went dark|switch(ed)? off|transponder|spoof|暗船|信号中断|关闭.{0,4}ais/i.test(text)) {
    return { kind: 'dark', params: { minGapHours: num(/(\d+(?:\.\d+)?)\s*(?:\+\s*)?(?:hours?|hrs?|h\b|小时)/i, text) ?? 3 } }
  }

  if (/surge|inundat|flood|sea[- ]?level|storm tide|typhoon|风暴潮|淹没|海平面|洪|台风/i.test(text)) {
    const rp = num(/1[- ]in[- ](\d+)|(\d+)[- ]?(?:yr|year)|(\d+)\s*年一遇/i, text) ?? 100
    let slr = num(/\+?\s*(\d+(?:\.\d+)?)\s*m\b[^.]{0,30}(?:sea[- ]?level|slr|rise)|sea[- ]?level rise (?:of )?\+?(\d+(?:\.\d+)?)|slr[^\d]{0,6}(\d+(?:\.\d+)?)|海平面上升\s*(\d+(?:\.\d+)?)/i, text)
    if (slr === null) slr = /sea[- ]?level rise|海平面上升/i.test(text) ? 0.5 : 0
    const allowed = [10, 50, 100, 200]
    const returnPeriod = allowed.reduce((best, v) => (Math.abs(v - rp) < Math.abs(best - rp) ? v : best), 100)
    return { kind: 'surge', params: { returnPeriod, slr: Math.min(2, Math.max(0, slr)) } }
  }

  if (/wind|turbine|siting|site selection|candidate site|ranch|aquaculture|风电|选址|牧场|养殖/i.test(text)) {
    const target = /ranch|aquaculture|牧场|养殖/i.test(text) ? 'ranching' : 'wind'
    const weights: SitingWeights = target === 'wind' ? { wind: 0.35, depth: 0.25, shipping: 0.2, ecology: 0.2 } : { wind: 0.1, depth: 0.3, shipping: 0.25, ecology: 0.35 }
    if (/prioriti[sz]e (?:the )?ecolog|ecology first|生态优先/i.test(q)) weights.ecology += 0.15
    if (/prioriti[sz]e (?:the )?shipping|avoid shipping/i.test(q)) weights.shipping += 0.15
    if (/prioriti[sz]e (?:the )?wind|maximi[sz]e (?:wind|yield)/i.test(q)) weights.wind += 0.15
    const sum = weights.wind + weights.depth + weights.shipping + weights.ecology
    for (const k of Object.keys(weights) as (keyof SitingWeights)[]) weights[k] = Math.round((weights[k] / sum) * 100) / 100
    return { kind: 'siting', params: { target, weights, minDepth: target === 'wind' ? 8 : 6, maxDepth: target === 'wind' ? 50 : 30 } }
  }

  if (/loiter|linger|dwell|protected area|\bmpa\b|reserve|illegal fishing|徘徊|逗留|保护区|非法捕捞/i.test(text)) {
    const zone = ZONE_ALIASES.find(([re]) => re.test(text))?.[1] ?? 'all'
    const days = /last week|过去一周|上周/i.test(text) ? 7 : num(/(\d+)\s*(?:days|天)/i, text) ?? 30
    const words: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5 }
    const worded = text.match(/(one|two|three|four|five|six|一|两|二|三|四|五)\s*(?:个)?\s*(?:hours?|小时)/i)?.[1]?.toLowerCase()
    const minHours = num(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h\b|小时)/i, text) ?? (worded ? words[worded] : 2)
    return { kind: 'loitering', params: { zone, minHours, days: Math.min(30, days) } }
  }

  if (/berth|port|terminal|anchorage|congestion|utili[sz]ation|waiting|queue|港|泊位|锚地|拥堵|码头/i.test(text)) {
    const port = /shekou|chiwan|蛇口|赤湾/i.test(text) ? 'shekou' : 'yantian'
    return { kind: 'port', params: { port, days: 7 } }
  }

  return null
}

function describe(core: IntentCore): Pick<Intent, 'predicates' | 'entities' | 'temporal'> {
  switch (core.kind) {
    case 'surge':
      return {
        predicates: [`INTERSECTS(surge_extent[RP=${core.params.returnPeriod}y])`, `ELEVATION(< surge_level + ${core.params.slr.toFixed(2)} m)`, 'CONNECTED(open_sea)', 'CLASS(coastal_asset)'],
        entities: [
          { text: `1-in-${core.params.returnPeriod}-year storm surge`, type: 'hazard' },
          { text: `+${core.params.slr.toFixed(2)} m sea-level rise`, type: 'scenario' },
          { text: 'coastal assets · Shenzhen', type: 'asset class' },
        ],
        temporal: 'design event (static) · assets as of 2026',
      }
    case 'siting':
      return {
        predicates: ['WITHIN(depth ∈ [' + core.params.minDepth + ', ' + core.params.maxDepth + '] m LAT)', 'NOT INTERSECTS(mpa ∪ fairway⊕1.5 km)', 'MAXIMIZE(Σ wᵢ·criterionᵢ)', 'CLUSTER(contiguous H3 r7)'],
        entities: [
          { text: core.params.target === 'wind' ? 'offshore wind farm' : 'marine ranching lease', type: 'development' },
          { text: 'eastern Shenzhen / Daya Bay offshore', type: 'area' },
          { text: Object.entries(core.params.weights).map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(' · '), type: 'weights' },
        ],
        temporal: 'climatology 1991–2025 · AIS last 24 h',
      }
    case 'loitering':
      return {
        predicates: ['WITHIN(vessel_track, mpa)', 'SPEED(< 3 kn)', `DWELL(> ${core.params.minHours} h)`, 'GROUP_BY(mmsi)'],
        entities: [
          { text: core.params.zone === 'all' ? 'all marine protected areas' : core.params.zone, type: 'zone' },
          { text: `> ${core.params.minHours} h dwell`, type: 'threshold' },
        ],
        temporal: `last ${core.params.days} days`,
      }
    case 'port':
      return {
        predicates: ['SEGMENT(stops: sog < 0.5 kn, ≥ 30 min)', 'WITHIN(stop, berth ∪ anchorage)', 'SEQUENCE(anchorage → berth)', 'AGGREGATE(utilisation, wait)'],
        entities: [{ text: core.params.port === 'yantian' ? 'Yantian International Container Terminals' : 'Shekou · Chiwan', type: 'port' }],
        temporal: `last ${core.params.days} days`,
      }
    case 'dark':
      return {
        predicates: ['GAP(Δt between reports)', `DURATION(> ${core.params.minGapHours} h)`, 'WITHIN(monitored waters)', 'PLAUSIBILITY(implied speed)'],
        entities: [{ text: `AIS silence > ${core.params.minGapHours} h`, type: 'behaviour' }],
        temporal: 'last 24 h',
      }
    default: {
      const exhaustive: never = core
      return exhaustive
    }
  }
}

export function buildIntent(query: string, core: IntentCore, source: Intent['source'], provider: string): Intent {
  return { ...core, ...describe(core), query, language: detectLanguage(query), source, provider }
}

export function parseQuery(query: string): Intent | null {
  const core = classify(query)
  return core ? buildIntent(query, core, 'parser', 'Deterministic parser') : null
}
