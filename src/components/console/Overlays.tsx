'use client'

import { useEffect, useMemo, useRef } from 'react'
import { AlertTriangle, Bell, Crosshair, Navigation, Radio, Ship, Tornado, X } from 'lucide-react'
import { liveAisActive, useConsole } from '@/store/console'
import { liveVessel, navStatusLabel, serverNowS } from '@/lib/live/ais-client'
import { haversineKm } from '@/lib/geo/region'
import { AGENTS, scheduledAlerts, type Alert } from '@/lib/sim/agents'
import { DAY, formatClock, vesselStateAt } from '@/lib/sim/ais'
import { displayFleet } from '@/lib/sim/regional'
import { readSensor, sensorById } from '@/lib/sim/sensors'
import { TYPHOON, typhoonAt, typhoonWind } from '@/lib/sim/typhoon'
import { Sparkline } from '@/components/ui/charts'
import { VESSEL_COLORS, VESSEL_LABEL } from '@/components/map/style'
import { stopGuidedDemo } from '@/lib/console/guided-demo'

const SEVERITY_TONE: Record<Alert['severity'], { border: string; bar: string; icon: string }> = {
  critical: { border: 'border-rose-400/30', bar: 'bg-rose-400', icon: 'bg-rose-500/20 text-rose-300' },
  warning: { border: 'border-amber-400/30', bar: 'bg-amber-400', icon: 'bg-amber-500/20 text-amber-300' },
  info: { border: 'border-sky-400/30', bar: 'bg-sky-400', icon: 'bg-sky-500/20 text-sky-300' },
}

/** Fires toasts as the simulation clock passes scheduled agent alerts. */
export function AlertTicker() {
  const minute = useConsole((s) => Math.floor(s.t / 60))
  const prev = useRef(minute)
  const alerts = useMemo(() => scheduledAlerts(), [])
  useEffect(() => {
    const from = prev.current * 60
    const to = minute * 60
    prev.current = minute
    if (to <= from || to - from > 3 * 3600) return
    const fire = useConsole.getState().fireAlert
    alerts.filter((a) => a.t > from && a.t <= to).forEach((a) => fire(a.id))
  }, [minute, alerts])
  return null
}

export function AlertToasts() {
  const toasts = useConsole((s) => s.toasts)
  const dismiss = useConsole((s) => s.dismissToast)
  const select = useConsole((s) => s.select)
  const flyTo = useConsole((s) => s.flyTo)
  const alerts = useMemo(() => new Map(scheduledAlerts().map((a) => [a.id, a])), [])

  useEffect(() => {
    if (!toasts.length) return
    const id = setTimeout(() => dismiss(toasts[0].id), 7000)
    return () => clearTimeout(id)
  }, [toasts, dismiss])

  return (
    <div className="pointer-events-none absolute right-3 top-3 z-20 flex w-[310px] flex-col gap-2">
      {toasts.map((x) => {
        const a = alerts.get(x.alertId)
        if (!a) return null
        const tone = SEVERITY_TONE[a.severity]
        return (
          <div key={x.id} className={`pointer-events-auto relative animate-slide-in overflow-hidden rounded-xl border glass-strong p-3 shadow-2xl ${tone.border}`}>
            <div className={`absolute inset-y-0 left-0 w-1 ${tone.bar}`} />
            <div className="flex items-start gap-2">
              <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${tone.icon}`}>
                {a.severity === 'critical' ? <AlertTriangle size={13} /> : <Bell size={13} />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between text-[9.5px] uppercase tracking-wider text-slate-400">
                  <span>{AGENTS.find((g) => g.id === a.agent)?.name}</span>
                  <span className="font-mono">{formatClock(a.t)}</span>
                </div>
                <div className="text-[12.5px] font-semibold leading-snug text-white">{a.title}</div>
                <div className="text-[10.5px] text-slate-400">{a.detail}</div>
                <button
                  onClick={() => {
                    flyTo({ center: a.position, zoom: 12, duration: 1400 })
                    if (a.mmsi) select({ kind: 'vessel', mmsi: a.mmsi })
                    else if (a.sensorId) select({ kind: 'sensor', id: a.sensorId })
                    dismiss(x.id)
                  }}
                  className="mt-1.5 flex items-center gap-1 rounded-md bg-white/10 px-2 py-0.5 text-[10.5px] text-white hover:bg-white/20"
                >
                  <Crosshair size={11} /> Locate
                </button>
              </div>
              <button onClick={() => dismiss(x.id)} className="text-slate-500 hover:text-white">
                <X size={13} />
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )
}

const WATCH_POINTS: { name: string; nameZh: string; pos: [number, number] }[] = [
  { name: 'Hong Kong', nameZh: '香港', pos: [114.17, 22.3] },
  { name: 'Shenzhen', nameZh: '深圳', pos: [114.12, 22.52] },
  { name: 'Zhanjiang', nameZh: '湛江', pos: [110.4, 21.2] },
  { name: 'Haikou', nameZh: '海口', pos: [110.3, 20.03] },
]

/** Live status of the simulated typhoon, with wind at key ports. */
export function TyphoonCard() {
  const t = useConsole((s) => Math.floor(s.t / 300) * 300)
  const on = useConsole((s) => s.layers.typhoon)
  const lang = useConsole((s) => s.lang)
  const flyTo = useConsole((s) => s.flyTo)
  if (!on) return null
  const s = typhoonAt(t)
  const zh = lang === 'zh'
  const severity = Math.min(1, (s.vmax - 17) / 40)
  return (
    <button
      onClick={() => flyTo({ center: s.pos, zoom: 6.6, duration: 2000 })}
      className="glass group absolute bottom-[164px] left-3 z-10 w-[252px] animate-fade-up rounded-2xl p-3 text-left transition hover:ring-1 hover:ring-orange-400/50"
    >
      <div className="flex items-center gap-2.5">
        <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500/15 text-orange-300">
          <Tornado size={18} className="animate-[spin_4s_linear_infinite]" />
          <span className="absolute -right-0.5 -top-0.5 h-2 w-2 animate-ping rounded-full bg-orange-400" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[12.5px] font-semibold text-white">{zh ? TYPHOON.nameZh : TYPHOON.name}</div>
          <div className="text-[10.5px] text-orange-300">
            {zh ? s.categoryZh : s.category} · {s.vmax.toFixed(0)} m/s · {s.pres.toFixed(0)} hPa
          </div>
        </div>
      </div>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-gradient-to-r from-amber-300 via-orange-400 to-rose-500 transition-all duration-700" style={{ width: `${20 + severity * 80}%` }} />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10.5px]">
        {WATCH_POINTS.map((p) => {
          const w = typhoonWind(p.pos, t)
          return (
            <div key={p.name} className="flex justify-between">
              <span className="text-slate-400">{zh ? p.nameZh : p.name}</span>
              <span className={`font-mono ${w >= 24.5 ? 'text-rose-300' : w >= 17.2 ? 'text-amber-300' : 'text-slate-200'}`}>{w.toFixed(0)} m/s</span>
            </div>
          )
        })}
      </div>
      <div className="mt-1.5 text-[9.5px] text-slate-500">
        {zh ? `移向 ${Math.round(s.heading)}° · ${Math.round(s.speedKmh)} km/h · 模拟数据 · 点击定位` : `Moving ${Math.round(s.heading)}° at ${Math.round(s.speedKmh)} km/h · simulated · click to locate`}
      </div>
    </button>
  )
}

function LiveVesselCard({ mmsi }: { mmsi: string }) {
  useConsole((s) => s.ais.updatedAt)
  const follow = useConsole((s) => s.follow)
  const setFollow = useConsole((s) => s.setFollow)
  const select = useConsole((s) => s.select)
  const v = liveVessel(mmsi)
  if (!v) return null
  const color = `rgb(${VESSEL_COLORS[v.type].join(',')})`
  const ageS = Math.max(0, serverNowS() - v.ts)
  const age = ageS < 90 ? `${Math.round(ageS)} s` : `${Math.round(ageS / 60)} min`
  const speeds: number[] = []
  for (let i = 1; i < v.path.length; i++) {
    const dt = v.times[i] - v.times[i - 1]
    if (dt > 0) speeds.push(Math.min(30, (haversineKm(v.path[i - 1], v.path[i]) / 1.852 / dt) * 3600))
  }
  return (
    <div className="glass absolute left-3 top-3 z-20 w-[300px] animate-fade-up rounded-2xl p-3.5">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: `${color}22`, color }}>
            <Ship size={17} />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-display text-[14px] font-semibold text-white">
              <span className="truncate">{v.name}</span>
              <span className="flex shrink-0 items-center gap-1 rounded bg-teal-400/15 px-1 text-[8.5px] font-bold tracking-wider text-teal-300">
                <span className="h-1.5 w-1.5 animate-blink rounded-full bg-teal-300" /> LIVE
              </span>
            </div>
            <div className="text-[10.5px] text-slate-400">
              {VESSEL_LABEL[v.type]} · {v.flag} · MMSI {v.mmsi}
              {v.imo ? ` · IMO ${v.imo}` : ''}
            </div>
          </div>
        </div>
        <button onClick={() => select(null)} className="text-slate-500 hover:text-white">
          <X size={14} />
        </button>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-1.5 text-center">
        {[
          ['SOG', `${v.sog.toFixed(1)} kn`],
          ['COG', `${Math.round(v.cog)}°`],
          ['LOA', v.lengthM ? `${v.lengthM} m` : '—'],
        ].map(([k, val]) => (
          <div key={k} className="rounded-lg bg-white/[0.04] py-1.5 ring-1 ring-white/5">
            <div className="text-[9px] tracking-wider text-slate-500">{k}</div>
            <div className="font-mono text-[13px] text-white">{val}</div>
          </div>
        ))}
      </div>
      <div className="mt-2 space-y-0.5 text-[10.5px] text-slate-400">
        <div>
          Status <span className="text-slate-200">{navStatusLabel(v.nav)}</span>
          {v.destination && (
            <>
              {' '}
              · Destination <span className="text-slate-200">{v.destination}</span>
            </>
          )}
        </div>
        <div className="font-mono text-slate-500">
          {v.lat.toFixed(4)}, {v.lon.toFixed(4)} · last fix {age} ago · {v.path.length} track pts
        </div>
      </div>
      {speeds.length > 2 && (
        <div className="mt-2">
          <div className="text-[9.5px] uppercase tracking-wider text-slate-500">Observed speed · recent track</div>
          <Sparkline values={speeds} width={270} height={36} color={color} />
        </div>
      )}
      <button onClick={() => setFollow(!follow)} className={`mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-medium transition ${follow ? 'bg-aqua/20 text-aqua ring-1 ring-aqua/40' : 'bg-white/5 text-slate-200 ring-1 ring-white/10 hover:bg-white/10'}`}>
        <Navigation size={12} /> {follow ? 'Following vessel' : 'Follow vessel'}
      </button>
      <div className="mt-1.5 text-center text-[9px] text-slate-500">Real AIS via aisstream.io · position dead-reckoned between fixes</div>
    </div>
  )
}

export function SelectionCard() {
  const live = useConsole(liveAisActive)
  const liveSel = useConsole((s) => (s.selection?.kind === 'vessel' ? s.selection.mmsi : null))
  if (live && liveSel) return <LiveVesselCard mmsi={liveSel} />
  return <SimSelectionCard />
}

function SimSelectionCard() {
  const sel = useConsole((s) => s.selection)
  const t = useConsole((s) => Math.floor(s.t / 10) * 10)
  const follow = useConsole((s) => s.follow)
  const setFollow = useConsole((s) => s.setFollow)
  const select = useConsole((s) => s.select)
  const vessel = useMemo(() => (sel?.kind === 'vessel' ? displayFleet().find((v) => v.mmsi === sel.mmsi) : undefined), [sel])
  const sensor = sel?.kind === 'sensor' ? sensorById(sel.id) : undefined
  const sensorSeries = useMemo(() => {
    if (!sensor) return null
    const obs: number[] = [], pred: number[] = [], hs: number[] = []
    for (let x = 0; x <= DAY; x += 1800) {
      const r = readSensor(sensor, x)
      obs.push(r.waterLevelMsl)
      pred.push(r.predictedMsl)
      hs.push(r.hs)
    }
    return { obs, pred, hs }
  }, [sensor])

  if (!sel) return null

  if (vessel) {
    const s = vesselStateAt(vessel, t)
    const speeds = vessel.times.map((x, i) => ({ x, v: vessel.speeds[i] })).filter((p) => p.x >= t - 6 * 3600 && p.x <= t).map((p) => p.v)
    const color = `rgb(${VESSEL_COLORS[vessel.type].join(',')})`
    return (
      <div className="glass absolute left-3 top-3 z-20 w-[300px] animate-fade-up rounded-2xl p-3.5">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: `${color}22`, color }}>
              <Ship size={17} />
            </span>
            <div>
              <div className="font-display text-[14px] font-semibold text-white">{vessel.name}</div>
              <div className="text-[10.5px] text-slate-400">
                {VESSEL_LABEL[vessel.type]} · {vessel.flag} · MMSI {vessel.mmsi}
              </div>
            </div>
          </div>
          <button onClick={() => select(null)} className="text-slate-500 hover:text-white">
            <X size={14} />
          </button>
        </div>
        {s?.dark && (
          <div className="mt-2 flex items-center gap-1.5 rounded-lg bg-rose-500/15 px-2 py-1 text-[11px] font-semibold text-rose-200 ring-1 ring-rose-400/30">
            <AlertTriangle size={12} /> AIS transmission lost — showing last known position
          </div>
        )}
        <div className="mt-3 grid grid-cols-3 gap-1.5 text-center">
          {[
            ['SOG', s ? `${s.sog.toFixed(1)} kn` : '—'],
            ['COG', s ? `${Math.round(s.heading)}°` : '—'],
            ['LOA', `${vessel.lengthM} m`],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg bg-white/[0.04] py-1.5 ring-1 ring-white/5">
              <div className="text-[9px] tracking-wider text-slate-500">{k}</div>
              <div className="font-mono text-[13px] text-white">{v}</div>
            </div>
          ))}
        </div>
        <div className="mt-2 text-[10.5px] text-slate-400">
          Destination <span className="text-slate-200">{vessel.destination}</span>
          {s && (
            <span className="ml-2 font-mono text-slate-500">
              {s.pos[1].toFixed(4)}, {s.pos[0].toFixed(4)}
            </span>
          )}
        </div>
        {speeds.length > 2 && (
          <div className="mt-2">
            <div className="text-[9.5px] uppercase tracking-wider text-slate-500">Speed · last 6 h</div>
            <Sparkline values={speeds} width={270} height={36} color={color} />
          </div>
        )}
        <button onClick={() => setFollow(!follow)} className={`mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-medium transition ${follow ? 'bg-aqua/20 text-aqua ring-1 ring-aqua/40' : 'bg-white/5 text-slate-200 ring-1 ring-white/10 hover:bg-white/10'}`}>
          <Navigation size={12} /> {follow ? 'Following vessel' : 'Follow vessel'}
        </button>
      </div>
    )
  }

  if (sensor && sensorSeries) {
    const r = readSensor(sensor, t)
    return (
      <div className="glass absolute left-3 top-3 z-20 w-[300px] animate-fade-up rounded-2xl p-3.5">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-aqua/15 text-aqua">
              <Radio size={17} />
            </span>
            <div>
              <div className="font-display text-[14px] font-semibold text-white">{sensor.name}</div>
              <div className="text-[10.5px] text-slate-400">
                {sensor.nameZh} · {sensor.kind} · native datum {sensor.datum}
              </div>
            </div>
          </div>
          <button onClick={() => select(null)} className="text-slate-500 hover:text-white">
            <X size={14} />
          </button>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-1.5 text-center">
          {[
            ['LEVEL', `${r.waterLevelMsl >= 0 ? '+' : ''}${r.waterLevelMsl.toFixed(2)} m`],
            ['Hs', `${r.hs.toFixed(2)} m`],
            ['SST', `${r.sst.toFixed(1)}°C`],
            ['WIND', `${r.wind.toFixed(1)} m/s`],
            ['SAL', `${r.salinity.toFixed(1)} psu`],
            ['DO', `${r.dissolvedO2.toFixed(1)} mg/L`],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg bg-white/[0.04] py-1.5 ring-1 ring-white/5">
              <div className="text-[9px] tracking-wider text-slate-500">{k}</div>
              <div className="font-mono text-[12px] text-white">{v}</div>
            </div>
          ))}
        </div>
        <div className="mt-2.5">
          <div className="flex justify-between text-[9.5px] uppercase tracking-wider text-slate-500">
            <span>Water level vs astronomical tide · 24 h</span>
            <span className={r.waterLevelMsl - r.predictedMsl > 0.2 ? 'text-rose-300' : ''}>Δ {(r.waterLevelMsl - r.predictedMsl).toFixed(2)} m</span>
          </div>
          <Sparkline values={sensorSeries.obs} compare={sensorSeries.pred} width={270} height={44} marker={t / DAY} />
        </div>
        <div className="mt-1.5">
          <div className="text-[9.5px] uppercase tracking-wider text-slate-500">Significant wave height · 24 h</div>
          <Sparkline values={sensorSeries.hs} width={270} height={32} color="#38bdf8" marker={t / DAY} />
        </div>
        <div className="mt-1.5 text-[9.5px] text-slate-500">Reported in {sensor.datum === 'CD' ? 'chart datum, harmonised to MSL (−1.52 m) on ingest' : 'MSL'} · cadence {sensor.kind === 'tide-gauge' ? '1 min' : '10 min'}</div>
      </div>
    )
  }
  return null
}

export function DemoCaption() {
  const demo = useConsole((s) => s.demo)
  if (!demo.active || !demo.caption) return null
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-[96px] z-30 flex justify-center px-6">
      <div key={demo.step} className="pointer-events-auto max-w-[760px] animate-fade-up rounded-2xl border border-aqua/30 bg-abyss/85 px-6 py-3.5 text-center shadow-2xl shadow-teal-900/40 backdrop-blur-xl">
        <div className="mb-1 flex items-center justify-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-aqua">
          <span className="h-1.5 w-1.5 animate-blink rounded-full bg-aqua" /> Guided demo · {demo.step} / 8
        </div>
        <div className="font-display text-[20px] font-semibold leading-tight text-white text-glow">{demo.caption}</div>
        <div className="mt-1 text-[12.5px] text-slate-300">{demo.sub}</div>
        <div className="mt-2.5 flex items-center justify-center gap-3">
          <div className="flex gap-1">
            {Array.from({ length: 8 }, (_, i) => (
              <span key={i} className={`h-1 rounded-full transition-all ${i < demo.step ? 'w-5 bg-aqua' : 'w-2 bg-white/20'}`} />
            ))}
          </div>
          <button onClick={stopGuidedDemo} className="rounded-md bg-white/10 px-2 py-0.5 text-[10.5px] text-slate-300 hover:bg-white/20">
            Exit demo
          </button>
        </div>
      </div>
    </div>
  )
}
