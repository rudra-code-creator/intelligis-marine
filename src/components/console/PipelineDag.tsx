'use client'

import { useMemo } from 'react'
import type { PlanNode } from '@/lib/engine/types'
import type { NodeState } from '@/store/console'

const W = 88
const H = 34
const GAP_Y = 22

export function PipelineDag({ nodes, states, width = 372 }: { nodes: PlanNode[]; states: Record<string, NodeState>; width?: number }) {
  const layout = useMemo(() => {
    const depth = new Map<string, number>()
    for (const n of nodes) depth.set(n.id, n.inputs.length ? 1 + Math.max(...n.inputs.map((i) => depth.get(i) ?? 0)) : 0)
    const rows = new Map<number, PlanNode[]>()
    for (const n of nodes) rows.set(depth.get(n.id)!, [...(rows.get(depth.get(n.id)!) ?? []), n])
    const pos = new Map<string, { x: number; y: number }>()
    const maxDepth = Math.max(...depth.values())
    for (let d = 0; d <= maxDepth; d++) {
      const row = rows.get(d) ?? []
      const span = Math.min(width - 8, row.length * (W + 8))
      const step = row.length > 1 ? (span - W) / (row.length - 1) : 0
      const x0 = (width - (row.length > 1 ? span : W)) / 2
      row.forEach((n, i) => pos.set(n.id, { x: x0 + i * step, y: 6 + d * (H + GAP_Y) }))
    }
    return { pos, height: 12 + (maxDepth + 1) * (H + GAP_Y) - GAP_Y }
  }, [nodes, width])

  return (
    <svg width={width} height={layout.height} className="overflow-visible">
      {nodes.flatMap((n) =>
        n.inputs.map((inp) => {
          const a = layout.pos.get(inp)!
          const b = layout.pos.get(n.id)!
          const x1 = a.x + W / 2, y1 = a.y + H, x2 = b.x + W / 2, y2 = b.y
          const active = states[n.id]?.status === 'running'
          const done = states[inp]?.status === 'done'
          return (
            <path
              key={`${inp}-${n.id}`}
              d={`M${x1},${y1} C${x1},${y1 + GAP_Y * 0.7} ${x2},${y2 - GAP_Y * 0.7} ${x2},${y2}`}
              fill="none"
              stroke={active ? '#2dd4bf' : done ? 'rgba(45,212,191,0.55)' : 'rgba(148,163,184,0.25)'}
              strokeWidth={active ? 1.8 : 1.2}
              className={active ? 'edge-flow' : 'draw-in'}
            />
          )
        }),
      )}
      {nodes.map((n, i) => {
        const p = layout.pos.get(n.id)!
        const st = states[n.id]?.status ?? 'pending'
        const stroke = n.inserted ? '#f59e0b' : st === 'done' ? '#2dd4bf' : st === 'running' ? '#5eead4' : 'rgba(148,163,184,0.35)'
        const fill = st === 'done' ? 'rgba(0,135,123,0.22)' : st === 'running' ? 'rgba(45,212,191,0.18)' : 'var(--color-navy)'
        return (
          <g key={n.id} transform={`translate(${p.x},${p.y})`} className="animate-fade-up" style={{ animationDelay: `${i * 55}ms` }}>
            {st === 'running' && <rect x={-3} y={-3} width={W + 6} height={H + 6} rx={9} fill="none" stroke="#2dd4bf" strokeOpacity={0.4} className="animate-blink" />}
            <rect width={W} height={H} rx={7} style={{ fill }} stroke={stroke} strokeWidth={1.1} strokeDasharray={n.inserted ? '3 2' : undefined} />
            <text x={7} y={13} fontSize={8.5} fontFamily="var(--font-jet), monospace" style={{ fill: n.inserted ? 'var(--color-amber-300)' : 'var(--color-teal-300)' }} fontWeight={600}>
              {n.op}
            </text>
            <text x={7} y={26} fontSize={8.5} style={{ fill: 'var(--color-slate-300)' }}>
              {n.label.length > 17 ? n.label.slice(0, 16) + '…' : n.label}
            </text>
            {st === 'done' && (
              <circle cx={W - 8} cy={8} r={3} fill="#2dd4bf">
                <animate attributeName="r" from="5" to="3" dur="0.4s" />
              </circle>
            )}
          </g>
        )
      })}
    </svg>
  )
}
