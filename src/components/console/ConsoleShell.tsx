'use client'

import dynamic from 'next/dynamic'
import { useEffect } from 'react'
import { ShieldCheck } from 'lucide-react'
import { TopBar } from './TopBar'
import { LeftRail } from './LeftRail'
import { AnalystPanel } from './AnalystPanel'
import { Timeline } from './Timeline'
import { AlertTicker, AlertToasts, DemoCaption, SelectionCard, TyphoonCard } from './Overlays'
import { runQuery } from '@/lib/console/run-query'
import { startGuidedDemo } from '@/lib/console/guided-demo'
import { liveAisActive, useConsole } from '@/store/console'
import { startLiveAis, stopLiveAis } from '@/lib/live/ais-client'
import { useTheme } from '@/lib/theme'

const MapView = dynamic(() => import('@/components/map/MapView'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-abyss">
      <div className="flex flex-col items-center gap-3 text-slate-400">
        <span className="h-10 w-10 animate-spin rounded-full border-2 border-aqua/20 border-t-aqua" />
        <span className="text-[12px] tracking-wider">Initialising marine digital twin…</span>
      </div>
    </div>
  ),
})

let deepLinkHandled = false

export function ConsoleShell() {
  useEffect(() => {
    if (deepLinkHandled) return
    deepLinkHandled = true
    const params = new URLSearchParams(window.location.search)
    const q = params.get('q')
    const timer = setTimeout(() => {
      if (params.get('demo') === '1') void startGuidedDemo()
      else if (q) void runQuery(q)
    }, 1400)
    if (params.get('lang') === 'zh') useConsole.getState().setLang('zh')
    return () => clearTimeout(timer)
  }, [])

  const aisMode = useConsole((s) => s.aisMode)
  useEffect(() => {
    if (aisMode !== 'live') return
    startLiveAis()
    return stopLiveAis
  }, [aisMode])
  const theme = useTheme()
  useEffect(() => {
    const { basemap, setBasemap } = useConsole.getState()
    if (theme === 'light' && (basemap === 'esri-dark' || basemap === 'carto-dark')) setBasemap('esri-light')
    if (theme === 'dark' && basemap === 'esri-light') setBasemap('esri-dark')
  }, [theme])

  const liveOn = useConsole(liveAisActive)
  const liveFooter = liveOn ? 'live AIS © aisstream.io · sensors & typhoon simulated' : 'AIS, sensors & typhoon simulated for demo'

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-abyss text-slate-200">
      <TopBar />
      <div className="flex min-h-0 flex-1">
        <aside className="w-[284px] shrink-0 border-r border-white/5 bg-deep/80">
          <LeftRail />
        </aside>
        <main className="relative min-w-0 flex-1">
          <MapView />
          <TyphoonCard />
          <SelectionCard />
          <AlertToasts />
          <AlertTicker />
          <DemoCaption />
          <div className="absolute inset-x-3 bottom-3 z-10">
            <Timeline />
          </div>
          <div className="pointer-events-none absolute bottom-[86px] right-3 z-10 flex items-center gap-1.5 rounded-full bg-abyss/70 px-2.5 py-1 text-[9.5px] text-slate-400 ring-1 ring-white/10 backdrop-blur">
            <ShieldCheck size={11} className="text-aqua" />
            CGCS2000 · NHD85 · terrain © AWS Terrain Tiles / Mapzen · basemap © Esri, GEBCO, NOAA · {liveFooter}
          </div>
        </main>
        <aside className="w-[430px] shrink-0 border-l border-white/5 bg-deep/80">
          <AnalystPanel />
        </aside>
      </div>
    </div>
  )
}
