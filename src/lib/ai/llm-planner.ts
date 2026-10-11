import { classify } from '@/lib/engine/parser'
import type { IntentCore } from '@/lib/engine/types'

export interface ProviderConfig {
  name: string
  baseUrl: string
  apiKey: string
  model: string
}

export function providerFromEnv(): ProviderConfig | null {
  const pref = process.env.AI_PROVIDER?.toLowerCase()
  if (pref === 'mock' || pref === 'none') return null
  const nvidia = process.env.NVIDIA_API_KEY
  const openai = process.env.OPENAI_API_KEY
  if ((pref === 'nvidia' || !pref) && nvidia) {
    return { name: 'NVIDIA NIM', baseUrl: 'https://integrate.api.nvidia.com/v1', apiKey: nvidia, model: process.env.NVIDIA_MODEL || 'z-ai/glm-5.2' }
  }
  if ((pref === 'openai' || !pref) && openai) {
    return { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', apiKey: openai, model: process.env.OPENAI_MODEL || 'gpt-4.1-mini' }
  }
  return null
}

const SYSTEM_PROMPT = `You are the planning layer of IntelliGIS Marine, a marine spatial reasoning engine for Shenzhen waters.
You NEVER compute geometry or numbers. You only classify the user's question into one intent and extract parameters.
The question may be English or Chinese.

Intents and parameter schemas:
- "surge": coastal storm-surge exposure. params: {"returnPeriod": 10|50|100|200, "slr": metres of sea-level rise 0–2}
- "siting": offshore wind or marine ranching site selection. params: {"target": "wind"|"ranching", "weights": {"wind":0-1,"depth":0-1,"shipping":0-1,"ecology":0-1}, "minDepth": m, "maxDepth": m}
- "loitering": vessels lingering in marine protected areas. params: {"zone": "all"|"mpa-dolphin"|"mpa-dapeng-coral"|"mpa-daya"|"mpa-neilingding", "minHours": number, "days": 1-30}
- "port": berth utilisation / anchorage waiting. params: {"port": "yantian"|"shekou", "days": 7}
- "dark": AIS transmission gaps. params: {"minGapHours": number}
- "none": anything else.

Respond with ONLY JSON: {"kind": "...", "params": {...}}`

function sanitize(raw: unknown, query: string): IntentCore | null {
  const fallback = classify(query)
  if (!raw || typeof raw !== 'object') return fallback
  const r = raw as { kind?: string; params?: Record<string, unknown> }
  const p = r.params ?? {}
  const n = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d)
  switch (r.kind) {
    case 'surge': {
      const rp = n(p.returnPeriod, 100, 10, 200)
      return { kind: 'surge', params: { returnPeriod: [10, 50, 100, 200].reduce((b, v) => (Math.abs(v - rp) < Math.abs(b - rp) ? v : b), 100), slr: n(p.slr, 0.5, 0, 2) } }
    }
    case 'siting': {
      const base = fallback?.kind === 'siting' ? fallback.params : { target: 'wind' as const, weights: { wind: 0.35, depth: 0.25, shipping: 0.2, ecology: 0.2 }, minDepth: 8, maxDepth: 50 }
      const w = (p.weights ?? {}) as Record<string, unknown>
      const weights = { wind: n(w.wind, base.weights.wind, 0, 1), depth: n(w.depth, base.weights.depth, 0, 1), shipping: n(w.shipping, base.weights.shipping, 0, 1), ecology: n(w.ecology, base.weights.ecology, 0, 1) }
      const sum = weights.wind + weights.depth + weights.shipping + weights.ecology || 1
      for (const k of Object.keys(weights) as (keyof typeof weights)[]) weights[k] = Math.round((weights[k] / sum) * 100) / 100
      return { kind: 'siting', params: { target: p.target === 'ranching' ? 'ranching' : 'wind', weights, minDepth: n(p.minDepth, base.minDepth, 2, 60), maxDepth: n(p.maxDepth, base.maxDepth, 10, 80) } }
    }
    case 'loitering': {
      const zones = ['all', 'mpa-dolphin', 'mpa-dapeng-coral', 'mpa-daya', 'mpa-neilingding']
      return { kind: 'loitering', params: { zone: typeof p.zone === 'string' && zones.includes(p.zone) ? p.zone : 'all', minHours: n(p.minHours, 2, 0.5, 24), days: Math.round(n(p.days, 30, 1, 30)) } }
    }
    case 'port':
      return { kind: 'port', params: { port: p.port === 'shekou' ? 'shekou' : 'yantian', days: 7 } }
    case 'dark':
      return { kind: 'dark', params: { minGapHours: n(p.minGapHours, 3, 0.5, 24) } }
    case 'none':
      return fallback
    default:
      return fallback
  }
}

export async function classifyWithLlm(query: string, cfg: ProviderConfig): Promise<IntentCore | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 9000)
  try {
    const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0,
        max_tokens: 400,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: query },
        ],
      }),
    })
    if (!res.ok) throw new Error(`LLM ${res.status}`)
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] }
    const content = data.choices?.[0]?.message?.content ?? ''
    const match = content.match(/\{[\s\S]*\}/)
    return sanitize(match ? JSON.parse(match[0]) : null, query)
  } finally {
    clearTimeout(timer)
  }
}
