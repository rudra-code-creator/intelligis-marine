'use client'

import { create } from 'zustand'
import type { BBox, LngLat } from '@/lib/geo/region'
import type { PlanFailure, PlanResponse } from '@/lib/engine'
import type { AnalysisResult, Lang, SitingWeights } from '@/lib/engine/types'
import { DAY } from '@/lib/sim/ais'
import type { BasemapId } from '@/components/map/style'

export type LayerId = 'vessels' | 'trails' | 'density' | 'mpa' | 'lanes' | 'berths' | 'ports' | 'energy' | 'typhoon' | 'sensors' | 'bathymetry' | 'analysis'

export type StageId = 'parse' | 'plan' | 'validate' | 'execute' | 'lineage'
export const STAGES: StageId[] = ['parse', 'plan', 'validate', 'execute', 'lineage']

export interface NodeState {
  status: 'pending' | 'running' | 'done'
  ms?: number
  summary?: string
  progress?: string
}

export interface Run {
  id: string
  query: string
  stage: number
  status: 'running' | 'done' | 'error'
  planResp?: PlanResponse
  failure?: PlanFailure
  nodes: Record<string, NodeState>
  result?: AnalysisResult
  error?: string
}

export type Selection = { kind: 'vessel'; mmsi: string } | { kind: 'sensor'; id: string } | null

export interface CameraRequest {
  nonce: number
  bbox?: BBox
  center?: LngLat
  zoom?: number
  pitch?: number
  bearing?: number
  duration?: number
}

export type AisMode = 'live' | 'sim'
export type AisStatus = 'starting' | 'no-key' | 'connecting' | 'live' | 'reconnecting' | 'error' | 'idle' | 'offline'

export interface AisFeed {
  status: AisStatus
  error?: string
  total: number
  visible: number
  rate: number
  updatedAt: number
}

export interface Toast {
  id: string
  alertId: string
}

interface ConsoleState {
  lang: Lang
  t: number
  playing: boolean
  speed: number
  layers: Record<LayerId, boolean>
  view3d: boolean
  basemap: BasemapId
  aisMode: AisMode
  ais: AisFeed
  runs: Run[]
  activeRunId: string | null
  selection: Selection
  follow: boolean
  camera: CameraRequest | null
  firedAlerts: string[]
  toasts: Toast[]
  leftTab: 'layers' | 'fabric' | 'agents'
  demo: { active: boolean; step: number; caption: string; sub: string }
  draft: string

  setLang: (l: Lang) => void
  setT: (t: number) => void
  advance: (dtSeconds: number) => void
  setPlaying: (p: boolean) => void
  setSpeed: (s: number) => void
  toggleLayer: (id: LayerId) => void
  setLayer: (id: LayerId, on: boolean) => void
  setView3d: (v: boolean) => void
  setBasemap: (b: BasemapId) => void
  setAisMode: (m: AisMode) => void
  setAis: (f: Partial<AisFeed>) => void
  upsertRun: (run: Run) => void
  patchRun: (id: string, patch: Partial<Run> | ((r: Run) => Partial<Run>)) => void
  setActiveRun: (id: string | null) => void
  updateSitingWeights: (runId: string, weights: SitingWeights, rescore: (r: AnalysisResult, w: SitingWeights) => AnalysisResult) => void
  select: (s: Selection) => void
  setFollow: (f: boolean) => void
  flyTo: (req: Omit<CameraRequest, 'nonce'>) => void
  fireAlert: (alertId: string) => void
  dismissToast: (id: string) => void
  resetAlerts: () => void
  setLeftTab: (t: ConsoleState['leftTab']) => void
  setDemo: (d: Partial<ConsoleState['demo']>) => void
  setDraft: (s: string) => void
}

export const useConsole = create<ConsoleState>((set) => ({
  lang: 'en',
  t: 9.5 * 3600,
  playing: true,
  speed: 60,
  layers: { vessels: true, trails: true, density: false, mpa: true, lanes: true, berths: true, ports: true, energy: true, typhoon: true, sensors: true, bathymetry: true, analysis: true },
  view3d: false,
  basemap: 'esri-ocean',
  aisMode: 'sim',
  ais: { status: 'starting', total: 0, visible: 0, rate: 0, updatedAt: 0 },
  runs: [],
  activeRunId: null,
  selection: null,
  follow: false,
  camera: null,
  firedAlerts: [],
  toasts: [],
  leftTab: 'layers',
  demo: { active: false, step: 0, caption: '', sub: '' },
  draft: '',

  setLang: (lang) => set({ lang }),
  setT: (t) => set({ t: ((t % DAY) + DAY) % DAY }),
  advance: (dt) =>
    set((s) => {
      const next = s.t + dt
      return next >= DAY ? { t: next - DAY, firedAlerts: [], toasts: [] } : { t: next }
    }),
  setPlaying: (playing) => set({ playing }),
  setSpeed: (speed) => set({ speed }),
  toggleLayer: (id) => set((s) => ({ layers: { ...s.layers, [id]: !s.layers[id] } })),
  setLayer: (id, on) => set((s) => ({ layers: { ...s.layers, [id]: on } })),
  setView3d: (view3d) => set({ view3d }),
  setBasemap: (basemap) => set({ basemap }),
  setAisMode: (aisMode) => set({ aisMode, selection: null, follow: false }),
  setAis: (f) => set((s) => ({ ais: { ...s.ais, ...f } })),
  upsertRun: (run) => set((s) => ({ runs: [...s.runs.filter((r) => r.id !== run.id), run], activeRunId: run.id })),
  patchRun: (id, patch) =>
    set((s) => ({
      runs: s.runs.map((r) => (r.id === id ? { ...r, ...(typeof patch === 'function' ? patch(r) : patch) } : r)),
    })),
  setActiveRun: (activeRunId) => set({ activeRunId }),
  updateSitingWeights: (runId, weights, rescore) =>
    set((s) => ({
      runs: s.runs.map((r) => (r.id === runId && r.result ? { ...r, result: rescore(r.result, weights) } : r)),
    })),
  select: (selection) => set({ selection, follow: false }),
  setFollow: (follow) => set({ follow }),
  flyTo: (req) => set({ camera: { ...req, nonce: Date.now() + Math.random() } }),
  fireAlert: (alertId) =>
    set((s) =>
      s.firedAlerts.includes(alertId)
        ? {}
        : { firedAlerts: [...s.firedAlerts, alertId], toasts: [...s.toasts.slice(-3), { id: `${alertId}-${Date.now()}`, alertId }] },
    ),
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
  resetAlerts: () => set({ firedAlerts: [], toasts: [] }),
  setLeftTab: (leftTab) => set({ leftTab }),
  setDemo: (d) => set((s) => ({ demo: { ...s.demo, ...d } })),
  setDraft: (draft) => set({ draft }),
}))

/** True when the map should draw the real AIS feed instead of the simulated fleet. */
export function liveAisActive(s: { aisMode: AisMode; ais: AisFeed }): boolean {
  return s.aisMode === 'live' && s.ais.status === 'live' && s.ais.total > 0
}

export function activeRun(s: { runs: Run[]; activeRunId: string | null }): Run | undefined {
  return s.runs.find((r) => r.id === s.activeRunId)
}
