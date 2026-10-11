import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { Logo } from '@/components/Logo'
import { ThemeToggle } from '@/components/ThemeToggle'
import { ApiPlayground } from '@/components/developers/ApiPlayground'
import { OPERATOR_LIBRARY } from '@/lib/engine/plan'
import { CAPABILITIES } from '@/lib/engine'

export const metadata: Metadata = {
  title: 'Developers — IntelliGIS Marine API',
}

const CURL = `curl -X POST https://<host>/api/v1/plan \\
  -H "content-type: application/json" \\
  -d '{"query": "Which vessels loitered inside the MPA for more than 2 hours last month?"}'`

const RESPONSE = `{
  "ok": true,
  "intent": { "kind": "loitering", "params": { "minHours": 2, "days": 30 }, "language": "en",
              "predicates": ["WITHIN(vessel, mpa)", "DWELL(> 2 h)", "SOG(< 2 kn)"] },
  "plan": { "nodes": [
    { "id": "n1", "op": "load", "label": "AIS archive (30 d)", "meta": { "crs": "WGS84" } },
    { "id": "n1r", "op": "reproject", "inserted": true, "args": { "to": "CGCS2000" } },
    { "id": "n3", "op": "segment", "inputs": ["n1r"] }, ...
  ] },
  "checks": [ { "label": "Horizontal CRS", "status": "fixed", "detail": "WGS84 → CGCS2000 inserted" }, ... ],
  "planningMs": 3
}`

const BENCH = [
  ['Planning accuracy (240-task marine benchmark)', '85% (R1) → 92% (R3)'],
  ['End-to-end latency, bay scale', 'sub-second p95 (R2)'],
  ['Datum / CRS errors reaching execution', '0 — blocked by static validation'],
  ['Results without lineage', '0 — every answer carries provenance'],
]

export default function Developers() {
  return (
    <div className="min-h-screen bg-abyss text-slate-200">
      <div className="pointer-events-none fixed inset-0 grid-bg opacity-40" />
      <header className="sticky top-0 z-30 border-b border-white/5 bg-abyss/75 backdrop-blur-xl">
        <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <Logo size={28} />
            <span className="font-display text-[16px] font-semibold text-white">
              IntelliGIS <span className="text-aqua">Marine</span> <span className="font-normal text-slate-500">/ developers</span>
            </span>
          </Link>
          <div className="flex items-center gap-3 text-[13px]">
            <ThemeToggle />
            <Link href="/" className="flex items-center gap-1 text-slate-400 hover:text-white">
              <ArrowLeft size={14} /> Home
            </Link>
            <Link href="/console" className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-brand to-aqua px-4 py-1.5 font-semibold text-abyss">
              Console <ArrowRight size={14} />
            </Link>
          </div>
        </nav>
      </header>

      <main className="relative mx-auto max-w-6xl px-6 py-16">
        <div className="max-w-3xl animate-fade-up">
          <div className="mb-3 text-[11.5px] font-semibold uppercase tracking-[0.2em] text-aqua">Embeddable API · R1 preview</div>
          <h1 className="font-display text-[44px] font-semibold leading-tight tracking-tight text-white">Marine intelligence, one POST away.</h1>
          <p className="mt-4 text-[16px] text-slate-400">
            Send a plain-language marine question; receive a typed, statically validated geoprocessing DAG with the datum and CRS fixes already inserted. Drop it into port, utility and agency systems.
          </p>
        </div>

        <section className="mt-12">
          <h2 className="mb-4 font-display text-[22px] font-semibold text-white">Try it live</h2>
          <ApiPlayground />
        </section>

        <section className="mt-16 grid gap-6 lg:grid-cols-2">
          <div>
            <h2 className="mb-4 font-display text-[22px] font-semibold text-white">Request</h2>
            <pre className="overflow-auto rounded-2xl bg-deep p-5 font-mono text-[12px] leading-relaxed text-aqua-200 ring-1 ring-white/10">{CURL}</pre>
            <h3 className="mb-3 mt-8 font-display text-[17px] font-semibold text-white">Supported intents (R1)</h3>
            <div className="space-y-2">
              {Object.entries(CAPABILITIES).map(([k, v]) => (
                <div key={k} className="flex items-center gap-3 rounded-xl bg-white/[0.03] px-4 py-2.5 ring-1 ring-white/5">
                  <span className="w-20 font-mono text-[12px] text-aqua">{k}</span>
                  <span className="text-[13px] text-slate-300">{v}</span>
                </div>
              ))}
            </div>
          </div>
          <div>
            <h2 className="mb-4 font-display text-[22px] font-semibold text-white">Response</h2>
            <pre className="overflow-auto rounded-2xl bg-deep p-5 font-mono text-[11.5px] leading-relaxed text-slate-300 ring-1 ring-white/10">{RESPONSE}</pre>
          </div>
        </section>

        <section className="mt-16">
          <h2 className="font-display text-[22px] font-semibold text-white">Operator library — 12 R1 primitives</h2>
          <p className="mt-1 text-[13.5px] text-slate-400">The LLM may only compose these. Each one is deterministic, typed and declares its CRS and vertical-datum requirements to the validator.</p>
          <div className="mt-6 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {Object.entries(OPERATOR_LIBRARY).map(([name, op]) => (
              <div key={name} className="rounded-2xl border border-white/8 bg-white/[0.025] p-4 transition hover:border-aqua/30">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[13.5px] font-semibold text-white">{name}()</span>
                  <span className="flex gap-1">
                    {op.requiresCrs && <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[9.5px] font-semibold text-sky-300">CRS</span>}
                    {op.requiresVertical && <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[9.5px] font-semibold text-amber-300">DATUM</span>}
                  </span>
                </div>
                <div className="mt-1.5 text-[12.5px] leading-relaxed text-slate-400">{op.summary}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-16">
          <h2 className="font-display text-[22px] font-semibold text-white">Engineering targets</h2>
          <p className="mt-1 text-[13.5px] text-slate-400">Roadmap targets from our R1–R3 plan — stated as targets, not measured results.</p>
          <div className="mt-6 overflow-hidden rounded-2xl ring-1 ring-white/10">
            {BENCH.map(([k, v], i) => (
              <div key={k} className={`flex items-center justify-between px-5 py-3.5 text-[13.5px] ${i % 2 ? 'bg-white/[0.02]' : 'bg-white/[0.04]'}`}>
                <span className="text-slate-300">{k}</span>
                <span className="font-mono text-aqua">{v}</span>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  )
}
