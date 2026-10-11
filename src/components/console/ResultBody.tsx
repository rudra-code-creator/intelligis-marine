'use client'

import { useEffect, useRef, useState } from 'react'
import { ASSET_CLASS_META } from '@/lib/sim/assets'
import { formatClock } from '@/lib/sim/ais'
import { bboxOfRing, zoneById } from '@/lib/geo/region'
import type { AnalysisResult, SitingWeights } from '@/lib/engine/types'
import { rescoreResult } from '@/lib/console/run-query'
import { useConsole } from '@/store/console'
import { HBars, VBars } from '@/components/ui/charts'
import { VESSEL_LABEL } from '@/components/map/style'

const th = 'px-1.5 py-1 text-left text-[9.5px] font-semibold uppercase tracking-wider text-slate-500'
const td = 'px-1.5 py-1 text-[11px] text-slate-200'

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-3">
      <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-aqua/80">{title}</div>
      {children}
    </div>
  )
}

function riskChip(v: number) {
  const c = v > 0.75 ? 'bg-rose-500/20 text-rose-300 ring-rose-400/30' : v > 0.55 ? 'bg-amber-500/15 text-amber-300 ring-amber-400/30' : 'bg-teal-500/15 text-teal-300 ring-teal-400/30'
  return <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] ring-1 ${c}`}>{Math.round(v * 100)}</span>
}

export function ResultBody({ runId, result }: { runId: string; result: AnalysisResult }) {
  const flyTo = useConsole((s) => s.flyTo)
  switch (result.kind) {
    case 'surge': {
      const d = result.data
      return (
        <>
          <Section title="Exposure by asset class">
            <HBars
              rows={d.byClass.slice(0, 7).map((c) => ({ label: ASSET_CLASS_META[c.cls].label, value: c.exposed, sub: `/ ${c.total}`, color: `rgb(${ASSET_CLASS_META[c.cls].color.join(',')})` }))}
            />
          </Section>
          <Section title={`Top exposed assets · ${d.exposed.length} total`}>
            <table className="w-full">
              <thead>
                <tr>
                  <th className={th}>#</th>
                  <th className={th}>Asset</th>
                  <th className={`${th} text-right`}>Depth</th>
                  <th className={`${th} text-right`}>P(flood)</th>
                </tr>
              </thead>
              <tbody>
                {d.exposed.slice(0, 8).map((e, i) => (
                  <tr key={e.asset.id} className="cursor-pointer border-t border-white/5 hover:bg-white/5" onClick={() => flyTo({ center: e.asset.position, zoom: 14.5, duration: 1500 })}>
                    <td className={`${td} font-mono text-slate-500`}>{i + 1}</td>
                    <td className={td}>
                      <div className="max-w-[190px] truncate">{e.asset.name}</div>
                      <div className="text-[9.5px] text-slate-500">{ASSET_CLASS_META[e.asset.cls].label} · {e.asset.district}</div>
                    </td>
                    <td className={`${td} text-right font-mono text-sky-300`}>{e.depth.toFixed(2)} m</td>
                    <td className={`${td} text-right font-mono`}>{Math.round(e.pFlood * 100)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-1.5 text-[10px] text-slate-500">
              QA: {d.snapped} assets snapped to land, {d.dropped} rejected · DEM cell {Math.round(d.pixelM)} m · click a row to fly there
            </p>
          </Section>
        </>
      )
    }
    case 'siting':
      return <SitingBody runId={runId} result={result} />
    case 'loitering': {
      const d = result.data
      return (
        <>
          <Section title={`Flagged vessels · ${d.vessels.length}`}>
            <table className="w-full">
              <thead>
                <tr>
                  <th className={th}>Vessel</th>
                  <th className={`${th} text-right`}>Ep.</th>
                  <th className={`${th} text-right`}>Max</th>
                  <th className={`${th} text-right`}>Risk</th>
                </tr>
              </thead>
              <tbody>
                {d.vessels.slice(0, 10).map((v) => (
                  <tr
                    key={v.mmsi}
                    className="cursor-pointer border-t border-white/5 hover:bg-white/5"
                    onClick={() => {
                      const b = bboxOfRing(v.episodes.flatMap((e) => e.path))
                      flyTo({ bbox: [b[0] - 0.01, b[1] - 0.01, b[2] + 0.01, b[3] + 0.01], duration: 1500 })
                    }}
                  >
                    <td className={td}>
                      <div className="truncate">{v.name}</div>
                      <div className="text-[9.5px] text-slate-500">
                        {VESSEL_LABEL[v.type]} · {v.flag} · {zoneById(v.episodes[0].zoneId)?.name.split(' ').slice(0, 3).join(' ')}
                      </div>
                    </td>
                    <td className={`${td} text-right font-mono`}>{v.episodes.length}</td>
                    <td className={`${td} text-right font-mono text-amber-300`}>{v.maxHours.toFixed(1)}h</td>
                    <td className={`${td} text-right`}>{riskChip(v.risk)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
          <p className="mt-1.5 text-[10px] text-slate-500">
            {d.pingsScanned.toLocaleString()} reports scanned · {d.shortStops} short stops below threshold discarded
          </p>
        </>
      )
    }
    case 'port': {
      const d = result.data
      return (
        <>
          <Section title="Berth utilisation">
            <HBars rows={d.berths.map((b) => ({ label: b.name, value: b.utilisation, sub: `${b.calls} calls` }))} format={(v) => `${Math.round(v * 100)}%`} max={1} />
          </Section>
          <Section title="Mean anchorage wait by arrival day (h)">
            <VBars values={d.dailyWait} labels={d.dailyWait.map((_, i) => ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'][i % 7])} color="#facc15" />
          </Section>
          <Section title="Longest waits">
            <table className="w-full">
              <tbody>
                {[...d.calls].sort((a, b) => b.waitH - a.waitH).slice(0, 5).map((c, i) => (
                  <tr key={`${c.mmsi}-${i}`} className="border-t border-white/5">
                    <td className={td}>
                      <div className="truncate">{c.name}</div>
                      <div className="text-[9.5px] text-slate-500">{c.berth} · day {Math.floor(c.arrive / 86400) + 1}</div>
                    </td>
                    <td className={`${td} text-right font-mono text-amber-300`}>{c.waitH.toFixed(1)} h</td>
                    <td className={`${td} text-right font-mono text-slate-400`}>{c.berthH.toFixed(0)} h at berth</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
        </>
      )
    }
    case 'dark': {
      const d = result.data
      return (
        <Section title={`Dark events · ${d.gaps.length}`}>
          <div className="space-y-1.5">
            {d.gaps.map((g) => (
              <button
                key={`${g.mmsi}-${g.start}`}
                className="w-full rounded-lg border border-rose-400/20 bg-rose-500/5 p-2 text-left transition hover:bg-rose-500/10"
                onClick={() => {
                  useConsole.getState().setT(g.start - 1200)
                  flyTo({ center: g.lastPos, zoom: 11.5, duration: 1500 })
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-white">{g.name}</span>
                  {riskChip(g.risk)}
                </div>
                <div className="mt-0.5 font-mono text-[10.5px] text-slate-400">
                  {formatClock(g.start)} → {formatClock(g.end)} · {g.hours.toFixed(1)} h dark · {g.jumpKm.toFixed(1)} km jump · {g.impliedKn.toFixed(1)} kn
                </div>
                <div className="text-[10px] text-slate-500">
                  {VESSEL_LABEL[g.type]} · {g.flag} · MMSI {g.mmsi} · click to replay
                </div>
              </button>
            ))}
          </div>
        </Section>
      )
    }
    default: {
      const exhaustive: never = result
      return exhaustive
    }
  }
}

function SitingBody({ runId, result }: { runId: string; result: Extract<AnalysisResult, { kind: 'siting' }> }) {
  const update = useConsole((s) => s.updateSitingWeights)
  const flyTo = useConsole((s) => s.flyTo)
  const [w, setW] = useState<SitingWeights>(result.data.weights)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const d = result.data

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])

  const change = (k: keyof SitingWeights, v: number) => {
    const next = { ...w, [k]: v }
    setW(next)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => update(runId, next, rescoreResult), 120)
  }

  return (
    <>
      <Section title="Criteria weights · live re-ranking">
        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
          {(Object.keys(w) as (keyof SitingWeights)[]).map((k) => (
            <label key={k} className="block">
              <div className="flex justify-between text-[10.5px] capitalize text-slate-300">
                <span>{k}</span>
                <span className="font-mono text-aqua">{Math.round(w[k] * 100)}</span>
              </div>
              <input type="range" min={0} max={1} step={0.05} value={w[k]} onChange={(e) => change(k, parseFloat(e.target.value))} className="w-full" />
            </label>
          ))}
        </div>
      </Section>
      <Section title="Ranked candidate sites">
        <table className="w-full">
          <thead>
            <tr>
              <th className={th}>Site</th>
              <th className={`${th} text-right`}>Area</th>
              <th className={`${th} text-right`}>{d.target === 'wind' ? 'MW' : 'Depth'}</th>
              <th className={`${th} text-right`}>Wind</th>
              <th className={`${th} text-right`}>Stable</th>
            </tr>
          </thead>
          <tbody>
            {d.sites.map((s) => (
              <tr key={s.cells[0]} className="cursor-pointer border-t border-white/5 transition hover:bg-white/5" onClick={() => flyTo({ center: s.centroid, zoom: 11, duration: 1400 })}>
                <td className={td}>
                  <span className={`mr-1.5 inline-block rounded px-1.5 font-mono text-[10px] font-bold ${s.rank === 1 ? 'bg-yellow-400 text-slate-900' : 'bg-white/10 text-white'}`}>{s.id}</span>
                  <span className="font-mono text-[10px] text-slate-400">{Math.round(s.score * 100)}</span>
                </td>
                <td className={`${td} text-right font-mono`}>{Math.round(s.areaKm2)} km²</td>
                <td className={`${td} text-right font-mono`}>{d.target === 'wind' ? Math.round(s.capacityMW) : `${s.meanDepth.toFixed(0)} m`}</td>
                <td className={`${td} text-right font-mono`}>{s.meanWind.toFixed(1)}</td>
                <td className={`${td} text-right font-mono ${s.stability > 0.8 ? 'text-teal-300' : 'text-amber-300'}`}>{Math.round(s.stability * 100)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-2 flex flex-wrap gap-1">
          {Object.entries(d.excludedCounts).map(([k, v]) => (
            <span key={k} className="rounded-full bg-rose-500/10 px-2 py-0.5 text-[10px] text-rose-200 ring-1 ring-rose-400/20">
              {k}: {v} cells excluded
            </span>
          ))}
        </div>
      </Section>
    </>
  )
}
