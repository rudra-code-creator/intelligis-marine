'use client'

import { useId } from 'react'

export function Sparkline({ values, compare, width = 220, height = 48, color = '#2dd4bf', compareColor = '#64748b', marker }: { values: number[]; compare?: number[]; width?: number; height?: number; color?: string; compareColor?: string; marker?: number }) {
  const gid = useId()
  const all = [...values, ...(compare ?? [])]
  const min = Math.min(...all)
  const max = Math.max(...all)
  const span = max - min || 1
  const pts = (arr: number[]) => arr.map((v, i) => `${(i / Math.max(1, arr.length - 1)) * width},${height - 3 - ((v - min) / span) * (height - 6)}`).join(' ')
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.35" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {compare && <polyline points={pts(compare)} fill="none" stroke={compareColor} strokeWidth="1.2" strokeDasharray="3 3" />}
      <polygon points={`0,${height} ${pts(values)} ${width},${height}`} fill={`url(#${gid})`} />
      <polyline points={pts(values)} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" />
      {marker !== undefined && <line x1={marker * width} x2={marker * width} y1={0} y2={height} stroke="#fff" strokeOpacity="0.6" strokeDasharray="2 2" />}
    </svg>
  )
}

export function HBars({ rows, format = (v: number) => v.toFixed(0), max }: { rows: { label: string; value: number; color?: string; sub?: string }[]; format?: (v: number) => string; max?: number }) {
  const m = max ?? Math.max(1e-9, ...rows.map((r) => r.value))
  return (
    <div className="space-y-1.5">
      {rows.map((r, i) => (
        <div key={r.label} className="animate-fade-up" style={{ animationDelay: `${i * 40}ms` }}>
          <div className="flex items-baseline justify-between text-[11px]">
            <span className="truncate text-slate-300">{r.label}</span>
            <span className="ml-2 shrink-0 font-mono text-slate-400">
              {format(r.value)}
              {r.sub && <span className="ml-1 text-slate-500">{r.sub}</span>}
            </span>
          </div>
          <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-white/5">
            <div className="h-full rounded-full transition-all duration-700" style={{ width: `${(r.value / m) * 100}%`, background: r.color ?? 'linear-gradient(90deg,#00877b,#2dd4bf)' }} />
          </div>
        </div>
      ))}
    </div>
  )
}

export function VBars({ values, labels, height = 64, color = '#2dd4bf' }: { values: number[]; labels?: string[]; height?: number; color?: string }) {
  const max = Math.max(1e-9, ...values)
  return (
    <div className="flex items-end gap-1" style={{ height }}>
      {values.map((v, i) => (
        <div key={i} className="flex flex-1 flex-col items-center justify-end gap-1">
          <div className="w-full rounded-t-sm transition-all duration-700" style={{ height: `${(v / max) * (height - 14)}px`, background: `linear-gradient(180deg, ${color}, ${color}55)` }} title={v.toFixed(2)} />
          {labels && <span className="text-[9px] text-slate-500">{labels[i]}</span>}
        </div>
      ))}
    </div>
  )
}

export function Gauge({ value, size = 64 }: { value: number; size?: number }) {
  const r = size / 2 - 5
  const c = 2 * Math.PI * r
  const color = value >= 0.85 ? '#2dd4bf' : value >= 0.7 ? '#facc15' : '#fb7185'
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <circle cx={size / 2} cy={size / 2} r={r} style={{ stroke: 'color-mix(in srgb, var(--color-white) 8%, transparent)' }} strokeWidth="5" fill="none" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke={color}
        strokeWidth="5"
        fill="none"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - value)}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{ transition: 'stroke-dashoffset 1.2s cubic-bezier(.2,.7,.2,1)', filter: `drop-shadow(0 0 6px ${color}88)` }}
      />
      <text x="50%" y="53%" textAnchor="middle" dominantBaseline="middle" className="fill-white font-mono" fontSize={size / 4.4} fontWeight={700}>
        {Math.round(value * 100)}%
      </text>
    </svg>
  )
}
