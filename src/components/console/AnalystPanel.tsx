'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Bot, Sparkles, Waves } from 'lucide-react'
import { useConsole } from '@/store/console'
import { SUGGESTIONS } from '@/lib/engine'
import { SUGGESTIONS_ZH, t } from '@/lib/i18n'
import { runQuery } from '@/lib/console/run-query'
import { AnalysisCard } from './AnalysisCard'

const CHIP_LABELS = ['Storm-surge exposure', 'Offshore wind siting', 'MPA loitering', 'Yantian berths', 'Dark vessels']
const CHIP_LABELS_ZH = ['风暴潮暴露', '海上风电选址', '保护区徘徊', '盐田泊位', '暗船检测']

export function AnalystPanel() {
  const runs = useConsole((s) => s.runs)
  const lang = useConsole((s) => s.lang)
  const draft = useConsole((s) => s.draft)
  const setDraft = useConsole((s) => s.setDraft)
  const busy = runs.some((r) => r.status === 'running')
  const scroller = useRef<HTMLDivElement>(null)
  const [planner, setPlanner] = useState<string>('…')

  useEffect(() => {
    fetch('/api/v1/plan')
      .then((r) => r.json())
      .then((j: { planner?: string }) => setPlanner(j.planner ?? 'Deterministic parser'))
      .catch(() => setPlanner('Deterministic parser (offline)'))
  }, [])

  useEffect(() => {
    const el = scroller.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }, [runs])

  const suggestions = lang === 'zh' ? SUGGESTIONS_ZH : SUGGESTIONS
  const submit = () => {
    const q = draft.trim()
    if (!q || busy) return
    void runQuery(q)
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand to-aqua shadow-lg shadow-teal-500/30">
            <Bot size={16} className="text-white" />
            <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-navy" />
          </div>
          <div>
            <div className="font-display text-[14px] font-semibold text-white">{t('analyst', lang)}</div>
            <div className="text-[10px] text-slate-400">
              Planner: <span className="text-aqua">{planner}</span> · Executor: deterministic
            </div>
          </div>
        </div>
      </div>

      <div ref={scroller} className="flex-1 space-y-4 overflow-y-auto px-3 py-3">
        <div className="animate-fade-up rounded-2xl rounded-tl-sm border border-white/10 bg-navy/60 p-3 text-[12px] leading-relaxed text-slate-300">
          <div className="mb-1 flex items-center gap-1.5 font-semibold text-white">
            <Waves size={13} className="text-aqua" /> {lang === 'zh' ? '欢迎使用深圳海洋数字孪生' : 'Welcome to the Shenzhen Marine Twin'}
          </div>
          {lang === 'zh'
            ? '用自然语言提问。语言模型只负责规划；每个几何计算都由确定性空间推理引擎执行，并附带完整的流程、数据溯源和置信区间。'
            : 'Ask a marine question in plain language. The language model only plans — every geometric computation is executed by the deterministic spatial reasoning engine and ships with its pipeline, lineage and confidence bounds.'}
        </div>
        {runs.map((r) => (
          <AnalysisCard key={r.id} run={r} />
        ))}
        {!runs.length && (
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 px-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              <Sparkles size={11} /> {t('tryAsking', lang)}
            </div>
            {suggestions.map((s, i) => (
              <button
                key={s}
                onClick={() => runQuery(s)}
                className="group block w-full animate-fade-up rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-left text-[12px] leading-snug text-slate-200 transition hover:border-aqua/40 hover:bg-aqua/5"
                style={{ animationDelay: `${120 + i * 70}ms` }}
              >
                <span className="mb-0.5 block text-[9.5px] font-semibold uppercase tracking-wider text-aqua/80">{(lang === 'zh' ? CHIP_LABELS_ZH : CHIP_LABELS)[i]}</span>
                {s}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="border-t border-white/10 p-3">
        {runs.length > 0 && (
          <div className="mb-2 flex gap-1 overflow-x-auto pb-1">
            {suggestions.map((s, i) => (
              <button key={s} disabled={busy} onClick={() => runQuery(s)} className="shrink-0 rounded-full bg-white/5 px-2.5 py-1 text-[10.5px] text-slate-300 ring-1 ring-white/10 transition hover:bg-aqua/10 hover:text-aqua disabled:opacity-40">
                {(lang === 'zh' ? CHIP_LABELS_ZH : CHIP_LABELS)[i]}
              </button>
            ))}
          </div>
        )}
        <div className="relative rounded-xl bg-abyss/80 ring-1 ring-white/10 transition focus-within:ring-aqua/50">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                submit()
              }
            }}
            rows={2}
            placeholder={t('askPlaceholder', lang)}
            className="w-full resize-none bg-transparent px-3 py-2.5 pr-11 text-[12.5px] text-white placeholder:text-slate-500 focus:outline-none"
          />
          <button onClick={submit} disabled={busy || !draft.trim()} className="absolute bottom-2 right-2 flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-brand to-aqua text-white shadow-md transition hover:scale-105 disabled:opacity-30">
            <ArrowUp size={14} />
          </button>
        </div>
        <div className="mt-1.5 text-center text-[9.5px] text-slate-500">EN · 中文 · Enter to run · geometry is never generated by the LLM</div>
      </div>
    </div>
  )
}
