'use client'

import { planQueryLocally } from '@/lib/engine'
import type { PlanFailure, PlanResponse } from '@/lib/engine'
import { executePlan } from '@/lib/engine/execute'
import { runtimeFor } from '@/lib/engine/runtime'
import { rescoreSiting } from '@/lib/engine/scenarios/siting'
import type { AnalysisResult, SitingWeights } from '@/lib/engine/types'
import { useConsole } from '@/store/console'
import type { NodeState } from '@/store/console'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function requestPlan(query: string): Promise<PlanResponse | PlanFailure> {
  try {
    const res = await fetch('/api/v1/plan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query }) })
    const json = (await res.json()) as PlanResponse | PlanFailure
    if ('ok' in json) return json
  } catch {
    // Offline or API unavailable: plan in the browser with the same deterministic engine.
  }
  return planQueryLocally(query)
}

let running: Promise<AnalysisResult | null> | null = null

export function isRunning() {
  return running !== null
}

export async function runQuery(query: string): Promise<AnalysisResult | null> {
  if (running) await running
  running = doRun(query)
  try {
    return await running
  } finally {
    running = null
  }
}

async function doRun(query: string): Promise<AnalysisResult | null> {
  const store = useConsole.getState()
  const id = `q-${Date.now().toString(36)}`
  store.upsertRun({ id, query, stage: 0, status: 'running', nodes: {} })
  store.setDraft('')
  const patch = useConsole.getState().patchRun

  const started = performance.now()
  const resp = await requestPlan(query)
  await sleep(Math.max(0, 650 - (performance.now() - started)))
  if (!resp.ok) {
    patch(id, { status: 'error', failure: resp, stage: 0 })
    return null
  }

  const nodes: Record<string, NodeState> = Object.fromEntries(resp.plan.nodes.map((n) => [n.id, { status: 'pending' as const }]))
  patch(id, { planResp: resp, stage: 1, nodes })
  await sleep(900)
  patch(id, { stage: 2 })
  await sleep(1000)
  patch(id, { stage: 3 })

  try {
    const result = await executePlan(resp.plan, resp.checks, runtimeFor(resp.intent.kind), {
      onStepStart: (node) => patch(id, (r) => ({ nodes: { ...r.nodes, [node.id]: { status: 'running' } } })),
      onProgress: (nodeId, msg) => patch(id, (r) => ({ nodes: { ...r.nodes, [nodeId]: { ...r.nodes[nodeId], progress: msg } } })),
      onStepDone: async (step) => {
        patch(id, (r) => ({ nodes: { ...r.nodes, [step.nodeId]: { status: 'done', ms: step.ms, summary: step.summary } } }))
      },
    })
    await sleep(250)
    patch(id, { stage: 4 })
    await sleep(500)
    patch(id, { stage: 5, status: 'done', result })
    const s = useConsole.getState()
    s.setLayer('analysis', true)
    s.flyTo({ bbox: result.focus, pitch: s.view3d ? 55 : 0, duration: 2200 })
    return result
  } catch (e) {
    patch(id, { status: 'error', error: e instanceof Error ? e.message : String(e) })
    return null
  }
}

export function rescoreResult(result: AnalysisResult, weights: SitingWeights): AnalysisResult {
  if (result.kind !== 'siting') return result
  const data = rescoreSiting(result.data, weights)
  const top = data.sites[0]
  return {
    ...result,
    data,
    confidence: { ...result.confidence, value: top?.stability ?? 0 },
    metrics: result.metrics.map((m, i) => (i === 2 ? { ...m, value: String(data.sites.length) } : i === 3 && data.target === 'wind' ? { ...m, value: `${(data.sites.slice(0, 3).reduce((s, x) => s + x.capacityMW, 0) / 1000).toFixed(2)} GW` } : m)),
  }
}
