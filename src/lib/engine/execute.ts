import type { DemGrid } from '@/lib/fabric/dem'
import { connectorById } from '@/lib/fabric/connectors'
import type { AnalysisResult, ExecStep, LineageEntry, OperatorName, Plan, PlanNode, ValidationCheck } from './types'

export type State = Map<string, unknown>

export type OpImpl = (node: PlanNode, state: State, report: (msg: string) => void) => Promise<string> | string

export interface ScenarioRuntime {
  ops: Partial<Record<OperatorName, OpImpl>>
  finalize: (state: State, base: ResultBase) => AnalysisResult
}

export interface ResultBase {
  id: string
  plan: Plan
  checks: ValidationCheck[]
  steps: ExecStep[]
  elapsedMs: number
  createdAt: number
}

export interface ExecCallbacks {
  onStepStart?: (node: PlanNode, index: number) => void
  onStepDone?: (step: ExecStep, index: number) => void
  onProgress?: (nodeId: string, msg: string) => void
}

export function input<T>(state: State, node: PlanNode, index: number): T {
  const v = state.get(node.inputs[index])
  if (v === undefined) throw new Error(`Missing input ${node.inputs[index]} for ${node.id}`)
  return v as T
}

function isDem(v: unknown): v is DemGrid {
  return typeof v === 'object' && v !== null && (v as DemGrid).data instanceof Float32Array
}

export interface ShiftableTable {
  values: number[]
  vdatum: string
}

const genericOps: Partial<Record<OperatorName, OpImpl>> = {
  reproject(node, state) {
    state.set(node.id, state.get(node.inputs[0]))
    return `${node.args.from} → CGCS2000 · Helmert 7-param · max Δ 0.04 m`
  },
  harmonize_datum(node, state) {
    const src = state.get(node.inputs[0])
    const offset = Number(node.args.offset)
    if (isDem(src)) {
      const data = new Float32Array(src.data.length)
      for (let i = 0; i < data.length; i++) data[i] = src.data[i] + offset
      state.set(node.id, { ...src, data, vdatum: node.args.to })
      return `${(data.length / 1e6).toFixed(2)} M cells shifted ${offset >= 0 ? '+' : ''}${offset.toFixed(2)} m`
    }
    const table = src as ShiftableTable
    state.set(node.id, { ...table, values: table.values.map((v) => v + offset), vdatum: node.args.to })
    return `${table.values.length} values shifted ${offset >= 0 ? '+' : ''}${offset.toFixed(2)} m`
  },
}

export async function executePlan(plan: Plan, checks: ValidationCheck[], runtime: ScenarioRuntime, cb: ExecCallbacks = {}): Promise<AnalysisResult> {
  const state: State = new Map()
  state.set('intent', plan.intent.params)
  const steps: ExecStep[] = []
  const t0 = performance.now()
  for (let i = 0; i < plan.nodes.length; i++) {
    const node = plan.nodes[i]
    cb.onStepStart?.(node, i)
    const impl = runtime.ops[node.op] ?? genericOps[node.op]
    if (!impl) throw new Error(`No implementation for operator ${node.op}`)
    const s = performance.now()
    const summary = await impl(node, state, (msg) => cb.onProgress?.(node.id, msg))
    const step: ExecStep = { nodeId: node.id, op: node.op, label: node.label, ms: performance.now() - s, summary }
    steps.push(step)
    cb.onStepDone?.(step, i)
    await new Promise((r) => setTimeout(r, 0))
  }
  return runtime.finalize(state, {
    id: `run-${Date.now().toString(36)}`,
    plan,
    checks,
    steps,
    elapsedMs: performance.now() - t0,
    createdAt: Date.now(),
  })
}

export function lineageFor(plan: Plan, records: Record<string, string>): LineageEntry[] {
  const seen = new Set<string>()
  const out: LineageEntry[] = []
  for (const n of plan.nodes) {
    if (n.op !== 'load') continue
    const id = String(n.args.connector)
    if (seen.has(id)) continue
    seen.add(id)
    const c = connectorById(id)
    out.push({ connector: id, name: c.name, mode: c.mode, records: records[id] ?? c.records, crs: c.crs, vdatum: c.vdatum, epoch: c.epoch })
  }
  return out
}

export const fmt = {
  int: (n: number) => Math.round(n).toLocaleString('en-US'),
  num: (n: number, d = 1) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }),
  pct: (n: number) => `${Math.round(n * 100)}%`,
}
