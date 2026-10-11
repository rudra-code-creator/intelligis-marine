'use client'

import { useMemo, useRef } from 'react'
import { Pause, Play } from 'lucide-react'
import { useConsole } from '@/store/console'
import { DAY, formatClock } from '@/lib/sim/ais'
import { readSensor, sensorById } from '@/lib/sim/sensors'
import { scheduledAlerts } from '@/lib/sim/agents'

const SPEEDS = [1, 60, 300, 1200]

export function Timeline() {
  const t = useConsole((s) => Math.floor(s.t / 20) * 20)
  const playing = useConsole((s) => s.playing)
  const speed = useConsole((s) => s.speed)
  const setPlaying = useConsole((s) => s.setPlaying)
  const setSpeed = useConsole((s) => s.setSpeed)
  const setT = useConsole((s) => s.setT)
  const track = useRef<HTMLDivElement>(null)

  const W = 1000, H = 44
  const series = useMemo(() => {
    const s = sensorById('tg-yantian')!
    const obs: string[] = [], pred: string[] = []
    for (let x = 0; x <= DAY; x += 600) {
      const r = readSensor(s, x)
      const px = ((x / DAY) * W).toFixed(1)
      obs.push(`${px},${(H / 2 - r.waterLevelMsl * 13).toFixed(2)}`)
      pred.push(`${px},${(H / 2 - r.predictedMsl * 13).toFixed(2)}`)
    }
    return { obs: obs.join(' '), pred: pred.join(' ') }
  }, [])
  const alerts = useMemo(() => scheduledAlerts(), [])
  const now = readSensor(sensorById('tg-yantian')!, t)

  const scrub = (clientX: number) => {
    const el = track.current
    if (!el) return
    const r = el.getBoundingClientRect()
    setT(Math.max(0, Math.min(1, (clientX - r.left) / r.width)) * DAY)
  }

  return (
    <div className="glass flex items-center gap-3 rounded-2xl px-3 py-2">
      <button onClick={() => setPlaying(!playing)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand to-aqua text-white shadow-lg shadow-teal-500/30 transition hover:scale-105">
        {playing ? <Pause size={15} /> : <Play size={15} className="ml-0.5" />}
      </button>
      <div className="w-[86px] shrink-0">
        <div className="font-mono text-[18px] font-semibold leading-none text-white">{formatClock(t)}</div>
        <div className="mt-0.5 text-[9.5px] text-slate-400">Sat 10 Oct 2026 · CST</div>
      </div>
      <div className="flex shrink-0 flex-col gap-0.5">
        {[SPEEDS.slice(0, 2), SPEEDS.slice(2)].map((row, i) => (
          <div key={i} className="flex gap-0.5">
            {row.map((s) => (
              <button key={s} onClick={() => setSpeed(s)} className={`w-11 rounded px-1 py-0.5 font-mono text-[9.5px] transition ${speed === s ? 'bg-aqua/20 text-aqua' : 'text-slate-500 hover:text-slate-300'}`}>
                {s}×
              </button>
            ))}
          </div>
        ))}
      </div>
      <div
        ref={track}
        className="relative h-[46px] flex-1 cursor-pointer select-none"
        onPointerDown={(e) => {
          ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
          scrub(e.clientX)
        }}
        onPointerMove={(e) => {
          if (e.buttons) scrub(e.clientX)
        }}
      >
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
          {Array.from({ length: 25 }, (_, h) => (
            <line key={h} x1={(h / 24) * W} x2={(h / 24) * W} y1={h % 6 === 0 ? 0 : H - 6} y2={H} stroke="rgba(148,163,184,0.18)" vectorEffect="non-scaling-stroke" />
          ))}
          <rect x={0} y={0} width={(t / DAY) * W} height={H} fill="rgba(45,212,191,0.05)" />
          <polyline points={series.pred} fill="none" stroke="rgba(148,163,184,0.5)" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
          <polyline points={series.obs} fill="none" stroke="#2dd4bf" strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
          {alerts.map((a) => (
            <line key={a.id} x1={(a.t / DAY) * W} x2={(a.t / DAY) * W} y1={2} y2={10} stroke={a.severity === 'critical' ? '#fb7185' : a.severity === 'warning' ? '#fbbf24' : '#38bdf8'} strokeWidth={2.4} vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-y-0" style={{ left: `${(t / DAY) * 100}%` }}>
          <div className="absolute inset-y-0 w-px bg-white shadow-[0_0_8px_#2dd4bf]" />
          <div className="absolute -top-1 h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-white ring-2 ring-aqua" />
        </div>
        <div className="pointer-events-none absolute bottom-0 left-0 flex w-full justify-between text-[8.5px] text-slate-500">
          {['00', '06', '12', '18', '24'].map((h) => (
            <span key={h}>{h}:00</span>
          ))}
        </div>
      </div>
      <div className="w-[118px] shrink-0 text-right">
        <div className="text-[9.5px] uppercase tracking-wider text-slate-500">Yantian tide</div>
        <div className="font-mono text-[14px] text-aqua">
          {now.waterLevelRaw.toFixed(2)} m <span className="text-[9.5px] text-slate-500">CD</span>
        </div>
        <div className={`font-mono text-[9.5px] ${now.waterLevelMsl - now.predictedMsl > 0.2 ? 'text-rose-300' : 'text-slate-500'}`}>
          residual {now.waterLevelMsl - now.predictedMsl >= 0 ? '+' : ''}
          {(now.waterLevelMsl - now.predictedMsl).toFixed(2)} m
        </div>
      </div>
    </div>
  )
}
