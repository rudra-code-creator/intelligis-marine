'use client'

import { useState } from 'react'
import { AlertTriangle, Braces, Check, ChevronDown, Cpu, Database, FileDown, GitBranch, ImageDown, Loader2, ScanSearch, ShieldCheck, Sparkles, Wrench } from 'lucide-react'
import type { Run } from '@/store/console'
import { useConsole } from '@/store/console'
import { t as tr } from '@/lib/i18n'
import type { DictKey } from '@/lib/i18n'
import { exportPdf, exportPipeline, exportPng } from '@/lib/console/export'
import { runQuery } from '@/lib/console/run-query'
import { Gauge } from '@/components/ui/charts'
import { PipelineDag } from './PipelineDag'
import { ResultBody } from './ResultBody'

const STAGE_META: { key: DictKey; icon: typeof Cpu }[] = [
  { key: 'parse', icon: ScanSearch },
  { key: 'plan', icon: GitBranch },
  { key: 'validate', icon: ShieldCheck },
  { key: 'execute', icon: Cpu },
  { key: 'lineage', icon: Database },
]

const KIND_LABEL = { surge: 'Coastal risk', siting: 'Spatial planning', loitering: 'MPA compliance', port: 'Port operations', dark: 'Maritime security' } as const

const toneClass = {
  teal: 'from-teal-400/20 text-teal-200',
  amber: 'from-amber-400/20 text-amber-200',
  red: 'from-rose-500/20 text-rose-200',
  sky: 'from-sky-400/20 text-sky-200',
  violet: 'from-violet-400/20 text-violet-200',
}

export function AnalysisCard({ run }: { run: Run }) {
  const lang = useConsole((s) => s.lang)
  const [audit, setAudit] = useState(false)
  const done = run.status === 'done'
  const showPipeline = !done || audit
  const p = run.planResp
  const fixes = p?.checks.filter((c) => c.status === 'fixed').length ?? 0

  return (
    <div className="space-y-2">
      <div className="ml-auto max-w-[88%] animate-fade-up rounded-2xl rounded-br-sm bg-gradient-to-br from-brand to-teal-700 px-3.5 py-2 text-[12.5px] leading-relaxed text-white shadow-lg shadow-teal-900/40">{run.query}</div>

      <div className="animate-fade-up rounded-2xl rounded-tl-sm border border-white/10 bg-navy/70 p-3">
        <div className="flex items-center gap-1">
          {STAGE_META.map((s, i) => {
            const Icon = s.icon
            const state = run.status === 'error' && i >= run.stage ? 'error' : i < run.stage ? 'done' : i === run.stage && run.status === 'running' ? 'active' : 'idle'
            return (
              <div key={s.key} className="flex flex-1 flex-col items-center gap-1">
                <div
                  className={`relative flex h-7 w-7 items-center justify-center rounded-full ring-1 transition-all duration-500 ${
                    state === 'done' ? 'bg-brand/40 text-aqua ring-aqua/50' : state === 'active' ? 'bg-aqua/20 text-aqua ring-aqua' : state === 'error' ? 'bg-rose-500/10 text-rose-300 ring-rose-400/40' : 'bg-white/5 text-slate-500 ring-white/10'
                  }`}
                >
                  {state === 'active' && <span className="absolute inset-0 animate-pulse-ring rounded-full ring-2 ring-aqua/60" />}
                  {state === 'done' ? <Check size={13} /> : <Icon size={13} />}
                </div>
                <span className={`text-center text-[9px] leading-tight ${state === 'idle' ? 'text-slate-500' : 'text-slate-300'}`}>{tr(s.key, lang)}</span>
              </div>
            )
          })}
        </div>

        {run.status === 'error' && (
          <div className="mt-3 rounded-lg border border-amber-400/20 bg-amber-500/5 p-2.5 text-[12px] text-amber-100">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle size={13} /> {run.failure?.message ?? run.error}
            </div>
            {run.failure && (
              <div className="mt-2 space-y-1">
                {run.failure.suggestions.map((s) => (
                  <button key={s} onClick={() => runQuery(s)} className="block w-full rounded-md bg-white/5 px-2 py-1 text-left text-[11px] text-slate-200 hover:bg-white/10">
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {done && run.result && <ResultHeader run={run} />}

        {done && (
          <button onClick={() => setAudit((a) => !a)} className="mt-3 flex w-full items-center justify-between rounded-lg bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-slate-300 ring-1 ring-white/10 transition hover:bg-white/[0.06]">
            <span className="flex items-center gap-1.5">
              <Braces size={12} className="text-aqua" /> Audit trail · {p?.plan.nodes.length} operators · {fixes} auto-fixes · {run.result?.elapsedMs.toFixed(0)} ms
            </span>
            <ChevronDown size={13} className={`transition ${audit ? 'rotate-180' : ''}`} />
          </button>
        )}

        {showPipeline && p && (
          <div className="mt-3 space-y-3">
            <div className="animate-fade-up">
              <Label icon={ScanSearch}>
                {tr('parse', lang)} · <span className="text-slate-400">{p.intent.provider}</span>
              </Label>
              <div className="flex flex-wrap items-center gap-1">
                <span className="rounded-md bg-aqua/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-aqua">{KIND_LABEL[p.intent.kind]}</span>
                {p.intent.entities.map((e) => (
                  <span key={e.text} className="rounded-md bg-white/5 px-1.5 py-0.5 text-[10px] text-slate-300 ring-1 ring-white/10">
                    <span className="text-slate-500">{e.type}:</span> {e.text}
                  </span>
                ))}
              </div>
              <div className="mt-1.5 rounded-md bg-abyss/70 p-2 font-mono text-[10.5px] leading-relaxed text-teal-200/90">
                {p.intent.predicates.map((pr, i) => (
                  <div key={pr} className="animate-fade-up" style={{ animationDelay: `${i * 90}ms` }}>
                    {i > 0 && <span className="text-slate-500">∧ </span>}
                    {pr}
                  </div>
                ))}
                <div className="text-slate-500">⏱ {p.intent.temporal}</div>
              </div>
            </div>

            {run.stage >= 1 && (
              <div className="animate-fade-up">
                <Label icon={GitBranch}>
                  {tr('plan', lang)} · <span className="text-slate-400">typed DAG · {p.plan.nodes.length} operators</span>
                </Label>
                <div className="overflow-x-auto rounded-md bg-abyss/50 p-1.5 grid-bg">
                  <PipelineDag nodes={p.plan.nodes} states={run.nodes} />
                </div>
                <div className="mt-1 flex gap-3 text-[9.5px] text-slate-500">
                  <span className="flex items-center gap-1"><span className="h-2 w-3 rounded-sm border border-aqua" /> planned</span>
                  <span className="flex items-center gap-1"><span className="h-2 w-3 rounded-sm border border-dashed border-amber-400" /> inserted by validator</span>
                </div>
              </div>
            )}

            {run.stage >= 2 && (
              <div className="animate-fade-up">
                <Label icon={ShieldCheck}>{tr('validate', lang)}</Label>
                <div className="space-y-1">
                  {p.checks.map((c, i) => (
                    <div key={c.id} className="flex animate-fade-up gap-2 rounded-md bg-white/[0.03] px-2 py-1" style={{ animationDelay: `${i * 70}ms` }}>
                      <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${c.status === 'pass' ? 'bg-teal-500/20 text-teal-300' : c.status === 'fixed' ? 'bg-amber-500/20 text-amber-300' : 'bg-rose-500/15 text-rose-300'}`}>
                        {c.status === 'pass' ? <Check size={10} /> : c.status === 'fixed' ? <Wrench size={9} /> : <AlertTriangle size={9} />}
                      </span>
                      <div className="text-[11px] leading-snug">
                        <span className="font-semibold text-slate-200">{c.label}</span> <span className="text-slate-400">{c.detail}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {run.stage >= 3 && (
              <div className="animate-fade-up">
                <Label icon={Cpu}>{tr('execute', lang)} · <span className="text-slate-400">deterministic engine, in-browser</span></Label>
                <div className="space-y-0.5">
                  {p.plan.nodes.map((n) => {
                    const st = run.nodes[n.id]
                    return (
                      <div key={n.id} className={`rounded-md px-2 py-1 transition ${st?.status === 'running' ? 'bg-aqua/10 ring-1 ring-aqua/30' : ''}`}>
                        <div className="flex items-center gap-2 text-[11px]">
                          {st?.status === 'done' ? <Check size={11} className="text-aqua" /> : st?.status === 'running' ? <Loader2 size={11} className="animate-spin text-aqua" /> : <span className="h-[11px] w-[11px] rounded-full border border-slate-600" />}
                          <span className={`font-mono ${n.inserted ? 'text-amber-300' : 'text-teal-200'}`}>{n.op}</span>
                          <span className="truncate text-slate-400">{n.label}</span>
                          <span className="ml-auto font-mono text-[10px] text-slate-500">{st?.ms !== undefined ? `${st.ms.toFixed(1)} ms` : st?.progress ?? ''}</span>
                        </div>
                        {st?.summary && <div className="ml-[19px] text-[10px] text-slate-500">{st.summary}</div>}
                      </div>
                    )
                  })}
                </div>
                {run.status === 'running' && <div className="mt-1 h-0.5 animate-shimmer rounded shimmer-bar" />}
              </div>
            )}
          </div>
        )}

        {done && run.result && <ResultFooter run={run} />}
      </div>
    </div>
  )
}

function Label({ icon: Icon, children }: { icon: typeof Cpu; children: React.ReactNode }) {
  return (
    <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-aqua/80">
      <Icon size={11} /> <span className="normal-case tracking-normal">{children}</span>
    </div>
  )
}

function ResultHeader({ run }: { run: Run }) {
  const r = run.result!
  return (
    <div className="mt-3 animate-fade-up">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-aqua">
            <Sparkles size={11} /> Verified result · {r.elapsedMs.toFixed(0)} ms
          </div>
          <h3 className="mt-0.5 font-display text-[15px] font-semibold leading-tight text-white">{r.title}</h3>
        </div>
        <div className="shrink-0 text-center">
          <Gauge value={r.confidence.value} size={56} />
        </div>
      </div>
      <div className="mt-2.5 grid grid-cols-2 gap-1.5">
        {r.metrics.map((m, i) => (
          <div key={m.label} className={`animate-fade-up rounded-lg bg-gradient-to-br ${toneClass[m.tone ?? 'teal']} to-transparent p-2 ring-1 ring-white/10`} style={{ animationDelay: `${i * 70}ms` }}>
            <div className="text-[9.5px] uppercase tracking-wider text-slate-400">{m.label}</div>
            <div className="font-display text-[19px] font-bold leading-tight">{m.value}</div>
            {m.sub && <div className="text-[9.5px] text-slate-500">{m.sub}</div>}
          </div>
        ))}
      </div>
      <p className="mt-2.5 text-[12px] leading-relaxed text-slate-300">{r.narrative}</p>
      <ResultBody runId={run.id} result={r} />
    </div>
  )
}

function ResultFooter({ run }: { run: Run }) {
  const r = run.result!
  return (
    <div className="mt-3 space-y-3">
      <div>
        <Label icon={Database}>Lineage & confidence</Label>
        <p className="mb-1.5 text-[10.5px] text-slate-400">{r.confidence.method}</p>
        <div className="space-y-1">
          {r.lineage.map((l) => (
            <div key={l.connector} className="flex items-center gap-2 rounded-md bg-white/[0.03] px-2 py-1 text-[10.5px]">
              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${l.mode === 'live' ? 'bg-teal-300' : l.mode === 'simulated' ? 'bg-amber-300' : 'bg-slate-500'}`} />
              <span className="truncate text-slate-200">{l.name}</span>
              <span className="ml-auto shrink-0 font-mono text-[9.5px] text-slate-500">
                {l.crs} · {l.vdatum} · {l.records}
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        <button onClick={() => exportPdf(r)} className="flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-brand to-teal-600 px-2 py-1.5 text-[11px] font-semibold text-white shadow-lg shadow-teal-900/40 transition hover:brightness-110">
          <FileDown size={12} /> PDF report
        </button>
        <button onClick={() => exportPng(r)} className="flex items-center justify-center gap-1.5 rounded-lg bg-white/5 px-2 py-1.5 text-[11px] text-slate-200 ring-1 ring-white/10 transition hover:bg-white/10">
          <ImageDown size={12} /> Map PNG
        </button>
        <button onClick={() => exportPipeline(r)} className="flex items-center justify-center gap-1.5 rounded-lg bg-white/5 px-2 py-1.5 text-[11px] text-slate-200 ring-1 ring-white/10 transition hover:bg-white/10">
          <Braces size={12} /> Pipeline
        </button>
      </div>
    </div>
  )
}
