import { NextResponse } from 'next/server'
import { classifyWithLlm, providerFromEnv } from '@/lib/ai/llm-planner'
import { planFromIntent, planQueryLocally, SUGGESTIONS } from '@/lib/engine'
import { buildIntent } from '@/lib/engine/parser'

export async function POST(req: Request) {
  const started = Date.now()
  let query = ''
  try {
    const body = (await req.json()) as { query?: unknown }
    query = typeof body.query === 'string' ? body.query.trim().slice(0, 600) : ''
  } catch {
    return NextResponse.json({ ok: false, message: 'Body must be JSON: {"query": "..."}', suggestions: SUGGESTIONS }, { status: 400 })
  }
  if (!query) return NextResponse.json({ ok: false, message: 'Missing "query".', suggestions: SUGGESTIONS }, { status: 400 })

  const provider = providerFromEnv()
  if (provider) {
    try {
      const core = await classifyWithLlm(query, provider)
      if (core) return NextResponse.json(planFromIntent(buildIntent(query, core, 'llm', `${provider.name} · ${provider.model}`), started))
    } catch {
      // LLM unavailable: the deterministic parser below keeps the engine fully functional.
    }
  }
  const local = planQueryLocally(query)
  return NextResponse.json(local, { status: local.ok ? 200 : 422 })
}

export async function GET() {
  const provider = providerFromEnv()
  return NextResponse.json({
    service: 'IntelliGIS Marine Spatial Reasoning Engine',
    version: 'R1-preview',
    planner: provider ? `${provider.name} · ${provider.model}` : 'Deterministic parser',
    usage: 'POST {"query": "..."} → typed, validated geoprocessing DAG',
    examples: SUGGESTIONS,
  })
}
