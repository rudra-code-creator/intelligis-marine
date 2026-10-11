'use client'

import { useMemo } from 'react'
import { Activity, Anchor, Box, Building2, Crosshair, Hexagon, Layers3, MapPin, Mountain, Radar, Radio, Route, Shield, Ship, Sparkle, Tornado, Waypoints, Wind } from 'lucide-react'
import { liveAisActive, useConsole } from '@/store/console'
import type { AisFeed, AisMode, LayerId } from '@/store/console'
import { liveFixes } from '@/lib/live/ais-client'
import { CONNECTORS } from '@/lib/fabric/connectors'
import type { ConnectorGroup } from '@/lib/fabric/connectors'
import { formatClock } from '@/lib/sim/ais'
import { displayFleet } from '@/lib/sim/regional'
import { PLACES } from '@/lib/geo/regional'
import type { VesselType } from '@/lib/sim/ais'
import { AGENTS, scheduledAlerts } from '@/lib/sim/agents'
import { runQuery } from '@/lib/console/run-query'
import { t } from '@/lib/i18n'
import { BASEMAPS, BASEMAP_IDS, VESSEL_COLORS, VESSEL_LABEL } from '@/components/map/style'

const thumbnail = (template: string) => template.replace('{z}', '9').replace('{x}', '418').replace('{y}', '223')

const LAYERS: { id: LayerId; label: string; labelZh: string; icon: typeof Ship; color: string }[] = [
  { id: 'vessels', label: 'Vessels (AIS)', labelZh: '船舶（AIS）', icon: Ship, color: '#38bdf8' },
  { id: 'trails', label: 'Vessel trails', labelZh: '航迹', icon: Route, color: '#7dd3fc' },
  { id: 'density', label: 'Traffic density (H3)', labelZh: '交通密度（H3）', icon: Hexagon, color: '#facc15' },
  { id: 'bathymetry', label: 'Bathymetry & relief', labelZh: '水深与地形', icon: Mountain, color: '#0ea5e9' },
  { id: 'mpa', label: 'MPAs, leases & anchorages', labelZh: '保护区、用海与锚地', icon: Shield, color: '#4ade80' },
  { id: 'lanes', label: 'Fairways', labelZh: '航道', icon: Waypoints, color: '#7dd3fc' },
  { id: 'berths', label: 'Berths', labelZh: '泊位', icon: Anchor, color: '#38bdf8' },
  { id: 'ports', label: 'Regional ports (58)', labelZh: '区域港口（58）', icon: Building2, color: '#bae6fd' },
  { id: 'energy', label: 'Offshore wind & oil/gas', labelZh: '海上风电与油气', icon: Wind, color: '#a3e635' },
  { id: 'typhoon', label: 'Typhoon track & cone', labelZh: '台风路径与预报锥', icon: Tornado, color: '#f97316' },
  { id: 'sensors', label: 'Buoys & tide gauges', labelZh: '浮标与验潮站', icon: Radio, color: '#2dd4bf' },
  { id: 'analysis', label: 'Analysis overlay', labelZh: '分析结果', icon: Sparkle, color: '#fb7185' },
]

const GROUP_LABEL: Record<ConnectorGroup, string> = {
  satellite: 'Satellite',
  vessel: 'Vessel tracking',
  'in-situ': 'In-situ sensors',
  seabed: 'Seabed & charts',
  reanalysis: 'Ocean & atmosphere models',
  registry: 'Registries & basemap',
}

function Toggle({ on }: { on: boolean }) {
  return (
    <span className={`relative inline-flex h-4 w-7 shrink-0 rounded-full transition ${on ? 'bg-aqua/80' : 'bg-white/10'}`}>
      <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-[#fff] shadow transition-all ${on ? 'left-3.5' : 'left-0.5'}`} />
    </span>
  )
}

export function LeftRail() {
  const tab = useConsole((s) => s.leftTab)
  const setTab = useConsole((s) => s.setLeftTab)
  const lang = useConsole((s) => s.lang)
  const tabs = [
    { id: 'layers' as const, label: t('layers', lang), icon: Layers3 },
    { id: 'fabric' as const, label: t('fabric', lang), icon: Box },
    { id: 'agents' as const, label: t('agents', lang), icon: Radar },
  ]
  return (
    <div className="flex h-full flex-col">
      <div className="flex gap-1 border-b border-white/10 p-2">
        {tabs.map((x) => (
          <button key={x.id} onClick={() => setTab(x.id)} className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium transition ${tab === x.id ? 'bg-aqua/15 text-aqua ring-1 ring-aqua/30' : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'}`}>
            <x.icon size={12} /> {x.label}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto p-3">
        {tab === 'layers' && <LayersTab />}
        {tab === 'fabric' && <FabricTab />}
        {tab === 'agents' && <AgentsTab />}
      </div>
    </div>
  )
}

function LayersTab() {
  const layers = useConsole((s) => s.layers)
  const toggle = useConsole((s) => s.toggleLayer)
  const view3d = useConsole((s) => s.view3d)
  const setView3d = useConsole((s) => s.setView3d)
  const basemap = useConsole((s) => s.basemap)
  const setBasemap = useConsole((s) => s.setBasemap)
  const lang = useConsole((s) => s.lang)
  const live = useConsole(liveAisActive)
  const liveStamp = useConsole((s) => s.ais.updatedAt)
  const counts = useMemo(() => {
    const c = new Map<VesselType, number>()
    if (live && liveStamp) liveFixes().forEach((f) => c.set(f.v.type, (c.get(f.v.type) ?? 0) + 1))
    else displayFleet().forEach((v) => c.set(v.type, (c.get(v.type) ?? 0) + 1))
    return [...c.entries()].sort((a, b) => b[1] - a[1])
  }, [live, liveStamp])
  const flyTo = useConsole((s) => s.flyTo)
  return (
    <div className="space-y-4">
      <div>
        <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{lang === 'zh' ? '快速定位' : 'Jump to'}</div>
        <div className="flex flex-wrap gap-1">
          {PLACES.map((p) => (
            <button
              key={p.id}
              onClick={() => flyTo({ center: p.center, zoom: p.zoom, bbox: p.bbox, duration: 2200 })}
              className="flex items-center gap-1 rounded-full bg-white/[0.04] px-2 py-0.5 text-[10.5px] text-slate-300 ring-1 ring-white/10 transition hover:-translate-y-px hover:bg-aqua/10 hover:text-aqua hover:ring-aqua/40"
            >
              <MapPin size={9} /> {lang === 'zh' ? p.nameZh : p.name}
            </button>
          ))}
        </div>
      </div>
      <VesselSource />
      <button onClick={() => setView3d(!view3d)} className={`group relative w-full overflow-hidden rounded-xl p-3 text-left ring-1 transition ${view3d ? 'bg-gradient-to-br from-brand/50 to-sky-900/40 ring-aqua/50' : 'bg-white/[0.03] ring-white/10 hover:ring-aqua/30'}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Box size={15} className="text-aqua" />
            <div>
              <div className="text-[12px] font-semibold text-white">{t('twin3d', lang)}</div>
              <div className="text-[10px] text-slate-400">Terrain + seabed ×3 · extruded analytics</div>
            </div>
          </div>
          <Toggle on={view3d} />
        </div>
      </button>
      <div>
        <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{lang === 'zh' ? '底图' : 'Basemap'}</div>
        <div className="grid grid-cols-5 gap-1">
          {BASEMAP_IDS.map((id) => {
            const b = BASEMAPS[id]
            const active = basemap === id
            return (
              <button key={id} onClick={() => setBasemap(id)} title={b.label} className="group text-center">
                <span className={`block overflow-hidden rounded-lg ring-2 transition ${active ? 'ring-aqua shadow-lg shadow-teal-500/30' : 'ring-white/10 group-hover:ring-aqua/40'}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={thumbnail(b.base)} alt="" className="aspect-square w-full object-cover transition group-hover:scale-110" />
                </span>
                <span className={`mt-1 block truncate text-[9px] ${active ? 'text-aqua' : 'text-slate-500'}`}>{(lang === 'zh' ? b.labelZh : b.label).replace('Esri ', '')}</span>
              </button>
            )
          })}
        </div>
      </div>
      <div className="space-y-0.5">
        {LAYERS.map((l) => (
          <button key={l.id} onClick={() => toggle(l.id)} className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition hover:bg-white/5">
            <span className="flex h-6 w-6 items-center justify-center rounded-md" style={{ background: `${l.color}1f`, color: l.color }}>
              <l.icon size={13} />
            </span>
            <span className={`flex-1 text-[12px] ${layers[l.id] ? 'text-slate-100' : 'text-slate-500'}`}>{lang === 'zh' ? l.labelZh : l.label}</span>
            <Toggle on={layers[l.id]} />
          </button>
        ))}
      </div>
      <div>
        <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{live ? 'Live fleet by type' : 'Fleet by type'}</div>
        <div className="grid grid-cols-2 gap-1">
          {counts.map(([type, n]) => (
            <div key={type} className="flex items-center gap-1.5 rounded-md bg-white/[0.03] px-2 py-1 text-[10.5px] text-slate-300">
              <span className="h-2 w-2 rounded-full" style={{ background: `rgb(${VESSEL_COLORS[type].join(',')})` }} />
              {VESSEL_LABEL[type]}
              <span className="ml-auto font-mono text-slate-500">{n}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="rounded-lg bg-white/[0.03] p-2.5 text-[10.5px] leading-relaxed text-slate-400 ring-1 ring-white/5">
        <div className="mb-1 font-semibold text-slate-300">Bathymetry</div>
        <div className="h-2 rounded-full" style={{ background: 'linear-gradient(90deg,#138a9e,#0a5487,#063a72,#03183d,#041a3f,#031030,#01040d)' }} />
        <div className="mt-0.5 flex justify-between font-mono text-[9.5px]">
          <span>0 m</span>
          <span>15</span>
          <span>80</span>
          <span>200</span>
          <span>1000</span>
          <span>4000 m</span>
        </div>
      </div>
    </div>
  )
}

function aisStatusText(ais: AisFeed): string {
  switch (ais.status) {
    case 'starting':
      return 'Starting relay…'
    case 'no-key':
      return 'No AISSTREAM_API_KEY on the server'
    case 'connecting':
      return 'Connecting to aisstream.io…'
    case 'reconnecting':
      return 'Reconnecting to aisstream.io…'
    case 'live':
      return ais.total > 0 ? `${ais.visible.toLocaleString()} vessels · ${ais.rate.toFixed(1)} msg/s` : 'Connected · waiting for first fixes…'
    case 'error':
      return ais.error ? `Feed error: ${ais.error}` : 'Feed error'
    case 'idle':
      return 'Relay idle'
    case 'offline':
      return 'Relay unreachable'
    default: {
      const never: never = ais.status
      return never
    }
  }
}

function VesselSource() {
  const mode = useConsole((s) => s.aisMode)
  const setMode = useConsole((s) => s.setAisMode)
  const ais = useConsole((s) => s.ais)
  const live = useConsole(liveAisActive)
  const opts: { id: AisMode; label: string; icon: typeof Radio; experimental?: boolean }[] = [
    { id: 'sim', label: 'Simulated', icon: Sparkle },
    { id: 'live', label: 'Live AIS', icon: Radio, experimental: true },
  ]
  return (
    <div className="rounded-xl bg-white/[0.03] p-2.5 ring-1 ring-white/10">
      <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
        Vessel source
        {mode === 'live' && (
          <span className={`flex items-center gap-1 normal-case tracking-normal ${live ? 'text-teal-300' : 'text-amber-300'}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${live ? 'animate-blink bg-teal-300' : 'bg-amber-300'}`} />
            {live ? 'live' : 'fallback to sim'}
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-1">
        {opts.map((o) => (
          <button key={o.id} onClick={() => setMode(o.id)} className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-medium transition ${mode === o.id ? 'bg-aqua/15 text-aqua ring-1 ring-aqua/30' : 'text-slate-400 ring-1 ring-white/5 hover:bg-white/5 hover:text-slate-200'}`}>
            <o.icon size={11} /> {o.label}
            {o.experimental && <span className="rounded bg-violet-400/15 px-1 text-[7.5px] font-bold uppercase tracking-wider text-violet-200">Exp</span>}
          </button>
        ))}
      </div>
      {mode === 'live' && (
        <div className="mt-1.5 text-[10px] leading-snug text-slate-400">
          <div className="mb-1 text-violet-200">Experimental — free AISStream coverage is patchy and the feed can drop; the console falls back to the simulation.</div>
          {aisStatusText(ais)}
          {ais.status === 'no-key' && (
            <div className="mt-1 text-slate-500">
              Get a free key at <span className="text-aqua">aisstream.io</span>, add <code className="text-slate-300">AISSTREAM_API_KEY=…</code> to <code className="text-slate-300">.env.local</code> and restart the server.
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function FabricTab() {
  const lang = useConsole((s) => s.lang)
  const groups = useMemo(() => {
    const m = new Map<ConnectorGroup, typeof CONNECTORS>()
    CONNECTORS.forEach((c) => m.set(c.group, [...(m.get(c.group) ?? []), c]))
    return [...m.entries()]
  }, [])
  const active = CONNECTORS.filter((c) => c.mode !== 'catalogued').length
  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-gradient-to-br from-navy-600/60 to-transparent p-3 ring-1 ring-white/10">
        <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-aqua">Unified 4D reference frame</div>
        <div className="mt-2 grid grid-cols-4 gap-1 text-center">
          {[['LAT', 'φ'], ['LON', 'λ'], ['DEPTH', 'z'], ['TIME', 't']].map(([a, b]) => (
            <div key={a} className="rounded-md bg-abyss/60 py-1.5 ring-1 ring-white/5">
              <div className="font-display text-[15px] text-white">{b}</div>
              <div className="text-[8.5px] tracking-wider text-slate-500">{a}</div>
            </div>
          ))}
        </div>
        <div className="mt-2 text-[10.5px] leading-snug text-slate-400">CGCS2000 horizontal · NHD85 vertical · H3 spatial index · epoch-aware joins with staleness flags</div>
        <div className="mt-2 flex gap-3 text-[10.5px]">
          <span className="text-slate-300">
            <b className="font-display text-[15px] text-white">{CONNECTORS.length}</b> {t('connectors', lang)}
          </span>
          <span className="text-slate-300">
            <b className="font-display text-[15px] text-aqua">{active}</b> active in demo
          </span>
        </div>
      </div>
      {groups.map(([g, list]) => (
        <div key={g}>
          <div className="mb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{GROUP_LABEL[g]}</div>
          <div className="space-y-1">
            {list.map((c, i) => (
              <div key={c.id} className="rounded-lg bg-white/[0.03] px-2.5 py-1.5 ring-1 ring-white/5">
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2 w-2">
                    {c.mode !== 'catalogued' && <span className={`absolute inset-0 animate-ping rounded-full opacity-60 ${c.mode === 'live' ? 'bg-teal-300' : 'bg-amber-300'}`} style={{ animationDelay: `${i * 300}ms`, animationDuration: '2.4s' }} />}
                    <span className={`relative h-2 w-2 rounded-full ${c.mode === 'live' ? 'bg-teal-300' : c.mode === 'simulated' ? 'bg-amber-300' : 'bg-slate-600'}`} />
                  </span>
                  <span className="flex-1 truncate text-[11.5px] text-slate-200">{lang === 'zh' ? c.nameZh : c.name}</span>
                  <span className={`rounded px-1 text-[8.5px] font-bold tracking-wider ${c.mode === 'live' ? 'bg-teal-400/15 text-teal-300' : c.mode === 'simulated' ? 'bg-amber-400/15 text-amber-300' : 'bg-white/5 text-slate-500'}`}>
                    {c.mode === 'live' ? 'LIVE' : c.mode === 'simulated' ? 'SIM' : 'R1'}
                  </span>
                </div>
                <div className="ml-4 mt-0.5 font-mono text-[9.5px] text-slate-500">
                  {c.crs} · {c.vdatum} · {c.resolution} · {c.cadence}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
      <p className="text-[10px] leading-relaxed text-slate-500">LIVE = fetched in real time in this demo · SIM = seeded simulation with production schema · R1 = connector specified, licence pending</p>
    </div>
  )
}

function AgentsTab() {
  const minute = useConsole((s) => Math.floor(s.t / 60))
  const select = useConsole((s) => s.select)
  const flyTo = useConsole((s) => s.flyTo)
  const lang = useConsole((s) => s.lang)
  const alerts = useMemo(() => scheduledAlerts(), [])
  const fired = alerts.filter((a) => a.t <= minute * 60).reverse()
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        {AGENTS.map((a) => {
          const n = fired.filter((x) => x.agent === a.id).length
          return (
            <div key={a.id} className="rounded-xl bg-white/[0.03] p-2.5 ring-1 ring-white/10">
              <div className="flex items-center gap-2">
                <span className="relative flex h-6 w-6 items-center justify-center rounded-md bg-aqua/10 text-aqua">
                  <Activity size={13} />
                  <span className="absolute -right-0.5 -top-0.5 h-2 w-2 animate-blink rounded-full bg-emerald-400" />
                </span>
                <div className="flex-1">
                  <div className="text-[12px] font-semibold text-white">{lang === 'zh' ? a.nameZh : a.name}</div>
                  <div className="text-[10px] text-slate-500">armed · {a.cadence}</div>
                </div>
                <span className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${n ? 'bg-rose-500/20 text-rose-300' : 'bg-white/5 text-slate-500'}`}>{n}</span>
              </div>
              <div className="mt-1 text-[10.5px] leading-snug text-slate-400">{a.description}</div>
            </div>
          )
        })}
      </div>
      <div>
        <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
          Alert feed · {fired.length} {t('alerts', lang)} today
        </div>
        {!fired.length && <div className="text-[11px] text-slate-500">No alerts yet — agents are monitoring live feeds.</div>}
        <div className="space-y-1">
          {fired.map((a) => (
            <div key={a.id} className="animate-fade-up rounded-lg border-l-2 bg-white/[0.03] p-2" style={{ borderColor: a.severity === 'critical' ? '#fb7185' : a.severity === 'warning' ? '#fbbf24' : '#38bdf8' }}>
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] text-slate-500">{formatClock(a.t)}</span>
                <span className="text-[9.5px] uppercase tracking-wider text-slate-500">{AGENTS.find((x) => x.id === a.agent)?.name}</span>
              </div>
              <div className="text-[11.5px] font-medium text-slate-100">{a.title}</div>
              <div className="text-[10px] text-slate-400">{a.detail}</div>
              <div className="mt-1 flex gap-1">
                <button
                  onClick={() => {
                    flyTo({ center: a.position, zoom: 12, duration: 1400 })
                    if (a.mmsi) select({ kind: 'vessel', mmsi: a.mmsi })
                    else if (a.sensorId) select({ kind: 'sensor', id: a.sensorId })
                  }}
                  className="flex items-center gap-1 rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-white/10"
                >
                  <Crosshair size={10} /> Locate
                </button>
                <button onClick={() => runQuery(AGENTS.find((x) => x.id === a.agent)!.query)} className="flex items-center gap-1 rounded bg-aqua/10 px-1.5 py-0.5 text-[10px] text-aqua hover:bg-aqua/20">
                  <Sparkle size={10} /> {t('investigate', lang)}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
