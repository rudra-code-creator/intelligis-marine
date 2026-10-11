'use client'

import { useState } from 'react'
import { CheckCircle2, Loader2, Send, Wrench } from 'lucide-react'
import type { PlanFailure, PlanResponse } from '@/lib/engine'
import { PipelineDag } from '@/components/console/PipelineDag'

const EXAMPLES = [
  'Which vessels went dark for more than 3 hours in the last 24 hours?',
  'Rank candidate offshore wind sites by wind resource, water depth, shipping density and ecological constraint.',
  '在1/200年一遇风暴潮叠加1米海平面上升情景下，哪些沿海资产会受淹？',
]

export function ApiPlayground() {
  const [query, setQuery] = useState(EXAMPLES[0])
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState<PlanResponse | PlanFailure | null>(null)
  const [status, setStatus] = useState<number | null>(null)
  const [ms, setMs] = useState(0)

  async function send() {
    setBusy(true)
    const t0 = performance.now()
    try {
      const r = await fetch('/api/v1/plan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query }) })
      setStatus(r.status)
      setRes((await r.json()) as PlanResponse | PlanFailure)
    } catch {
      setStatus(0)
      setRes({ ok: false, message: 'Network error', suggestions: [] })
    } finally {
      setMs(Math.round(performance.now() - t0))
      setBusy(false)
    }
  }

  return (
    <div className="glass overflow-hidden rounded-3xl">
      <div className="border-b border-white/5 p-5">
        <div className="mb-2 flex items-center gap-2 font-mono text-[12px]">
          <span className="rounded-md bg-aqua/15 px-2 py-0.5 font-semibold text-aqua">POST</span>
          <span className="text-slate-300">/api/v1/plan</span>
        </div>
        <textarea
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          rows={2}
          className="w-full resize-none rounded-xl bg-abyss/70 p-3 text-[13.5px] text-white outline-none ring-1 ring-white/10 focus:ring-aqua/50"
        />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {EXAMPLES.map((e) => (
            <button key={e} onClick={() => setQuery(e)} className="max-w-[260px] truncate rounded-full bg-white/5 px-3 py-1 text-[11px] text-slate-300 ring-1 ring-white/10 hover:bg-white/10">
              {e}
            </button>
          ))}
          <button onClick={send} disabled={busy || !query.trim()} className="ml-auto flex items-center gap-1.5 rounded-full bg-gradient-to-r from-brand to-aqua px-4 py-1.5 text-[12.5px] font-semibold text-abyss disabled:opacity-50">
            {busy ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />} Send request
          </button>
        </div>
      </div>

      {res && (
        <div className="grid animate-fade-up gap-px md:grid-cols-[1fr_1fr]">
          <div className="space-y-4 p-5">
            <div className="flex items-center gap-2 text-[12px]">
              <span className={`rounded-md px-2 py-0.5 font-mono font-semibold ${status === 200 ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'}`}>{status}</span>
              <span className="text-slate-400">{ms} ms round-trip</span>
            </div>
            {res.ok ? (
              <>
                <div className="text-[12.5px] text-slate-300">
                  Intent <span className="font-mono text-aqua">{res.intent.kind}</span> · planned by <span className="text-white">{res.intent.provider}</span> · {res.plan.nodes.length} operators
                </div>
                <PipelineDag nodes={res.plan.nodes} states={{}} width={400} />
                <div className="space-y-1.5">
                  {res.checks.map((c) => (
                    <div key={c.id} className="flex items-start gap-2 text-[11.5px]">
                      {c.status === 'fixed' ? <Wrench size={13} className="mt-0.5 shrink-0 text-amber-300" /> : <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-aqua" />}
                      <span className="text-slate-300">
                        <span className="font-medium text-white">{c.label}</span> — {c.detail}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="text-[13px] text-rose-200">{res.message}</div>
            )}
          </div>
          <pre className="max-h-[520px] overflow-auto bg-abyss/80 p-5 font-mono text-[11px] leading-relaxed text-aqua-200">{JSON.stringify(res, null, 2)}</pre>
        </div>
      )}
    </div>
  )
}
