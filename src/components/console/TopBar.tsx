'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Anchor, Clapperboard, Code2, Languages, Radio, Ship } from 'lucide-react'
import { liveAisActive, useConsole } from '@/store/console'
import { vesselStateAt } from '@/lib/sim/ais'
import { displayFleet } from '@/lib/sim/regional'
import { SENSORS } from '@/lib/geo/region'
import { REGION, REGIONAL_PORTS, REGIONAL_SENSORS } from '@/lib/geo/regional'
import { CONNECTORS } from '@/lib/fabric/connectors'
import { t } from '@/lib/i18n'
import { Logo } from '@/components/Logo'
import { ThemeToggle } from '@/components/ThemeToggle'
import { startGuidedDemo } from '@/lib/console/guided-demo'

export function TopBar() {
  const lang = useConsole((s) => s.lang)
  const setLang = useConsole((s) => s.setLang)
  const coarseT = useConsole((s) => Math.floor(s.t / 120) * 120)
  const demo = useConsole((s) => s.demo.active)
  const [rate, setRate] = useState(1384)
  const simVisible = useMemo(
    () =>
      displayFleet().filter((v) => {
        const s = vesselStateAt(v, coarseT)
        return s && !s.dark
      }).length,
    [coarseT],
  )
  const live = useConsole(liveAisActive)
  const ais = useConsole((s) => s.ais)
  const visible = live ? ais.visible : simVisible

  useEffect(() => {
    const id = setInterval(() => setRate(Math.round(1250 + Math.random() * 380)), 900)
    return () => clearInterval(id)
  }, [])

  return (
    <header className="relative z-20 flex h-14 items-center gap-4 border-b border-white/10 bg-deep/90 px-4 backdrop-blur">
      <Link href="/" className="flex items-center gap-2.5">
        <Logo size={30} />
        <div className="leading-tight">
          <div className="font-display text-[15px] font-bold tracking-tight text-white">
            IntelliGIS <span className="text-aqua">Marine</span>
          </div>
          <div className="text-[9.5px] uppercase tracking-[0.18em] text-slate-500">Spatial reasoning engine</div>
        </div>
      </Link>
      <div className="h-7 w-px bg-white/10" />
      <div className="flex items-center gap-2 rounded-lg bg-white/[0.04] px-2.5 py-1 ring-1 ring-white/10">
        <span className="relative flex h-2 w-2">
          <span className="absolute inset-0 animate-ping rounded-full bg-rose-400 opacity-70" />
          <span className="relative h-2 w-2 rounded-full bg-rose-400" />
        </span>
        <span className="text-[10px] font-bold tracking-wider text-rose-300">{t('live', lang)}</span>
        <span className="text-[12px] font-medium text-white">{lang === 'zh' ? REGION.nameZh : REGION.name}</span>
        <span className="hidden text-[10.5px] text-slate-500 2xl:inline">{lang === 'zh' ? '福州 · 台湾海峡 · 菲律宾 · 越南 · 马来西亚 · 新加坡' : 'Fuzhou · Taiwan Strait · Philippines · Vietnam · Malaysia · Singapore'}</span>
      </div>
      <div className="hidden items-center gap-4 text-[11px] text-slate-400 xl:flex">
        <span className="flex items-center gap-1.5">
          <Ship size={13} className="text-sky-300" />
          <b className="font-mono text-white">{visible.toLocaleString()}</b> {t('vessels', lang)}
          <span className={`rounded px-1 text-[8.5px] font-bold tracking-wider ${live ? 'bg-teal-400/15 text-teal-300' : 'bg-amber-400/15 text-amber-300'}`}>{live ? 'LIVE AIS' : 'SIM'}</span>
        </span>
        <span className="flex items-center gap-1.5">
          <Radio size={13} className="text-aqua" />
          <b className="font-mono text-white">{SENSORS.length + REGIONAL_SENSORS.length}</b> {t('sensors', lang)}
        </span>
        <span className="flex items-center gap-1.5">
          <Anchor size={12} className="text-sky-200" />
          <b className="font-mono text-white">{REGIONAL_PORTS.length}</b> {lang === 'zh' ? '港口' : 'ports'}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="font-mono text-white">{CONNECTORS.length}</span> {t('connectors', lang)}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-1.5 w-1.5 animate-blink rounded-full bg-aqua" />
          <b className="w-10 font-mono text-white">{(live ? Math.round(ais.rate) : rate).toLocaleString()}</b> {t('ingest', lang)}
        </span>
      </div>
      <div className="ml-auto flex items-center gap-2">
        <ThemeToggle compact />
        <button onClick={() => setLang(lang === 'en' ? 'zh' : 'en')} className="flex items-center gap-1.5 rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-[11.5px] text-slate-200 ring-1 ring-white/10 transition hover:bg-white/10">
          <Languages size={13} /> {lang === 'en' ? '中文' : 'EN'}
        </button>
        <Link href="/developers" className="flex items-center gap-1.5 rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-[11.5px] text-slate-200 ring-1 ring-white/10 transition hover:bg-white/10">
          <Code2 size={13} /> {t('developers', lang)}
        </Link>
        <button onClick={() => startGuidedDemo()} disabled={demo} className="keep-dark relative flex items-center gap-1.5 overflow-hidden rounded-lg bg-gradient-to-r from-brand to-aqua px-3 py-1.5 text-[11.5px] font-semibold text-white shadow-lg shadow-teal-500/25 transition hover:brightness-110 disabled:opacity-50">
          <span className="absolute inset-0 animate-shimmer shimmer-bar opacity-40" />
          <Clapperboard size={13} className="relative" /> <span className="relative">{t('guidedDemo', lang)}</span>
        </button>
      </div>
    </header>
  )
}
