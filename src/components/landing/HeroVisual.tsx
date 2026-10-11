'use client'

import { useEffect, useState } from 'react'
import { CheckCircle2, Sparkles } from 'lucide-react'

const SCRIPTS = [
  {
    q: 'Which berths and coastal assets are exposed to a 1-in-100-year storm surge under +0.5 m sea level rise?',
    plan: ['load(dem, assets)', 'harmonize_datum(CD→MSL)', 'surge_model(rp=100)', 'add(slr=0.5)', 'inundate', 'intersect', 'rank'],
    result: 'Coastal assets ranked by flood probability · lineage across 6 sources',
  },
  {
    q: 'Rank candidate offshore wind sites by wind resource, water depth, shipping density and ecological constraint.',
    plan: ['load(bathy, era5, ais)', 'h3_grid(res=7)', 'exclude(mpa, fairway)', 'score(weights)', 'cluster', 'rank'],
    result: 'Top sites ranked with Monte-Carlo rank stability',
  },
  {
    q: '给我看上个月在海洋保护区内停留超过两小时的所有船只。',
    plan: ['load(ais_30d, mpa)', 'reproject(→CGCS2000)', 'segment(stop/move)', 'within(mpa)', 'dwell(>2h)', 'rank'],
    result: '保护区内徘徊船只按风险排序 · 附完整数据溯源',
  },
]

const STAGES = ['Semantic parse', 'Plan synthesis', 'Static validation', 'Execution', 'Uncertainty & lineage']

export function HeroVisual() {
  const [idx, setIdx] = useState(0)
  const [chars, setChars] = useState(0)
  const [stage, setStage] = useState(-1)
  const script = SCRIPTS[idx]

  useEffect(() => {
    let cancelled = false
    const timers: ReturnType<typeof setTimeout>[] = []
    const at = (ms: number, fn: () => void) => timers.push(setTimeout(() => !cancelled && fn(), ms))
    const typeMs = 22
    for (let i = 1; i <= script.q.length; i++) at(i * typeMs, () => setChars(i))
    const typed = script.q.length * typeMs + 300
    STAGES.forEach((_, i) => at(typed + i * 650, () => setStage(i)))
    at(typed + STAGES.length * 650, () => setStage(STAGES.length))
    at(typed + STAGES.length * 650 + 3600, () => {
      setChars(0)
      setStage(-1)
      setIdx((x) => (x + 1) % SCRIPTS.length)
    })
    return () => {
      cancelled = true
      timers.forEach(clearTimeout)
    }
  }, [idx, script.q.length])

  return (
    <div className="relative">
      <div className="absolute -inset-10 rounded-[40px] bg-gradient-to-br from-aqua/20 via-brand/10 to-transparent blur-3xl" />
      <div className="glass-strong relative overflow-hidden rounded-3xl p-5 shadow-2xl shadow-black/50">
        <div className="mb-3 flex items-center gap-2 text-[11px] text-slate-400">
          <span className="flex gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-400/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-300/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/70" />
          </span>
          <span className="ml-2 font-mono">intelligis · marine analyst</span>
        </div>

        <div className="min-h-[76px] rounded-2xl bg-white/[0.04] p-3.5 ring-1 ring-white/10">
          <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-aqua">
            <Sparkles size={11} /> Question
          </div>
          <p className="text-[14px] leading-snug text-white">
            {script.q.slice(0, chars)}
            {chars < script.q.length && <span className="ml-0.5 inline-block h-4 w-[2px] animate-blink bg-aqua align-middle" />}
          </p>
        </div>

        <div className="mt-4 space-y-2">
          {STAGES.map((s, i) => {
            const state = stage > i ? 'done' : stage === i ? 'run' : 'idle'
            return (
              <div key={s} className={`flex items-center gap-3 rounded-xl px-3 py-2 transition-all duration-500 ${state === 'idle' ? 'opacity-35' : 'bg-white/[0.035] ring-1 ring-white/10'}`}>
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${state === 'done' ? 'bg-aqua text-abyss' : state === 'run' ? 'bg-aqua/20 text-aqua ring-2 ring-aqua/60' : 'bg-white/10 text-slate-400'}`}>
                  {state === 'done' ? <CheckCircle2 size={14} /> : i + 1}
                </span>
                <span className="w-[150px] shrink-0 text-[12.5px] font-medium text-slate-100">{s}</span>
                <div className="relative h-1 flex-1 overflow-hidden rounded-full bg-white/10">
                  <div className={`absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-brand to-aqua transition-all duration-500 ${state === 'done' ? 'w-full' : state === 'run' ? 'w-2/3' : 'w-0'}`} />
                </div>
              </div>
            )
          })}
        </div>

        <div className="mt-4 flex min-h-[30px] flex-wrap gap-1.5">
          {stage >= 1 &&
            script.plan.map((p, i) => (
              <span key={p} style={{ animationDelay: `${i * 70}ms` }} className="animate-fade-up rounded-md bg-navy-600/70 px-2 py-1 font-mono text-[10.5px] text-aqua-200 ring-1 ring-aqua/20">
                {p}
              </span>
            ))}
        </div>

        <div className={`mt-3 flex items-center gap-2 rounded-xl bg-gradient-to-r from-brand/30 to-aqua/10 px-3 py-2.5 ring-1 ring-aqua/30 transition-all duration-500 ${stage >= STAGES.length ? 'opacity-100' : 'translate-y-1 opacity-0'}`}>
          <CheckCircle2 size={15} className="text-aqua" />
          <span className="text-[12.5px] text-white">{script.result}</span>
        </div>
      </div>
    </div>
  )
}
